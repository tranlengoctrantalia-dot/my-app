/**
 * Trang "Hôm nay" (TASK-0021 Đợt 3a): tách số "Dự kiến cuối tháng" thành từng phần, và gom các việc cần xử lý.
 * Chỉ đọc kết quả của `cashflow` / `cardReserves`, không đổi cách tính.
 */
import { owedIncoming } from './advice';
import { monthOf, salaryState, sum } from './calc';
import { goalSaved } from './goals';
import { heldForGoals } from './goalMoney';
import { refundBacks, refundChecks, refundPending, type BackStatus } from './refund';
import type { Cashflow, Flow, Shortage } from './cashflow';
import { forecast } from './forecast';
import { coverAsks, fixedAsks, settledAsks, type CoverAsk, type FixedAsk, type SettledAsk } from './monthly';
import type { CardReserve } from './reserve';
import { accountState, leftChecks, openAsks, outsideGuesses } from './marks';
import { reallyShort, daysTo, salaryPlanOf, salaryWindow, type SalaryWindow } from './payday';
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
  /** Hoàn tiền đã duyệt về ví tới cuối tháng (Đợt 3d.5). */
  refundWallet: number;
  /** Hoàn tiền đã duyệt về thẻ, giảm số phải trả các kỳ đến hạn tới cuối tháng. */
  refundCard: number;
  total: number;
}

/**
 * Trang chủ trả lời 3 câu riêng (Đợt 3d.5 B-3):
 *   Tôi đang có bao nhiêu tiền → `cash` (tiền thật trong ví / tài khoản; quỹ để riêng, tiền ứng hộ, hoàn tiền không cộng).
 *   Còn bao nhiêu ngân sách → `budget` (kế hoạch ăn tiêu còn lại; chưa đặt = undefined). Không phải tiền có thật.
 *   Thực sự tiêu thêm được bao nhiêu mà vẫn đủ trả khoản đến hạn → `room` = tiền đang có − cố định − thẻ cần chừa − để dành − đã cất
 *   (= Tiền rảnh), không âm; dự kiến thiếu khoản bắt buộc thì 0. Không tính lương chưa về, tiền ứng hộ, hoàn tiền.
 */
export function homeAnswers(sp: Cashflow): { cash: number; budget?: number; room: number } {
  return { cash: sp.cash, budget: sp.budgetLeft, room: sp.shortage ? 0 : Math.max(0, sp.free) };
}

/** Tách `cashflow().endOfMonth` thành từng phần; tổng các phần = `endOfMonth`. */
export function endOfMonthParts(sp: Cashflow): EndOfMonth {
  const inMonth = sp.flows.filter((f) => f.date <= sp.monthEnd);
  const outOf = (kind: Flow['kind']) => sum(inMonth.filter((f) => f.out && f.kind === kind).map((f) => f.amount));
  const cardFlows = inMonth.filter((f) => f.out && f.kind === 'card');
  const income = sum(inMonth.filter((f) => !f.out && f.kind !== 'refund').map((f) => f.amount));
  const refundWallet = sum(inMonth.filter((f) => f.kind === 'refund' && !f.cardId).map((f) => f.amount));
  const refundCard = sum(inMonth.filter((f) => f.kind === 'refund' && !!f.cardId).map((f) => f.amount));
  const fixed = outOf('fixed');
  const cards = sum(cardFlows.map((f) => f.amount));
  const saving = outOf('saving');
  const other = sum(inMonth.filter((f) => f.out && f.kind !== 'fixed' && f.kind !== 'card' && f.kind !== 'saving').map((f) => f.amount));
  const total = sp.cash - sp.setAway + income + refundWallet + refundCard - fixed - cards - saving - other - sp.flexLeft;
  return { cash: sp.cash, setAway: sp.setAway, income, fixed, cards, cardFlows, saving, other, flex: sp.flexLeft, refundWallet, refundCard, total };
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
    // Phần còn trong ví đã nằm ở dòng "Đã cất vào Mục tiêu": không hiện hai lần (P0-09).
    fund: Math.max(0, sum((data.goals ?? []).map(goalSaved)) - heldForGoals(data, today).est),
    owed: sum(owedIncoming(data, today).map((x) => x.amount)),
    refund: refundPending(data),
  };
}

/**
 * Tiền có thể về (Đợt 3d.5, thay "Nếu thu hồi đủ"): tách về ví và giảm tiền trả thẻ, từng khoản có ngày · thẻ · kỳ · trạng thái.
 * Không cộng vào số dư cuối tháng (trừ hoàn tiền đã duyệt có ngày: đã nằm trong dòng tiền, trạng thái `counted`).
 */
export interface BackItem {
  key: string;
  label: string;
  amount: number;
  status: BackStatus;
  /** Ngày hẹn / ngày dự kiến (về ví) hoặc hạn kỳ thẻ bị trừ. Không có = chưa rõ ngày về. */
  date?: ISODate;
  person?: string;
  txId?: string;
  cardId?: string;
  period?: PeriodKey;
  /** Hoàn về thẻ lớn hơn số phải trả của kỳ: phần đã tính vào dự báo (phần còn lại là dư có trên thẻ). */
  used?: number;
  /** Phần vượt số phải trả của kỳ: chưa phân bổ, chờ ngân hàng xác nhận. Không vào ví, không tự trừ kỳ sau (Đợt 3d.6). */
  unallocated?: number;
  /** Kỳ thẻ là app ước tính. */
  estimated?: boolean;
}

export function moneyBack(data: AppData, today: ISODate): { wallet: BackItem[]; card: BackItem[] } {
  const wallet: BackItem[] = [];
  const byPerson = new Map<string, { amount: number; promised: boolean; late: boolean; date: ISODate }>();
  for (const i of owedIncoming(data, today)) {
    const x = byPerson.get(i.person) ?? { amount: 0, promised: i.promised, late: i.late, date: i.date };
    x.amount += i.amount;
    byPerson.set(i.person, x);
  }
  for (const [person, x] of byPerson)
    wallet.push({ key: `owed:${person}`, label: person, person, amount: x.amount, status: x.late ? 'late' : x.promised ? 'promised' : 'undated', date: x.promised ? x.date : undefined });
  const card: BackItem[] = [];
  const backs = refundBacks(data, today);
  // Tính tới tháng của khoản hoàn xa nhất để gồm đủ các kỳ trả góp sau này.
  const until = backs.reduce((m, b) => (b.date && monthOf(b.date) > m ? monthOf(b.date) : m), monthOf(today));
  const used = new Map(forecast(data, today, until).flows.filter((f) => f.kind === 'refund').map((f) => [f.txId, f.amount]));
  for (const b of backs) {
    const item: BackItem = { key: `refund:${b.tx.id}`, label: b.tx.merchant, amount: b.amount, status: b.status, date: b.date, txId: b.tx.id };
    if (b.land.to === 'card') {
      // Kỳ bị trừ: đã chọn tay, hoặc ước tính theo ngày dự kiến (chưa qua). Chưa rõ ngày / quá ngày dự kiến: không tự đoán kỳ (3d.5 P0-3).
      const known = !!b.tx.refundPeriod || (!!b.tx.refund?.expect && b.tx.refund.expect >= today);
      const got = used.get(b.tx.id) ?? 0;
      card.push({ ...item, ...(b.status === 'counted' && got < b.amount ? { used: got, unallocated: b.amount - got } : {}), cardId: b.tx.accountId, ...(known ? { period: b.land.period, date: b.land.due, estimated: b.estimated } : { date: undefined }) });
    } else wallet.push(item);
  }
  // Đã về nhưng app chưa trừ vào kỳ nào (chưa rõ sao kê / về sau hạn): vẫn hiện để kiểm tra (Đợt 3d.6.1).
  for (const c of refundChecks(data, today))
    if (c.arrived) card.push({ key: `check:${c.tx.id}`, label: c.tx.merchant, amount: c.amount, status: c.status, txId: c.tx.id, cardId: c.cardId, period: c.period, date: c.due });
  return { wallet, card };
}

/**
 * Loại thiếu tiền khoản bắt buộc (Đợt 3d.3, sửa 3d.4):
 * - `kind`: `now` = thiếu ngay hôm nay, `later` = dự kiến thiếu vào `date`.
 * - `cover`: `timed` = tiền ứng hộ đã hẹn ngày + hoàn tiền chắc về trước ngày thiếu, đủ bù → "Thiếu tạm do chờ thu hồi";
 *   `undated` = thu hồi được thì đủ nhưng chưa rõ ngày → cảnh báo; `late` = chỉ đủ nếu tính cả khoản quá hẹn / hoàn quá ngày dự kiến;
 *   `review` = chỉ đủ nếu tính cả khoản hoàn chưa rõ sao kê đã trừ chưa → cần kiểm tra (3d.6);
 *   `after` = thu hồi đủ nhưng hẹn về SAU ngày thiếu (vd. hẹn trả tháng sau, hoàn trừ vào kỳ thẻ sau) → ngày đó vẫn thiếu;
 *   `none` = vẫn thiếu dù thu hồi toàn bộ.
 * - Hoàn tiền (3d.5): Chờ hoàn (chưa duyệt) không bao giờ là nguồn bù (`requestedRefund`, chỉ để hiện). Đã duyệt + có ngày
 *   đã nằm trong dòng tiền (`cashflow`); quá ngày dự kiến (`lateRefund`), về sau ngày thiếu (`afterRefund`) không bù được.
 * - `timedIn`: tiền ứng hộ hẹn trước ngày thiếu.
 */
export function shortKind(
  sp: Cashflow,
  aside: Aside,
  data?: AppData,
):
  | { kind: 'now' | 'later'; date: ISODate; amount: number; cover: 'timed' | 'undated' | 'late' | 'review' | 'after' | 'none'; reviewRefund: number; timedIn: number; possible: number; lateRefund: number; lateOwed: number; afterRefund: number; afterOwed: number; afterDate?: ISODate; requestedRefund: number; temporary: boolean }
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
  // Hoàn tiền (Đợt 3d.5): chỉ khoản ĐÃ DUYỆT mới có thể bù. Đã duyệt + có ngày đã nằm trong dòng tiền (không cộng lần nữa);
  // về sau ngày thiếu thì không bù được. Chờ hoàn (chưa duyệt / tranh chấp) không bù kỳ nào.
  const backs = data ? refundBacks(data, sp.today) : [];
  const bySt = (f: (b: (typeof backs)[number]) => boolean) => sum(backs.filter(f).map((b) => b.amount));
  const refundUndated = data ? bySt((b) => b.status === 'undated') : 0;
  const lateRefund = bySt((b) => b.status === 'late');
  const afterRefund = bySt((b) => (b.status === 'counted' && !!b.date && b.date > s.date) || (b.status === 'check' && b.tx.refund!.expect! > s.date));
  // Chưa rõ sao kê đã trừ chưa, kỳ đó kịp ngày thiếu: có thể bù, phải kiểm tra trước (3d.6).
  // Gồm cả khoản đã về mà app chưa trừ (3d.6.1).
  const reviewRefund = bySt((b) => b.status === 'unsure' && !!b.date && b.date <= s.date) + (data ? sum(refundChecks(data, sp.today).filter((c) => c.arrived && c.status !== 'recheck' && c.due <= s.date).map((c) => c.amount)) : 0);
  const requestedRefund = bySt((b) => b.status === 'requested');
  const timedIn = owedTimed;
  // Có thể về kịp: chắc về + chưa rõ ngày. Không gồm quá hẹn / quá ngày dự kiến, không gồm khoản về sau ngày thiếu.
  const possible = timedIn + owedUndated + refundUndated;
  const late = owedLate + lateRefund;
  const after = owedAfter + afterRefund;
  // Ngày sớm nhất khoản "về sau" thật sự về (để nói rõ: hẹn trả ngày X).
  const afterDate = [
    ...owed.filter((x) => x.promised && !x.late && x.date > s.date).map((x) => x.date),
    ...backs.filter((b) => b.status === 'counted' && !!b.date && b.date > s.date).map((b) => b.date!),
  ].sort()[0];
  const cover =
    timedIn >= s.amount ? 'timed' : possible >= s.amount ? 'undated' : possible + late >= s.amount ? 'late' : possible + late + reviewRefund >= s.amount ? 'review' : possible + late + reviewRefund + after >= s.amount ? 'after' : 'none';
  // Số thiếu ở ngày bắt đầu thiếu (cùng số với trang chủ).
  return { kind: s.date <= sp.today ? 'now' : 'later', date: s.date, amount: s.amount, cover, reviewRefund, timedIn, possible, lateRefund, lateOwed: owedLate, afterRefund, afterOwed: owedAfter, afterDate, requestedRefund, temporary: cover === 'timed' };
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
  | { kind: 'odd'; n: number }
  /** Giao diện 2.0 (TASK-0026): thẻ sắp tới hạn; số cần xác nhận; quanh ngày lương thì gợi ý chia lương. */
  | { kind: 'due'; card: Account; amount: number; period: PeriodKey; due: ISODate; reserve: CardReserve }
  | { kind: 'confirm'; asks: number; accounts: string[] }
  | { kind: 'split'; window: SalaryWindow }
  /** Mốc còn phải trả của thẻ mất căn cứ, có khoản cùng ngày chưa rõ, hoặc khoản trả ngoài app do bản cũ tự ghi (P0-11). */
  | { kind: 'cardLeft'; card: Account; period: PeriodKey }
  /** Đã ghi trả thẻ mà app còn tính nợ: hỏi hết nợ chưa. Khoản cố định chưa ghi: hỏi đã đóng chưa. */
  | { kind: 'settled'; ask: SettledAsk }
  | { kind: 'fixed'; ask: FixedAsk }
  /** Tiền vào đúng bằng một khoản chi: hỏi có phải được cho để trả khoản đó. */
  | { kind: 'cover'; ask: CoverAsk };

/** Đỏ = rủi ro (thiếu tiền nghĩa vụ), cam = cần để ý, trung tính = nhắc. */
export const todoTone = (t: Todo): 'risk' | 'warn' | 'info' =>
  t.kind === 'overdue' || t.kind === 'short'
    ? 'risk'
    : t.kind === 'split' || t.kind === 'remind' || t.kind === 'recap' || t.kind === 'odd' || (t.kind === 'salary' && t.state === 'unknown')
      ? 'info'
      : 'warn';

/** Việc cần xử lý, gấp nhất trước. Cảnh báo thiếu tiền gắn vào dòng thẻ quá hạn nếu cùng một nghĩa vụ. */
export function todoList(data: AppData, sp: Cashflow, today: ISODate, extra: { remind?: boolean; recap?: PeriodKey; odd?: number } = {}): Todo[] {
  const settled = settledAsks(data, sp.reserves);
  const out: Todo[] = settled.map((ask) => ({ kind: 'settled' as const, ask }));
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
  for (const ask of coverAsks(data, today)) out.push({ kind: 'cover', ask });
  for (const ask of fixedAsks(data, today)) out.push({ kind: 'fixed', ask });
  for (const [person, x] of late) out.push({ kind: 'late', person, ...x });
  if (sp.savingShort) out.push({ kind: 'saving', shortage: sp.savingShort });
  if (extra.remind) out.push({ kind: 'remind' });
  if (extra.recap) out.push({ kind: 'recap', period: extra.recap });
  if (extra.odd) out.push({ kind: 'odd', n: extra.odd });
  return out;
}

const DUE_SOON = 3;

/**
 * Trang Hôm nay 2.0: rủi ro đã biết → dữ liệu quan trọng cần xác nhận → ngày lương → việc nhắc nhẹ.
 * Mục tiêu và cuối kỳ là thẻ riêng bên dưới.
 */
export function homeTodos(data: AppData, sp: Cashflow, today: ISODate, extra: Parameters<typeof todoList>[3] = {}): Todo[] {
  // Khoản tới hạn sau ngày lương mà lương trả đủ thì không báo thiếu (khớp số "Tiêu được tới ngày lương").
  const base = todoList(data, sp, today, extra).filter((t) => t.kind !== 'short' || reallyShort(data, today, t.shortage.date, sp));
  const settled = base.filter((t) => t.kind === 'settled');
  const asked = new Set(settledAsks(data, sp.reserves).map((a) => `${a.card.id}:${a.period}`));
  const due: Todo[] = sp.reserves.flatMap((r) =>
    r.periods
      .filter((p) => !p.overdue && p.status !== 'running' && daysTo(today, p.due) <= DUE_SOON && !asked.has(`${r.card.id}:${p.period}`))
      .map((p) => ({ kind: 'due' as const, card: r.card, amount: p.left, period: p.period, due: p.due, reserve: r })),
  );
  const asks = openAsks(data, today).length;
  const accounts = data.accounts.filter((a) => a.kind !== 'credit' && ['open', 'stale'].includes(accountState(data, a.id, today).state)).map((a) => a.name);
  const confirm: Todo[] = asks || accounts.length ? [{ kind: 'confirm', asks, accounts }] : [];
  const cardLeft: Todo[] = [...new Map([...leftChecks(data), ...outsideGuesses(data)].map((x) => [`${x.cardId}:${x.period}`, x])).values()].flatMap((x) => {
    const card = data.accounts.find((a) => a.id === x.cardId);
    return card ? [{ kind: 'cardLeft' as const, card, period: x.period }] : [];
  });
  const w = salaryWindow(data, today);
  // Còn đang hỏi lương đã về chưa thì hỏi trước, chưa gợi ý chia.
  const split: Todo[] = w && !salaryPlanOf(data, w.period) && !base.some((t) => t.kind === 'salary') ? [{ kind: 'split', window: w }] : [];
  const risk = base.filter((t) => todoTone(t) === 'risk');
  const statement = base.filter((t) => t.kind === 'statement');
  const salary = base.filter((t) => t.kind === 'salary');
  const cover = base.filter((t) => t.kind === 'cover');
  const other = base.filter((t) => !risk.includes(t) && t.kind !== 'cover' && t.kind !== 'settled' && t.kind !== 'statement' && t.kind !== 'salary');
  return [...settled, ...risk, ...due, ...cover, ...cardLeft, ...confirm, ...statement, ...salary, ...split, ...other];
}
