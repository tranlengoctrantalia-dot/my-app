/** Câu hỏi đúng lúc: đã hết nợ kỳ thẻ chưa, đã đóng khoản cố định chưa, tiền vào có phải để trả khoản này. Chỉ đổi số sau khi người dùng bấm. */
import { useState } from 'react';
import { monthOf, monthRange, todayISO } from '../domain/calc';
import { dm, money, uid } from '../domain/format';
import { answerCover, answerStillOwed, skipFixed, type CoverAsk, type FixedAsk, type SettledAsk } from '../domain/monthly';
import type { Account } from '../domain/types';
import { useStore } from '../store';
import { L } from '../labels';
import { t } from '../i18n';
import { MoneyInput, Sheet } from './ui';

const A = L.asks;
const cardName = (a: Account) => a.name.replace(/^thẻ\s+/i, '');

export function SettledSheet({ ask, onClose }: { ask: SettledAsk; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const row = (label: string, n: number, minus = false) => (
    <div>
      <dt>{label}</dt>
      <dd className="num">{(minus ? '− ' : '') + money(n)}</dd>
    </div>
  );
  return (
    <Sheet title={t(A.settledTitle, { card: cardName(ask.card), date: dm(ask.due) })} info={A.settledInfo} onClose={onClose}>
      <div className="form" data-settled>
        <dl className="ledger ledger--sheet">
          {row(A.total, ask.total)}
          {row(A.paid, ask.paid, true)}
          <div className="ledger__subtotal">
            <dt>{A.left}</dt>
            <dd className="num">{money(ask.left)}</dd>
          </div>
        </dl>
        <p>
          <b>{A.settledAsk}</b>
        </p>
        <button
          type="button"
          className="btn btn--primary btn--block"
          onClick={() => {
            dispatch({ type: 'cardLeft', accountId: ask.card.id, period: ask.period, left: 0, date: todayISO(), ts: Date.now() });
            onClose();
          }}
        >
          {A.settledYes}
        </button>
        <button
          type="button"
          className="btn btn--block"
          onClick={() => {
            dispatch({ type: 'settings', patch: answerStillOwed(data.settings, ask) });
            onClose();
          }}
        >
          {A.settledNo}
        </button>
      </div>
    </Sheet>
  );
}

export function CoverSheet({ ask, onClose }: { ask: CoverAsk; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const answer = (incomeId?: string) => {
    dispatch({ type: 'settings', patch: answerCover(data.settings, ask.tx.id, incomeId) });
    onClose();
  };
  return (
    <Sheet title={A.coverTitle} info={A.coverInfo} onClose={onClose}>
      <div className="form" data-cover>
        <dl className="ledger ledger--sheet">
          <div>
            <dt>{t(A.coverIn, { date: dm(ask.income.date), name: ask.income.merchant })}</dt>
            <dd className="num pos">{'+ ' + money(ask.income.amount)}</dd>
          </div>
          <div>
            <dt>{t(A.coverIn, { date: dm(ask.tx.date), name: ask.tx.merchant })}</dt>
            <dd className="num">{'− ' + money(ask.tx.amount)}</dd>
          </div>
        </dl>
        <button type="button" className="btn btn--primary btn--block" onClick={() => answer(ask.income.id)}>
          {A.coverYes}
        </button>
        <button type="button" className="btn btn--block" onClick={() => answer()}>
          {A.coverNo}
        </button>
      </div>
    </Sheet>
  );
}

export function FixedSheet({ ask, onClose }: { ask: FixedAsk; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const today = todayISO();
  const month = monthOf(today);
  const c = ask.category;
  // Nguồn tiền: như lần đóng trước, chưa có thì ví đầu tiên đang theo dõi.
  const last = [...data.transactions].filter((x) => x.categoryId === c.id && !x.cancelled && !x.kind).sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.accountId;
  const wallets = data.accounts;
  const [from, setFrom] = useState(wallets.find((a) => a.id === last)?.id ?? (wallets.find((a) => a.kind !== 'credit' && a.balanceAdjust !== undefined) ?? wallets.find((a) => a.kind !== 'credit') ?? wallets[0])?.id ?? '');
  const [amount, setAmount] = useState(ask.amount);
  const [date, setDate] = useState(today);
  const skip = () => dispatch({ type: 'settings', patch: skipFixed(data.settings, month, c.id) });
  return (
    <Sheet title={t(A.fixedTitle, { name: c.name, m: Number(month.slice(5)) })} info={A.fixedInfo} onClose={onClose}>
      <form
        className="form"
        data-fixed-ask
        onSubmit={(e) => {
          e.preventDefault();
          dispatch({ type: 'upsertTx', tx: { id: uid(), date, merchant: c.name, amount, myShare: amount, categoryId: c.id, accountId: from, reimbursed: 0 } });
          if (amount < ask.amount) skip();
          onClose();
        }}
      >
        <label className="field field--big">
          <span>{A.fixedAmount}</span>
          <MoneyInput value={amount} onChange={setAmount} />
        </label>
        <label className="field">
          <span>{A.fixedFrom}</span>
          <select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>
            {wallets.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>{A.fixedDate}</span>
          <input type="date" className="input" min={monthRange(month).start} max={today} value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <button type="submit" className="btn btn--primary btn--block" disabled={amount <= 0 || !from}>
          {A.fixedYes}
        </button>
        <button
          type="button"
          className="btn btn--block"
          onClick={() => {
            skip();
            onClose();
          }}
        >
          {A.fixedNo}
        </button>
      </form>
    </Sheet>
  );
}
