/**
 * TASK-0022 22A: mua khoản này thì mục tiêu nào bị ảnh hưởng (chỉ mô phỏng, không ghi dữ liệu).
 * Chạy dự báo hai lần cùng đầu vào, trước và sau khi mua, có thêm lịch góp. Thiếu khoản bắt buộc / nguồn trả thì theo `canBuy`,
 * không đem mục tiêu ra bù. Không tự chọn mục tiêu nào phải nhường.
 */
import { sum } from './calc';
import { canBuy, withPurchase, type BuyInput, type BuyResult } from './canbuy';
import { forecast, type ForecastFlow } from './forecast';
import { contributions, delayFor, reachDate, type BudgetLink, type DelayResult, type GoalState } from './goalPlan';
import type { AppData, ISODate } from './types';

export interface PlannedGoal {
  id: string;
  state: GoalState;
  link?: BudgetLink;
  /** Người dùng cho phép nhường một kỳ góp. `false` = khoá, không đề xuất. Bỏ trống: nơi gọi tự lọc. */
  flexible?: boolean;
}

export interface GoalImpact {
  /**
   * `blocked`: canBuy đã kết luận Chưa nên mua · `verify`: thiếu câu trả lời làm đổi kết quả · `noPlan`: không mục tiêu nào có lịch góp ·
   * `ok`: giữ nguyên mọi lịch góp · `tradeoff`: phải bớt chi hoặc dời một kỳ góp.
   */
  status: 'blocked' | 'verify' | 'noPlan' | 'ok' | 'tradeoff';
  buy: BuyResult;
  /** Số còn lại thấp nhất trong thời gian dự báo sau khi mua, đã gồm lịch góp (âm = thiếu). */
  left?: number;
  /** Thiếu sẵn trước khi mua / thiếu thêm do mua. */
  gap?: { had: number; added: number };
  /** Ngày bắt đầu thiếu. */
  shortOn?: ISODate;
  /** Từng mục tiêu nếu người dùng chọn dời đúng mục tiêu đó, và ngày đạt khi giữ nguyên. */
  goals: { id: string; reach?: ISODate; delay?: DelayResult; locked?: boolean }[];
  /** Mục tiêu cần chọn "trong ngân sách Để dành" hay "khoản riêng". */
  ask: string[];
}

export interface Run {
  /** Số dư cuối ngày thấp nhất. */
  low: number;
  shortOn?: ISODate;
}

/** Số dư chạy theo ngày, có thêm lịch góp. Khoản góp trong ngân sách thay cho phần Để dành cùng tháng, không cộng trùng. */
export function run(data: AppData, today: ISODate, until: string, goals: PlannedGoal[], unknownAs: BudgetLink): Run {
  const fc = forecast(data, today, until, { noPlans: true });
  const saving = new Map<string, number>();
  for (const f of fc.flows) if (f.kind === 'saving') saving.set(f.month, (saving.get(f.month) ?? 0) + f.amount);
  const flows: Pick<ForecastFlow, 'date' | 'amount' | 'out'>[] = fc.flows.filter((f) => f.kind !== 'saving');
  const covered = new Map<string, number>();
  for (const g of goals)
    for (const c of contributions(g.state, today)) {
      const m = c.date.slice(0, 7);
      if (m > until) break;
      flows.push({ date: c.date, amount: c.amount, out: true });
      if ((g.link ?? unknownAs) === 'inBudget') covered.set(m, (covered.get(m) ?? 0) + c.amount);
    }
  // Phần ngân sách Để dành chưa có lịch góp nào nhận: vẫn chừa như dự báo hiện tại.
  for (const f of fc.flows) {
    if (f.kind !== 'saving') continue;
    const cut = Math.min(f.amount, covered.get(f.month) ?? 0);
    covered.set(f.month, (covered.get(f.month) ?? 0) - cut);
    if (f.amount > cut) flows.push({ ...f, amount: f.amount - cut });
  }
  const days = [...new Set(flows.map((f) => f.date))].sort();
  let bal = fc.start;
  let low = bal;
  let shortOn = bal < 0 ? today : undefined;
  for (const day of days) {
    bal += sum(flows.filter((f) => f.date === day).map((f) => (f.out ? -f.amount : f.amount)));
    low = Math.min(low, bal);
    if (bal < 0) shortOn ??= day;
  }
  return { low, shortOn };
}

export function goalImpact(data: AppData, today: ISODate, x: BuyInput, goals: PlannedGoal[]): GoalImpact {
  const buy = canBuy(data, today, x);
  const planned = goals.filter((g) => contributions(g.state, today).length > 0);
  const keep = goals.map((g) => ({ id: g.id, reach: reachDate(g.state, today) }));
  if (buy.verdict === 'no') return { status: 'blocked', buy, goals: keep, ask: [] };
  if (buy.reason === 'verify' || buy.reason === 'srcUnknown') return { status: 'verify', buy, goals: keep, ask: [] };
  if (!planned.length) return { status: 'noPlan', buy, goals: keep, ask: [] };

  const sim = withPurchase(data, today, x);
  const both = (['inBudget', 'separate'] as const).map((as) => ({ before: run(data, today, buy.until, planned, as), after: run(sim, today, buy.until, planned, as) }));
  const unknown = planned.filter((g) => !g.link).map((g) => g.id);
  const short = (r: Run) => Math.max(0, -r.low);
  // Chưa rõ quan hệ với ngân sách mà hai cách cho kết quả khác nhau: hỏi, không tự chọn.
  if (unknown.length && (short(both[0].after) !== short(both[1].after) || both[0].after.shortOn !== both[1].after.shortOn)) return { status: 'verify', buy, goals: keep, ask: unknown };

  const { before, after } = both[0];
  const need = short(after);
  if (!need) return { status: 'ok', buy, left: after.low, goals: keep, ask: [] };
  const had = short(before);
  return {
    status: 'tradeoff',
    buy,
    left: after.low,
    gap: { had, added: Math.max(0, need - had) },
    shortOn: after.shortOn,
    goals: goals.map((g) => ({ id: g.id, reach: reachDate(g.state, today), ...(g.flexible === false ? { locked: true } : { delay: delayFor(g.state, today, need, after.shortOn!) }) })),
    ask: [],
  };
}
