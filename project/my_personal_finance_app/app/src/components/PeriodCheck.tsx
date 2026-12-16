/**
 * Kiểm tra chênh lệch một kỳ sao kê thẻ (TASK-0021 Đợt 3d.3): so từng dòng ngân hàng với app.
 * Không tự xoá / sửa: người dùng bấm từng dòng; mỗi bước ghi lại để Hoàn tác.
 */
import { useRef, useState } from 'react';
import { cardSettings, installmentAmount, periodInfo, setInstallmentActual, shiftPeriod, todayISO } from '../domain/calc';
import { resolveDup, keepBoth } from '../domain/dedupe';
import { dm, money, uid } from '../domain/format';
import { assignPeriod, canConfirm, checkPeriod, confirmLine, holdTx, missingTx, recKey, voidTx, type RecRow, type RecStatus } from '../domain/reconcile';
import { withAmount } from '../domain/split';
import type { Account, Installment, PeriodKey, Transaction } from '../domain/types';
import { useStore } from '../store';
import { Icon } from './icons';
import { readStatementLines } from './Reconcile';
import { DupTx } from './DupSheet';
import { Info, Sheet } from './ui';
import { L } from '../labels';
import { t } from '../i18n';

const C = L.check;

/** Câu chênh lệch dùng chung mọi màn: dương = app tính cao hơn ngân hàng. */
export const diffText = (appMinusBank: number) =>
  appMinusBank === 0 ? C.same : t(appMinusBank > 0 ? C.higher : C.lower, { amount: money(Math.abs(appMinusBank)) });

/** Một bước đã làm: trạng thái trước của các khoản / trả góp / thẻ bị đổi, để hoàn tác. */
type Step = { txs: { id: string; before?: Transaction }[]; inst?: Installment };

export function PeriodCheckSheet({ card, period, onClose }: { card: Account; period: PeriodKey; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const today = todayISO();
  const cs = cardSettings(data, card.id);
  const info = periodInfo(period, cs);
  const acc = data.accounts.find((a) => a.id === card.id) ?? card;
  const lines = acc.stmtLines?.[period] ?? [];
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [steps, setSteps] = useState<Step[]>([]);
  // Đang so cặp nghi trùng (id khoản nghi trùng): hiện đủ 2 khoản trước khi gộp.
  const [cmp, setCmp] = useState<string | null>(null);
  const res = lines.length ? checkPeriod(data, card.id, period, lines) : undefined;
  // Số app lúc bắt đầu đối soát: lưu cùng thẻ ở bước xử lý đầu tiên, để "Đã xử lý" không chạy theo số hiện tại.
  const [opened] = useState(() => res?.app);
  const start = acc.stmtStart?.[period] ?? opened ?? res?.app ?? 0;
  const startDiff = res ? start - res.bank : 0;

  async function load(files: File[]) {
    setBusy(true);
    setError('');
    try {
      const out = await readStatementLines(data, card.id, period, { files }, setError);
      if (!out.length) return setError(L.reconcile.nothing);
      const app = checkPeriod(data, card.id, period, []).app;
      dispatch({
        type: 'upsertAccount',
        account: {
          ...acc,
          stmtLines: { ...(acc.stmtLines ?? {}), [period]: out.map(({ date, merchant, amount }) => ({ date, merchant, amount })) },
          stmtStart: { ...(acc.stmtStart ?? {}), [period]: acc.stmtStart?.[period] ?? app },
        },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  /** Ghi các khoản đã đổi và nhớ bản trước để hoàn tác. */
  const commit = (changed: Transaction[], removed: string[] = [], inst?: { before: Installment; after: Installment }) => {
    const before = (id: string) => data.transactions.find((x) => x.id === id);
    setSteps((s) => [...s, { txs: [...changed.map((x) => ({ id: x.id, before: before(x.id) })), ...removed.map((id) => ({ id, before: before(id) }))], inst: inst?.before }]);
    if (acc.stmtStart?.[period] === undefined && opened !== undefined)
      dispatch({ type: 'upsertAccount', account: { ...acc, stmtStart: { ...(acc.stmtStart ?? {}), [period]: opened } } });
    for (const x of changed) dispatch({ type: 'upsertTx', tx: x });
    for (const id of removed) dispatch({ type: 'deleteTx', id });
    if (inst) dispatch({ type: 'upsertInstallment', item: inst.after });
  };
  const undo = () => {
    const last = steps[steps.length - 1];
    if (!last) return;
    for (const x of last.txs) x.before ? dispatch({ type: 'upsertTx', tx: x.before }) : dispatch({ type: 'deleteTx', id: x.id });
    if (last.inst) dispatch({ type: 'upsertInstallment', item: last.inst });
    setSteps((s) => s.slice(0, -1));
  };

  const fallbackCat = data.categories.find((c) => c.kind === 'spend')?.id ?? '';
  const actions = (r: RecRow) => {
    const out: { label: string; run: () => void }[] = [];
    const { line, tx } = r;
    if (r.status === 'ok' && tx && line && !tx.reconciled) out.push({ label: C.confirm, run: () => commit([confirmLine(data, tx, period, line)]) });
    if (r.status === 'shifted' && tx && line) out.push({ label: C.intoThis, run: () => commit([confirmLine(data, tx, period, line)]) });
    if (r.status === 'missing' && line)
      out.push({ label: C.add, run: () => commit([missingTx(data, card.id, period, line, uid(), (line as { categoryId?: string }).categoryId ?? fallbackCat)]) });
    if ((r.status === 'extra' || r.status === 'dup') && tx) {
      out.push({ label: C.next, run: () => commit([assignPeriod(data, tx, shiftPeriod(period, 1))]) });
      out.push({ label: C.prev, run: () => commit([assignPeriod(data, tx, shiftPeriod(period, -1))]) });
    }
    // Gộp: mở bảng so 2 khoản (đúng khoản đã khớp sao kê, không lấy khoản khác cùng số tiền).
    if (r.status === 'dup' && tx && r.twins?.length) out.push({ label: C.merge, run: () => setCmp(cmp === tx.id ? null : tx.id) });
    // Khoản dư: không xoá. Đã huỷ / ghi nhầm → không tính nữa (vẫn hiện gạch ngang trong Sổ chi); chờ xác minh → vẫn tính, chưa xong.
    if (r.status === 'extra' && tx) {
      out.push({ label: C.cancelled, run: () => commit([voidTx(tx, 'cancelled')]) });
      out.push({ label: C.wrong, run: () => commit([voidTx(tx, 'wrong')]) });
      out.push({ label: tx.hold ? C.unhold : C.hold, run: () => commit([holdTx(tx, !tx.hold)]) });
    }
    if (r.status === 'check' && tx && line) {
      if (r.appAmount !== undefined) out.push({ label: t(C.fixTo, { amount: money(line.amount) }), run: () => commit([confirmLine(data, withAmount(tx, line.amount), period, line)]) });
      else out.push({ label: C.confirm, run: () => commit([confirmLine(data, tx, period, line)]) });
    }
    // Số ngân hàng khác số app tính cho khoản trả góp: dùng số ngân hàng. Trùng số app (dòng thứ hai của cùng hợp đồng) thì không.
    if (r.status === 'check' && !tx && line && r.inst && installmentAmount(r.inst, period) !== line.amount) {
      const inst = r.inst;
      out.push({ label: t(C.useBank, { amount: money(line.amount) }), run: () => commit([], [], { before: inst, after: setInstallmentActual(inst, period, line.amount, today) }) });
    }
    return out;
  };

  const groups: RecStatus[] = ['missing', 'extra', 'dup', 'shifted', 'check', 'ok'];
  return (
    <Sheet title={t(C.title, { date: dm(info.due) })} info={C.info} onClose={onClose}>
      <div className="form">
        <button className="btn btn--block add-btn" disabled={busy} onClick={() => file.current?.click()}>
          <Icon name="fact_check" size={20} /> {busy ? L.reconcile.reading : lines.length ? C.reload : C.load}
        </button>
        <input
          ref={file}
          type="file"
          accept="application/pdf,image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) void load([...e.target.files]);
            e.target.value = '';
          }}
        />
        {error && <p className="hint neg">{error}</p>}
        {!res && !busy && <p className="muted">{C.empty}</p>}
        {res && (
          <>
            <dl className="ledger ledger--sheet check-sum">
              <div>
                <dt>{C.bank}</dt>
                <dd className="num">{money(res.bank)}</dd>
              </div>
              <div>
                <dt>{C.app}</dt>
                <dd className="num">{money(res.app)}</dd>
              </div>
              <div>
                <dt>{C.start}</dt>
                <dd className="num">{money(startDiff)}</dd>
              </div>
              <div>
                <dt>{C.fixed}</dt>
                <dd className="num">{money(startDiff - res.diff)}</dd>
              </div>
              <div className="ledger__subtotal">
                <dt>{C.left}</dt>
                <dd className={`num ${res.diff ? 'warn' : 'pos'}`}>{money(res.diff)}</dd>
              </div>
              <div>
                <dt>{C.open}</dt>
                <dd className="num">{res.open}</dd>
              </div>
            </dl>
            <p className={res.diff ? 'warn' : 'pos'}>{diffText(res.diff)}</p>
            {steps.length > 0 && (
              <button className="btn btn--block" onClick={undo}>
                <Icon name="undo" size={18} /> {C.undo}
              </button>
            )}
            {res.diff === 0 && res.open > 0 && acc.confirmed?.[period] !== res.bank && <p className="hint warn">{t(C.saveBlocked, { n: res.open })}</p>}
            {canConfirm(res) && acc.confirmed?.[period] !== res.bank && (
              <button
                className="btn btn--primary btn--block"
                onClick={() => dispatch({ type: 'upsertAccount', account: { ...acc, confirmed: { ...(acc.confirmed ?? {}), [period]: res.bank } } })}
              >
                {t(C.saveBank, { amount: money(res.bank) })}
              </button>
            )}
            {groups.map((g) => {
              const list = res.rows.filter((r) => r.status === g);
              if (!list.length) return null;
              return (
                <section key={g} className="rec-group">
                  <header>
                    <b>
                      {C.s[g]} ({list.length})
                      <Info>{C.sInfo[g]}</Info>
                    </b>
                  </header>
                  <ul className="plain-list">
                    {list.map((r, i) => {
                      const name = r.tx?.merchant ?? r.line?.merchant ?? '';
                      const date = r.line?.date ?? r.tx?.date ?? '';
                      const amount = r.line?.amount ?? r.tx?.amount ?? 0;
                      const acts = actions(r);
                      const done = r.tx?.reconciled && r.line && r.tx.reconciled === recKey(period, r.line);
                      return (
                        <li key={`${g}-${i}-${r.tx?.id ?? ''}`} className="rec-row">
                          <span>
                            <b>{name}</b>
                            <small>
                              {dm(date)}
                              {r.inst && !r.tx ? ` · ${t(C.instLine, { name: r.inst.name, app: '' })}` : ''}
                              {r.appAmount !== undefined && r.line ? ` · ${t(L.reconcile.mismatchLine, { app: money(r.appAmount), bank: money(r.line.amount) })}` : ''}
                              {done ? ` · ${C.confirmed}` : ''}
                              {r.tx?.hold ? ` · ${C.holding}` : ''}
                            </small>
                          </span>
                          <b className={amount < 0 ? 'pos' : ''}>{money(amount)}</b>
                          {acts.length > 0 && (
                            <span className="rec-acts">
                              {acts.map((a) => (
                                <button key={a.label} className="chip" onClick={a.run}>
                                  {a.label}
                                </button>
                              ))}
                            </span>
                          )}
                          {r.tx && cmp === r.tx.id && r.twins && (
                            <div className="dup-pair card rec-cmp" data-dup-compare>
                              {r.twins.length > 1 && <b>{C.pick}</b>}
                              <DupTx tx={r.tx} label={C.thisTx} />
                              {r.twins.map((tw) => (
                                <div key={tw.id}>
                                  <DupTx tx={tw} label={C.twinTx} />
                                  <span className="rec-acts">
                                    <button
                                      className="chip"
                                      onClick={() => {
                                        const d = resolveDup(data, { a: tw, b: r.tx! }, 'merge', today);
                                        commit([d.keep, ...d.relink], [d.removeId]);
                                        setCmp(null);
                                      }}
                                    >
                                      {C.mergeThis}
                                    </button>
                                    <button
                                      className="chip"
                                      onClick={() => {
                                        commit(keepBoth(tw, r.tx!));
                                        setCmp(null);
                                      }}
                                    >
                                      {C.both}
                                    </button>
                                  </span>
                                </div>
                              ))}
                              <button className="link" onClick={() => setCmp(null)}>
                                {C.cancel}
                              </button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </>
        )}
      </div>
    </Sheet>
  );
}
