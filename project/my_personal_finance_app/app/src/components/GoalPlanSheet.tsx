/** Lịch góp của một mục tiêu (TASK-0024): góp bao nhiêu, ngày nào, thuộc ngân sách nào, có được nhường không. Xem trước ngay, chỉ lưu khi bấm Lưu. */
import { useState } from 'react';
import { monthOf, shiftPeriod, todayISO } from '../domain/calc';
import { goalContributions, goalState, linksToAsk } from '../domain/goalBook';
import { fitGoals } from '../domain/goalFit';
import { reachDate } from '../domain/goalPlan';
import { goalStatus } from '../domain/goals';
import { saveGoal } from '../domain/reserve';
import { budgetOf } from '../domain/coach';
import { dm, dmy, money } from '../domain/format';
import type { AppData, Goal } from '../domain/types';
import { useStore } from '../store';
import { L } from '../labels';
import { t } from '../i18n';
import { Info, MoneyInput, Sheet } from './ui';

const P = L.goalPlan;

/** Ngân sách Để dành còn lại của tháng. */
function saveLeft(data: AppData, today: string, month: string) {
  if (month === monthOf(today)) return saveGoal(data, month).missing;
  const ids = new Set(saveGoal(data, monthOf(today)).lines.map((l) => l.categoryId));
  return (budgetOf(data, month)?.lines ?? []).filter((l) => ids.has(l.categoryId)).reduce((a, l) => a + l.limit, 0);
}

/** Câu tình trạng lịch góp của một mục tiêu (thẻ mục tiêu và bảng này dùng chung). */
export function FitLine({ data, goal, fit, noReach }: { data: AppData; goal: Goal; fit?: ReturnType<typeof fitGoals>[string]; noReach?: boolean }) {
  const today = todayISO();
  const next = goalContributions(data, goal, today)[0];
  if (!fit || fit.status === 'done') return null;
  if (fit.status === 'noPlan') return <small className="muted">{P.none}</small>;
  return (
    <span className="fit">
      {!noReach && <small>{fit.reach ? t(P.reach, { date: dmy(fit.reach) }) : P.noReach}</small>}
      {next && <small className="muted">{t(P.next, { amount: money(next.amount), date: dm(next.date) })}</small>}
      {fit.status === 'short' && <small className="fit__warn">{t(P.short, { amount: money(fit.missing!), date: dm(fit.shortOn!) })}</small>}
      {fit.status === 'already' && fit.shortOn && <small className="fit__warn">{t(P.already, { date: dm(fit.shortOn) })}</small>}
    </span>
  );
}

export function GoalPlanSheet({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const today = todayISO();
  const st = goalStatus(goal, today);
  const [amount, setAmount] = useState(goal.plan?.amount ?? 0);
  const [day, setDay] = useState(goal.plan?.day ?? Math.min(28, Number(today.slice(8))));
  const [onSalary, setOnSalary] = useState(!!goal.plan?.onSalary);
  const [link, setLink] = useState(goal.link);
  const [flexible, setFlexible] = useState(!!goal.flexible);
  const [extras, setExtras] = useState(goal.extras ?? []);
  const [less, setLess] = useState(goal.less ?? {});
  const [extra, setExtra] = useState(0);
  const [extraDate, setExtraDate] = useState(today);

  const { plan: _p, extras: _e, less: _l, link: _k, flexible: _f, ...rest } = goal;
  const next: Goal = {
    ...rest,
    ...(amount > 0 ? { plan: { amount, day, from: goal.plan?.from ?? today, ...(onSalary ? { onSalary: true } : {}) } } : {}),
    ...(extras.length ? { extras } : {}),
    ...(Object.keys(less).length ? { less } : {}),
    ...(link ? { link } : {}),
    ...(flexible ? { flexible: true } : {}),
  };
  const draft: AppData = { ...data, goals: (data.goals ?? []).map((g) => (g.id === goal.id ? next : g)) };
  const nextMonth = shiftPeriod(monthOf(today), 1);
  const ask = [monthOf(today), nextMonth].some((m) => linksToAsk(draft, today, m, saveLeft(draft, today, m)).includes(goal.id));
  const reach = reachDate(goalState(draft, next, today), today);

  return (
    <Sheet title={t(P.title, { name: goal.name })} info={P.info} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          dispatch({ type: 'upsertGoal', goal: next });
          onClose();
        }}
      >
        <label className="field field--big">
          <span>{P.amount}</span>
          <MoneyInput value={amount} onChange={setAmount} />
        </label>
        {st.monthly > 0 && st.monthly !== amount && (
          <div className="chips">
            <button type="button" className="chip" onClick={() => setAmount(st.monthly)}>
              {t(P.forDeadline, { amount: money(st.monthly), date: dm(goal.deadline!) })}
            </button>
          </div>
        )}
        <div className="field">
          <span>{P.when}</span>
          <div className="segmented">
            <button type="button" aria-pressed={!onSalary} onClick={() => setOnSalary(false)}>
              {P.byDay}
            </button>
            <button type="button" aria-pressed={onSalary} onClick={() => setOnSalary(true)}>
              {t(P.bySalary, { day: data.settings.salaryDay })}
            </button>
          </div>
          {!onSalary && (
            <select aria-label={P.when} value={day} onChange={(e) => setDay(Number(e.target.value))}>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {t(P.dayN, { day: i + 1 })}
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="field">
          <span>
            {P.link}
            <Info>{P.linkInfo}</Info>
          </span>
          <div className="segmented">
            {(['inBudget', 'separate'] as const).map((k) => (
              <button type="button" key={k} aria-pressed={link === k} onClick={() => setLink(link === k ? undefined : k)}>
                {P[k]}
              </button>
            ))}
          </div>
          {ask && <small className="fit__warn">{P.askLink}</small>}
        </div>
        <label className="switch-row">
          <span>
            <span>
              {P.flexible}
              <Info>{P.flexibleInfo}</Info>
            </span>
          </span>
          <input type="checkbox" checked={flexible} onChange={(e) => setFlexible(e.target.checked)} />
        </label>
        <details className="marks">
          <summary>{extras.length ? t(P.extrasN, { n: extras.length }) : P.extras}</summary>
          <div className="form">
            <ul className="plain-list">
              {extras.map((x, i) => (
                <li key={i} className="marks__row">
                  <span>
                    <b>{money(x.amount)}</b>
                    <small>{dmy(x.date)}</small>
                  </span>
                  <button type="button" className="link" onClick={() => setExtras(extras.filter((_, j) => j !== i))}>
                    {P.remove}
                  </button>
                </li>
              ))}
            </ul>
            <div className="receive-where">
              <label className="field">
                <span>{P.extraAmount}</span>
                <MoneyInput value={extra} onChange={setExtra} />
              </label>
              <label className="field">
                <span>{P.extraDate}</span>
                <input type="date" min={today} value={extraDate} onChange={(e) => e.target.value && setExtraDate(e.target.value)} />
              </label>
            </div>
            <button
              type="button"
              className="btn btn--block"
              disabled={!extra}
              onClick={() => {
                setExtras([...extras, { date: extraDate, amount: extra }].sort((a, b) => a.date.localeCompare(b.date)));
                setExtra(0);
              }}
            >
              {P.extraAdd}
            </button>
          </div>
        </details>
        {Object.entries(less)
          .filter(([d]) => d >= today)
          .map(([d, v]) => (
            <div key={d} className="review">
              <small>{t(P.less, { date: dm(d), amount: money(v) })}</small>
              <button
                type="button"
                className="link"
                onClick={() => {
                  const { [d]: _d, ...keep } = less;
                  setLess(keep);
                }}
              >
                {P.restore}
              </button>
            </div>
          ))}
        <section className="fit-box" aria-live="polite">
          <b>{reach ? t(P.reach, { date: dmy(reach) }) : amount || extras.length ? P.noReach : P.none}</b>
          {(amount > 0 || extras.length > 0) && <FitLine data={draft} goal={next} fit={fitGoals(draft, today)[goal.id]} noReach />}
        </section>
        <button className="btn btn--primary btn--block" type="submit">
          {P.save}
        </button>
      </form>
    </Sheet>
  );
}
