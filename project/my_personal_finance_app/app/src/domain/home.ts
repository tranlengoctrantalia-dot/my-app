/**
 * Trang "Hôm nay" (TASK-0021 Đợt 3a): tách số "Dự kiến cuối tháng" thành từng phần, và gom các việc cần xử lý.
 * Chỉ đọc kết quả của `cashflow` / `cardReserves`, không đổi cách tính.
 */
import { owedIncoming } from './advice';
import { salaryState, sum } from './calc';
import { goalSaved } from './goals';
import { refundCover, refundPending } from './refund';
import type { Cashflow, Flow, Shortage } from './cashflow';
import type { CardReserve } from './reserve';
import type { Account, AppData, ISODate, PeriodKey } from './types';

export interface EndOfMonth {
  cash: number;
  /** Đã cất vào Mục tiêu mà chưa trừ ví (trừ ra). */
  setAway: number;
  /** Tiền vào dự kiến tới cuối tháng (lương chưa về…). */
  income: number;
  fixed: number;
  /** Các kỳ thẻ đến hạn tới cuối tháng (gồm quá hạn). */
  cards: number;
  cardFlows: Flow[];
  saving: number;
  /** Khoản ra khác (nếu có). */
  other: number;
  /** Ngân sách ăn tiêu còn lại, coi như sẽ tiêu hết. */
  flex: number;
  total: number;
}

/** Tách `cashflow().endOfMonth` thành từng phần; tổng các phần = `endOfMonth`. */
export function endOfMonthParts(sp: Cashflow): EndOfMonth {
  const inMonth = sp.flows.filter((f) => f.date <= sp.monthEnd);
  const outOf = (kind: Flow['kind']) => sum(inMonth.filter((f) => f.out && f.kind === kind).map((f) => f.amount));
  const cardFlows = inMonth.filter((f) => f.out && f.kind === 'card');
  const income = sum(inMonth.filter((f) => !f.out).map((f) => f.amount));
  const fixed = outOf('fixed');
  const cards = sum(cardFlows.map((f) => f.amount));
  const saving = outOf('saving');
  const other = sum(inMonth.filter((f) => f.out && f.kind !== 'fixed' && f.kind !== 'card' && f.kind !== 'saving').map((f) => f.amount));
  const total = sp.cash - sp.setAway + income - fixed - cards - saving - other - sp.flexLeft;
  return { cash: sp.cash, setAway: sp.setAway, income, fixed, cards, cardFlows, saving, other, flex: sp.flexLeft, total };
}

/** Tiền để riêng / chưa về: hiện cho biết, KHÔNG cộng vào tiền hiện có hay Dự kiến cuối tháng (Đợt 3d.2). */
export interface Aside {
  /** Quỹ dự phòng / mục tiêu đã để riêng. */
  fund: number;
  /** Tiền ứng hộ, người khác còn nợ mình (công nợ phải thu). */
  owed: number;
  /** Tiền chờ hoàn (không phải công nợ). */
  refund: number;
}

export function moneyAside(data: AppData, today: ISODate): Aside {
  return {
    fund: sum((data.goals ?? []).map(goalSaved)),
    owed: sum(owedIncoming(data, today).map((x) => x.amount)),
    refund: refundPending(data),
  };
}

/**
 * Loại thiếu tiền khoản bắt buộc (Đợt 3d.3, sửa 3d.4):
 * - `kind`: `now` = thiếu ngay hôm nay, `later` = dự kiến thiếu vào `date`.
 * - `cover`: `timed` = tiền ứng hộ đã hẹn ngày + hoàn tiền chắc về trước ngày thiếu, đủ bù → "Thiếu tạm do chờ thu hồi";
 *   `undated` = thu hồi được thì đủ nhưng chưa rõ ngày → cảnh báo; `late` = chỉ đủ nếu tính cả khoản quá hẹn / hoàn quá ngày dự kiến;
 *   `after` = thu hồi đủ nhưng hẹn về SAU ngày thiếu (vd. hẹn trả tháng sau, hoàn trừ vào kỳ thẻ sau) → ngày đó vẫn thiếu;
 *   `none` = vẫn thiếu dù thu hồi toàn bộ.
 * - Hoàn tiền: quá ngày dự kiến (`late`) hoặc về sau ngày thiếu (vd. trừ vào kỳ thẻ sau, `after`) KHÔNG tính là nguồn bù.
 * - `timedIn`: số chắc về trước ngày thiếu; `lateRefund`: tiền hoàn quá ngày dự kiến; `afterRefund`: tiền hoàn về sau ngày thiếu.
 */
export function shortKind(
  sp: Cashflow,
  aside: Aside,
  data?: AppData,
):
  | { kind: 'now' | 'later'; date: ISODate; amount: number; cover: 'timed' | 'undated' | 'late' | 'after' | 'none'; timedIn: number; possible: number; lateRefund: number; lateOwed: number; afterRefund: number; afterOwed: number; afterDate?: ISODate; temporary: boolean }
  | undefined {
  const s = sp.shortage;
  if (!s) return undefined;
  const owed = data ? owedIncoming(data, sp.today) : [];
  const owedSum = (f: (x: (typeof owed)[number]) => boolean) => sum(owed.filter(f).map((x) => x.amount));
  // Tiền ứng hộ: đã hẹn trước ngày thiếu = chắc; chưa hẹn = chưa rõ; hẹn đã qua mà chưa trả = quá hẹn; hẹn sau ngày thiếu = về sau.
  const owedTimed = owedSum((x) => x.promised && !x.late && x.date <= s.date);
  const owedUndated = data ? owedSum((x) => !x.promised) : aside.owed;
  const owedLate = owedSum((x) => x.late);
  const owedAfter = owedSum((x) => x.promised && !x.late && x.date > s.date);
  const refunds = data ? data.transactions.filter((t) => !t.cancelled && t.refund?.status === 'pending') : [];
  const by = (k: ReturnType<typeof refundCover>) => sum(refunds.filter((t) => refundCover(data!, t, sp.today, s.date) === k).map((t) => t.refund!.amount));
  const refundTimed = data ? by('timed') : 0;
  const refundUndated = data ? by('undated') : aside.refund;
  const lateRefund = data ? by('late') : 0;
  const afterRefund = data ? by('after') : 0;
  const timedIn = owedTimed + refundTimed;
  // Có thể về kịp: chắc về + chưa rõ ngày. Không gồm quá hẹn / quá ngày dự kiến, không gồm khoản về sau ngày thiếu.
  const possible = timedIn + owedUndated + refundUndated;
  const late = owedLate + lateRefund;
  const after = owedAfter + afterRefund;
  // Ngày sớm nhất khoản "về sau" thật sự về (để nói rõ: hẹn trả ngày X).
  const afterDate = owed.filter((x) => x.promised && !x.late && x.date > s.date).map((x) => x.date).sort()[0];
  const cover =
    timedIn >= s.amount ? 'timed' : possible >= s.amount ? 'undated' : possible + late >= s.amount ? 'late' : possible + late + after >= s.amount ? 'after' : 'none';
  // Số thiếu ở ngày bắt đầu thiếu (cùng số với trang chủ).
  return { kind: s.date <= sp.today ? 'now' : 'later', date: s.date, amount: s.amount, cover, timedIn, possible, lateRefund, lateOwed: owedLate, afterRefund, afterOwed: owedAfter, afterDate, temporary: cover === 'timed' };
}

/**
 * Vì sao số thiếu ở ngày thiếu khác số âm cuối tháng (P1-9). Số thiếu chỉ xét khoản bắt buộc, nên phần chênh là:
 * khoản để dành (góp quỹ) trong tháng + các khoản bắt buộc sau ngày thiếu + chi tiêu dự kiến còn lại.
 */
export function shortGap(sp: Cashflow, short: { date: ISODate }): { after: Flow[]; flex: number } {
  const after = sp.flows.filter((f) => f.date <= sp.monthEnd && (f.kind === 'saving' || f.date > short.date));
  return { after, flex: sp.flexLeft };
}

/**
 * Lương cần người dùng để ý: qua ngày lương mà chưa ghi đủ (hỏi), ngày hẹn đã qua (hỏi lại), hoặc chưa rõ ngày về (nhắc nhẹ).
 * Không tự cộng vào dự báo. `amount` = phần chưa về.
 */
export function salaryMissing(data: AppData, today: ISODate): { date: ISODate; amount: number; got: number; state: 'ask' | 'late' | 'unknown' } | undefined {
  const s = salaryState(data, today);
  if (s.status === 'unconfirmed') return { date: s.date, amount: s.rest, got: s.got, state: s.late ? 'late' : 'ask' };
  if (s.status === 'pendingUnknown') return { date: s.date, amount: s.rest, got: s.got, state: 'unknown' };
  return undefined;
}

export type Todo =
  /**
   * Thẻ quá hạn; `short` = còn thiếu bao nhiêu tiền thật để trả (gộp cảnh báo thiếu tiền cùng nghĩa vụ).
   * `periods` > 1: nhiều kỳ quá hạn, `amount` là tổng, `period` là kỳ cũ nhất → phải cho chọn kỳ khi trả.
   */
  | { kind: 'overdue'; card: Account; amount: number; period: PeriodKey; due: ISODate; periods: number; reserve: CardReserve; short?: number }
  | { kind: 'short'; shortage: Shortage }
  | { kind: 'salary'; date: ISODate; amount: number; got: number; state: 'ask' | 'late' | 'unknown' }
  | { kind: 'statement'; cards: Account[] }
  | { kind: 'late'; person: string; amount: number; date: ISODate }
  | { kind: 'saving'; shortage: Shortage }
  | { kind: 'remind' }
  | { kind: 'recap'; period: PeriodKey }
  | { kind: 'odd'; n: number };

/** Đỏ = rủi ro (thiếu tiền nghĩa vụ), cam = cần để ý, trung tính = nhắc. */
export const todoTone = (t: Todo): 'risk' | 'warn' | 'info' =>
  t.kind === 'overdue' || t.kind === 'short'
    ? 'risk'
    : t.kind === 'remind' || t.kind === 'recap' || t.kind === 'odd' || (t.kind === 'salary' && t.state === 'unknown')
      ? 'info'
      : 'warn';

/** Việc cần xử lý, gấp nhất trước. Cảnh báo thiếu tiền gắn vào dòng thẻ quá hạn nếu cùng một nghĩa vụ. */
export function todoList(data: AppData, sp: Cashflow, today: ISODate, extra: { remind?: boolean; recap?: PeriodKey; odd?: number } = {}): Todo[] {
  const out: Todo[] = [];
  let shortUsed = false;
  for (const r of sp.reserves) {
    if (r.overdueLeft <= 0) continue;
    const over = r.periods.filter((p) => p.overdue);
    const first = over[0];
    if (!first) continue;
    const s = sp.shortage;
    const same = !!s && !shortUsed && s.date === today && s.cause.kind === 'card' && s.cause.cardId === r.card.id && !!s.cause.overdue;
    if (same) shortUsed = true;
    out.push({ kind: 'overdue', card: r.card, amount: r.overdueLeft, period: first.period, due: first.due, periods: over.length, reserve: r, short: same ? s!.amount : undefined });
  }
  if (sp.shortage && !shortUsed) out.push({ kind: 'short', shortage: sp.shortage });
  const sal = salaryMissing(data, today);
  if (sal) out.push({ kind: 'salary', ...sal });
  if (sp.pending.length) out.push({ kind: 'statement', cards: sp.pending });
  const late = new Map<string, { amount: number; date: ISODate }>();
  for (const i of owedIncoming(data, today))
    if (i.late) {
      const x = late.get(i.person);
      late.set(i.person, { amount: (x?.amount ?? 0) + i.amount, date: x && x.date < i.date ? x.date : i.date });
    }
  for (const [person, x] of late) out.push({ kind: 'late', person, ...x });
  if (sp.savingShort) out.push({ kind: 'saving', shortage: sp.savingShort });
  if (extra.remind) out.push({ kind: 'remind' });
  if (extra.recap) out.push({ kind: 'recap', period: extra.recap });
  if (extra.odd) out.push({ kind: 'odd', n: extra.odd });
  return out;
}
