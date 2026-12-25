/**
 * TASK-0022 22A, TASK-0024: lịch góp mục tiêu và ngày đạt (chỉ tính toán, không ghi dữ liệu).
 * - Không có lịch góp thì không đoán từ hạn mục tiêu: trả `undefined`, màn hình ghi "Chưa đủ dữ liệu".
 * - Lấy bớt tiền góp: chỉ đúng một kỳ, không tự góp bù kỳ sau, người dùng chọn mục tiêu nào.
 */
import { monthOf, monthRange, shiftPeriod } from './calc';
import type { ISODate, PeriodKey } from './types';

/** Góp `amount` mỗi tháng vào ngày `day` (tháng ngắn thì lấy ngày cuối tháng), bắt đầu từ ngày `from`. */
export interface GoalPlan {
  amount: number;
  day: number;
  from: ISODate;
}

export interface GoalState {
  target: number;
  /** Đã có trong mục tiêu tới hôm nay. */
  saved: number;
  /** Đã góp trong tháng này: trừ vào kỳ góp tháng này. */
  doneThisMonth?: number;
  plan?: GoalPlan;
  /** Góp thêm dự kiến, một lần. */
  extras?: { date: ISODate; amount: number }[];
  /** Kỳ góp đã đồng ý góp ít đi. */
  less?: Record<ISODate, number>;
}

export interface Contribution {
  date: ISODate;
  amount: number;
  /** Tổng trong mục tiêu sau lần góp này. */
  total: number;
  /** Góp thêm một lần, không phải kỳ góp trong lịch. */
  extra?: true;
}

const dayIn = (month: PeriodKey, day: number): ISODate => {
  const end = monthRange(month).end;
  const date = `${month}-${String(Math.max(1, day)).padStart(2, '0')}`;
  return date > end ? end : date;
};
/** Chặn vòng lặp: lịch quá 100 năm coi như không đạt. */
const MAX_MONTHS = 1200;

/** Các lần góp từ hôm nay tới khi đủ số đích. `less` = số góp ít đi theo ngày. Kỳ đã qua ngày góp mà chưa góp thì không tự bù. */
export function contributions(g: GoalState, today: ISODate, less: Record<ISODate, number> = {}): Contribution[] {
  const plan = g.plan && g.plan.amount > 0 ? g.plan : undefined;
  if (g.saved >= g.target) return [];
  const out: Contribution[] = [];
  let total = g.saved;
  const put = (date: ISODate, planned: number, extra?: true) => {
    const amount = Math.min(Math.max(0, planned), g.target - total);
    if (amount <= 0) return;
    total += amount;
    out.push({ date, amount, total, ...(extra ? { extra } : {}) });
  };
  const extras = (g.extras ?? []).filter((x) => x.date >= today && x.amount > 0).sort((a, b) => a.date.localeCompare(b.date));
  const extraUntil = (date?: ISODate) => {
    while (extras.length && (!date || extras[0].date < date)) {
      const x = extras.shift()!;
      put(x.date, x.amount, true);
    }
  };
  const first = plan ? monthOf(plan.from > today ? plan.from : today) : '';
  for (let i = 0, m = first; plan && i < MAX_MONTHS && total < g.target; i++, m = shiftPeriod(m, 1)) {
    const date = dayIn(m, plan.day);
    if (date < today || date < plan.from) continue;
    extraUntil(date);
    put(date, plan.amount - (m === monthOf(today) ? Math.max(0, g.doneThisMonth ?? 0) : 0) - (g.less?.[date] ?? 0) - (less[date] ?? 0));
  }
  extraUntil();
  return out;
}

/** Ngày đạt mục tiêu theo lịch góp: hôm nay nếu đã đủ, `undefined` nếu chưa có lịch hoặc lịch không đạt được. */
export function reachDate(g: GoalState, today: ISODate, less?: Record<ISODate, number>): ISODate | undefined {
  if (!(g.target > 0)) return undefined;
  if (g.saved >= g.target) return today;
  const last = contributions(g, today, less).at(-1);
  return last && last.total >= g.target ? last.date : undefined;
}

export type DelayResult =
  | { ok: true; date: ISODate; before: number; after: number; reachBefore?: ISODate; reachAfter?: ISODate }
  /** `noPlan`: chưa có lịch góp · `noTurn`: không có kỳ góp nào kịp trước ngày thiếu · `tooSmall`: kỳ đó góp ít hơn số thiếu. */
  | { ok: false; reason: 'noPlan' | 'noTurn' | 'tooSmall'; max: number };

/**
 * Lấy `need` từ phần góp của mục tiêu này để bù chỗ thiếu ngày `shortOn`: chỉ kỳ góp gần ngày thiếu nhất, không muộn hơn ngày đó
 * (góp sau ngày thiếu thì bớt cũng không giúp được). Chỉ mô phỏng.
 */
export function delayFor(g: GoalState, today: ISODate, need: number, shortOn: ISODate): DelayResult {
  if (!g.plan || !(g.plan.amount > 0)) return { ok: false, reason: 'noPlan', max: 0 };
  const turn = contributions(g, today).filter((c) => !c.extra && c.date <= shortOn).at(-1);
  if (!turn) return { ok: false, reason: 'noTurn', max: 0 };
  if (need > turn.amount) return { ok: false, reason: 'tooSmall', max: turn.amount };
  const cut = Math.max(0, need);
  // Kỳ cuối có thể góp ít hơn mức tháng: quy số bớt về mức theo lịch để tính lại đúng.
  const full = g.plan.amount - (monthOf(turn.date) === monthOf(today) ? Math.max(0, g.doneThisMonth ?? 0) : 0) - (g.less?.[turn.date] ?? 0);
  const less = cut > 0 ? { [turn.date]: full - turn.amount + cut } : {};
  return { ok: true, date: turn.date, before: turn.amount, after: turn.amount - cut, reachBefore: reachDate(g, today), reachAfter: reachDate(g, today, less) };
}

/**
 * Quan hệ giữa lịch góp và ngân sách Để dành, do người dùng chọn: `inBudget` = ngân sách đã gồm khoản góp này,
 * `separate` = khoản riêng ngoài ngân sách. Bỏ trống = chưa chọn: không đoán, trả về hai đầu `low` / `high`.
 */
export type BudgetLink = 'inBudget' | 'separate';

export interface SaveNeed {
  /** Khoản góp đã nằm trong ngân sách Để dành còn lại. */
  covered: number;
  /** Khoản góp thuộc ngân sách nhưng ngân sách không đủ che: phải chừa thêm. */
  uncovered: number;
  /** Khoản góp riêng: chừa thêm đủ số. */
  separate: number;
  /** Tổng cần chừa nếu khoản chưa chọn quan hệ nằm trong / nằm ngoài ngân sách. Bằng nhau = chắc chắn. */
  low: number;
  high: number;
  /** Mục tiêu chưa chọn quan hệ mà câu trả lời làm đổi tổng. */
  ask: string[];
}

/** Cần chừa bao nhiêu trong một tháng cho Để dành và các lịch góp, không cộng trùng. `budgetLeft` = Để dành tháng đó còn thiếu. */
export function saveNeed(budgetLeft: number, dues: { id: string; due: number; link?: BudgetLink }[]): SaveNeed {
  const total = (l?: BudgetLink) => dues.filter((d) => d.link === l).reduce((a, d) => a + Math.max(0, d.due), 0);
  const budget = Math.max(0, budgetLeft);
  const inside = total('inBudget');
  const separate = total('separate');
  const unknown = total(undefined);
  const extra = (v: number) => Math.max(0, v - budget);
  const low = budget + extra(inside + unknown) + separate;
  const high = budget + extra(inside) + separate + unknown;
  return {
    covered: Math.min(budget, inside),
    uncovered: extra(inside),
    separate,
    low,
    high,
    ask: low === high ? [] : dues.filter((d) => !d.link && d.due > 0).map((d) => d.id),
  };
}
