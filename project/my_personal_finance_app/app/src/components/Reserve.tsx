/**
 * TASK-0019 — Còn tiêu được (tính theo tiền thật), Tiền thẻ cần chừa từng thẻ, Để dành tháng.
 * Số tính ở domain/reserve.ts; ở đây chỉ hiển thị + các nút ghi.
 */
import { PeriodCheckSheet, diffText } from './PeriodCheck';
import { useState } from 'react';
import { assumedPaid, cardSettings, incomeIn, monthOf, periodInfo, periodOf, statement, todayISO } from '../domain/calc';
import { refundChecks, refundsOpen, refundState } from '../domain/refund';
import { RefundSheet } from './Refund';
import { dm, money, uid } from '../domain/format';
import { confirmHistory, creditAvailable, historyPayments, markPaidOutside, outsideUnknown, saveGoal, undoHistory, undoPaidOutside, type CardPeriod, type CardReserve } from '../domain/reserve';
import type { Cashflow as Spendable } from '../domain/cashflow';
import { payOldestFirst, personName, splitsOf } from '../domain/split';
import type { Account, Counterparty, PeriodKey, Transaction } from '../domain/types';
import { useLookups, useStore } from '../store';
import { Card, Info, MoneyInput, Sheet } from './ui';
import { CatBadge, Icon } from './icons';
import { NewTip } from './WhatsNew';
import { LeftRow } from './CardLeft';
import { outsideGuesses } from '../domain/marks';
import { L } from '../labels';
import { t } from '../i18n';

const R = L.reserve;
const cardName = (a: Account) => a.name.replace(/^thẻ\s+/i, '');
const month2 = (p: string) => String(Number(p.slice(5, 7)));

/* ---------- Bảng cách tính "Còn tiêu được" ---------- */

export function SpendSheet({ sp, onClose, onBudget, onCards, onPlan }: { sp: Spendable; onClose: () => void; onBudget: () => void; onCards: () => void; onPlan?: () => void }) {
  const { accounts } = useStore().data;
  const row = (label: string, amount: number, minus = false, cls = '') => (
    <div className={cls}>
      <dt>{label}</dt>
      <dd>{(minus ? '− ' : '') + money(amount)}</dd>
    </div>
  );
  // Từng khoản đã trừ: chạm dòng tổng để mở ra.
  const group = (label: string, amount: number, items: { label: string; amount: number }[]) =>
    items.length > 1 ? (
      <details className="ledger__group">
        <summary>
          <dt>{label}</dt>
          <dd>− {money(amount)}</dd>
        </summary>
        {items.map((x, i) => (
          <div key={i} className="ledger__item">
            <dt>{x.label}</dt>
            <dd>− {money(x.amount)}</dd>
          </div>
        ))}
      </details>
    ) : (
      row(items.length === 1 ? `${label} · ${items[0].label}` : label, amount, true)
    );
  const of = (kind: string) => sp.flows.filter((f) => f.kind === kind && f.out).map((f) => ({ label: f.label, amount: f.amount }));
  const cardItems = sp.reserves.filter((x) => x.left > 0).map((x) => ({ label: cardName(x.card), amount: x.left }));
  const budgetPerDay = sp.budgetLeft !== undefined && sp.daysLeft > 0 ? Math.max(0, Math.floor(sp.budgetLeft / sp.daysLeft / 1000) * 1000) : undefined;
  return (
    <Sheet title={R.sheetTitle} onClose={onClose} info={R.info}>
      <dl className="ledger ledger--sheet">
        {row(sp.fromSettings ? R.cashSettings : R.cash, sp.cash)}
        {sp.fixed > 0 && group(R.fixed, sp.fixed, of('fixed'))}
        {sp.cards > 0 && group(R.cards, sp.cards, cardItems)}
        {sp.saving > 0 && group(R.saving, sp.saving, of('saving'))}
        {sp.setAway > 0 && row(sp.held.low < sp.held.est ? `${R.setAway} · ${R.setAwayEst}` : R.setAway, sp.setAway, true)}
        {sp.held.over.map((o) => (
          <div key={o.accountId ?? ''} className="neg" data-goal-over>
            <dt>{t(R.setAwayOver, { name: accounts.find((a) => a.id === o.accountId)?.name ?? R.allWallets })}</dt>
            <dd>{money(o.missing)}</dd>
          </div>
        ))}
        <div className="ledger__subtotal">
          <dt>
            {R.free}
            <Info>{R.freeInfo}</Info>
          </dt>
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
        {budgetPerDay !== undefined && (
          <div className="muted">
            <dt>
              {R.budgetPerDay}
              <Info>{R.budgetPerDayInfo}</Info>
            </dt>
            <dd>{money(budgetPerDay)}</dd>
          </div>
        )}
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
const monthEndOf = (d: string) => `${d.slice(0, 7)}-${String(new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0).getDate()).padStart(2, '0')}`;

export function CardReserveCard({ reserves, onPay }: { reserves: CardReserve[]; onPay: PayFn }) {
  const { data, dispatch } = useStore();
  const today = todayISO();
  const [confirming, setConfirming] = useState<{ card: Account; p: CardPeriod } | null>(null);
  const [checking, setChecking] = useState<{ card: Account; period: string } | null>(null);
  const [receiving, setReceiving] = useState<{ card: Account; who: Counterparty; owed: number; txs: Transaction[]; keep: boolean } | null>(null);
  const [paying, setPaying] = useState<CardReserve | null>(null);
  const [refunding, setRefunding] = useState<Transaction | null>(null);
  // Đang chờ + khoản đã về mà cần kiểm tra lại (Đợt 3d.6, 3d.6.1).
  const checks = refundChecks(data, today);
  const refunds = [...refundsOpen(data), ...checks.filter((c) => c.arrived).map((c) => c.tx)];
  const toCheck = new Set(checks.map((c) => c.tx.id));
  const shown = reserves.filter((r) => r.periods.length > 0 || r.card.spendCap || r.card.creditLimit || r.credit > 0 || Object.keys(r.card.paidOutside ?? {}).length > 0 || !!r.card.leftAt || !!r.card.history || assumedPaid(data, r.card.id, true).periods.length > 0);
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
              {/* Quá hạn tách riêng (đỏ). Số to = kỳ đã chốt chưa quá hạn: hạn trong tháng → "Cần trả trong tháng". Kỳ đang quẹt ở dòng dưới. */}
              {(() => {
                const next = r.periods.find((x) => x.status !== 'running' && !x.overdue);
                const nextLeft = r.closedLeft - r.overdueLeft;
                const onlyOverdue = nextLeft <= 0 && r.overdueLeft > 0;
                const label = onlyOverdue ? R.dueNowOverdue : nextLeft > 0 ? (next!.due <= monthEndOf(today) ? R.dueMonth : t(R.dueNow, { date: dm(next!.due) })) : R.running;
                return (
                  <>
                    {r.overdueLeft > 0 && !onlyOverdue && (
                      <p className="reserve-card__overdue">
                        <span>{R.dueNowOverdue}</span>
                        <b>{money(r.overdueLeft)}</b>
                      </p>
                    )}
                    <p className="reserve-card__left">
                      <small>
                        {label}
                        {estimate && <span className="tag tag--warn">{R.estimate}</span>}
                      </small>
                      <b className={onlyOverdue ? 'neg' : ''}>{money(onlyOverdue ? r.overdueLeft : nextLeft > 0 ? nextLeft : r.left)}</b>
                    </p>
                  </>
                );
              })()}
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
                    {p.status === 'confirmed' && p.total !== p.appTotal && (
                      <small className="period-diff">
                        {diffText(p.appTotal - p.total)}
                        <Info>{R.stmtDiffInfo}</Info>
                        <button className="link period-diff__btn" data-period-check onClick={() => setChecking({ card: r.card, period: p.period })}>
                          {L.check.button}
                        </button>
                      </small>
                    )}
                    {p.status !== 'running' && <LeftRow card={r.card} period={p.period} />}
                  </li>
                ))}
                {/* Kỳ ngân hàng báo đã hết nợ: vẫn xem lại, bỏ được. */}
                {[...new Set([...Object.keys(r.card.leftAt ?? {}), ...outsideGuesses(data).filter((g) => g.cardId === r.card.id).map((g) => g.period)])]
                  .filter((p) => !r.periods.some((x) => x.period === p))
                  .sort()
                  .slice(-3)
                  .map((p) => (
                    <li key={`left-${p}`}>
                      <LeftRow card={r.card} period={p} />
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
              {r.card.creditLimit ? (
                <p className={`reserve-card__limit ${(creditAvailable(r) ?? 0) < 0 ? 'neg' : 'muted'}`}>
                  {(creditAvailable(r) ?? 0) < 0
                    ? t(R.limitOver, { amount: money(-(creditAvailable(r) ?? 0)), limit: money(r.card.creditLimit) })
                    : t(R.limitLeft, { limit: money(r.card.creditLimit), left: money(creditAvailable(r) ?? 0) })}
                  <Info>{R.limitInfo}</Info>
                </p>
              ) : null}
              {r.left > 0 && (
                <button className={`btn btn--block${shown.length === 1 ? ' btn--primary' : ''}`} data-card-pay onClick={() => setPaying(r)}>
                  {R.pay}
                </button>
              )}
              <details className="fold">
                <summary>{R.details}</summary>
                <OldDueRow card={r.card} />
                {r.card.history && (
                  <>
                    <h3 className="section-title">
                      {R.historyTitle}
                      <Info>{R.historyInfo}</Info>
                    </h3>
                    <ul className="plain-list">
                      <li className="owed-row">
                        <span>
                          <b>{t(R.historyLine, { date: dm(periodInfo(r.card.history.through, cardSettings(data, r.card.id)).due) })}</b>
                          <small>{r.card.history.pays.length ? money(data.transactions.filter((x) => r.card.history!.pays.includes(x.id)).reduce((a, x) => a + x.amount, 0)) : R.historyNoPays}</small>
                        </span>
                        <button className="chip" onClick={() => dispatch({ type: 'upsertAccount', account: undoHistory(r.card) })}>
                          {R.undo}
                        </button>
                      </li>
                    </ul>
                  </>
                )}
                {Object.entries(r.card.paidOutside ?? {}).length > 0 && (
                  <>
                    <h3 className="section-title">{R.outsideTitle}</h3>
                    <ul className="plain-list">
                      {Object.entries(r.card.paidOutside!)
                        .sort((a, b) => a[0].localeCompare(b[0]))
                        .map(([per, amount]) => (
                          <li key={per} className="owed-row">
                            <span>
                              <b>{t(R.periodLine, { date: dm(periodInfo(per, cardSettings(data, r.card.id)).due) })}</b>
                              <small>
                                {money(amount)}
                                {outsideUnknown(r.card, per) > 0 && ` · ${R.outsideNoLog}`}
                              </small>
                            </span>
                            <button className="chip" onClick={() => dispatch({ type: 'upsertAccount', account: undoPaidOutside(r.card, per) })}>
                              {R.undo}
                            </button>
                          </li>
                        ))}
                    </ul>
                  </>
                )}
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
                                <span className={`tag${toCheck.has(x.id) || x.refund?.status === 'failed' ? ' tag--danger' : ' tag--warn'}`}>
                                  {toCheck.has(x.id) ? L.refund.tagCheck : x.refund!.status === 'failed' ? L.refund.tagFailed : refundState(data, x) === 'partial' ? L.refund.tagPartial : x.refund!.approved ? L.refund.tagApproved : L.refund.tagPending}
                                </span>{' '}
                                {dm(x.refund?.date ?? x.date)}
                              </small>
                            </span>
                            <b>{money(x.refund?.amount ?? -x.amount)}</b>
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
      {checking && <PeriodCheckSheet card={checking.card} period={checking.period} onClose={() => setChecking(null)} />}
      {checking === null && <NewTip id="periodCheck" target="[data-period-check]" />}
      {confirming && <ConfirmSheet card={confirming.card} p={confirming.p} onClose={() => setConfirming(null)} />}
      {receiving && <ReceiveSheet {...receiving} onClose={() => setReceiving(null)} />}
      {refunding && <RefundSheet tx={refunding} onClose={() => setRefunding(null)} />}
    </Card>
  );
}

/** Kỳ góp có trước khi ghi thẻ trong app: coi như đã trả, còn nợ thật thì bấm lại. Không đổi ví, giao dịch, lịch góp. */
function OldDueRow({ card }: { card: Account }) {
  const { data, dispatch } = useStore();
  const old = assumedPaid(data, card.id, true);
  if (!old.periods.length) return null;
  const { oldDue, ...rest } = card;
  return (
    <>
      <h3 className="section-title">
        {R.oldTitle}
        <Info>{R.oldInfo}</Info>
      </h3>
      <ul className="plain-list">
        <li className="owed-row">
          <span>
            <b>{t(oldDue ? R.oldOwed : R.oldPaid, { date: dm(periodInfo(old.periods.at(-1)!, cardSettings(data, card.id)).due) })}</b>
            <small>{money(old.total)}</small>
          </span>
          <button className="chip" data-old-due onClick={() => dispatch({ type: 'upsertAccount', account: oldDue ? rest : { ...rest, oldDue: true } })}>
            {oldDue ? R.undo : R.oldBtn}
          </button>
        </li>
      </ul>
      {!oldDue && <NewTip id="oldDue" target="[data-old-due]" />}
    </>
  );
}

/** Ghi nhận thanh toán thẻ: chọn kỳ (mặc định kỳ quá hạn / cũ nhất), rồi Trả đủ / Một phần / Ngoài app. */
const ALL = 'all';
const CLOSED = 'closed';
export function PaySheet({ r, onPay, onClose }: { r: CardReserve; onPay: (amount: number, period: PeriodKey) => void; onClose: () => void }) {
  const { dispatch } = useStore();
  const first = r.periods.find((x) => x.overdue) ?? r.periods.find((x) => x.status !== 'running') ?? r.periods[0];
  const [period, setPeriod] = useState<string>(first?.period ?? '');
  const [mode, setMode] = useState<'full' | 'part' | 'outside'>('full');
  const p = r.periods.find((x) => x.period === period);
  const sumOf = (k: string) => (k === ALL ? r.left : k === CLOSED ? r.closedLeft : (r.periods.find((x) => x.period === k)?.left ?? 0));
  const full = sumOf(period);
  const [amount, setAmount] = useState(full);
  const pick = (k: string) => {
    setPeriod(k);
    setAmount(sumOf(k));
    if (mode === 'outside' && (k === ALL || k === CLOSED || r.periods.find((x) => x.period === k)?.status === 'running')) setMode('full');
  };
  const closedCount = r.periods.filter((x) => x.status !== 'running').length;
  const hasRunning = r.periods.some((x) => x.status === 'running');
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
          {/* Trả hết các kỳ đã chốt ≠ trả toàn bộ dư nợ (gồm cả kỳ đang quẹt chưa chốt). */}
          {closedCount > 1 && (
            <button type="button" role="radio" aria-checked={period === CLOSED} onClick={() => pick(CLOSED)}>
              <span>{R.payClosed}</span>
              <b>{money(r.closedLeft)}</b>
            </button>
          )}
          {hasRunning && r.periods.length > 1 && (
            <button type="button" role="radio" aria-checked={period === ALL} onClick={() => pick(ALL)}>
              <span>{R.payAllDebt}</span>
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
              dispatch({ type: 'upsertAccount', account: markPaidOutside(r.card, p.period, p.left, todayISO(), Date.now()) });
              onClose();
            } else onPay(mode === 'part' ? amount : full, period === ALL || period === CLOSED ? r.periods[0].period : period);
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
  const [history, setHistory] = useState(false);
  const [check, setCheck] = useState(false);
  const save = (n: number | undefined) => {
    const rest = { ...(card.confirmed ?? {}) };
    delete rest[p.period];
    dispatch({ type: 'upsertAccount', account: { ...card, confirmed: n === undefined ? rest : { ...rest, [p.period]: n } } });
    onClose();
  };
  // Phần còn lại đã trả ở ngân hàng (app không ghi): ghi riêng "trả ngoài app", số sao kê giữ nguyên. Hoàn tác ở Chi tiết.
  const paidOutside = () => {
    if (!confirm(R.paidOutsideConfirm)) return;
    dispatch({ type: 'upsertAccount', account: markPaidOutside(card, p.period, p.left, todayISO(), Date.now()) });
    onClose();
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
            <span className="tag tag--warn">{diffText(p.appTotal - value)}</span>
          )}
        </p>
        {value !== p.appTotal && (
          <button type="button" className="btn btn--block" onClick={() => setCheck(true)}>
            {L.check.button}
          </button>
        )}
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
        {p.overdue && (
          <button type="button" className="btn btn--block" data-history onClick={() => setHistory(true)}>
            {R.historyBtn}
          </button>
        )}
        {p.overdue && <NewTip id="paidOutside" target="[data-paid-outside]" />}
        {p.overdue && <NewTip id="cardHistory" target="[data-history]" />}
      </form>
      {check && <PeriodCheckSheet card={card} period={p.period} onClose={() => setCheck(false)} />}
      {history && (
        <HistorySheet
          card={card}
          through={p.period}
          onClose={(done) => {
            setHistory(false);
            if (done) onClose();
          }}
        />
      )}
    </Sheet>
  );
}

/** Ngân hàng báo đã tất toán: chọn các lần trả thuộc các kỳ cũ rồi xác nhận. Không tạo giao dịch, ví không đổi. */
function HistorySheet({ card, through, onClose }: { card: Account; through: PeriodKey; onClose: (done: boolean) => void }) {
  const { data, dispatch } = useStore();
  const cs = cardSettings(data, card.id);
  const pays = historyPayments(data, card, through);
  const [picked, setPicked] = useState<string[]>(pays.map((x) => x.id));
  const toggle = (id: string) => setPicked((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
  return (
    <Sheet title={R.historyTitle} info={R.historyInfo} onClose={() => onClose(false)}>
      <div className="form">
        <p className="pay-total">
          <small>{R.historyThrough}</small>
          <b>{t(R.periodLine, { date: dm(periodInfo(through, cs).due) })}</b>
        </p>
        <div className="field">
          <span>{R.historyPays}</span>
          {pays.length ? (
            <ul className="plain-list check-list">
              {pays.map((x) => (
                <li key={x.id}>
                  <label className="check-row">
                    <input type="checkbox" checked={picked.includes(x.id)} onChange={() => toggle(x.id)} />
                    <span>{dm(x.date)}</span>
                    <b className="num">{money(x.amount)}</b>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <small className="muted">{R.historyNoPays}</small>
          )}
        </div>
        <button
          className="btn btn--primary btn--block"
          onClick={() => {
            dispatch({ type: 'upsertAccount', account: confirmHistory(card, through, picked, todayISO()) });
            onClose(true);
          }}
        >
          {R.historySave}
        </button>
      </div>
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
