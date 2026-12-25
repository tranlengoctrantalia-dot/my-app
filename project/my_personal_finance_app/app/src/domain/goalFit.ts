/** Lịch góp có vừa dòng tiền thật không, và chia tiền dư cho mục tiêu theo thứ tự ưu tiên (TASK-0024). Chỉ mô phỏng. */
import { monthOf, shiftPeriod } from './calc';
import { goalState, sortGoals } from './goalBook';
import { run, type PlannedGoal } from './goalImpact';
import { contributions, reachDate } from './goalPlan';
import type { AppData, ISODate } from './types';

/** Các mục tiêu dưới dạng dùng cho mô phỏng, theo thứ tự ưu tiên. */
export const plannedGoals = (data: AppData, today: ISODate): PlannedGoal[] =>
  sortGoals(data.goals ?? []).map((g) => ({ id: g.id, state: goalState(data, g, today), link: g.link, flexible: !!g.flexible }));

export interface GoalFit {
  id: string;
  /** `noPlan`: chưa có lịch · `done`: đã đủ · `ok`: dòng tiền đủ góp · `short`: góp đủ lịch thì thiếu tiền · `already`: thiếu tiền sẵn, chưa kể mục tiêu. */
  status: 'noPlan' | 'done' | 'ok' | 'short' | 'already';
  reach?: ISODate;
  shortOn?: ISODate;
  missing?: number;
}

const FIT_MONTHS = 3;

/** Thêm từng mục tiêu theo thứ tự ưu tiên vào dòng tiền: mục tiêu nào làm thiếu thì báo đúng mục tiêu đó. */
export function fitGoals(data: AppData, today: ISODate): Record<string, GoalFit> {
  const until = shiftPeriod(monthOf(today), FIT_MONTHS);
  const list = plannedGoals(data, today);
  const out: Record<string, GoalFit> = {};
  const used: PlannedGoal[] = [];
  const active = list.filter((g) => contributions(g.state, today).length);
  let last = active.length ? run(data, today, until, [], 'inBudget') : { low: 0, shortOn: undefined, start: 0, rows: [] };
  const had = last.low < 0;
  for (const g of list) {
    const reach = reachDate(g.state, today);
    if (g.state.target > 0 && g.state.saved >= g.state.target) out[g.id] = { id: g.id, status: 'done', reach };
    else if (!active.includes(g)) out[g.id] = { id: g.id, status: 'noPlan' };
    else if (had) out[g.id] = { id: g.id, status: 'already', reach, shortOn: last.shortOn };
    else {
      const next = run(data, today, until, [...used, g], 'inBudget');
      used.push(g);
      const worse = Math.max(0, -next.low) - Math.max(0, -last.low);
      out[g.id] = worse > 0 ? { id: g.id, status: 'short', reach, shortOn: next.shortOn, missing: worse } : { id: g.id, status: 'ok', reach };
      last = next;
    }
  }
  return out;
}

/** Đề xuất chia `amount` tiền dư: lấp đủ mục tiêu ưu tiên trước, còn lại để nguyên trong ví. */
export function shareSurplus(data: AppData, today: ISODate, amount: number): { goalId: string; amount: number }[] {
  let left = Math.max(0, amount);
  const out: { goalId: string; amount: number }[] = [];
  for (const g of plannedGoals(data, today)) {
    const take = Math.min(left, Math.max(0, g.state.target - g.state.saved));
    if (take <= 0) continue;
    out.push({ goalId: g.id, amount: take });
    left -= take;
  }
  return out;
}
