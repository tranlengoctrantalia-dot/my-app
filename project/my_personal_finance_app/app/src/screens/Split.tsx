import { useState } from 'react';
import { isTouch } from '../viewport';
import { monthOf, payables, receivables, repayAccount, todayISO } from '../domain/calc';
import { dm, money, periodLabel } from '../domain/format';
import type { Counterparty, Transaction, TxSplit } from '../domain/types';
import { useStore } from '../store';
import { payOldestFirst, personName, receiptsOf, received, setPaid, splitsOf, undoReceipt, type Receipt } from '../domain/split';
import { Card, Empty, MoneyInput, Sheet, Info } from '../components/ui';
import { ReceiptFix } from '../components/BalanceCheck';
import { LoanForm } from '../components/LoanForm';
import { NewTip } from '../components/WhatsNew';
import { Icon } from '../components/icons';
import { L } from '../labels';
import { t, Rich } from '../i18n';

/** Nhãn ngắn của tháng: T12 (năm khác thì T12/25). */
const monthChip = (p: string) => {
  const m = Number(p.slice(5, 7));
  return p.slice(0, 4) === todayISO().slice(0, 4) ? t(L.split.monthChip, { m }) : t(L.split.monthChipYear, { m, y: p.slice(2, 4) });
};

/** Gom danh sách theo tháng (mới nhất lên đầu). */
function byMonth<T>(items: T[], dateOf: (x: T) => string) {
  const m = new Map<string, T[]>();
  for (const x of items) {
    const k = monthOf(dateOf(x));
    m.set(k, [...(m.get(k) ?? []), x]);
  }
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
}

/** Dòng tiêu đề tháng trong danh sách, kèm tổng. */
function MonthHead({ p, amount, tone }: { p: string; amount?: number; tone?: string }) {
  return (
    <li className="month-head">
      <span>{periodLabel(p)}</span>
      {amount !== undefined && <b className={tone}>{money(amount)}</b>}
    </li>
  );
}

/** Phần của một người trong một khoản. */
const partOf = (tx: Transaction, who: Counterparty) => splitsOf(tx).find((x) => x.person === who);

/** Ghi ví nhận cho lần trả `ts` (TASK-0023). */
const toWallet = (x: TxSplit, ts: number, to?: string): TxSplit => (to ? { ...x, log: x.log?.map((e) => (e.ts === ts ? { ...e, to } : e)) } : x);

/** Ngày nhận + ví nhận của một lần trả lại. */
function ReceiveWhere({ date, setDate, to, setTo }: { date: string; setDate: (d: string) => void; to: string; setTo: (id: string) => void }) {
  const { data } = useStore();
  const wallets = data.accounts.filter((a) => a.kind !== 'credit');
  return (
    <div className="receive-where">
      <label className="field">
        <span>{L.split.receiveDate}</span>
        <input type="date" value={date} max={todayISO()} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </label>
      {wallets.length > 0 && (
        <label className="field">
          <span>{L.split.receiveInto}</span>
          <select value={to} onChange={(e) => setTo(e.target.value)}>
            {wallets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

/** Ghi lại số tiền một người đã trả cho một khoản (lưu luôn ở dạng chia nhiều người); phần chênh tính là nhận hôm nay. */
function withPaid(tx: Transaction, who: Counterparty, paid: number, ts = Date.now(), date = todayISO(), to?: string): Transaction {
  const splits: TxSplit[] = splitsOf(tx).map((x) => (x.person === who ? toWallet(setPaid(x, paid, date, ts), ts, to) : x));
  return { ...tx, splits, counterparty: undefined, reimbursed: 0 };
}

export function Split() {
  const { data, dispatch } = useStore();
  const rec = receivables(data);
  // Những người từng chia tiền cùng (người đang nợ nhiều nhất lên đầu).
  // Khoản đi vay (mình nợ người ta) nằm riêng ở thẻ "Bạn đang nợ".
  const owedToMe = data.transactions.filter((tx) => tx.kind !== 'borrow' && !tx.cancelled);
  const ids = [...new Set([...rec.byPerson.map((p) => p.id), ...owedToMe.flatMap((tx) => splitsOf(tx).map((x) => x.person))])];
  const pay = payables(data);
  const [loan, setLoan] = useState<'lend' | 'borrow' | null>(null);
  const [repaying, setRepaying] = useState<Transaction | null>(null);
  const [picked, setWho] = useState<Counterparty | undefined>(ids[0]);
  const who = picked && ids.includes(picked) ? picked : ids[0];
  const [paying, setPaying] = useState<Transaction | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const [histAll, setHistAll] = useState(false);
  // Tháng của giao dịch đang xem ('' = tất cả).
  const [pickedMonth, setMonth] = useState('');
  const name = (c?: Counterparty) => personName(data.settings, c);

  const all = owedToMe.filter((tx) => who && partOf(tx, who)).sort((a, b) => b.date.localeCompare(a.date));
  const left = (tx: Transaction) => {
    const p = partOf(tx, who!);
    return p ? p.amount - p.paid : 0;
  };
  const open = all.filter((tx) => left(tx) !== 0);
  const done = all.filter((tx) => left(tx) === 0);
  const total = rec.byPerson.find((p) => p.id === who)?.amount ?? 0;
  // Các tháng còn khoản nợ (mới nhất trước); chọn tháng không còn nợ thì về Tất cả.
  const months = [...new Set(open.map((tx) => monthOf(tx.date)))].sort().reverse();
  const month = months.includes(pickedMonth) ? pickedMonth : '';
  const inMonth = (tx: Transaction) => !month || monthOf(tx.date) === month;
  const openShown = open.filter(inMonth);
  const doneShown = done.filter(inMonth);
  const shownTotal = month ? openShown.reduce((a, tx) => a + left(tx), 0) : total;
  // Lịch sử nhận tiền: của người đang chọn, hoặc mọi người chung một danh sách (mới nhất lên đầu).
  const history = (histAll ? ids : who ? [who] : []).flatMap((p) => receiptsOf(owedToMe, p).map((r) => ({ r, person: p }))).sort((a, b) => b.r.ts - a.r.ts);

  const loanButtons = (
    <div className="loan-actions">
      <button className="btn" onClick={() => setLoan('lend')}>
        <Icon name="call_made" size={18} /> {L.loan.lend}
      </button>
      <button className="btn" onClick={() => setLoan('borrow')}>
        <Icon name="call_received" size={18} /> {L.loan.borrow}
      </button>
    </div>
  );
  const iOwe = pay.open.length > 0 && (
    <Card title={L.loan.youOwe} action={<b className="neg">{money(pay.total)}</b>}>
      <ul className="plain-list">
        {pay.open.map((tx) => {
          const p = splitsOf(tx)[0];
          return (
            <li key={tx.id}>
              <button className="row-btn" onClick={() => setRepaying(tx)}>
                <span>
                  <b>{name(p.person)}</b>
                  <small>
                    {t(L.loan.owedLine, {
                      date: dm(tx.date),
                      amount: money(tx.amount),
                    })}
                    {p.paid > 0 && ` · ${t(L.split.paidSoFar, { amount: money(p.paid) })}`}
                  </small>
                </span>
                <b>{money(p.amount - p.paid)}</b>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
  const sheets = (
    <>
      {loan && <LoanForm initialKind={loan} onClose={() => setLoan(null)} />}
      {repaying && <ReimburseForm tx={repaying} who={splitsOf(repaying)[0].person} onClose={() => setRepaying(null)} />}
    </>
  );

  if (!who)
    return (
      <div className="stack">
        {loanButtons}
        {iOwe}
        {!iOwe && <Empty art="handshake">{L.split.empty}</Empty>}
        {sheets}
      </div>
    );

  function settleAll() {
    if (
      !confirm(
        t(L.split.settleAllConfirm, {
          name: name(who),
          amount: money(shownTotal),
        }),
      )
    )
      return;
    // Cùng một giờ ghi → hiện là một lần nhận trong lịch sử. Đang xem 1 tháng thì chỉ trả đủ tháng đó.
    const ts = Date.now();
    for (const tx of openShown)
      dispatch({
        type: 'upsertTx',
        tx: withPaid(tx, who!, received(partOf(tx, who!)!) + left(tx), ts),
      });
  }

  return (
    <div className="stack">
      {loanButtons}
      {/* Mỗi người một nút; chỉ có một người thì khỏi hiện. */}
      {ids.length > 1 && (
        <div className="chips chips--scroll">
          {ids.map((c) => (
            <button key={c} className="chip" aria-pressed={who === c} onClick={() => setWho(c)}>
              {name(c)}
            </button>
          ))}
        </div>
      )}
      <Card tone="accent">
        <p className="eyebrow">
          {month
            ? t(L.split.owesMonth, {
                name: name(who),
                m: Number(month.slice(5, 7)),
              })
            : t(L.split.owes, { name: name(who) })}
        </p>
        <p className="hero-amount">{money(shownTotal)}</p>
        {month && <p className="muted">{t(L.split.allTotal, { amount: money(total) })}</p>}
        {open.length > 0 && (
          <div className="loan-actions">
            <button className="btn btn--on-accent" data-tour="receive" onClick={() => setReceiving(true)}>
              {L.split.receive}
            </button>
            <button className="btn btn--on-accent" onClick={settleAll}>
              {L.split.settleAll}
            </button>
          </div>
        )}
      </Card>
      {open.length > 0 && <NewTip id="receive" target="[data-tour='receive']" />}
      {open.length === 0 && history.length > 0 && <NewTip id="history" target="[data-tour='history']" />}
      {iOwe}
      {months.length > 1 && <NewTip id="owedMonths" target=".month-select" />}
      <Card
        title={t(L.split.pending, { count: openShown.length })}
        action={
          months.length > 1 && (
            <label className="month-select">
              <select aria-label={L.split.monthPick} value={month} onChange={(e) => setMonth(e.target.value)}>
                <option value="">{L.split.monthAll}</option>
                {months.map((p) => (
                  <option key={p} value={p}>
                    {monthChip(p)}
                  </option>
                ))}
              </select>
              <Icon name="right" size={14} className="chevron chevron--open" />
            </label>
          )
        }
      >
        {openShown.length === 0 ? (
          <Empty art="handshake">{L.split.noDebt}</Empty>
        ) : (
          <ul className="plain-list">
            {byMonth(openShown, (tx) => tx.date).flatMap(([p, txs]) => [
              <MonthHead key={p} p={p} amount={txs.reduce((a, tx) => a + left(tx), 0)} />,
              ...txs.map((tx) => {
                const p = partOf(tx, who)!;
                return (
                  <li key={tx.id}>
                    <button className="row-btn" onClick={() => setPaying(tx)}>
                      <span>
                        <b>{tx.merchant}</b>
                        <small>
                          {t(L.split.pendingLine, {
                            date: dm(tx.date),
                            amount: money(tx.amount),
                          })}
                          {splitsOf(tx).length > 1 && ` · ${t(L.split.withOthers, { n: splitsOf(tx).length - 1 })}`}
                          {p.paid > 0 && ` · ${t(L.split.paidSoFar, { amount: money(p.paid) })}`}
                        </small>
                      </span>
                      <b>{money(p.amount - p.paid)}</b>
                    </button>
                  </li>
                );
              }),
            ])}
          </ul>
        )}
      </Card>
      {doneShown.length > 0 && (
        <Card
          title={t(L.split.done, { count: doneShown.length })}
          action={
            <button className="link" onClick={() => setShowDone((v) => !v)}>
              {showDone ? L.split.hide : L.split.show}
            </button>
          }
        >
          {showDone && (
            <ul className="plain-list">
              {byMonth(doneShown, (tx) => tx.date).flatMap(([p, txs]) => [
                <MonthHead key={p} p={p} />,
                ...txs.map((tx) => (
                  <li key={tx.id}>
                    <button className="row-btn" onClick={() => setPaying(tx)}>
                      <span>
                        <b>{tx.merchant}</b>
                        <small>{dm(tx.date)}</small>
                      </span>
                      <span className="pos">
                        {t(L.split.paidMark, {
                          amount: money(received(partOf(tx, who)!)),
                        })}
                      </span>
                    </button>
                  </li>
                )),
              ])}
            </ul>
          )}
        </Card>
      )}
      {(history.length > 0 || histAll) && (
        <Card
          title={L.split.history}
          action={
            ids.length > 1 && (
              <button className="chip" aria-pressed={histAll} onClick={() => setHistAll(!histAll)}>
                {L.split.historyAll}
              </button>
            )
          }
        >
          <ul className="plain-list" data-tour="history">
            {byMonth(history, (h) => h.r.date).flatMap(([p, hs]) => [
              <MonthHead key={p} p={p} amount={hs.reduce((a, h) => a + h.r.total, 0)} tone="pos" />,
              ...hs.map(({ r, person }) => <ReceiptRow key={`${person}:${r.ts}`} r={r} person={person} showName={histAll} txs={owedToMe} />),
            ])}
          </ul>
        </Card>
      )}
      {receiving && <ReceiveForm txs={open} who={who} onClose={() => setReceiving(false)} />}
      {paying && <ReimburseForm tx={paying} who={who} onClose={() => setPaying(null)} />}
      {sheets}
    </div>
  );
}

function ReimburseForm({ tx, who, onClose }: { tx: Transaction; who: Counterparty; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const part = partOf(tx, who);
  const owed = part?.amount ?? 0;
  const [date, setDate] = useState(todayISO());
  const [to, setTo] = useState(repayAccount(data, tx));
  const [value, setValue] = useState(part ? received(part) : 0);
  return (
    <Sheet title={tx.merchant} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          dispatch({ type: 'upsertTx', tx: withPaid(tx, who, value, Date.now(), date, value > (part ? received(part) : 0) ? to : undefined) });
          onClose();
        }}
      >
        <p className="muted">
          <Rich text={L.split.owed} vars={{ amount: money(owed) }} />
        </p>
        <label className="field field--big">
          <span>{L.split.paid}</span>
          <MoneyInput value={value} onChange={setValue} autoFocus={!isTouch} />
        </label>
        {value > owed && <p className="hint">{t(L.split.overHint, { amount: money(value - owed) })}</p>}
        {value > (part ? received(part) : 0) && <ReceiveWhere date={date} setDate={setDate} to={to} setTo={setTo} />}
        <div className="chips">
          <button type="button" className="chip" onClick={() => setValue(owed)}>
            {L.split.payFull}
          </button>
          <button type="button" className="chip" onClick={() => setValue(0)}>
            {L.split.notPaid}
          </button>
        </div>
        <div className="form__actions">
          <button className="btn btn--primary" type="submit">
            {L.split.save}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/** Một người trả một cục: trừ vào khoản cũ nhất trước, dư thì vẫn cộng vào ví. */
function ReceiveForm({ txs, who, onClose }: { txs: Transaction[]; who: Counterparty; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const [value, setValue] = useState(0);
  const [date, setDate] = useState(todayISO());
  const [to, setTo] = useState(txs.length ? repayAccount(data, [...txs].sort((a, b) => a.date.localeCompare(b.date))[0]) : '');
  const r = value > 0 ? payOldestFirst(txs, who, value, date) : undefined;
  const preview =
    r &&
    [
      r.full > 0 && t(L.split.receiveFull, { n: r.full }),
      r.partial &&
        t(L.split.receivePartial, {
          merchant: r.partial.tx.merchant,
          left: money(r.partial.left),
        }),
      r.extra > 0 && t(L.split.receiveExtra, { amount: money(r.extra) }),
    ]
      .filter(Boolean)
      .join(' · ');
  return (
    <Sheet title={t(L.split.receiveTitle, { name: personName(data.settings, who) })} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!r) return;
          const before = new Map(txs.map((x) => [x.id, partOf(x, who)?.log?.length ?? 0]));
          for (const tx of r.txs)
            dispatch({ type: 'upsertTx', tx: { ...tx, splits: tx.splits?.map((x) => (x.person === who && to ? { ...x, log: x.log?.map((e, i) => (i >= before.get(tx.id)! ? { ...e, to } : e)) } : x)) } });
          onClose();
        }}
      >
        <label className="field field--big">
          <span>
            {L.split.receiveAmount}
            <Info>{L.split.receiveHint}</Info>
          </span>
          <MoneyInput value={value} onChange={setValue} autoFocus={!isTouch} />
        </label>
        <ReceiveWhere date={date} setDate={setDate} to={to} setTo={setTo} />
        {preview && <p className="hint">{preview}</p>}
        <button className="btn btn--primary btn--block" type="submit" disabled={!r}>
          {L.split.receiveSave}
        </button>
      </form>
    </Sheet>
  );
}

const hm = (ts: number) => {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Một lần nhận tiền: chạm mở ngay bên dưới (trả cho những khoản nào); xoá thì các khoản quay về như trước, ví trừ lại. */
function ReceiptRow({ r, person, showName, txs }: { r: Receipt; person: Counterparty; showName: boolean; txs: Transaction[] }) {
  const { data, dispatch } = useStore();
  const entry = partOf(r.items[0].tx, person)?.log?.find((e) => e.ts === r.ts);
  const walletId = data.accounts.some((a) => a.id === entry?.to) ? entry!.to! : repayAccount(data, r.items[0].tx);
  const wallet = data.accounts.find((a) => a.id === walletId)?.name ?? '';
  function remove() {
    if (
      !confirm(
        t(L.split.historyUndoConfirm, {
          date: dm(r.date),
          amount: money(r.total),
        }),
      )
    )
      return;
    for (const tx of undoReceipt(txs, person, r.ts)) dispatch({ type: 'upsertTx', tx });
  }
  return (
    <li>
      <details className="receipt">
        <summary className="row-btn">
          <span>
            <b>
              {dm(r.date)}
              {showName && ` · ${personName(data.settings, person)}`}
            </b>
            <small>
              {t(L.split.historyMeta, {
                time: hm(r.ts),
                wallet,
                n: r.items.length,
              })}
            </small>
          </span>
          <b className={r.total > 0 ? 'pos' : 'neg'}>{(r.total > 0 ? '+' : '−') + money(Math.abs(r.total))}</b>
        </summary>
        <ul className="plain-list receipt__items">
          {r.items.map(({ tx, amount }) => (
            <li key={tx.id} className="row-btn">
              <span>
                <b>{tx.merchant}</b>
                <small>{dm(tx.date)}</small>
              </span>
              <b>{money(amount)}</b>
            </li>
          ))}
        </ul>
        <ReceiptFix person={person} ts={r.ts} date={r.date} accountId={walletId} />
        <button className="btn btn--danger-ghost btn--block" onClick={remove}>
          {L.split.historyUndo}
        </button>
      </details>
    </li>
  );
}
