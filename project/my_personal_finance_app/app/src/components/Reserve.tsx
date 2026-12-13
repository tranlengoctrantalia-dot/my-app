/**
 * TASK-0019 — Còn tiêu được (tính theo tiền thật), Tiền thẻ cần chừa từng thẻ, Để dành tháng.
 * Số tính ở domain/reserve.ts; ở đây chỉ hiển thị + các nút ghi.
 */
import { useState } from 'react';
import { incomeIn, monthOf, statement, todayISO } from '../domain/calc';
import { dm, money, uid } from '../domain/format';
import { saveGoal, type CardPeriod, type CardReserve } from '../domain/reserve';
import type { Cashflow as Spendable } from '../domain/cashflow';
import { payOldestFirst, personName, splitsOf } from '../domain/split';
import type { Account, Counterparty, Transaction } from '../domain/types';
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
          <dd className={sp.amount < 0 ? 'neg' : 'pos'}>{sp.pending.length ? R.pending : money(sp.amount)}</dd>
        </div>
        {!sp.pending.length && (
          <div className="ledger__subtotal">
            <dt>{t(R.todayLine, { n: sp.daysLeft })}</dt>
            <dd className="pos">{money(sp.perDay)}</dd>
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
                  {sp.pending.length
                    ? t(R.pendingHint, { cards: sp.pending.map(cardName).join(', ') }).replace(/ →$/, '')
                    : sp.cards <= 0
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

export function CardReserveCard({ reserves }: { reserves: CardReserve[] }) {
  const { data } = useStore();
  const [confirming, setConfirming] = useState<{ card: Account; p: CardPeriod } | null>(null);
  const [receiving, setReceiving] = useState<{ card: Account; who: Counterparty; owed: number; txs: Transaction[]; keep: boolean } | null>(null);
  const shown = reserves.filter((r) => r.periods.length > 0);
  if (!shown.length) return null;
  return (
    <Card title={R.title} info={R.cardInfo}>
      <div className="reserve-cards">
        {shown.map((r) => {
          const txs = r.periods.flatMap((p) => statement(data, p.period, r.card.id).transactions);
          const owed = new Map<Counterparty, number>();
          for (const x of txs) for (const sp of splitsOf(x)) if (sp.amount > sp.paid) owed.set(sp.person, (owed.get(sp.person) ?? 0) + sp.amount - sp.paid);
          return (
            <section key={r.card.id} className="reserve-card">
              <header className="reserve-card__head">
                <b>{cardName(r.card)}</b>
                {r.due && <small className="muted">{t(R.due, { date: dm(r.due) })}</small>}
              </header>
              <ul className="plain-list">
                {r.periods.map((p) => (
                  <li key={p.period}>
                    <button className="row-btn" disabled={p.status === 'running'} onClick={() => setConfirming({ card: r.card, p })}>
                      <span>
                        <b>{t(R.periodLine, { date: dm(p.due) })}</b>
                        <small>
                          {p.overdue && <span className="tag tag--danger">{R.overdue}</span>}{' '}
                          <span className={`tag${p.status === 'unconfirmed' ? ' tag--warn' : p.status === 'confirmed' ? ' tag--ok' : ''}`}>{statusLabel[p.status]}</span>
                          {p.status === 'unconfirmed' && <> {R.confirm} →</>}
                        </small>
                      </span>
                      <b>{money(p.left)}</b>
                    </button>
                  </li>
                ))}
              </ul>
              <dl className="ledger ledger--sheet">
                <div>
                  <dt>{R.left}</dt>
                  <dd>{money(r.left)}</dd>
                </div>
                {r.setAside > 0 && (
                  <div>
                    <dt>{R.aside}</dt>
                    <dd>− {money(r.setAside)}</dd>
                  </div>
                )}
                <div className="ledger__subtotal">
                  <dt>{R.need}</dt>
                  <dd>{money(r.need)}</dd>
                </div>
              </dl>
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
            </section>
          );
        })}
      </div>
      <NewTip id="keepForCard" target=".owed-row__btns [data-keep]" />
      {confirming && <ConfirmSheet card={confirming.card} p={confirming.p} onClose={() => setConfirming(null)} />}
      {receiving && <ReceiveSheet {...receiving} onClose={() => setReceiving(null)} />}
    </Card>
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
