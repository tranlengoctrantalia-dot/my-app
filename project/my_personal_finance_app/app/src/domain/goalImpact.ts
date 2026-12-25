/**
 * TASK-0022 22A: mua khoản này thì mục tiêu nào bị ảnh hưởng (chỉ mô phỏng, không ghi dữ liệu).
 * Chạy dự báo hai lần cùng đầu vào, trước và sau khi mua, có thêm lịch góp. Thiếu khoản bắt buộc / nguồn trả thì theo `canBuy`,
 * không đem mục tiêu ra bù. Không tự chọn mục tiêu nào phải nhường.
 */
import { monthOf } from './calc';
import { canBuy, withPurchase, type BuyInput, type BuyResult } from './canbuy';
import { forecast, type ForecastFlow } from './forecast';
import { coveredBy } from './goalBook';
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
  /** Tiền đầu kỳ (đã trừ tiền mục tiêu đang giữ) và từng khoản theo ngày, để giải thích cách tính. */
  start: number;
  rows: RunRow[];
}

export type RunFlow = (ForecastFlow & { goalId?: undefined }) | { goalId: string; date: ISODate; amount: number; out: true };
export interface RunRow {
  flow: RunFlow;
  /** Còn lại sau khoản này. */
  left: number;
}

/** Số dư chạy theo ngày, có thêm lịch góp. Khoản góp trong ngân sách thay cho phần Để dành cùng tháng, không cộng trùng. */
export function run(data: AppData, today: ISODate, until: string, goals: PlannedGoal[], unknownAs: BudgetLink, cashDelta = 0): Run {
  const fc = forecast(data, today, until, { noPlans: true, cashDelta });
  const saving = new Map<string, number>();
  for (const f of fc.flows) if (f.kind === 'saving') saving.set(f.month, (saving.get(f.month) ?? 0) + f.amount);
  const flows: RunFlow[] = fc.flows.filter((f) => f.kind !== 'saving').map((f) => ({ ...f, goalId: undefined }));
  const covered = new Map<string, number>();
  for (const g of goals) {
    const months = new Set<string>();
    for (const c of contributions(g.state, today)) {
      const m = c.date.slice(0, 7);
      if (m > until) break;
      flows.push({ goalId: g.id, date: c.date, amount: c.amount, out: true });
      months.add(m);
    }
    if ((g.link ?? unknownAs) !== 'inBudget') continue;
    for (const d of Object.keys(g.state.less ?? {})) if (d >= today && d.slice(0, 7) <= until) months.add(d.slice(0, 7));
    for (const m of months) covered.set(m, (covered.get(m) ?? 0) + coveredBy(g.state, today, m));
  }
  // Phần ngân sách Để dành chưa có lịch góp nào nhận: vẫn chừa như dự báo hiện tại.
  for (const f of fc.flows) {
    if (f.kind !== 'saving') continue;
    const cut = Math.min(f.amount, covered.get(f.month) ?? 0);
    covered.set(f.month, (covered.get(f.month) ?? 0) - cut);
    if (f.amount > cut) flows.push({ ...f, goalId: undefined, amount: f.amount - cut });
  }
  const days = [...new Set(flows.map((f) => f.date))].sort();
  let bal = fc.start;
  let low = bal;
  let shortOn = bal < 0 ? today : undefined;
  const rows: RunRow[] = [];
  for (const day of days) {
    // Cùng ngày: tiền vào trước, xét số cuối ngày.
    for (const flow of flows.filter((f) => f.date === day).sort((a, b) => Number(a.out) - Number(b.out))) {
      bal += flow.out ? -flow.amount : flow.amount;
      rows.push({ flow, left: bal });
    }
    low = Math.min(low, bal);
    if (bal < 0) shortOn ??= day;
  }
  return { low, shortOn, start: fc.start, rows };
}

/** Chưa nhập số dư ví nào: tiền lấy từ Cài đặt, khoản mua thử phải trừ tay (như `canBuy`). */
export const cashDeltaOf = (data: AppData, x: BuyInput) => {
  const src = data.accounts.find((a) => a.id === x.accountId);
  return src && src.kind !== 'credit' && !data.accounts.some((a) => a.kind !== 'credit' && a.balanceAdjust !== undefined) ? -x.amount : 0;
};

/** Dòng tiền sau khi mua, để xem cách tính. */
export const runAfter = (data: AppData, today: ISODate, x: BuyInput, until: string, goals: PlannedGoal[]): Run =>
  run(withPurchase(data, today, x), today, until, goals, 'inBudget', cashDeltaOf(data, x));

export function goalImpact(data: AppData, today: ISODate, x: BuyInput, goals: PlannedGoal[]): GoalImpact {
  const buy = canBuy(data, today, x);
  const planned = goals.filter((g) => contributions(g.state, today).length > 0);
  const keep = goals.map((g) => ({ id: g.id, reach: reachDate(g.state, today) }));
  if (buy.verdict === 'no') return { status: 'blocked', buy, goals: keep, ask: [] };
  if (buy.reason === 'verify' || buy.reason === 'srcUnknown') return { status: 'verify', buy, goals: keep, ask: [] };
  if (!planned.length) return { status: 'noPlan', buy, goals: keep, ask: [] };

  const sim = withPurchase(data, today, x);
  const both = (['inBudget', 'separate'] as const).map((as) => ({ before: run(data, today, buy.until, planned, as), after: run(sim, today, buy.until, planned, as, cashDeltaOf(data, x)) }));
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

/**
 * Mua tối đa bao nhiêu thì mọi thứ giữ nguyên: đủ khoản bắt buộc, không lấn tiền mục tiêu nào, không đổi lịch góp (P0-12).
 * 0 = chưa mua đã không giữ được kế hoạch. Không có = chưa đủ dữ liệu để nói.
 */
export function maxKeep(data: AppData, today: ISODate, x: BuyInput, goals: PlannedGoal[]): number | undefined {
  const at = (amount: number): BuyInput => ({ ...x, amount, ...(x.myShare === undefined ? {} : { myShare: Math.round((x.myShare / x.amount) * amount) }) });
  let unsure = false;
  const keeps = (amount: number) => {
    if (amount <= 0) return true;
    const r = goalImpact(data, today, at(amount), goals);
    if (r.status === 'verify') unsure = true;
    return (r.status === 'ok' || r.status === 'noPlan') && r.buy.reason !== 'goal';
  };
  if (keeps(x.amount)) return unsure ? undefined : x.amount;
  // Trả một lần: mua bớt 1đ thì dư thêm 1đ, nên đoán thẳng rồi kiểm lại hai phía; không khớp mới dò.
  const { after, until } = canBuy(data, today, x);
  const slack = Math.min(-after.goalShort, after.sourceLeft ?? 0, after.limitLeft ?? 0, runAfter(data, today, x, until, goals).low);
  const guess = Math.max(0, x.amount + Math.min(0, slack));
  if (guess < x.amount && keeps(guess) && !keeps(guess + 1)) return unsure ? undefined : guess;
  let lo = 0;
  let hi = x.amount;
  while (hi - lo > 1 && !unsure) {
    const mid = Math.floor((lo + hi) / 2);
    if (keeps(mid)) lo = mid;
    else hi = mid;
  }
  return unsure ? undefined : lo;
}

export interface DelayTrial {
  delay: Extract<DelayResult, { ok: true }>;
  /** Phần góp ít đi của mục tiêu sau khi đồng ý (thay cho `Goal.less`). */
  less: Record<ISODate, number>;
  /** Tính lại cả kế hoạch với kỳ góp mới. */
  impact: GoalImpact;
  /** Tính lại thì không còn thiếu. */
  solved: boolean;
}

/** Thử dời đúng mục tiêu người dùng chọn rồi chạy lại từ đầu, không suy ra từ phép trừ. Mục tiêu khoá thì không có phương án. */
export function tryDelay(data: AppData, today: ISODate, x: BuyInput, goals: PlannedGoal[], id: string, base = goalImpact(data, today, x, goals)): DelayTrial | undefined {
  const delay = base.goals.find((g) => g.id === id)?.delay;
  const goal = goals.find((g) => g.id === id);
  if (!delay?.ok || !goal?.state.plan) return undefined;
  const done = monthOf(delay.date) === monthOf(today) ? Math.max(0, goal.state.doneThisMonth ?? 0) : 0;
  const less = { ...goal.state.less, [delay.date]: goal.state.plan.amount - done - delay.after };
  const impact = goalImpact(data, today, x, goals.map((g) => (g.id === id ? { ...g, state: { ...g.state, less } } : g)));
  return { delay, less, impact, solved: impact.status === 'ok' || (impact.status === 'noPlan' && delay.after === 0) };
}
