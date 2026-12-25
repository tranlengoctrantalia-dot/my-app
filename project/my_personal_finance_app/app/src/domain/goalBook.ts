/**
 * Sổ mục tiêu (TASK-0024): đọc lịch góp đã lưu, thứ tự ưu tiên, phần phải chừa trong dòng tiền.
 * Đã góp (`deposits`) và dự kiến (`plan`, `extras`) luôn tách riêng. Hàm thuần, không ghi dữ liệu.
 */
import { monthOf, sum } from './calc';
import { contributions, saveNeed, type Contribution, type GoalState } from './goalPlan';
import type { AppData, Goal, ISODate, PeriodKey } from './types';

/** Ghim trước, rồi theo thứ tự ưu tiên; chưa xếp thì giữ thứ tự đã tạo. */
export const sortGoals = (goals: Goal[]): Goal[] =>
  goals
    .map((g, i) => ({ g, i }))
    .sort((a, b) => Number(!!b.g.pinned) - Number(!!a.g.pinned) || (a.g.rank ?? 1e6 + a.i) - (b.g.rank ?? 1e6 + b.i))
    .map((x) => x.g);

/** Đưa một mục tiêu lên / xuống một bậc trong nhóm ghim / không ghim của nó. */
export function moveGoal(goals: Goal[], id: string, step: -1 | 1): Goal[] {
  const order = sortGoals(goals);
  const i = order.findIndex((g) => g.id === id);
  const j = i + step;
  if (i < 0 || j < 0 || j >= order.length || !!order[i].pinned !== !!order[j].pinned) return goals;
  [order[i], order[j]] = [order[j], order[i]];
  const rank = new Map(order.map((g, k) => [g.id, k]));
  return goals.map((g) => ({ ...g, rank: rank.get(g.id)! }));
}

export function goalState(data: AppData, g: Goal, today: ISODate): GoalState {
  const past = g.deposits.filter((d) => d.date <= today);
  const month = monthOf(today);
  return {
    target: g.target,
    saved: Math.max(0, sum(past.map((d) => d.amount))),
    doneThisMonth: Math.max(0, sum(past.filter((d) => !d.opening && monthOf(d.date) === month).map((d) => d.amount))),
    ...(g.plan ? { plan: { amount: g.plan.amount, from: g.plan.from, day: g.plan.onSalary ? data.settings.salaryDay : g.plan.day } } : {}),
    ...(g.extras ? { extras: g.extras } : {}),
    ...(g.less ? { less: g.less } : {}),
  };
}

export const goalContributions = (data: AppData, g: Goal, today: ISODate): Contribution[] => contributions(goalState(data, g, today), today);

/** Góp của một mục tiêu trong tháng: theo lịch gốc, và sau phần đã đồng ý góp ít đi. */
function monthDue(state: GoalState, today: ISODate, month: PeriodKey) {
  const of = (s: GoalState) => sum(contributions(s, today).filter((c) => monthOf(c.date) === month).map((c) => c.amount));
  const now = of(state);
  return { now, full: state.less ? Math.max(now, of({ ...state, less: undefined })) : now };
}

/** Ngân sách Để dành tháng đó mà các lịch góp đã nhận, kể cả phần đã đồng ý góp ít đi (phần ấy không phải chừa nữa). */
export const coveredBy = (state: GoalState, today: ISODate, month: PeriodKey) => monthDue(state, today, month).full;

/** Phần ngân sách Để dành được thôi chừa vì người dùng đã đồng ý góp ít đi ở mục tiêu thuộc ngân sách này. */
export function savingReleased(data: AppData, today: ISODate, month: PeriodKey, budgetLeft: number): number {
  const goals = (data.goals ?? []).filter((g) => g.less && g.link !== 'separate' && Object.keys(g.less).some((d) => monthOf(d) === month));
  if (!goals.length || budgetLeft <= 0) return 0;
  const all = (data.goals ?? []).filter((g) => g.link !== 'separate' && (g.plan || g.extras?.length)).map((g) => monthDue(goalState(data, g, today), today, month));
  const full = sum(all.map((x) => x.full));
  const now = sum(all.map((x) => x.now));
  return budgetLeft - Math.min(budgetLeft, Math.max(budgetLeft, full) - (full - now));
}

export interface PlanFlow {
  goalId: string;
  name: string;
  date: ISODate;
  amount: number;
}

/**
 * Phải chừa thêm cho các lịch góp trong tháng, ngoài `budgetLeft` (ngân sách Để dành tháng đó còn thiếu).
 * Thuộc ngân sách / chưa chọn: chỉ phần ngân sách không che hết. Khoản riêng: đủ số.
 */
export function planFlows(data: AppData, today: ISODate, month: PeriodKey, budgetLeft: number): PlanFlow[] {
  let budget = Math.max(0, budgetLeft);
  const all = sortGoals(data.goals ?? []).flatMap((g) =>
    g.plan || g.extras?.length ? goalContributions(data, g, today).filter((c) => monthOf(c.date) === month).map((c) => ({ g, c })) : [],
  );
  return all
    .sort((a, b) => a.c.date.localeCompare(b.c.date))
    .flatMap(({ g, c }) => {
      const cut = g.link === 'separate' ? 0 : Math.min(budget, c.amount);
      budget -= cut;
      return c.amount > cut ? [{ goalId: g.id, name: g.name, date: c.date, amount: c.amount - cut }] : [];
    });
}

/** Mục tiêu cần chọn "trong ngân sách" hay "khoản riêng": có lịch, chưa chọn, và câu trả lời làm đổi số phải chừa tháng đó. */
export function linksToAsk(data: AppData, today: ISODate, month: PeriodKey, budgetLeft: number): string[] {
  const due = (g: Goal) => sum(goalContributions(data, g, today).filter((c) => monthOf(c.date) === month).map((c) => c.amount));
  return saveNeed(budgetLeft, (data.goals ?? []).filter((g) => g.plan).map((g) => ({ id: g.id, due: due(g), link: g.link }))).ask;
}
