/**
 * TASK-0021 Đợt 1 — MỘT bộ tính tiền cho cả app (Tổng quan, Dòng tiền, Thẻ, trợ lý).
 *
 * Nguyên tắc (Tran + Tèo chốt):
 * | Khoản                    | Có thể chi hôm nay | Dự báo              |
 * | Tiền mặt, tài khoản      | có                 | có                  |
 * | Lương chưa về            | không              | đúng ngày nhận      |
 * | Bạn chưa hẹn trả         | không              | không               |
 * | Bạn đã hẹn trả           | không              | kịch bản riêng      |
 * | Hạn mức thẻ              | không              | không               |
 * | Nợ thẻ (cả quá hạn)      | chừa ngay          | đúng hạn (quá hạn = hôm nay) |
 * | Cố định chưa trả         | chừa               | đúng ngày (nếu biết), không thì hôm nay |
 * | Tiết kiệm đã cam kết     | chừa               | hôm nay             |
 *
 * Quẹt thẻ: tiền tiêu tính vào ngân sách lúc quẹt; tiền mặt chỉ giảm lúc trả thẻ. Ở đây nợ thẻ trừ vào tiền đang có
 * một lần (chừa), trả thẻ là chuyển tiền (không phải chi) → không tính trùng.
 */
import { budgetReport, live, salaryState, monthOf, monthRange, sum, accountBalance } from './calc';
import { planFlows, savingReleased } from './goalBook';
import { heldForGoals, type HeldMoney } from './goalMoney';
import { cardReserves, isSaveCategory, saveGoal, type CardReserve } from './reserve';
import { refundBacks } from './refund';
import { splitsOf } from './split';
import type { Account, AppData, ISODate, PeriodKey } from './types';

export type FlowKind = 'card' | 'fixed' | 'saving' | 'salary' | 'promise' | 'refund';

export interface Flow {
  date: ISODate;
  kind: FlowKind;
  /** Tên hiển thị: tên thẻ, tên danh mục, tên người. */
  label: string;
  /** Luôn dương; `out` cho biết tiền ra hay vào. */
  amount: number;
  out: boolean;
  /** Nợ thẻ đã quá hạn (ngày gốc ở `due`). */
  overdue?: boolean;
  due?: ISODate;
  cardId?: string;
  period?: PeriodKey;
  categoryId?: string;
  /** Kỳ góp theo lịch của mục tiêu (TASK-0024). */
  goalId?: string;
  person?: string;
  /** Hoàn tiền đã duyệt (Đợt 3d.5): khoản chi gốc. Về thẻ thì có `cardId` / `period` (giảm số phải trả kỳ đó). */
  txId?: string;
  /** Khoản cố định chưa có ngày trả: ngày trong dự báo là giả định. */
  assumed?: boolean;
}

/** Ngày trả của khoản cố định: ngày đặt ở danh mục, không có thì theo khoản định kỳ cùng danh mục; chưa rõ = undefined. */
export function fixedDueDay(data: AppData, categoryId: string): number | undefined {
  const c = data.categories.find((x) => x.id === categoryId);
  if (c?.dueDay) return c.dueDay;
  return (data.recurring ?? []).find((x) => x.kind !== 'income' && x.categoryId === categoryId)?.day;
}

export interface Shortage {
  /** Ngày bắt đầu thiếu. */
  date: ISODate;
  /** Số thiếu cuối ngày đó. */
  amount: number;
  /** Thiếu nhiều nhất trước lần có tiền vào kế tiếp. */
  worst: number;
  /** Khoản làm bắt đầu thiếu. */
  cause: Flow;
}

export interface Cashflow {
  today: ISODate;
  month: PeriodKey;
  monthEnd: ISODate;
  /** Số ngày còn lại trong tháng, tính cả hôm nay. */
  daysLeft: number;
  /** Tiền đang có thật (ví + tài khoản, không tính thẻ, không tính người khác còn nợ). */
  cash: number;
  /** Chưa nhập số dư ví nào: tiền đang có lấy từ Cài đặt. */
  fromSettings: boolean;
  /** Cố định còn phải chi tháng này (không tính phần để dành). */
  fixed: number;
  /** Tổng nợ thẻ còn phải trả (mọi kỳ chưa xong, cả quá hạn và kỳ đang quẹt). */
  cards: number;
  /** Nợ thẻ đã quá hạn. */
  overdue: number;
  /** Để dành tháng này còn thiếu. */
  saving: number;
  /** Tiền mục tiêu còn nằm trong ví (P0-09). */
  setAway: number;
  /** Chi tiết: phần chắc chắn / ước tính, ví nào giữ, chỗ lệch với số dư. */
  held: HeldMoney;
  /** Tiền rảnh = tiền đang có − cố định − thẻ − để dành − đã cất. */
  free: number;
  /** Ngân sách ăn tiêu còn lại tháng này (undefined = chưa đặt). */
  budgetLeft?: number;
  /** Còn tiêu được cả tháng = số nhỏ hơn giữa tiền rảnh và ngân sách còn lại. */
  amount: number;
  limitedBy: 'cash' | 'budget';
  /** Có thể chi hôm nay = còn tiêu được ÷ số ngày còn lại (làm tròn xuống nghìn, âm thì 0). */
  perDay: number;
  /** Thẻ qua ngày chốt mà chưa xác nhận số sao kê. */
  pending: Account[];
  reserves: CardReserve[];
  goal: ReturnType<typeof saveGoal>;
  /** Lương còn chưa về trong tháng (theo Ngân sách), đúng ngày lương. */
  salary?: { date: ISODate; amount: number };
  /** Mọi khoản tiền ra / vào theo ngày (không gồm tiền người khác hẹn trả). */
  flows: Flow[];
  /** Tiền người khác đã hẹn ngày trả (chưa trễ hẹn): chỉ dùng cho kịch bản. */
  promised: Flow[];
  /** Ngày đầu tiên tiền không đủ (chưa tính tiền người khác hẹn trả). */
  shortage?: Shortage;
  /** Nếu mọi người trả đúng hẹn: còn thiếu không (undefined = hết thiếu). Chỉ có khi có người hẹn. */
  shortageIfPromised?: Shortage;
  /** Khoản bắt buộc đủ tiền nhưng chưa đủ cho để dành tháng (không phải nợ phải trả). */
  savingShort?: Shortage;
  /** Dự kiến còn lại cuối tháng: tiền đang có + lương − các khoản tới cuối tháng − ngân sách ăn tiêu còn lại. */
  endOfMonth: number;
  /** Ngân sách ăn tiêu còn lại dùng trong dự kiến cuối tháng (≥ 0). */
  flexLeft: number;
}

const days = (a: ISODate, b: ISODate) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const pad = (n: number) => String(n).padStart(2, '0');
/** Ngày `day` trong tháng `month` (tháng ngắn thì ngày cuối tháng). */
const dayIn = (month: PeriodKey, day: number) => {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${month}-${pad(Math.min(day, last))}`;
};

/** Khoản chưa đặt ngày trả bằng lương của tháng đó: tính là ngày sau ngày lương (không vượt cuối tháng). */
export const afterPay = (pay: ISODate): ISODate => dayIn(monthOf(pay), Number(pay.slice(8)) + 1);

/**
 * Đi từng khoản theo ngày; trả về ngày đầu tiên tiền âm.
 * `amount` = số thiếu cuối ngày đó; `worst` = thiếu nhiều nhất trước khi có tiền vào lại.
 */
export function firstShortage(start: number, flows: Flow[]): Shortage | undefined {
  let bal = start;
  let found: Shortage | undefined;
  for (const f of flows) {
    if (found && !f.out) return found;
    bal += f.out ? -f.amount : f.amount;
    if (bal < 0) {
      if (!found) found = { date: f.date, amount: -bal, worst: -bal, cause: f };
      else {
        if (f.date === found.date) found.amount = -bal;
        found.worst = Math.max(found.worst, -bal);
      }
    }
  }
  return found;
}

/** Sắp theo ngày; cùng ngày thì tiền ra trước tiền vào (tính phía an toàn). */
// Cùng ngày: hoàn về thẻ trước (làm giảm số phải trả của kỳ, không phải tiền vào ví), rồi khoản chi, rồi tiền vào.
const rank = (f: Flow) => (f.kind === 'refund' && f.cardId ? 0 : f.out ? 1 : 2);
const byDate = (a: Flow, b: Flow) => a.date.localeCompare(b.date) || rank(a) - rank(b);

/** Dòng tiền của các khoản hoàn đã duyệt, có ngày (chưa giới hạn theo số phải trả của kỳ thẻ: xem `capCardRefunds`). */
export const refundFlows = (data: AppData, today: ISODate): Flow[] =>
  refundBacks(data, today)
    // Không kéo ngày đã qua về hôm nay: khoản chưa về không được coi là tiền hôm nay (Đợt 3d.6).
    .filter((b) => b.status === 'counted' && !!b.date && b.date >= today)
    .map((b) => ({
      date: b.date!,
      kind: 'refund' as const,
      label: b.tx.merchant,
      amount: b.amount,
      out: false,
      txId: b.tx.id,
      ...(b.land.to === 'card' ? { cardId: b.tx.accountId, period: b.land.period, due: b.land.due } : {}),
    }));

/**
 * Hoàn về thẻ chỉ GIẢM số phải trả của kỳ đó, không bao giờ thành tiền vào ví (Đợt 3d.5 P0-2):
 * tổng hoàn một kỳ ≤ số phải trả kỳ đó (sao kê + trả góp). Phần vượt là dư có trên thẻ, không tính vào dòng tiền.
 */
export function capCardRefunds<T extends { kind: string; out: boolean; amount: number; cardId?: string; period?: PeriodKey }>(flows: T[]): T[] {
  const key = (f: T) => `${f.cardId}|${f.period}`;
  const room = new Map<string, number>();
  for (const f of flows) if (f.out && f.cardId && f.period) room.set(key(f), (room.get(key(f)) ?? 0) + f.amount);
  return flows.flatMap((f) => {
    if (f.kind !== 'refund' || !f.cardId) return [f];
    const left = room.get(key(f)) ?? 0;
    const amount = Math.min(f.amount, left);
    room.set(key(f), left - amount);
    return amount > 0 ? [{ ...f, amount }] : [];
  });
}

/** `held`: thử với số tiền mục tiêu khác (kịch bản chưa xác minh), không đổi dữ liệu. */
export interface CashflowOptions {
  held?: number;
  /** Cộng / trừ thêm vào tiền đang có: mua thử khi tiền lấy từ Cài đặt, không có ví nào để trừ (P0-10). */
  cashDelta?: number;
  /** Bỏ lịch góp mục tiêu (nơi gọi tự cộng lịch riêng). */
  noPlans?: boolean;
}

export function cashflow(data: AppData, today: ISODate, opt: CashflowOptions = {}): Cashflow {
  const month = monthOf(today);
  const monthEnd = monthRange(month).end;
  const daysLeft = days(today, monthEnd) + 1;
  const tracked = data.accounts.filter((a) => a.kind !== 'credit' && a.balanceAdjust !== undefined);
  const cash = (tracked.length ? sum(tracked.map((a) => accountBalance(data, a.id, today))) : data.settings.cashOnHand) + (opt.cashDelta ?? 0);
  const r = budgetReport(data, month);
  const cat = new Map(data.categories.map((c) => [c.id, c]));
  const saveIds = new Set(data.categories.filter(isSaveCategory).map((c) => c.id));
  // Ngày trả cố định: ngày đặt ở danh mục / khoản định kỳ; chưa rõ thì giả định phải chừa ngay hôm nay (ghi rõ `assumed`).
  const when = (categoryId: string) => {
    const d = fixedDueDay(data, categoryId);
    const date = d ? dayIn(month, d) : today;
    return date < today ? today : date;
  };

  const flows: Flow[] = [];
  const fixedRows = r.rows.filter((x) => cat.get(x.categoryId)?.kind === 'fixed' && !saveIds.has(x.categoryId) && x.remaining > 0 && !data.settings.fixedSkip?.[month]?.includes(x.categoryId));
  for (const x of fixedRows)
    flows.push({ date: when(x.categoryId), kind: 'fixed', label: cat.get(x.categoryId)?.name ?? '', amount: x.remaining, out: true, categoryId: x.categoryId, assumed: !fixedDueDay(data, x.categoryId) || undefined });
  const fixed = sum(fixedRows.map((x) => x.remaining));

  const goal = saveGoal(data, month);
  // Đã đồng ý góp ít đi một kỳ (TASK-0022 22A): phần ấy thôi chừa.
  const released = opt.noPlans ? 0 : savingReleased(data, today, month, goal.missing);
  const saveLeft = goal.missing - released;
  let cut = released;
  for (const l of goal.lines) {
    const need = Math.max(0, l.target - l.done);
    const left = need - Math.min(cut, need);
    cut -= need - left;
    if (left > 0) flows.push({ date: today, kind: 'saving', label: cat.get(l.categoryId)?.name ?? '', amount: left, out: true, categoryId: l.categoryId });
  }

  // Lịch góp mục tiêu tháng này (TASK-0024): chỉ phần ngân sách Để dành chưa che, đúng ngày góp.
  const plans = opt.noPlans ? [] : planFlows(data, today, month, saveLeft);
  for (const p of plans) flows.push({ date: p.date, kind: 'saving', label: p.name, amount: p.amount, out: true, goalId: p.goalId });

  const reserves = cardReserves(data, today);
  for (const res of reserves)
    for (const p of res.periods) {
      const overdue = p.due < today;
      flows.push({ date: overdue ? today : p.due, kind: 'card', label: res.card.name, amount: p.left, out: true, overdue, due: p.due, cardId: res.card.id, period: p.period });
    }
  const cards = sum(reserves.map((x) => x.left));
  const overdue = sum(flows.filter((f) => f.overdue).map((f) => f.amount));

  // Lương tháng này chưa về (chỉ tính khoản thu thuộc danh mục lương): chưa tới ngày lương, hoặc người dùng xác nhận "chưa nhận".
  const sal = salaryState(data, today);
  const salary = sal.left > 0 ? { date: sal.flowDate, amount: sal.left } : undefined;
  if (salary) flows.push({ date: salary.date, kind: 'salary', label: '', amount: salary.amount, out: false });
  // Hoàn tiền ĐÃ DUYỆT, có ngày dự kiến chưa qua (Đợt 3d.5): về ví = tiền vào đúng ngày; về thẻ = giảm số phải trả ở hạn kỳ bị trừ.
  // Chờ hoàn (chưa duyệt), quá ngày dự kiến, chưa rõ ngày, kỳ đến hạn trước ngày hoàn, sao kê đã gồm / chưa rõ đã gồm: không tính.
  flows.push(...refundFlows(data, today));
  flows.splice(0, flows.length, ...capCardRefunds(flows));
  flows.sort(byDate);

  // Tiền mục tiêu còn nằm trong ví, giữ qua các tháng tới khi rút (P0-09).
  const held = heldForGoals(data, today);
  const setAway = opt.held ?? held.est;
  const saving = saveLeft + sum(plans.map((p) => p.amount));
  const free = cash - fixed - cards - saving - setAway;

  const flex = [...r.rows, ...r.unbudgeted].filter((x) => cat.get(x.categoryId)?.kind === 'spend');
  const limit = sum(flex.map((x) => x.limit));
  const budgetLeft = limit > 0 ? limit - sum(flex.map((x) => x.spent)) : undefined;
  const limitedBy = budgetLeft !== undefined && budgetLeft < free ? 'budget' : 'cash';
  const amount = limitedBy === 'budget' ? budgetLeft! : free;
  const perDay = amount > 0 ? Math.floor(amount / daysLeft / 1000) * 1000 : 0;

  const start = cash - setAway;
  // Thiếu tiền khoản BẮT BUỘC (thẻ, cố định) tách khỏi thiếu tiền để dành (mục tiêu, không bắt buộc).
  const shortage = firstShortage(start, flows.filter((f) => f.kind !== 'saving'));
  const withSaving = firstShortage(start, flows);
  const savingShort = !shortage && withSaving ? withSaving : undefined;

  // Kịch bản: người đã hẹn ngày trả (chưa trễ) trả đúng hẹn.
  const promises = data.settings.promises ?? {};
  const owedBy = new Map<string, number>();
  for (const t of live(data)) {
    if (t.kind === 'borrow') continue;
    for (const s of splitsOf(t)) if (s.amount > s.paid && promises[s.person] && promises[s.person] >= today) owedBy.set(s.person, (owedBy.get(s.person) ?? 0) + s.amount - s.paid);
  }
  const promised: Flow[] = [...owedBy].map(([person, v]) => ({ date: promises[person], kind: 'promise', label: '', amount: v, out: false, person }));
  const shortageIfPromised = promised.length ? firstShortage(start, [...flows, ...promised].sort(byDate)) : undefined;

  const flexLeft = Math.max(0, budgetLeft ?? 0);
  const endOfMonth = start + sum(flows.filter((f) => f.date <= monthEnd).map((f) => (f.out ? -f.amount : f.amount))) - flexLeft;

  return {
    today,
    month,
    monthEnd,
    daysLeft,
    cash,
    fromSettings: !tracked.length,
    fixed,
    cards,
    overdue,
    saving,
    setAway,
    held,
    free,
    budgetLeft,
    amount,
    limitedBy,
    perDay,
    pending: reserves.filter((x) => x.unconfirmed).map((x) => x.card),
    reserves,
    goal,
    salary,
    flows,
    promised,
    shortage,
    savingShort,
    shortageIfPromised,
    endOfMonth,
    flexLeft,
  };
}
