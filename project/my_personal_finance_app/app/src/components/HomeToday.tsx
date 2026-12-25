/** Các thẻ của trang Hôm nay 2.0 (TASK-0026): mục tiêu, tiền tới ngày lương, chia lương, cuối kỳ. Số lấy từ `domain/payday`, không tính lại ở đây. */
import { useState } from 'react';
import { todayISO } from '../domain/calc';
import type { Cashflow } from '../domain/cashflow';
import { dm, dmy, money, moneyShort } from '../domain/format';
import { goalContributions, sortGoals } from '../domain/goalBook';
import { goalSaved } from '../domain/goals';
import { modulesOf } from '../domain/modules';
import { activePlan, planGap, planLiving, proposeSplit, salaryPlanOf, untilPayday, windowOfPlan, type SalaryWindow, type SplitItem, type surplus } from '../domain/payday';
import { useStore } from '../store';
import { DepositForm } from '../screens/Goals';
import { forecastName } from './PayPlan';
import { Icon } from './icons';
import { Info, MoneyInput, Sheet } from './ui';
import { L } from '../labels';
import { t } from '../i18n';

const H = L.home2;

/** Mục tiêu ưu tiên nhất còn chưa đủ. */
export function GoalHero({ onOpen }: { onOpen: () => void }) {
  const { data } = useStore();
  const goal = modulesOf(data).goals ? sortGoals(data.goals ?? []).find((g) => g.target > 0 && goalSaved(g) < g.target) : undefined;
  if (!goal) return null;
  const saved = goalSaved(goal);
  const pct = Math.max(0, Math.min(100, (saved / goal.target) * 100));
  const next = goalContributions(data, goal, todayISO())[0];
  return (
    <button className="goal-hero" onClick={onOpen}>
      <small>{goal.name}</small>
      <b className="goal-hero__big num">{money(saved)}</b>
      <span className="goal-hero__bar">
        <span style={{ width: `${pct}%` }} />
      </span>
      <span className="goal-hero__row">
        <b>{pct.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%</b>
        <small>{t(H.goalTarget, { amount: money(goal.target) })}</small>
      </span>
      {next && <small>{t(H.goalNext, { amount: money(next.amount), date: dm(next.date) })}</small>}
      <svg viewBox="0 0 110 96" aria-hidden>
        <circle cx="61" cy="49" r="40" fill="#ffffff19" />
        <path d="M60 13Q75 24 92 25V48Q90 72 60 84Q30 72 28 48V25Q45 24 60 13" fill="#ffc5ce" stroke="#ffe4ca" strokeWidth="3" />
        <path d="M60 65L44 49C33 37 51 27 60 40C69 27 87 37 76 49Z" fill="#bc2c58" />
        <path d="M22 5l3 11 10 3-10 3-3 11-3-11-10-3 10-3" fill="#ffdf9c" />
      </svg>
    </button>
  );
}

export function UntilCard({ sp, onHow, onWallet, onBudget, onEom, onBalance, onPlan }: { sp: Cashflow; onHow: () => void; onWallet: () => void; onBudget: () => void; onEom: () => void; onBalance: () => void; onPlan: () => void }) {
  const { data } = useStore();
  const today = todayISO();
  const u = untilPayday(data, today, sp);
  const plan = activePlan(data, today);
  const gap = plan && planGap(data, today, windowOfPlan(plan, today), plan);
  const early = u.missing - u.missingLate;
  const perDay = Math.floor(u.room / Math.max(1, u.days) / 1000) * 1000;
  return (
    <section className="card until">
      <button className="until__main" data-until onClick={onHow}>
        <small>
          {t(H.until, { date: dm(u.date) })}
          {sp.pending.length > 0 && <span className="until__est">{L.reserve.estimate}</span>}
        </small>
        <b className="num">{money(u.room)}</b>
        <span className={u.missing > 0 ? 'warn' : 'muted'}>{u.missing > 0 ? [early > 0 && t(H.untilShort, { amount: money(early) }), u.missingLate > 0 && t(H.untilShortLate, { amount: money(u.missingLate) })].filter(Boolean).join(' · ') : t(H.untilSub, { days: u.days, perDay: money(perDay) })}</span>
      </button>
      {u.room <= 0 && (
        <button className="link" onClick={onBalance}>
          {H.balance}
        </button>
      )}
      {plan && (
        <button className="until__plan" onClick={onPlan}>
          <span>
            {H.planRow}
            {(gap!.must !== 0 || gap!.want !== 0) && <small className="warn">{H.planOff}</small>}
          </span>
          <b className="num">{money(planLiving(plan))}</b>
          <Icon name="right" size={16} />
        </button>
      )}
      <div className="until__three">
        <button onClick={onWallet}>
          <small>{L.today.cash}</small>
          <b className="num">{moneyShort(sp.cash)}</b>
        </button>
        <button onClick={onBudget}>
          <small>{L.today.budgetLeft}</small>
          <b className="num">{sp.budgetLeft === undefined ? L.today.budgetNone : moneyShort(sp.budgetLeft)}</b>
        </button>
        <button aria-label={`${L.today.eom} ${money(sp.endOfMonth)}`} onClick={onEom}>
          <small>{H.eom}</small>
          <b className="num">{moneyShort(sp.endOfMonth)}</b>
        </button>
      </div>
    </section>
  );
}

export function UntilSheet({ sp, onByDay, onClose }: { sp: Cashflow; onByDay: () => void; onClose: () => void }) {
  const { data } = useStore();
  const u = untilPayday(data, todayISO(), sp);
  const R = L.reserve;
  const row = (label: string, amount: number, key = label) =>
    amount !== 0 && (
      <div key={key}>
        <span>{label}</span>
        <b className="num">
          {'− '}
          {money(amount)}
        </b>
      </div>
    );
  return (
    <Sheet title={t(H.untilTitle, { date: dmy(u.date) })} info={H.untilInfo} onClose={onClose}>
      <div className="mb-rows">
        <div>
          <span>{sp.fromSettings ? R.cashSettings : R.cash}</span>
          <b className="num">{money(sp.cash)}</b>
        </div>
        {row(R.cards, u.before.cards)}
        {row(R.fixed, u.before.fixed)}
        {row(R.saving, u.before.saving)}
        {row(R.setAway, sp.setAway)}
        {u.later.map((f, i) => row(`${dm(f.date)} · ${forecastName(f, data.settings)}${f.assumed ? ` · ${H.assumed}` : ''}`, f.amount, `l${i}`))}
        {row(H.lateNeed, u.lateNeed)}
        {(u.missing > 0 ? [[H.short, u.missing - u.missingLate] as const, [H.shortLate, u.missingLate] as const].filter(([, v]) => v > 0) : [[H.result, u.room] as const]).map(([name, v]) => (
          <div key={name}>
            <b>{name}</b>
            <b className={`num ${u.missing > 0 ? 'neg' : ''}`}>{money(v)}</b>
          </div>
        ))}
      </div>
      {/* Bảng theo ngày chừa luôn khoản sau ngày lương: chỉ mở khi không nói ngược với số ở trên. */}
      {(sp.amount > 0 || u.room <= 0) && (
        <button className="btn btn--block mb-cta" onClick={onByDay}>
          {H.byDay}
        </button>
      )}
    </Sheet>
  );
}

const total = (xs: SplitItem[]) => xs.reduce((a, x) => a + x.amount, 0);

/** Đề xuất chia lương, sửa được, lưu là kế hoạch. Không tạo giao dịch. */
export function SplitSheet({ window: w, onClose }: { window: SalaryWindow; onClose: () => void }) {
  const { data, dispatch } = useStore();
  const saved = salaryPlanOf(data, w.period);
  const [p] = useState(() => proposeSplit(data, todayISO(), w));
  const [pay, setPay] = useState(saved?.pay ?? w.pay);
  const [must, setMust] = useState(saved?.must ?? total(p.must));
  const [want, setWant] = useState(saved?.want ?? total(p.want));
  const living = pay - must - want;
  const list = (xs: SplitItem[]) =>
    xs.length > 0 && (
      <ul className="split-items">
        {xs.map((x) => (
          <li key={x.key}>
            <span>{x.done ? (x.done === 'paid' ? H.paid : H.saved) : `${x.flow!.assumed ? '' : `${dm(x.flow!.date)} · `}${forecastName(x.flow!, data.settings)}`}</span>
            <span className="num">{money(x.amount)}</span>
          </li>
        ))}
      </ul>
    );
  /** Sửa khác lịch thật: ghi lịch thật và phần lệch, một chạm là về số theo lịch. */
  const off = (plan: number, real: number, reset: (n: number) => void) =>
    plan !== real && (
      <div className="split-off" data-plan-off>
        <span>
          {t(H.real, { amount: money(real) })} · <b>{t(plan > real ? H.planMore : H.planLess, { amount: money(Math.abs(plan - real)) })}</b>
        </span>
        <button type="button" className="link" onClick={() => reset(real)}>
          {H.useReal}
        </button>
      </div>
    );
  return (
    <Sheet title={t(H.split, { m: Number(w.period.slice(5)) })} info={H.splitInfo} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          dispatch({ type: 'salaryPlan', plan: { period: w.period, date: w.date, to: w.to, pay, must, want, ts: Date.now() } });
          onClose();
        }}
      >
        {!w.arrived && <p className="muted">{t(H.notYet, { date: dm(w.date) })}</p>}
        <label className="field">
          <span>{H.pay}</span>
          <MoneyInput value={pay} onChange={setPay} placeholder="0" />
        </label>
        <div className="field">
          <span>{H.must}</span>
          <MoneyInput value={must} onChange={setMust} placeholder="0" aria-label={H.must} />
          {off(must, total(p.must), setMust)}
          {list(p.must)}
        </div>
        <div className="field">
          <span>{H.want}</span>
          <MoneyInput value={want} onChange={setWant} placeholder="0" aria-label={H.want} />
          {off(want, total(p.want), setWant)}
          {list(p.want)}
        </div>
        <div className="split-living" aria-live="polite">
          <span>{living < 0 ? H.livingShort : H.living}</span>
          <b className={`num ${living < 0 ? 'neg' : ''}`}>{money(Math.abs(living))}</b>
        </div>
        {saved && (
          <button
            type="button"
            className="btn btn--block"
            onClick={() => {
              dispatch({ type: 'dropSalaryPlan', period: w.period });
              onClose();
            }}
          >
            {H.drop}
          </button>
        )}
        <button type="submit" className="btn btn--primary btn--block" disabled={pay <= 0}>
          {H.save}
        </button>
      </form>
    </Sheet>
  );
}

/** Cuối kỳ còn dư: góp vào mục tiêu ưu tiên nhất hoặc giữ lại. Góp thì mở bảng góp điền sẵn, bấm ở đó mới ghi. */
export function SurplusCard({ s, onKeep }: { s: NonNullable<ReturnType<typeof surplus>>; onKeep: () => void }) {
  const { data } = useStore();
  const [giving, setGiving] = useState(false);
  const first = s.share[0];
  const goal = data.goals?.find((g) => g.id === first.goalId);
  if (!goal) return null;
  const saved = goalSaved(goal);
  return (
    <section className="card surplus" data-surplus-card>
      <h2>
        {t(H.end, { amount: money(s.amount) })}
        <Info>{H.endInfo}</Info>
      </h2>
      <p className="muted">{t(H.endGoal, { goal: goal.name, from: money(saved), to: money(saved + first.amount) })}</p>
      <div className="form__actions">
        <button className="btn" onClick={onKeep}>
          {H.keep}
        </button>
        <button className="btn btn--primary" data-surplus onClick={() => setGiving(true)}>
          {t(H.endGive, { goal: goal.name })}
        </button>
      </div>
      {giving && <DepositForm goal={goal} sign={1} preset={first.amount} onClose={() => setGiving(false)} />}
    </section>
  );
}
