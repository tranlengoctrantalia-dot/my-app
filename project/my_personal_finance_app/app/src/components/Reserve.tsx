/**
 * TASK-0019 — Còn tiêu được (tính theo tiền thật), Tiền thẻ cần chừa từng thẻ, Để dành tháng.
 * Số tính ở domain/reserve.ts; ở đây chỉ hiển thị + các nút ghi.
 */
import { useState } from 'react';
import { cardSettings, incomeIn, monthOf, periodOf, statement, todayISO } from '../domain/calc';
import { refundsOpen } from '../domain/refund';
import { RefundSheet } from './Refund';
import { dm, money, uid } from '../domain/format';
import { saveGoal, type CardPeriod, type CardReserve } from '../domain/reserve';
import type { Cashflow as Spendable } from '../domain/cashflow';
import { payOldestFirst, personName, splitsOf } from '../domain/split';
import type { Account, Counterparty, PeriodKey, Transaction } from '../domain/types';
import { useLookups, useStore } from '../store';
import { Card, Info, MoneyInput, Sheet } from './ui';
import { CatBadge, Icon } from './icons';
import { NewTip } from './WhatsNew';
import { L } from '../labels';
import { t } from '../i18n';

const R = L.reserve;
const cardName = (a: Account) => a.name.replace(/^thẻ\s+/i, '');
const month2 = (p: string) => String(Number(p.slice(5, 7)));

/* ---------- Bảng cách tính "Còn tiêu được" ---------- */

export function SpendSheet({ sp, onClose, onBudget, onCards, onPlan }: { sp: Spendable; onClose: () => void; onBudget: () => void; onCards: () => void; onPlan?: () => void }) {
  const row = (label: string, amount: number, minus = false, cls = '') => (
    <div className={cls}>
      <dt>{label}</dt>
      <dd>{(minus ? '− ' : '') + money(amount)}</dd>
    </div>
  );
  return (
    <Sheet title={R.sheetTitle} onClose={onClose} info={R.info}>
      <dl className="ledger ledger--sheet">
        {row(sp.fromSettings ? R.cashSettings : R.cash, sp.cash)}
        {sp.fixed > 0 && row(R.fixed, sp.fixed, true)}
        {sp.cards > 0 && row(R.cards, sp.cards, true)}
        {sp.saving > 0 && row(R.saving, sp.saving, true)}
        {sp.setAway > 0 && row(R.setAway, sp.setAway, true)}
        <div className="ledger__subtotal">
          <dt>{R.free}</dt>
          <dd className={sp.free < 0 ? 'neg' : ''}>{money(sp.free)}</dd>
        </div>
        {sp.budgetLeft !== undefined && row(R.budgetLeft, sp.budgetLeft)}
        <div className="ledger__subtotal">
          <dt>
            {R.result}
            {sp.budgetLeft !== undefined && <small className="muted"> · {sp.limitedBy === 'budget' ? R.byBudget : R.byCash}</small>}
          </dt>
          <dd className={sp.amount < 0 ? 'neg' : 'pos'}>{money(sp.amount)}</dd>
        </div>
        <div className="ledger__subtotal">
          <dt>
            {t(R.todayLine, { n: sp.daysLeft })}
            {sp.pending.length > 0 && <span className="tag tag--warn"> {R.estimate}</span>}
          </dt>
          <dd className="pos">{money(sp.perDay)}</dd>
        </div>
      </dl>
      <div className="form__actions">
        {(sp.cards > 0 || sp.pending.length > 0) && (
          <button className="btn" onClick={onCards}>
            {R.openCards}
          </button>
        )}
        <button className="btn" onClick={onBudget}>
          {R.openBudget}
        </button>
        {onPlan && (
          <button className="btn" onClick={onPlan}>
            {L.plan.tile}
          </button>
        )}
      </div>
    </Sheet>
  );
}

/* ---------- 2 dòng dưới ô lớn ở Tổng quan ---------- */

export function ReserveRows({ sp, hasCard, onCards }: { sp: Spendable; hasCard: boolean; onCards: () => void }) {
  const [goalOpen, setGoalOpen] = useState(false);
  const today = todayISO();
  const g = sp.goal;
  const aside = sp.reserves.reduce((a, x) => a + x.setAside, 0);
  const need = sp.reserves.reduce((a, x) => a + x.need, 0);
  return (
    <section className="card card--flush reserve-rows">
      <ul className="plain-list">
        {hasCard && (
          <li>
            <button className="row-btn row-btn--icon" onClick={onCards}>
              <span className="reserve-rows__icon">
                <Icon name="card" size={20} />
              </span>
              <span>
                <b>{R.cardsRow}</b>
                <small>
                  {sp.pending.length > 0 && <span className="tag tag--warn">{R.estimate}</span>}{' '}
                  {sp.cards <= 0
                      ? R.cardsNone
                      : aside > 0
                        ? `${R.aside} ${money(aside)} · ${t(R.cardsNeed, { amount: money(need) })}`
                        : t(R.cardsNeed, { amount: money(need) })}
                </small>
              </span>
              <b>{money(sp.cards)}</b>
            </button>
          </li>
        )}
        <li>
          <button className="row-btn row-btn--icon" onClick={() => setGoalOpen(true)}>
            <span className="reserve-rows__icon">
              <Icon name="flag" size={20} />
            </span>
            <span>
              <b>{t(R.goalRow, { m: month2(monthOf(today)) })}</b>
              <small className={g.reached ? 'pos' : ''}>
                {g.target <= 0 ? R.goalEmpty : g.reached ? R.goalReached : t(R.goalSub, { done: money(g.done), target: money(g.target) })}
              </small>
            </span>
            {g.target > 0 && <b className={g.reached ? 'pos' : ''}>{money(g.target)}</b>}
          </button>
        </li>
      </ul>
      <NewTip id="reserveRows" target=".reserve-rows" />
      {goalOpen && <SaveGoalSheet onClose={() => setGoalOpen(false)} />}
    </section>
  );
}

/* ---------- Bảng Để dành tháng ---------- */

export function SaveGoalSheet({ onClose }: { onClose: () => void }) {
  const { data, dispatch } = useStore();
  const { category } = useLookups();
  const today = todayISO();
  const period = monthOf(today);
  const g = saveGoal(data, period);
  const budget = data.budgets.find((b) => b.period === period);
  const [targets, setTargets] = useState<Record<string, number>>(() => Object.fromEntries(g.cats.map((c) => [c.id, g.lines.find((l) => l.categoryId === c.id)?.target ?? 0])));
  const wallets = data.accounts.filter((a) => a.kind !== 'credit');
  const [accountId, setAccountId] = useState((wallets.find((a) => a.kind === 'bank') ?? wallets[0] ?? data.accounts[0])?.id ?? '');

  const saveTargets = () => {
    const ids = new Set(g.cats.map((c) => c.id));
    const others = (budget?.lines ?? []).filter((l) => !ids.has(l.categoryId));
    const lines = [...others, ...g.cats.filter((c) => targets[c.id] > 0).map((c) => ({ categoryId: c.id, limit: targets[c.id] }))];
    dispatch({ type: 'upsertBudget', budget: { period, income: budget?.income ?? incomeIn(data, period), lines } });
  };
  const changed = g.cats.some((c) => (targets[c.id] ?? 0) !== (g.lines.find((l) => l.categoryId === c.id)?.target ?? 0));

  const markDone = (categoryId: string, amount: number) => {
    if (changed) saveTargets();
    dispatch({
      type: 'upsertTx',
      tx: { id: uid(), date: today, merchant: category(categoryId)?.name ?? R.goalTarget, amount, myShare: amount, categoryId, accountId, reimbursed: 0 },
    });
  };

  return (
    <Sheet title={t(R.goalTitle, { m: month2(period) })} onClose={onClose} info={R.goalInfo}>
      <div className="form">
        {g.cats.length === 0 && <p className="hint hint--center">{R.goalEmpty}</p>}
        {g.cats.map((c) => {
          const done = g.lines.find((l) => l.categoryId === c.id)?.done ?? 0;
          const target = targets[c.id] ?? 0;
          const left = Math.max(0, target - done);
          return (
            <div key={c.id} className="save-line">
              <div className="line-head">
                <CatBadge id={c.id} size={40} />
                <span>
                  <b>{c.name}</b>
                  <small className={target > 0 && left === 0 ? 'pos' : 'muted'}>
                    {target > 0 && left === 0 ? R.goalLineDone : `${t(R.goalDone, { amount: money(done) })}${target > 0 ? ` · ${t(R.goalLeft, { amount: money(left) })}` : ''}`}
                  </small>
                </span>
              </div>
              <label className="field">
                <span>{R.goalTarget}</span>
                <MoneyInput value={target} onChange={(n) => setTargets({ ...targets, [c.id]: n })} placeholder="0" />
              </label>
              {left > 0 && (
                <button type="button" className="btn btn--block" onClick={() => markDone(c.id, left)}>
                  {t(R.goalPay, { amount: money(left) })}
                </button>
              )}
            </div>
          );
        })}
        {wallets.length > 1 && (
          <label className="field">
            <span>{R.goalFrom}</span>
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {wallets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {changed && (
          <button
            className="btn btn--primary btn--block"
            onClick={() => {
              saveTargets();
              onClose();
            }}
          >
            {L.budget.save}
          </button>
        )}
      </div>
    </Sheet>
  );
}

/* ---------- Màn Thẻ: tiền thẻ cần chừa từng thẻ ---------- */

const statusLabel = { running: R.running, unconfirmed: R.unconfirmed, confirmed: R.confirmed } as const;

/** Trả thẻ: Toàn bộ / Một phần (mở form Chuyển điền sẵn) hoặc Ngoài app (kỳ đó coi như xong). */
export type PayFn = (amount: number, cardId: string, period: PeriodKey) => void;

const daysTo = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

export function CardReserveCard({ reserves, onPay }: { reserves: CardReserve[]; onPay: PayFn }) {
  const { data } = useStore();
  const today = todayISO();
  const [confirming, setConfirming] = useState<{ card: Account; p: CardPeriod } | null>(null);
  const [receiving, setReceiving] = useState<{ card: Account; who: Counterparty; owed: number; txs: Transaction[]; keep: boolean } | null>(null);
  const [paying, setPaying] = useState<CardReserve | null>(null);
  const [refunding, setRefunding] = useState<Transaction | null>(null);
  const refunds = refundsOpen(data);
  const shown = reserves.filter((r) => r.periods.length > 0 || r.card.spendCap);
  if (!shown.length) return null;
  return (
    <Card title={R.title} info={R.cardInfo}>
      <div className="reserve-cards">
        {shown.map((r) => {
          const txs = r.periods.flatMap((p) => statement(data, p.period, r.card.id).transactions);
          const owed = new Map<Counterparty, number>();
          for (const x of txs) for (const sp of splitsOf(x)) if (sp.amount > sp.paid) owed.set(sp.person, (owed.get(sp.person) ?? 0) + sp.amount - sp.paid);
          const advanced = Math.min(r.left, [...owed.values()].reduce((a, v) => a + v, 0));
          const overdue = r.periods.some((p) => p.overdue);
          const estimate = r.periods.some((p) => p.status === 'unconfirmed');
          // Trần quẹt tự đặt: so với số đã quẹt ở kỳ đang chạy.
          const cs = cardSettings(data, r.card.id);
          const run = statement(data, periodOf(today, cs.cutoffDay), r.card.id);
          const swiped = run.purchases + run.refunds;
          const cap = r.card.spendCap ?? 0;
          const cardRefunds = refunds.filter((x) => x.accountId === r.card.id);
          return (
            <section key={r.card.id} className="reserve-card">
              <header className="reserve-card__head">
                <b>{cardName(r.card)}</b>
                {r.due && (
                  <small className={overdue ? 'neg' : 'muted'}>
                    {overdue ? R.overdue : t(R.dueIn, { date: dm(r.due), n: daysTo(today, r.due) })}
                  </small>
                )}
              </header>
              {/* Số to = phần đã chốt phải trả (quá hạn + sao kê chờ trả); kỳ đang quẹt tách riêng bên dưới. */}
              <p className="reserve-card__left">
                <small>
                  {r.dueNow > 0 ? (overdue ? R.dueNowOverdue : t(R.dueNow, { date: dm(r.due!) })) : R.running}
                  {estimate && <span className="tag tag--warn">{R.estimate}</span>}
                </small>
                <b>{money(r.dueNow > 0 ? r.dueNow : r.left)}</b>
              </p>
              <ul className="plain-list period-rows">
                {r.periods.map((p) => (
                  <li key={p.period}>
                    <button className="row-btn" disabled={p.status === 'running'} onClick={() => setConfirming({ card: r.card, p })}>
                      <span>
                        {p.status === 'running' ? t(R.periodRun, { date: dm(p.due) }) : p.overdue ? <span className="neg">{t(R.periodOver, { date: dm(p.due) })}</span> : t(R.periodDue, { date: dm(p.due) })}
                        {p.status !== 'running' && <span className={`tag${p.status === 'unconfirmed' ? ' tag--warn' : ' tag--ok'}`}>{statusLabel[p.status]}</span>}
                      </span>
                      <b>{money(p.left)}</b>
                    </button>
                  </li>
                ))}
                {r.periods.length > 1 && (
                  <li className="period-rows__total">
                    <span>{R.totalDebt}</span>
                    <b>{money(r.left)}</b>
                  </li>
                )}
                {r.credit > 0 && (
                  <li className="period-rows__total">
                    <span className="pos">{R.credit}</span>
                    <b className="pos">{money(r.credit)}</b>
                  </li>
                )}
              </ul>
              {advanced > 0 && <p className="muted reserve-card__sub">{t(R.advanced, { mine: money(r.left - advanced), other: money(advanced) })}</p>}
              {cap > 0 && (
                <div className="reserve-card__cap">
                  <span className="tile__bar">
                    <span className={swiped > cap ? 'over' : ''} style={{ width: `${Math.min(100, Math.round((swiped / cap) * 100))}%` }} />
                  </span>
                  <small className={swiped > cap ? 'neg' : 'muted'}>
                    {swiped > cap ? t(R.capOver, { amount: money(swiped - cap), cap: money(cap) }) : t(R.capLeft, { swiped: money(swiped), cap: money(cap), left: money(cap - swiped) })}
                  </small>
                </div>
              )}
              {r.left > 0 && (
                <button className={`btn btn--block${shown.length === 1 ? ' btn--primary' : ''}`} data-card-pay onClick={() => setPaying(r)}>
                  {R.pay}
                </button>
              )}
              <details className="fold">
                <summary>{R.details}</summary>
                {r.instLater > 0 && (
                  <dl className="ledger ledger--sheet">
                    <div>
                      <dt>
                        {R.instLater}
                        <Info>{R.instLaterInfo}</Info>
                      </dt>
                      <dd>{money(r.instLater)}</dd>
                    </div>
                  </dl>
                )}
                {r.setAside > 0 && (
                  <dl className="ledger ledger--sheet">
                    <div>
                      <dt>{R.aside}</dt>
                      <dd>− {money(r.setAside)}</dd>
                    </div>
                    <div className="ledger__subtotal">
                      <dt>{R.need}</dt>
                      <dd>{money(r.need)}</dd>
                    </div>
                  </dl>
                )}
                {owed.size > 0 && (
                  <>
                    <h3 className="section-title">{R.owedTitle}</h3>
                    <ul className="plain-list">
                      {[...owed.entries()]
                        .sort((a, b) => b[1] - a[1])
                        .map(([who, amount]) => (
                          <li key={who} className="owed-row">
                            <span>
                              <b>{personName(data.settings, who)}</b>
                              <small>{money(amount)}</small>
                            </span>
                            <span className="owed-row__btns">
                              <button className="chip" onClick={() => setReceiving({ card: r.card, who, owed: amount, txs, keep: false })}>
                                {R.received}
                              </button>
                              <button className="chip chip--accent" data-keep onClick={() => setReceiving({ card: r.card, who, owed: amount, txs, keep: true })}>
                                {R.keepForCard}
                              </button>
                            </span>
                          </li>
                        ))}
                    </ul>
                  </>
                )}
                {cardRefunds.length > 0 && (
                  <>
                    <h3 className="section-title">{L.refund.listTitle}</h3>
                    <ul className="plain-list">
                      {cardRefunds.map((x) => (
                        <li key={x.id}>
                          <button className="row-btn" onClick={() => setRefunding(x)}>
                            <span>
                              <b>{x.merchant}</b>
                              <small>
                                <span className={`tag${x.refund!.status === 'failed' ? ' tag--danger' : ' tag--warn'}`}>{x.refund!.status === 'failed' ? L.refund.tagFailed : L.refund.tagPending}</span>{' '}
                                {dm(x.refund!.date)}
                              </small>
                            </span>
                            <b>{money(x.refund!.amount)}</b>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </details>
            </section>
          );
        })}
      </div>
      <NewTip id="keepForCard" target=".owed-row__btns [data-keep]" />
      <NewTip id="cardPay" target="[data-card-pay]" />
      {paying && (
        <PaySheet
          r={paying}
          onPay={(amount, period) => {
            setPaying(null);
            onPay(amount, paying.card.id, period);
          }}
          onClose={() => setPaying(null)}
        />
      )}
      {confirming && <ConfirmSheet card={confirming.card} p={confirming.p} onClose={() => setConfirming(null)} />}
      {receiving && <ReceiveSheet {...receiving} onClose={() => setReceiving(null)} />}
      {refunding && <RefundSheet tx={refunding} onClose={() => setRefunding(null)} />}
    </Card>
  );
}

/** Ghi nhận thanh toán thẻ: chọn kỳ (mặc định kỳ quá hạn / cũ nhất), rồi Trả đủ / Một phần / Ngoài app. */
const ALL = 'all';
function PaySheet({ r, onPay, onClose }: { r: CardReserve; onPay: (amount: number, period: PeriodKey) => void; onClose: () => void }) {
  const { dispatch } = useStore();
  const first = r.periods.find((x) => x.overdue) ?? r.periods.find((x) => x.status !== 'running') ?? r.periods[0];
  const [period, setPeriod] = useState<string>(first?.period ?? '');
  const [mode, setMode] = useState<'full' | 'part' | 'outside'>('full');
  const p = r.periods.find((x) => x.period === period);
  const full = period === ALL ? r.left : (p?.left ?? 0);
  const [amount, setAmount] = useState(full);
  const pick = (k: string) => {
    setPeriod(k);
    setAmount(k === ALL ? r.left : (r.periods.find((x) => x.period === k)?.left ?? 0));
    if (mode === 'outside' && (k === ALL || r.periods.find((x) => x.period === k)?.status === 'running')) setMode('full');
  };
  const canOutside = !!p && p.status !== 'running';
  return (
    <Sheet title={t(R.payTitle, { card: cardName(r.card) })} onClose={onClose} info={R.payInfo}>
      <div className="form">
        <div className="pay-periods" role="radiogroup" aria-label={R.payPeriod}>
          {r.periods.map((x) => (
            <button key={x.period} type="button" role="radio" aria-checked={period === x.period} onClick={() => pick(x.period)}>
              <span>
                {x.status === 'running' ? t(R.periodRun, { date: dm(x.due) }) : x.overdue ? t(R.periodOver, { date: dm(x.due) }) : t(R.periodDue, { date: dm(x.due) })}
                {x.status === 'unconfirmed' && <span className="tag tag--warn">{R.estimate}</span>}
              </span>
              <b>{money(x.left)}</b>
            </button>
          ))}
          {r.periods.length > 1 && (
            <button type="button" role="radio" aria-checked={period === ALL} onClick={() => pick(ALL)}>
              <span>{R.payAllPeriods}</span>
              <b>{money(r.left)}</b>
            </button>
          )}
        </div>
        <div className="segmented">
          <button type="button" aria-pressed={mode === 'full'} onClick={() => setMode('full')}>
            {R.payFull}
          </button>
          <button type="button" aria-pressed={mode === 'part'} onClick={() => setMode('part')}>
            {R.payPart}
          </button>
          {canOutside && (
            <button type="button" aria-pressed={mode === 'outside'} onClick={() => setMode('outside')}>
              {R.payOutside}
            </button>
          )}
        </div>
        {mode === 'part' ? (
          <label className="field field--big">
            <span>{R.payAmount}</span>
            <MoneyInput value={amount} onChange={setAmount} />
          </label>
        ) : (
          <p className="pay-total">
            <small>{mode === 'outside' ? R.payOutsideLine : R.payAllLine}</small>
            <b>{money(full)}</b>
          </p>
        )}
        <button
          className="btn btn--primary btn--block"
          disabled={mode === 'part' ? amount <= 0 : full <= 0}
          onClick={() => {
            if (mode === 'outside' && p) {
              if (!confirm(R.paidOutsideConfirm)) return;
              // Chỉ ghi số sao kê = số đã trả: không tạo giao dịch, ví không đổi.
              dispatch({ type: 'upsertAccount', account: { ...r.card, confirmed: { ...(r.card.confirmed ?? {}), [p.period]: p.paid } } });
              onClose();
            } else onPay(mode === 'part' ? amount : full, period === ALL ? r.periods[0].period : period);
          }}
        >
          {mode === 'outside' ? R.payOutsideSave : R.payNext}
        </button>
      </div>
    </Sheet>
  );
}

function ConfirmSheet({ card, p, onClose }: { card: Account; p: CardPeriod; onClose: () => void }) {
  const { dispatch } = useStore();
  const was = card.confirmed?.[p.period];
  const [value, setValue] = useState(was ?? p.appTotal);
  const save = (n: number | undefined) => {
    const rest = { ...(card.confirmed ?? {}) };
    delete rest[p.period];
    dispatch({ type: 'upsertAccount', account: { ...card, confirmed: n === undefined ? rest : { ...rest, [p.period]: n } } });
    onClose();
  };
  // Phần còn lại đã trả ở ngân hàng (app không ghi) / sao kê thật thấp hơn app tính: ghi số sao kê = số đã trả.
  // Tiền đã trả ở lại đúng kỳ này (không dồn sang kỳ sau). Bỏ được bằng "Bỏ xác nhận".
  const paidOutside = () => {
    if (!confirm(R.paidOutsideConfirm)) return;
    save(p.paid);
  };
  return (
    <Sheet title={t(R.confirmTitle, { card: cardName(card), date: dm(p.due) })} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          save(value);
        }}
      >
        <label className="field field--big">
          <span>
            {R.confirmLabel}
            <Info>{t(R.confirmApp, { amount: money(p.appTotal) })}</Info>
          </span>
          <MoneyInput value={value} onChange={setValue} />
        </label>
        {/* Chênh lệch số sao kê thật với app tính: trạng thái nhỏ, không banner. */}
        <p className="confirm-diff">
          <small className="muted">{t(R.confirmAppLine, { amount: money(p.appTotal) })}</small>
          {value === p.appTotal ? (
            <span className="tag tag--ok">{R.diffMatch}</span>
          ) : (
            <span className="tag tag--warn">{t(R.diff, { amount: (value > p.appTotal ? '+' : '−') + money(Math.abs(value - p.appTotal)) })}</span>
          )}
        </p>
        <button className="btn btn--primary btn--block" type="submit">
          {R.confirmSave}
        </button>
        {was !== undefined && (
          <button type="button" className="btn btn--danger-ghost btn--block" onClick={() => save(undefined)}>
            {R.confirmUndo}
          </button>
        )}
        {p.overdue && (
          <button type="button" className="btn btn--block" data-paid-outside onClick={paidOutside}>
            {R.paidOutside}
          </button>
        )}
        {p.overdue && <NewTip id="paidOutside" target="[data-paid-outside]" />}
      </form>
    </Sheet>
  );
}

function ReceiveSheet({ card, who, owed, txs, keep, onClose }: { card: Account; who: Counterparty; owed: number; txs: Transaction[]; keep: boolean; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const [value, setValue] = useState(owed);
  return (
    <Sheet title={t(R.receiveTitle, { name: personName(data.settings, who) })} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (value <= 0) return;
          const ts = Date.now();
          const r = payOldestFirst(txs, who, value, todayISO(), ts);
          for (const tx of r.txs) {
            const out = keep
              ? { ...tx, splits: tx.splits?.map((x) => (x.person === who ? { ...x, log: x.log?.map((l) => (l.ts === ts ? { ...l, forCard: card.id } : l)) } : x)) }
              : tx;
            dispatch({ type: 'upsertTx', tx: out });
          }
          onClose();
        }}
      >
        <label className="field field--big">
          <span>
            {R.receiveAmount}
            <Info>{keep ? t(R.receiveInfoKeep, { card: cardName(card) }) : R.receiveInfoReceived}</Info>
          </span>
          <MoneyInput value={value} onChange={setValue} />
        </label>
        <button className="btn btn--primary btn--block" type="submit" disabled={value <= 0}>
          {keep ? R.keepForCard : R.received}
        </button>
      </form>
    </Sheet>
  );
}
