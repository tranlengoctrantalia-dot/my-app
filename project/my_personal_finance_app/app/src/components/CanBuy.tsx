/**
 * "Mua được không?" (TASK-0021 Đợt 3b): nhập số tiền + danh mục + trả bằng + phần mình chịu (+ trả góp nếu thẻ).
 * Chỉ giả lập (`canBuy`), không lưu. Một kết luận duy nhất + bảng trước / sau. "Ghi khoản này" mở Ghi nhanh điền sẵn.
 */
import { useState } from 'react';
import { INSTALLMENT_TERMS, monthOf, salaryState, todayISO } from '../domain/calc';
import { canBuy, canInstall } from '../domain/canbuy';
import { dm, money, periodLabel } from '../domain/format';
import { useLookups, useStore } from '../store';
import { flowName } from './PayPlan';
import { AmountDisplay, Keypad } from './Keypad';
import { MoneyInput, Sheet } from './ui';
import { L } from '../labels';
import { t } from '../i18n';

const B = L.buy;

export interface BuyFill {
  amount: number;
  merchant: string;
  categoryId: string;
  accountId: string;
  myShare?: number;
  months?: number;
}

export function CanBuySheet({ onClose, onRecord }: { onClose: () => void; onRecord: (fill: BuyFill) => void }) {
  const { data } = useStore();
  const { category } = useLookups();
  const today = todayISO();
  const [amount, setAmount] = useState(0);
  const [pad, setPad] = useState(true);
  const [system, setSystem] = useState(false);
  // Danh mục hay dùng lên đầu (8 mục ăn tiêu).
  const [cats] = useState(() => {
    const uses = new Map<string, number>();
    for (const x of data.transactions) uses.set(x.categoryId, (uses.get(x.categoryId) ?? 0) + 1);
    return data.categories
      .filter((c) => c.kind === 'spend')
      .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0))
      .slice(0, 8);
  });
  const [categoryId, setCategoryId] = useState(cats[0]?.id ?? '');
  const accounts = data.accounts;
  const [accountId, setAccountId] = useState((accounts.find((a) => a.kind !== 'credit') ?? accounts[0])?.id ?? '');
  const [mineMode, setMineMode] = useState<'all' | 'half' | 'custom'>('all');
  const [mineCustom, setMineCustom] = useState(0);
  const [months, setMonths] = useState(0);
  const card = canInstall(data, accountId);
  const myShare = mineMode === 'all' ? amount : mineMode === 'half' ? Math.round(amount / 2) : Math.min(amount, mineCustom);
  const input = { amount, categoryId, accountId, myShare, months: card && months > 1 ? months : undefined };
  const r = amount > 0 && categoryId && accountId ? canBuy(data, today, input) : undefined;
  const sal = salaryState(data, today);
  const catName = category(categoryId)?.name ?? '';
  const cardName = accounts.find((a) => a.id === accountId)?.name ?? '';

  let line = '';
  if (r) {
    const s = r.after.shortage;
    if (r.reason === 'short' && s) line = t(B.shortLine, { amount: money(s.amount), date: dm(s.date), cause: flowName(s.cause, data.settings) });
    else if (r.reason === 'shortWorse' && s && r.before.shortage)
      line = t(B.shortWorseLine, { before: money(r.before.deficit), date: dm(r.before.shortage.date), after: money(r.after.deficit) });
    else if (r.reason === 'cap') line = t(B.capLine, { card: cardName, amount: money(-(r.after.capLeft ?? 0)) });
    else if (r.reason === 'cat') line = t(B.catLine, { cat: catName, amount: money(-(r.after.catLeft ?? 0)) });
    else if (r.reason === 'flex') line = t(B.flexLine, { amount: money(-(r.after.flexLeft ?? 0)) });
    else if (r.reason === 'saving') line = t(B.savingLine, { amount: money(r.after.savingShort?.amount ?? 0) });
    else line = t(B.okLine, { amount: money(r.after.spendable) });
  }
  const promisedHelps = r?.verdict === 'no' && r.after.shortageIfPromised === undefined;
  const salaryNote = r?.verdict === 'no' && (sal.status === 'unconfirmed' || sal.status === 'pendingUnknown');

  const cell = (n: number | undefined) => (n === undefined ? B.none : money(n));
  const rows: { label: string; a?: number; b?: number; neg?: boolean }[] = r
    ? [
        { label: B.rowSpend, a: r.before.spendable, b: r.after.spendable },
        ...(r.before.catLeft !== undefined ? [{ label: t(B.rowCat, { cat: catName }), a: r.before.catLeft, b: r.after.catLeft, neg: (r.after.catLeft ?? 0) < 0 }] : []),
        ...(r.before.capLeft !== undefined ? [{ label: t(B.rowCap, { card: cardName }), a: r.before.capLeft, b: r.after.capLeft, neg: (r.after.capLeft ?? 0) < 0 }] : []),
        ...(r.before.shortage || r.after.shortage
          ? [{ label: B.rowShort, a: r.before.deficit, b: r.after.deficit, neg: r.after.deficit > 0 }]
          : []),
        { label: B.rowEom, a: r.before.endOfMonth, b: r.after.endOfMonth, neg: r.after.endOfMonth < 0 },
      ]
    : [];

  return (
    <Sheet title={B.title} info={B.info} onClose={onClose}>
      <div className="form buy">
        <AmountDisplay value={amount} onChange={setAmount} system={system} onTap={() => setPad(true)} autoFocus />

        <div className="buy__group">
          <span className="buy__label">{B.category}</span>
          <div className="chips chips--scroll">
            {cats.map((c) => (
              <button type="button" key={c.id} className="chip" aria-pressed={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="buy__group">
          <span className="buy__label">{B.payWith}</span>
          <div className="chips chips--scroll">
            {accounts.map((a) => (
              <button type="button" key={a.id} className="chip" aria-pressed={accountId === a.id} onClick={() => setAccountId(a.id)}>
                {a.name}
              </button>
            ))}
          </div>
        </div>

        {card && (
          <div className="buy__group">
            <div className="chips chips--scroll">
              <button type="button" className="chip" aria-pressed={months <= 1} onClick={() => setMonths(0)}>
                {B.once}
              </button>
              {INSTALLMENT_TERMS.map((n) => (
                <button type="button" key={n} className="chip" aria-pressed={months === n} onClick={() => setMonths(n)}>
                  {t(B.months, { n })}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="buy__group">
          <span className="buy__label">{B.mine}</span>
          <div className="chips">
            <button type="button" className="chip" aria-pressed={mineMode === 'all'} onClick={() => setMineMode('all')}>
              {B.mineAll}
            </button>
            <button type="button" className="chip" aria-pressed={mineMode === 'half'} onClick={() => setMineMode('half')}>
              {B.mineHalf}
            </button>
            <button type="button" className="chip" aria-pressed={mineMode === 'custom'} onClick={() => setMineMode('custom')}>
              {B.mineCustom}
            </button>
          </div>
          {mineMode === 'custom' && <MoneyInput value={mineCustom} onChange={setMineCustom} placeholder="0" aria-label={B.mine} />}
        </div>

        {!r ? (
          <p className="muted buy__empty">{B.enter}</p>
        ) : (
          <section className={`buy-res buy-res--${r.verdict}`} aria-live="polite">
            <h3>{r.verdict === 'ok' ? B.ok : r.verdict === 'consider' ? B.consider : B.no}</h3>
            <p>{line}</p>
            {r.card && r.due && r.verdict !== 'no' && !r.monthly && <p className="muted">{t(B.cardLine, { date: dm(r.due) })}</p>}
            {promisedHelps && <p className="muted">{B.promised}</p>}
            {salaryNote && <p className="muted">{t(B.noSalary, { m: Number(monthOf(today).slice(5, 7)) })}</p>}
            <table className="buy-res__table">
              <thead>
                <tr>
                  <th />
                  <th>{B.before}</th>
                  <th>{B.after}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.label}>
                    <th>{x.label}</th>
                    <td className="num">{cell(x.a)}</td>
                    <td className={`num ${x.neg ? 'neg' : ''}`}>{cell(x.b)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {r.monthly && (
              <details className="buy-res__months">
                <summary>{B.monthly}</summary>
                <ul className="plain-list">
                  {r.monthly.map((m) => (
                    <li key={m.period}>
                      <span>{t(B.monthlyRow, { period: periodLabel(m.period), date: dm(m.due) })}</span>
                      <b className="num">{money(m.amount)}</b>
                      {m.room !== undefined && (
                        <small className={m.room < 0 ? 'neg' : 'muted'}>{t(m.room < 0 ? B.roomOver : B.roomLeft, { amount: money(Math.abs(m.room)) })}</small>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        )}

        {!(pad && !system) && (
        <button
          type="button"
          className="btn btn--primary btn--block"
          disabled={!r}
          onClick={() => onRecord({ amount, merchant: '', categoryId, accountId, myShare: myShare < amount ? myShare : undefined, months: input.months })}
        >
          {B.record}
        </button>
        )}
      </div>
      {pad && !system && (
        <Keypad
          action={
            <button type="button" className="btn btn--primary btn--block" disabled={!amount} onClick={() => setPad(false)}>
              {B.see}
            </button>
          }
          onChange={setAmount}
          onClose={() => setPad(false)}
          onSystem={() => {
            setSystem(true);
            setPad(false);
          }}
        />
      )}
    </Sheet>
  );
}
