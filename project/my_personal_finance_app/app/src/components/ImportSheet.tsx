import { useMemo, useRef, useState } from 'react';
import { AiError, extractTransactions, fileToImage, type DocInput, type Extracted } from '../ai/extract';
import { extractLocally } from '../ai/local';
import { PdfSkipped, readPdf } from '../ai/pdf';
import { getApiKey } from '../ai/key';
import { todayISO } from '../domain/calc';
import { importBatch } from '../domain/dedupe';
import { aiSuggest } from '../ai/match';
import { anchorOn, balanceCheck, matchRows, planImport, withImport, type Match, type Suggest } from '../domain/match';
import { dm, money, uid } from '../domain/format';
import type { Transaction } from '../domain/types';
import { useLookups, useStore } from '../store';
import { BANKS, DEFAULT_LIMITS, GmailError, buildQuery, fetchBankEmails, forgetGmailAccount, getGmailAccount } from '../sync/gmail';
import { CatBadge, Icon } from './icons';
import { TxForm } from './TxForm';
import { Sheet, Info } from './ui';
import { L } from '../labels';
import { personName, splitsOf } from '../domain/split';
// Đặt tên khác vì trong danh sách bên dưới đã có biến `t` (giao dịch).
import { t as fill } from '../i18n';

const T = L.importer;

/** Một dòng chờ duyệt: giao dịch đã dựng sẵn, chạm vào để sửa bằng form như lúc ghi tay. */
interface Row {
  key: string;
  checked: boolean;
  dup: boolean;
  /** Số tiền lớn bất thường (thường là đọc nhầm số tài khoản / mã giao dịch). */
  odd: boolean;
  tx: Transaction;
  /** Đã có trong app (tiền trả lại đã ghi / khoản trùng): bỏ tick sẵn. */
  match?: Match;
  /** Gợi ý ghi khác (trả lại, cho vay, bỏ qua); `useSuggest` = đang dùng. */
  suggest?: Suggest;
  useSuggest?: boolean;
  /** Nguồn của sao kê + tiền vào (+) / ra (−) nguồn đó + số dư sau giao dịch (nếu sao kê có). */
  stmtAccount: string;
  effect: number;
  balance?: number | null;
  /** Dòng đúng ngày nhập số dư: người dùng xác nhận đã có trong số dư đó. */
  inAnchor?: boolean;
  anchorOf?: string;
}

const MODE_KEY = 'vi-cua-nang/import-mode';
/** Từ 200 triệu trở lên: đánh dấu "số lạ?" và bỏ tick sẵn — người dùng xem lại rồi mới thêm. */
const ODD_AMOUNT = 200_000_000;

export function ImportSheet({ onClose, onOpenSettings }: { onClose: () => void; onOpenSettings: () => void }) {
  const { data, dispatch } = useStore();
  const { category, account } = useLookups();
  const [gmail, setGmail] = useState(getGmailAccount());
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string>('');
  const [error, setError] = useState('');
  const [errorUrl, setErrorUrl] = useState<string>();
  const [rows, setRows] = useState<Row[] | null>(null);
  const hasKey = !!getApiKey();
  // "Trên máy": đọc bằng quy tắc, không gửi dữ liệu đi đâu. "Dùng AI": chính xác hơn, đọc được cả ảnh.
  const [mode, setModeState] = useState<'ai' | 'local'>(() => {
    try {
      const saved = localStorage.getItem(MODE_KEY);
      if (saved === 'ai' || saved === 'local') return saved;
    } catch {
      /* bỏ qua */
    }
    return hasKey ? 'ai' : 'local';
  });
  const setMode = (m: 'ai' | 'local') => {
    setModeState(m);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      /* bỏ qua */
    }
  };
  const [sent, setSent] = useState<string[] | null>(null);
  const [showSent, setShowSent] = useState(false);
  const redactOn = data.settings.aiRedact !== false;

  const importedIds = new Set(data.transactions.map((t) => t.source?.match(/^gmail:(.+)$/)?.[1]).filter(Boolean) as string[]);
  const [aiBusy, setAiBusy] = useState(false);
  const [reanchor, setReanchor] = useState(false);

  function build(x: Extracted, src?: string, batch = importBatch()): Row {
    const sign = x.type === 'refund' ? -1 : 1;
    const tx: Transaction = {
      id: uid(),
      date: x.date,
      merchant: x.merchant,
      amount: sign * x.amount,
      myShare: sign * x.amount,
      categoryId: x.categoryId,
      accountId: x.accountId,
      reimbursed: 0,
      kind: x.type === 'income' ? 'income' : undefined,
      // Mã lần nhập: hai dòng cùng lần nhập là hai giao dịch thật; nhập lại sao kê (PDF / ảnh) lần khác thì vẫn xét trùng.
      source: x.sourceRef ? `gmail:${x.sourceRef}` : src ?? `${mode}:file:${batch}`,
    };
    const odd = x.amount >= ODD_AMOUNT;
    return { key: tx.id, tx, dup: false, odd, checked: !odd, stmtAccount: x.accountId, anchorOf: x.accountId, effect: x.type === 'expense' ? -x.amount : x.amount, balance: x.balance };
  }

  /** Khớp lại với dữ liệu đã có (giữ gợi ý của AI). */
  function rematch(list: Row[]): Row[] {
    const res = matchRows(data, list.map((r) => r.tx));
    return list.map((r, i) => {
      const { match, suggest } = res[i];
      const keepAi = r.suggest?.ai && !match ? r.suggest : undefined;
      const sug = keepAi ?? suggest;
      // Gợi ý chắc (đúng số người đó còn nợ) bật sẵn; nghi trùng khác ngày khác tên thì để người dùng tự chọn.
      return { ...r, match, dup: !!match, suggest: sug, useSuggest: keepAi ? r.useSuggest : !!suggest && suggest.kind !== 'skip', checked: !match && !r.odd };
    });
  }

  function show(list: Extracted[], src?: string) {
    const batch = importBatch();
    const built = rematch(list.map((x) => build(x, src, batch)));
    setRows(built);
    // Bước 2: AI đoán các dòng còn mơ hồ (tiền vào chưa rõ ai trả, tiền chuyển cho người).
    const PERSON = /^[A-ZĐÀ-Ỹ][A-ZĐÀ-Ỹ ]+$|^[A-ZĐ][a-zà-ỹ]+( [A-ZĐ][a-zà-ỹ]+)+$/u;
    const ask = built
      .map((r, i) => ({ i, tx: r.tx, r }))
      .filter(({ r }) => !r.match && !r.suggest && (r.tx.kind === 'income' || PERSON.test(r.tx.merchant.trim())))
      .slice(0, 40);
    if (mode !== 'ai' || !hasKey || !ask.length) return;
    setAiBusy(true);
    aiSuggest(data, ask)
      .then((m) => setRows((rs) => rs && rs.map((r, i) => (m.has(i) && !r.match && !r.suggest ? { ...r, suggest: m.get(i), useSuggest: false } : r))))
      .finally(() => setAiBusy(false));
  }
  const [editing, setEditing] = useState<Row | null>(null);
  const update = (key: string, patch: Partial<Row>) => setRows((rs) => rs!.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  async function run(job: () => Promise<Extracted[]>, label: string, src?: string) {
    setError('');
    setErrorUrl(undefined);
    setBusy(label);
    try {
      show(await job(), src);
    } catch (e) {
      setError(e instanceof AiError || e instanceof Error ? e.message : String(e));
      if (e instanceof GmailError) setErrorUrl(e.url);
    } finally {
      setBusy('');
    }
  }

  function scanFiles(files: FileList) {
    run(async () => {
      const list = [...files];
      const images = await Promise.all(list.filter((f) => f.type.startsWith('image/')).map(fileToImage));
      const docs: DocInput[] = [];
      for (const f of list.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name))) {
        setBusy(fill(T.busyOpen, { name: f.name }));
        const pdf = await readPdfSafe(new Uint8Array(await f.arrayBuffer()), f.name, 'file');
        if (pdf?.text) docs.push({ name: f.name, text: pdf.text });
        if (pdf) images.push(...pdf.images);
      }
      if (mode === 'local') {
        if (!docs.length) throw new Error(T.localPdfOnly);
        return extractLocally(data, { docs }, todayISO());
      }
      if (!images.length && !docs.length) return [];
      setBusy(T.busyAi);
      return extractTransactions(data, { images, docs }, todayISO(), setSent);
    }, T.busyFile);
  }

  /** Mở PDF; người dùng bỏ qua (không nhập mật khẩu) thì trả null thay vì dừng cả lượt. */
  async function readPdfSafe(bytes: Uint8Array, name: string, owner: string) {
    try {
      return await readPdf(bytes, name, owner);
    } catch (e) {
      if (e instanceof PdfSkipped) {
        setError(e.message);
        return null;
      }
      throw e;
    }
  }

  const limits = data.settings.gmailLimits ?? DEFAULT_LIMITS;
  const fromGmail = useRef(false);

  function readGmail() {
    run(async () => {
      const emails = await fetchBankEmails({
        query: data.settings.gmailQuery || buildQuery(limits, data.settings.gmailLastRead),
        max: limits.max,
        skipIds: importedIds,
      });
      setGmail(getGmailAccount());
      fromGmail.current = true;
      if (emails.length === 0) return [];
      // Sao kê thẻ nằm trong file PDF đính kèm: mở ra lấy chữ, gắn vào đúng email để AI biết nguồn.
      const images = [];
      for (const m of emails) {
        for (const a of m.attachments ?? []) {
          setBusy(fill(T.busyOpen, { name: a.filename }));
          const owner = m.from.match(/<([^>]+)>/)?.[1] ?? m.from;
          const pdf = await readPdfSafe(a.data, a.filename, owner);
          if (pdf?.text) m.text += `

[Tệp đính kèm: ${a.filename}]
${pdf.text}`;
          if (pdf) images.push(...pdf.images);
        }
        delete m.attachments;
      }
      if (mode === 'local') return extractLocally(data, { emails }, todayISO());
      setBusy(fill(T.busyAiEmails, { n: emails.length }));
      return extractTransactions(data, { emails, images }, todayISO(), setSent);
    }, T.busyGmail);
  }

  // Dữ liệu sau khi lưu: để xem trước số dư.
  const plan = useMemo(() => planImport(data, rows ?? []), [data, rows]);
  const report = useMemo(() => {
    const withBal = (rows ?? []).filter((r) => typeof r.balance === 'number');
    if (!withBal.length) return undefined;
    // Nguồn có nhiều dòng số dư nhất = nguồn của sao kê.
    const count = new Map<string, number>();
    for (const r of withBal) count.set(r.stmtAccount, (count.get(r.stmtAccount) ?? 0) + 1);
    const acc = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const lines = withBal.filter((r) => r.stmtAccount === acc).map((r) => ({ date: r.tx.date, effect: r.effect, balance: r.balance as number }));
    return balanceCheck(withImport(data, plan), acc, lines);
  }, [data, rows, plan]);

  function save() {
    if (plan.add.length || plan.update.length) dispatch({ type: 'applyImport', accounts: [], add: plan.add, update: plan.update, seen: plan.seen });
    const acc = report && data.accounts.find((a) => a.id === report.accountId);
    if (acc && report?.last && !report.noAnchor)
      dispatch({ type: 'upsertAccount', account: { ...acc, checked: { date: report.last.date, bank: report.last.bank, app: report.last.app, from: report.from, at: Date.now() } } });
    if (acc && report?.last && reanchor) dispatch({ type: 'setBalance', accountId: acc.id, balance: report.last.bank, date: report.last.date });
    // Chỉ ghi nhớ "lần đọc trước" khi đã lưu, để lần sau "Từ lần trước" không bỏ sót email chưa nhập.
    if (fromGmail.current) dispatch({ type: 'settings', patch: { gmailLastRead: todayISO() } });
    onClose();
  }

  const checked = rows?.filter((r) => r.checked).length ?? 0;
  const sugLabel = (sg: Suggest) => {
    if (sg.kind === 'skip') return T.sugSkip;
    const who = personName(data.settings, sg.person);
    if (sg.kind === 'lend') return fill(T.sugLend, { person: who });
    const of = sg.txId ? data.transactions.find((t) => t.id === sg.txId) : undefined;
    return of ? fill(T.sugRepayTx, { person: who, merchant: `${of.merchant} ${dm(of.date)}` }) : fill(T.sugRepay, { person: who });
  };
  const accName = (id: string) => account(id)?.name ?? '';

  return (
    <Sheet title={T.title} onClose={onClose}>
      <div className="form">
        {rows === null && (
          <>
            <div className="segmented" aria-label={T.modeAria}>
              <button aria-pressed={mode === 'ai'} onClick={() => setMode('ai')}>
                {T.modeAi}
              </button>
              <button aria-pressed={mode === 'local'} onClick={() => setMode('local')}>
                {T.modeLocal}
              </button>
            </div>
            <p className={`privacy-note ${mode === 'ai' && !redactOn ? 'neg' : ''}`}>
              <Icon name={mode === 'local' ? 'check' : 'scan'} size={16} />
              {mode === 'local'
                ? T.privacyLocal
                : redactOn
                  ? T.privacyAiRedact
                  : T.privacyAiNoRedact}
            </p>
          </>
        )}
        {mode === 'ai' && !hasKey && rows === null ? (
          <div className="empty-cta">
            <p className="hint">{T.needKey}</p>
            <button className="btn btn--primary btn--block" onClick={onOpenSettings}>
              {T.enterKey}
            </button>
          </div>
        ) : rows === null ? (
          <>
            <button className="pill-row" onClick={() => file.current?.click()} disabled={!!busy}>
              <span className="pill-row__icon">
                <Icon name="camera" />
              </span>
              <span className="pill-row__text">
                <span>{mode === 'ai' ? T.fileAi : T.fileLocal}</span>
                <small>{mode === 'ai' ? T.fileAiSub : T.fileLocalSub}</small>
              </span>
            </button>
            <input
              ref={file}
              type="file"
              accept={mode === 'ai' ? 'image/*,application/pdf' : 'application/pdf'}
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files?.length) scanFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button className="pill-row" onClick={readGmail} disabled={!!busy}>
              <span className="pill-row__icon">
                <Icon name="mail" />
              </span>
              <span className="pill-row__text">
                <span>{T.gmail}</span>
                <small>{gmail ? fill(T.gmailSubAccount, { account: gmail }) : T.gmailSubNone}</small>
              </span>
            </button>
            <GmailLimitsPanel />
            {gmail && (
              <button
                className="link link--center"
                disabled={!!busy}
                onClick={() => {
                  forgetGmailAccount();
                  setGmail('');
                }}
              >
                {T.switchGmail}
              </button>
            )}
            {busy && <p className="busy">{busy}</p>}
            {error && <p className="hint neg">{error}</p>}
            {errorUrl && (
              <a className="btn btn--block" href={errorUrl} target="_blank" rel="noreferrer">
                {T.openGmailApi}
              </a>
            )}
          </>
        ) : rows.length === 0 ? (
          <>
            <p className="empty">{T.empty}</p>
            {mode === 'local' && <p className="hint hint--center">{T.emptyTryAi}</p>}
            <button className="btn btn--block" onClick={() => setRows(null)}>
              {T.retry}
            </button>
          </>
        ) : (
          <>
            <Info>{T.matchInfo}</Info>
            {/* Nguồn tiền: đoán theo tên ngân hàng/thẻ trong email hoặc tên file — chạm để đổi cho tất cả. */}
            <div className="src-bar">
              <span className="src-bar__label">{T.source}</span>
              <div className="chips">
                {data.accounts.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className="chip"
                    aria-pressed={rows.every((r) => r.stmtAccount === a.id)}
                    onClick={() => setRows((rs) => rematch(rs!.map((x) => ({ ...x, stmtAccount: a.id, anchorOf: a.id, inAnchor: false, tx: { ...x.tx, accountId: a.id } }))))}
                  >
                    {a.name}
                  </button>
                ))}
              </div>
            </div>
            <ul className="tx-list import-list">
              {rows.map((r) => {
                const t = r.tx;
                const plus = t.kind === 'income' || t.amount < 0;
                const shared = splitsOf(t).length > 0 && t.myShare !== t.amount;
                return (
                  <li key={r.key} className="import-row">
                    <input
                      type="checkbox"
                      aria-label={T.pickRow}
                      checked={r.checked}
                      onChange={() => update(r.key, { checked: !r.checked })}
                    />
                    {/* Chạm để sửa danh mục, số tiền, ngày, nguồn, cách chia… */}
                    <button type="button" className="tx" onClick={() => setEditing(r)}>
                      <CatBadge id={t.categoryId} size={36} />
                      <span className="tx__main">
                        <span className="tx__title">{t.merchant}</span>
                        <span className="tx__meta">
                          {dm(t.date)} · {category(t.categoryId)?.name} · {account(t.accountId)?.name}
                          {shared && <span className="tag">{T.tagShared}</span>}
                          {r.match?.kind === 'same' && <span className="tag tag--warn">{T.tagSame}</span>}
                          {r.match?.kind === 'paid' && <span className="tag tag--warn">{fill(T.tagPaid, { person: personName(data.settings, r.match.person) })}</span>}
                          {r.odd && Math.abs(t.amount) >= ODD_AMOUNT && <span className="tag tag--warn">{T.tagOdd}</span>}
                        </span>
                      </span>
                      <span className="tx__amt">
                        <span className={plus ? 'pos' : ''}>
                          {plus ? '+' : ''}
                          {money(Math.abs(t.amount))}
                        </span>
                        {shared ? <small>{fill(T.mine, { amount: money(t.myShare) })}</small> : <small className="import-edit">{T.edit}</small>}
                      </span>
                    </button>
                    {r.checked && !r.match && r.anchorOf && anchorOn(data, r.anchorOf, t.date) && (
                      <button
                        type="button"
                        className="chip import-suggest"
                        aria-pressed={!!r.inAnchor}
                        onClick={() => update(r.key, { inAnchor: !r.inAnchor })}
                      >
                        <Icon name={r.inAnchor ? 'check' : 'add'} size={16} />
                        {fill(T.inAnchor, { date: dm(t.date) })}
                        <Info>{T.inAnchorInfo}</Info>
                      </button>
                    )}
                    {r.suggest && !r.match && (
                      <button
                        type="button"
                        className="chip import-suggest"
                        aria-pressed={!!r.useSuggest}
                        aria-label={T.sugUse}
                        onClick={() => update(r.key, { useSuggest: !r.useSuggest, checked: true })}
                      >
                        <Icon name={r.useSuggest ? 'check' : 'add'} size={16} />
                        {r.suggest.ai && <b>AI</b>} {sugLabel(r.suggest)}
                        {r.suggest.reason && <Info>{r.suggest.reason === 'dup' ? L.dup.maybe : r.suggest.reason === 'batch' ? L.dup.batch : r.suggest.reason}</Info>}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            {aiBusy && <p className="busy">{T.busyMatch}</p>}
            {report?.last && <BalancePanel report={report} name={accName(report.accountId)} reanchor={reanchor} setReanchor={setReanchor} />}
            <button className="btn btn--primary btn--block" disabled={!checked} onClick={save}>
              {fill(T.add, { n: checked })}
            </button>
            {sent && (
              <>
                <button className="link link--center" onClick={() => setShowSent((v) => !v)}>
                  {showSent ? T.hideSent : T.showSent}
                </button>
                {showSent && <pre className="sent-preview">{sent.join('\n\n')}</pre>}
              </>
            )}
          </>
        )}
      </div>
      {editing && (
        <TxForm
          tx={editing.tx}
          draft
          onClose={() => setEditing(null)}
          onSave={(tx) => update(editing.key, { tx, checked: true })}
        />
      )}
    </Sheet>
  );
}


/** Ô đối chiếu số dư với sao kê: khớp ✓, hoặc lệch bao nhiêu, từ ngày nào, khoản nào nghi. */
function BalancePanel({
  report,
  name,
  reanchor,
  setReanchor,
}: {
  report: NonNullable<ReturnType<typeof balanceCheck>>;
  name: string;
  reanchor: boolean;
  setReanchor: (v: boolean) => void;
}) {
  const B = T.balance;
  const last = report.last!;
  const ok = !report.noAnchor && last.diff === 0;
  return (
    <section className={`balance-check ${ok ? 'balance-check--ok' : 'balance-check--off'}`}>
      <div className="balance-check__head">
        <Icon name={ok ? 'check' : 'warning'} size={18} />
        <b>
          {report.noAnchor
            ? fill(B.noAnchor, { date: dm(last.date), amount: money(last.bank) })
            : ok
              ? fill(B.ok, { date: dm(last.date) })
              : fill(B.off, { amount: money(Math.abs(last.diff)), date: dm(last.date) })}
        </b>
        <Info>{B.info}</Info>
      </div>
      {!ok && !report.noAnchor && (
        <>
          <div className="balance-check__nums">
            <span>
              {B.bank} <b>{money(last.bank)}</b>
            </span>
            <span>
              {B.app} <b>{money(last.app)}</b>
            </span>
          </div>
          {report.from && <small className="muted">{fill(B.from, { date: dm(report.from) })}</small>}
          {report.suspects.length > 0 && (
            <ul className="balance-check__list">
              {report.suspects.map((m, k) => (
                <li key={k} className={m.exact ? 'neg' : ''}>
                  <span>
                    {dm(m.date)} · {m.label}
                  </span>
                  <span>{(m.amount > 0 ? '+' : '−') + money(Math.abs(m.amount))}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {!ok && (
        <label className="check-row">
          <input type="checkbox" checked={reanchor} onChange={(e) => setReanchor(e.target.checked)} />
          <span>{fill(B.reanchor, { name })}</span>
        </label>
      )}
    </section>
  );
}

const RANGES: { id: 'since' | 7 | 30 | 90; label: string }[] = [
  { id: 'since', label: T.limits.rangeSince },
  { id: 7, label: fill(T.limits.rangeDays, { n: 7 }) },
  { id: 30, label: fill(T.limits.rangeDays, { n: 30 }) },
  { id: 90, label: fill(T.limits.rangeDays, { n: 90 }) },
];
const MAXES = [20, 50, 100];

/** Giới hạn khi quét Gmail — thu gọn thành 1 dòng, chạm "Giới hạn" để chỉnh. Lưu lại cho lần sau. */
function GmailLimitsPanel() {
  const { data, dispatch } = useStore();
  const [open, setOpen] = useState(false);
  const l = data.settings.gmailLimits ?? DEFAULT_LIMITS;
  const set = (patch: Partial<typeof l>) => dispatch({ type: 'settings', patch: { gmailLimits: { ...l, ...patch } } });
  const banks = l.banks ?? [];
  const last = data.settings.gmailLastRead;
  const rangeText =
    l.range === 'since' ? (last ? fill(T.limits.sinceDate, { date: `${last.slice(8, 10)}/${last.slice(5, 7)}` }) : T.limits.sinceNever) : fill(T.limits.rangeDays, { n: l.range });
  const custom = !!data.settings.gmailQuery;
  const bankText = banks.length
    ? BANKS.filter((b) => banks.includes(b.id))
        .map((b) => b.name)
        .join(', ')
    : T.limits.allBanks;

  return (
    <div className="gmail-limits">
      <button type="button" className="gmail-limits__summary" onClick={() => setOpen((o) => !o)}>
        <span>{custom ? T.limits.customQuery : fill(T.limits.summary, { range: rangeText, max: l.max, banks: bankText })}</span>
        <b>{open ? T.limits.done : T.limits.open}</b>
      </button>
      {open && (
        <div className="gmail-limits__body">
          <span className="gmail-limits__label">{T.limits.timeLabel}</span>
          <div className="chips">
            {RANGES.map((r) => (
              <button key={r.id} type="button" className="chip" aria-pressed={l.range === r.id} onClick={() => set({ range: r.id })}>
                {r.label}
              </button>
            ))}
          </div>
          <span className="gmail-limits__label">{T.limits.maxLabel}</span>
          <div className="chips">
            {MAXES.map((n) => (
              <button key={n} type="button" className="chip" aria-pressed={l.max === n} onClick={() => set({ max: n })}>
                {fill(T.limits.maxOption, { n })}
              </button>
            ))}
          </div>
          <span className="gmail-limits__label">{T.limits.banksLabel}</span>
          <div className="chips">
            {BANKS.map((b) => (
              <button
                key={b.id}
                type="button"
                className="chip"
                aria-pressed={banks.includes(b.id)}
                onClick={() => set({ banks: banks.includes(b.id) ? banks.filter((x) => x !== b.id) : [...banks, b.id] })}
              >
                {b.name}
              </button>
            ))}
          </div>
          {custom && <Info>{T.limits.customHint}</Info>}
        </div>
      )}
    </div>
  );
}
