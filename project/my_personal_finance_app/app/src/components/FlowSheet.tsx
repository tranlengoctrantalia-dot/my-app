/** Dòng tiền dạng sổ: một câu Thiếu / Đủ, rồi mỗi khoản một dòng kèm số còn lại. Chạm dòng để xử lý. */
import { Fragment, useState } from 'react';
import { monthOf, todayISO } from '../domain/calc';
import { cashflow } from '../domain/cashflow';
import { flowTable, type FlowLine } from '../domain/flowTable';
import { atLeastNext, balanceLevers } from '../domain/forecast';
import { dm, money, plainMoney } from '../domain/format';
import { settledAsks, skipFixed, type FixedAsk, type SettledAsk } from '../domain/monthly';
import type { Budget, Category, PeriodKey } from '../domain/types';
import type { CardReserve } from '../domain/reserve';
import { useStore } from '../store';
import { L } from '../labels';
import { t } from '../i18n';
import { FixedSheet, SettledSheet } from './Asks';
import { CardLeftSheet } from './CardLeft';
import { Simulate } from './Forecast';
import { CategoryForm } from './Manage';
import { forecastName, OwedPromises } from './PayPlan';
import { PaySheet } from './Reserve';
import { MoneyInput, Sheet } from './ui';
import { NewTip } from './WhatsNew';

const F = L.flow;

type Pop =
  | { kind: 'settled'; ask: SettledAsk }
  | { kind: 'pay'; reserve: CardReserve }
  | { kind: 'left'; reserve: CardReserve; period: PeriodKey }
  | { kind: 'fixed'; ask: FixedAsk }
  | { kind: 'day'; category: Category }
  | { kind: 'limit'; budget: Budget; category: Category }
  | { kind: 'sim' };

export function FlowSheet({ onPay, onClose }: { onPay: (amount: number, cardId: string, period: PeriodKey) => void; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const today = todayISO();
  const month = monthOf(today);
  const [more, setMore] = useState(0);
  const [picked, setPicked] = useState<string | null | undefined>();
  const [pop, setPop] = useState<Pop | null>(null);
  const f = flowTable(data, today, more);
  const { reserves, setAway } = cashflow(data, today);
  // Dòng gây thiếu mở sẵn nút; chạm dòng khác thì chuyển sang dòng đó.
  const open = picked === undefined ? f.short?.key : picked;
  const signed = (n: number) => (n > 0 ? '+' : '−') + plainMoney(Math.abs(n));
  const bal = (n: number) => (n < 0 ? '−' : '') + plainMoney(Math.abs(n));

  const actions = (r: FlowLine): { label: string; run: () => void }[] => {
    const x = r.flow;
    const reserve = x.kind === 'card' ? reserves.find((v) => v.card.id === x.cardId) : undefined;
    const p = reserve?.periods.find((v) => v.period === x.period);
    if (reserve && p) {
      if (p.status === 'running') return [];
      const ask = settledAsks({ ...data, settings: { ...data.settings, stillOwed: [] } }, [reserve]).find((a) => a.period === p.period);
      return [
        { label: F.paid, run: () => setPop(ask ? { kind: 'settled', ask } : { kind: 'pay', reserve: { ...reserve, periods: [p, ...reserve.periods.filter((v) => v !== p)] } }) },
        { label: F.fix, run: () => setPop({ kind: 'left', reserve, period: p.period }) },
      ];
    }
    const category = x.kind === 'fixed' ? data.categories.find((c) => c.id === x.categoryId) : undefined;
    if (!category) return [];
    const budget = data.budgets.find((b) => b.period === x.month);
    return [
      ...(x.month === month ? [{ label: F.paid, run: () => setPop({ kind: 'fixed', ask: { category, amount: x.amount } }) }] : []),
      { label: F.day, run: () => setPop({ kind: 'day', category }) },
      ...(budget ? [{ label: F.fix, run: () => setPop({ kind: 'limit', budget, category }) }] : []),
    ];
  };

  const skipped = (data.settings.fixedSkip?.[month] ?? []).map((id) => data.categories.find((c) => c.id === id)).filter((c): c is Category => !!c);
  return (
    <Sheet title={F.title} info={F.info} onClose={onClose}>
      <p className="flow-top">
        <b className={f.short ? 'neg' : 'pos'}>{f.short ? t(F.short, { amount: money(f.short.amount) }) : t(F.ok, { date: dm(f.end) })}</b>
        {f.short && (
          <span className="muted">
            {dm(f.short.date)} · {f.short.count > 1 ? t(F.many, { n: f.short.count }) : forecastName(f.short.flow, data.settings)}
          </span>
        )}
      </p>
      <div className="flow" role="table" aria-label={F.title}>
        <div className="flow__row flow__head" role="row">
          <span role="columnheader">{F.colDate}</span>
          <span role="columnheader">{F.colName}</span>
          <span role="columnheader">{F.colAmount}</span>
          <span role="columnheader">{F.colLeft}</span>
        </div>
        <div className="flow__row" role="row">
          <span className="muted">{dm(today)}</span>
          <span>{F.now}</span>
          <span />
          <span className={f.start < 0 ? 'neg' : ''}>{bal(f.start + setAway)}</span>
        </div>
        {setAway > 0 && (
          <div className="flow__row" role="row">
            <span />
            <span>{F.away}</span>
            <span>{signed(-setAway)}</span>
            <span className={f.start < 0 ? 'neg' : ''}>{bal(f.start)}</span>
          </div>
        )}
        {f.rows.map((r) => {
          const acts = actions(r);
          const on = open === r.key;
          const bad = f.short?.key === r.key;
          return (
            <Fragment key={r.key}>
              <button
                type="button"
                className={`flow__row ${bad ? 'flow__row--bad' : ''} ${on && acts.length ? 'is-open' : ''}`}
                role="row"
                aria-expanded={acts.length ? on : undefined}
                disabled={!acts.length}
                onClick={() => setPicked(on ? null : r.key)}
              >
                <span className="muted">{dm(r.date)}</span>
                <span>
                  {forecastName(r.flow, data.settings)}
                  {r.estimate && <small className="muted">{F.estimate}</small>}
                </span>
                <span className={r.amount > 0 ? 'pos' : ''}>{signed(r.amount)}</span>
                <span className={r.left < 0 ? 'neg' : ''}>{bal(r.left)}</span>
              </button>
              {on && acts.length > 0 && (
                <div className={`flow__acts ${bad ? 'flow__acts--bad' : ''}`} data-flow-acts>
                  {acts.map((a) => (
                    <button key={a.label} type="button" className="chip" onClick={a.run}>
                      {a.label}
                    </button>
                  ))}
                </div>
              )}
            </Fragment>
          );
        })}
        {f.saving > 0 && (
          <div className="flow__row flow__sum" role="row">
            <span />
            <span>{F.saving}</span>
            <span>{signed(-f.saving)}</span>
            <span className={f.after + f.flex < 0 ? 'neg' : ''}>{bal(f.after + f.flex)}</span>
          </div>
        )}
        {f.flex > 0 && (
          <div className={`flow__row ${f.saving > 0 ? '' : 'flow__sum'}`} role="row">
            <span />
            <span>{F.flex}</span>
            <span>{signed(-f.flex)}</span>
            <span className={f.after < 0 ? 'neg' : ''}>{bal(f.after)}</span>
          </div>
        )}
      </div>
      {skipped.length > 0 && (
        <ul className="plain-list flow-skip">
          {skipped.map((c) => (
            <li key={c.id} className="owed-row">
              <span>{t(F.skipped, { name: c.name })}</span>
              <button className="chip" onClick={() => dispatch({ type: 'settings', patch: skipFixed(data.settings, month, c.id, false) })}>
                {L.reserve.undo}
              </button>
            </li>
          ))}
        </ul>
      )}
      <OwedPromises />
      <div className="flow-more">
        {more < 6 && (
          <button className="btn" onClick={() => setMore(more + 1)}>
            {t(F.more, { m: Number(f.next.slice(5)) })}
          </button>
        )}
        {balanceLevers(data, today).length > 0 && (
          <button className="btn" onClick={() => setPop({ kind: 'sim' })}>
            {L.fc.simTitle}
          </button>
        )}
      </div>
      <NewTip id="flowActs" target="[data-flow-acts]" />
      {pop?.kind === 'settled' && <SettledSheet ask={pop.ask} onClose={() => setPop(null)} />}
      {pop?.kind === 'pay' && (
        <PaySheet
          r={pop.reserve}
          onPay={(amount, period) => {
            const id = pop.reserve.card.id;
            setPop(null);
            onClose();
            onPay(amount, id, period);
          }}
          onClose={() => setPop(null)}
        />
      )}
      {pop?.kind === 'left' && <CardLeftSheet card={pop.reserve.card} period={pop.period} onClose={() => setPop(null)} />}
      {pop?.kind === 'fixed' && <FixedSheet ask={pop.ask} onClose={() => setPop(null)} />}
      {pop?.kind === 'day' && <CategoryForm category={pop.category} onClose={() => setPop(null)} />}
      {pop?.kind === 'limit' && <LimitSheet budget={pop.budget} category={pop.category} onClose={() => setPop(null)} />}
      {pop?.kind === 'sim' && (
        <Sheet title={L.fc.simTitle} onClose={() => setPop(null)}>
          <Simulate until={atLeastNext(today)} />
        </Sheet>
      )}
    </Sheet>
  );
}

/** Sửa số tiền ngân sách của một khoản cố định, chỉ tháng đó. */
function LimitSheet({ budget, category, onClose }: { budget: Budget; category: Category; onClose: () => void }) {
  const { dispatch } = useStore();
  const [limit, setLimit] = useState(budget.lines.find((l) => l.categoryId === category.id)?.limit ?? 0);
  return (
    <Sheet title={t(F.limitTitle, { name: category.name, m: Number(budget.period.slice(5)) })} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          dispatch({ type: 'upsertBudget', budget: { ...budget, lines: budget.lines.map((l) => (l.categoryId === category.id ? { ...l, limit } : l)) } });
          onClose();
        }}
      >
        <label className="field field--big">
          <span>{F.limit}</span>
          <MoneyInput value={limit} onChange={setLimit} />
        </label>
        <button type="submit" className="btn btn--primary btn--block">
          {F.limitSave}
        </button>
      </form>
    </Sheet>
  );
}
