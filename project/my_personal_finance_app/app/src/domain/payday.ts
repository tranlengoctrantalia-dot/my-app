/**
 * Tiền tới ngày lương, chia lương, cuối kỳ (TASK-0026). Chỉ đọc `cashflow` / `forecast`, không ghi gì.
 * Không bao giờ coi lương sắp tới là đã về: số "tới ngày lương" chỉ dùng tiền đang có thật.
 */
import { monthOf, monthRange, periodInfo, salaryState, shiftPeriod, sum, budgetReport } from './calc';
import { withPurchase, type BuyInput } from './canbuy';
import { cashDeltaOf } from './goalImpact';
import { cashflow, firstShortage, type Cashflow, type Flow } from './cashflow';
import { forecast, type ForecastFlow } from './forecast';
import { shareSurplus } from './goalFit';
import { isSaveCategory } from './reserve';
import type { AppData, ISODate, PeriodKey, SalaryPlan } from './types';

const DAY = 86_400_000;
export const daysTo = (from: ISODate, to: ISODate) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const salaryDay = (data: AppData, month: PeriodKey): ISODate => periodInfo(month, data.settings).salary;

/** Ngày lương kế tiếp. Lương tháng này đã về, đã qua ngày hoặc chưa rõ ngày thì tính tới ngày lương tháng sau. */
export function nextPayday(data: AppData, today: ISODate): ISODate {
  const s = salaryState(data, today);
  if (s.status === 'upcoming' || s.status === 'pending') return s.flowDate;
  if (s.status === 'noBudget' && s.date > today && s.got === 0) return s.date;
  return salaryDay(data, shiftPeriod(monthOf(today), 1));
}

export interface UntilPayday {
  date: ISODate;
  days: number;
  /** Tổng tiêu thêm được từ nay tới trước ngày lương, vẫn đủ mọi khoản phải trả đã biết. */
  room: number;
  /** Thiếu bao nhiêu để qua được tới ngày lương (0 = đủ). */
  missing: number;
  /** Trong số thiếu: phần chỉ thiếu để chừa thẻ đến hạn từ ngày lương trở đi. Tới ngày lương vẫn đủ, nên phải nói khác. */
  missingLate: number;
  /** Như `room` nhưng không chặn ở 0: âm = thiếu. */
  left: number;
  /** Như `left` nhưng chừa luôn các khoản đến hạn sau ngày lương (dùng để đề xuất tiền dư, thận trọng hơn). */
  strict: number;
  /** Phần thật sự trừ: các khoản tới hạn trước ngày lương. */
  before: { cards: number; fixed: number; saving: number };
  /** Giữ lại vì lương sắp tới không đủ trả hết các khoản sau đó. */
  lateNeed: number;
  /** Khoản tháng sau rơi vào trước ngày lương: phải trả bằng tiền đang có. */
  later: ForecastFlow[];
}

/**
 * Tiền đang có − các khoản tới hạn TRƯỚC ngày lương (thẻ, cố định, để dành, tiền mục tiêu đang giữ, khoản tháng sau rơi vào trước ngày lương).
 * Khoản tới hạn từ ngày lương trở đi trả bằng lương; chỉ giữ lại phần mà lương đó không đủ trả (`lateNeed`).
 * Không rõ mức lương: giữ hết như trước. Lương sắp tới không bao giờ được cộng vào số tiêu được.
 */
export function untilPayday(data: AppData, today: ISODate, sp: Cashflow = cashflow(data, today)): UntilPayday {
  const date = nextPayday(data, today);
  const month = monthOf(today);
  const next = salaryDay(data, shiftPeriod(monthOf(date), 1));
  const flows = forecast(data, today, monthOf(next)).flows;
  const must = (f: ForecastFlow) => f.out && (f.kind === 'card' || f.kind === 'fixed' || f.kind === 'installment');
  const later = monthOf(date) === month ? [] : flows.filter((f) => f.month > month && f.date < date && ((must(f) && f.kind !== 'card') || (f.out && f.kind === 'saving' && !!f.goalId)));
  const strict = sp.free - sum(later.map((f) => f.amount));
  const pay = sum(flows.filter((f) => f.kind === 'salary' && f.date >= date && f.date < next).map((f) => f.amount));
  // Đã nằm trong `sp.free` nhưng tới ngày lương mới phải trả. Để dành theo ngân sách của tháng còn chờ lương cũng lấy từ lương đó.
  // Cố định chưa đặt ngày cũng vậy, để số không tụt khi vừa sang tháng mới mà lương chưa về.
  const waiting = monthOf(date) === month;
  const isLate = (f: Pick<ForecastFlow, 'kind' | 'date' | 'out' | 'goalId' | 'assumed'>) => pay > 0 && f.out && (f.date >= date || (waiting && ((f.kind === 'saving' && !f.goalId) || (f.kind === 'fixed' && !!f.assumed))));
  const late = (kind: Flow['kind']) => sum(sp.flows.filter((f) => f.kind === kind && isLate(f)).map((f) => f.amount));
  const [cards, fixed, saving] = [late('card'), late('fixed'), late('saving')];
  const released = cards + fixed + saving;
  const lateNeed = pay > 0 ? Math.min(released, Math.max(0, sum(flows.filter((f) => must(f) && (f.date >= date || isLate(f)) && f.date < next).map((f) => f.amount)) - pay)) : 0;
  const left = strict + released - lateNeed;
  // Thiếu tiền khoản bắt buộc trước ngày lương (không xét khoản trả bằng lương).
  const short = pay > 0 ? firstShortage(sp.cash - sp.setAway, sp.flows.filter((f) => f.kind !== 'saving' && f.date < date && !isLate(f))) : sp.shortage;
  const soon = short?.amount ?? 0;
  const missing = Math.max(0, -left, soon);
  // Không rõ lương: vẫn tách phần chỉ thiếu để trả thẻ tới hạn sau ngày lương.
  const lateCards = pay > 0 ? lateNeed : sum(sp.flows.filter((f) => f.kind === 'card' && f.out && f.date >= date).map((f) => f.amount));
  const early = Math.max(0, -(left + lateCards), short && short.date < date ? short.amount : 0);
  return {
    date,
    days: daysTo(today, date),
    room: soon > 0 ? 0 : Math.max(0, left),
    missing,
    missingLate: Math.max(0, missing - early),
    left,
    strict: sp.shortage ? Math.min(0, strict) : strict,
    before: { cards: sp.cards - cards, fixed: sp.fixed - fixed, saving: sp.saving - saving },
    lateNeed,
    later,
  };
}

/**
 * Có thật sự thiếu tiền khoản bắt buộc tới hết ngày `until` không, tính cả lương sắp tới: thiếu trước ngày lương, hoặc lương về vẫn không đủ.
 * Dùng để không báo đỏ khoản mà lương trả được.
 */
export function reallyShort(data: AppData, today: ISODate, until: ISODate, sp: Cashflow = cashflow(data, today)): boolean {
  const u = untilPayday(data, today, sp);
  if (u.missing > 0) return true;
  const end = until > u.date ? until : u.date;
  const fc = forecast(data, today, monthOf(end));
  let bal = fc.start;
  const byDay = new Map<ISODate, number>();
  for (const f of fc.flows) {
    if (f.kind === 'saving' || f.kind === 'flex' || f.date > end) continue;
    bal += f.out ? -f.amount : f.amount;
    byDay.set(f.date, bal);
  }
  return [...byDay].some(([d, b]) => d >= u.date && b < 0);
}

/** Mua khoản này (ví hay thẻ) thì vượt "Tiêu được tới ngày lương" bao nhiêu: phần đó chỉ đủ khi lương sắp tới về đúng hẹn. */
export function overUntil(data: AppData, today: ISODate, x: BuyInput): { date: ISODate; amount: number } | undefined {
  const before = untilPayday(data, today);
  const spent = cashflow(data, today).free - cashflow(withPurchase(data, today, x), today, { cashDelta: cashDeltaOf(data, x) }).free;
  const amount = Math.min(spent, spent - before.left);
  return amount > 0 ? { date: before.date, amount } : undefined;
}

/* ---------- Chia lương ---------- */

export interface SalaryWindow {
  period: PeriodKey;
  /** Ngày lương của kỳ này, và ngày lương kế tiếp (không gồm). */
  date: ISODate;
  to: ISODate;
  /** Lương đã ghi trong app hoặc đã nằm trong số dư. */
  arrived: boolean;
  pay: number;
}

const BEFORE = 3;
const AFTER = 7;

/** Đang quanh ngày lương (trước 3 ngày, sau 7 ngày) và có mức lương dự kiến thì mới gợi ý chia. */
export function salaryWindow(data: AppData, today: ISODate): SalaryWindow | undefined {
  const month = monthOf(today);
  const s = salaryState(data, today);
  const next = shiftPeriod(month, 1);
  const inside = (date: ISODate) => daysTo(today, date) <= BEFORE && daysTo(date, today) <= AFTER;
  if (s.expected > 0 && s.status !== 'none' && inside(s.flowDate))
    return { period: month, date: s.flowDate, to: salaryDay(data, next), arrived: s.status === 'received' || s.status === 'inBalance', pay: s.status === 'received' ? s.got : s.expected };
  const income = budgetReport(data, next).income;
  if (income > 0 && inside(salaryDay(data, next))) return { period: next, date: salaryDay(data, next), to: salaryDay(data, shiftPeriod(next, 1)), arrived: false, pay: income };
  return undefined;
}

export interface SplitItem {
  key: string;
  amount: number;
  /** Khoản sắp tới (dùng tên của dòng tiền), hoặc phần đã trả / đã góp từ ngày lương. */
  flow?: ForecastFlow;
  done?: 'paid' | 'saved';
}

/** Đề xuất: phải trả tới ngày lương sau · để dành và mục tiêu · còn lại để sinh hoạt. Mỗi khoản cố định, để dành chỉ tính một lần trong kỳ. */
export function proposeSplit(data: AppData, today: ISODate, w: SalaryWindow): { must: SplitItem[]; want: SplitItem[] } {
  const from = w.date > today ? w.date : today;
  const own = monthOf(w.date);
  const flows = forecast(data, today, monthOf(w.to)).flows.filter((f) => {
    if (!f.out || f.kind === 'flex' || f.kind === 'refund' || f.kind === 'owed') return false;
    // Không rõ ngày (cố định) hoặc để dành theo ngân sách: tính theo tháng của kỳ lương, để không lấy hai tháng vào một kỳ.
    if ((f.kind === 'fixed' && f.assumed) || (f.kind === 'saving' && !f.goalId)) return f.month === own;
    return f.date >= from && f.date < w.to;
  });
  const item = (f: ForecastFlow, i: number): SplitItem => ({ key: `${f.kind}:${f.goalId ?? f.categoryId ?? f.cardId ?? f.label}:${f.date}:${i}`, amount: f.amount, flow: f });
  const must = flows.filter((f) => f.kind !== 'saving').map(item);
  const want = flows.filter((f) => f.kind === 'saving').map(item);
  if (w.date <= today) {
    const cat = new Map(data.categories.map((c) => [c.id, c]));
    const credit = new Set(data.accounts.filter((a) => a.kind === 'credit').map((a) => a.id));
    const since = data.transactions.filter((t) => !t.cancelled && t.date >= w.date && t.date <= today);
    const isFixed = (id: string) => cat.get(id)?.kind === 'fixed' && !isSaveCategory(cat.get(id)!);
    const paid = sum(
      since.map((t) => (t.kind === 'transfer' ? (t.toAccountId && credit.has(t.toAccountId) && !credit.has(t.accountId) ? t.amount : 0) : !t.kind && !credit.has(t.accountId) && isFixed(t.categoryId) ? t.myShare : 0)),
    );
    const saved = sum((data.goals ?? []).flatMap((g) => g.deposits.filter((d) => !d.opening && d.date >= w.date && d.date <= today).map((d) => d.amount)));
    if (paid > 0) must.unshift({ key: 'paid', amount: paid, done: 'paid' });
    if (saved > 0) want.unshift({ key: 'saved', amount: saved, done: 'saved' });
  }
  return { must, want };
}

export const planLiving = (p: Pick<SalaryPlan, 'pay' | 'must' | 'want'>) => p.pay - p.must - p.want;
export const salaryPlanOf = (data: AppData, period: PeriodKey) => data.salaryPlans?.find((p) => p.period === period);
/** Kế hoạch đã lưu − lịch thật lúc này (khoản phải trả, lịch góp). Kế hoạch không đổi lịch, nên lệch thì phải nói; 0 = khớp. */
export function planGap(data: AppData, today: ISODate, w: SalaryWindow, p: Pick<SalaryPlan, 'must' | 'want'>): { must: number; want: number } {
  const s = proposeSplit(data, today, w);
  return { must: p.must - sum(s.must.map((x) => x.amount)), want: p.want - sum(s.want.map((x) => x.amount)) };
}
/** Kỳ lương của kế hoạch đã lưu. */
export const windowOfPlan = (p: SalaryPlan, today: ISODate): SalaryWindow => ({ period: p.period, date: p.date, to: p.to, arrived: p.date <= today, pay: p.pay });
/** Kế hoạch đang chạy: kỳ lương có chứa hôm nay. */
export const activePlan = (data: AppData, today: ISODate) => data.salaryPlans?.find((p) => p.date <= today && today < p.to);

export const saveSalaryPlan = (data: AppData, plan: SalaryPlan): AppData => ({
  ...data,
  salaryPlans: [plan, ...(data.salaryPlans ?? []).filter((p) => p.period !== plan.period)].sort((a, b) => b.period.localeCompare(a.period)).slice(0, 24),
});
export const dropSalaryPlan = (data: AppData, period: PeriodKey): AppData => {
  const left = (data.salaryPlans ?? []).filter((p) => p.period !== period);
  const { salaryPlans: _old, ...rest } = data;
  return left.length ? { ...rest, salaryPlans: left } : rest;
};

/* ---------- Cuối kỳ ---------- */

const END_DAYS = 5;

/**
 * Tiền dư khi sắp tới ngày lương: tiêu được tới ngày lương − ăn tiêu còn dự kiến tới hôm đó (ngân sách tháng này còn lại,
 * và phần ngân sách tháng sau theo số ngày). Chưa đặt ngân sách ăn tiêu thì không biết còn tiêu bao nhiêu: không đề xuất.
 */
export function surplus(data: AppData, today: ISODate, sp: Cashflow = cashflow(data, today)): { amount: number; date: ISODate; share: { goalId: string; amount: number }[] } | undefined {
  const u = untilPayday(data, today, sp);
  if (u.days < 1 || u.days > END_DAYS || sp.budgetLeft === undefined || u.strict <= 0) return undefined;
  const month = monthOf(u.date);
  const flex = month === monthOf(today) ? 0 : sum(forecast(data, today, month).flows.filter((f) => f.kind === 'flex' && f.month === month).map((f) => f.amount));
  const early = Math.ceil((flex * (Number(u.date.slice(8)) - 1)) / Number(monthRange(month).end.slice(8)));
  const amount = Math.floor((u.strict - Math.max(0, sp.flexLeft) - early) / 1000) * 1000;
  if (amount <= 0) return undefined;
  const share = shareSurplus(data, today, amount);
  return share.length ? { amount, date: u.date, share } : undefined;
}
