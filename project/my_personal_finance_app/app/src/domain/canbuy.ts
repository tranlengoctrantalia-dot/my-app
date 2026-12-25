/**
 * "Mua được không?" (TASK-0021 Đợt 3b): giả lập thêm một khoản mua vào dữ liệu (không lưu), tính lại
 * dòng tiền, ngân sách, trần quẹt — so trước / sau, trả về đúng MỘT kết luận.
 *
 * - Quẹt thẻ: ngân sách, trần quẹt, dư nợ thẻ ăn ngay; tiền ra khỏi tài khoản tính vào ngày đến hạn kỳ sao kê.
 * - Trả góp: mỗi tháng cộng số góp vào sao kê; ngân sách chỉ tính phần mình chịu.
 * - Phần mình chịu < số tiền: ngân sách tính phần mình, tiền ra / nợ thẻ tính đủ.
 * - Hoàn tiền đang chờ, tiền người khác hẹn trả: không cộng vào tiền khả dụng (hẹn trả chỉ ở kịch bản riêng).
 * - 🔴 Chưa nên mua: ví / tài khoản được chọn không đủ trả toàn bộ giao dịch (gồm phần ứng hộ). Không tự lấy ví khác bù, chỉ gợi ý đổi nguồn (P0-10);
 *   thẻ có nhập hạn mức tín dụng mà tổng số tiền giao dịch (cả trả góp, cả phần quẹt hộ) vượt hạn mức khả dụng ước tính;
 *   hoặc bất kỳ ngày nào thiếu tiền cho khoản bắt buộc (thẻ, cố định).
 *   hoặc lấn vào tiền đang giữ của mục tiêu đã khoá (P0-12): nêu số lấn, cho thử nguồn khác, không tự lấy.
 * - 🟡 Cân nhắc: đủ tiền bắt buộc nhưng lấn vào tiền đang giữ của mục tiêu có thể nhường (app không tự lấy), chưa biết số dư nguồn trả, vượt ngân sách danh mục / ngân sách ăn tiêu / trần quẹt / ảnh hưởng để dành.
 * - 🟢 Mua được: còn lại.
 */
import { accountBalance, budgetReport, cardSettings, installmentAmount, installmentPayment, live, monthOf, monthRange, periodInfo, periodOf, shiftPeriod, statement, sum, coveredTxs } from './calc';
import { cashflow, type Shortage } from './cashflow';
import { atLeastNext, forecast, type ForecastMonth, type ShortPoint } from './forecast';
import { budgetRoom } from './coach';
import { goalsToVerify, heldForGoals, lockedHeld } from './goalMoney';
import { cardReserve, creditAvailable } from './reserve';
import { showCards } from './modules';
import type { Account, AppData, ISODate, PeriodKey, Transaction } from './types';

export interface BuyInput {
  amount: number;
  categoryId: string;
  accountId: string;
  /** Phần mình chịu (mặc định = amount). */
  myShare?: number;
  /** Trả góp n tháng (chỉ khi trả bằng thẻ tín dụng). */
  months?: number;
}

export interface BuySide {
  /** Có thể chi hôm nay. */
  spendable: number;
  /** Ngày đầu tiên thiếu tiền khoản bắt buộc (dự báo nhiều tháng, gồm lương / cố định các tháng sau). */
  firstShort?: ShortPoint;
  /** Ngày thiếu nhiều nhất — ngày và số tiền đi cùng nhau, có thể khác ngày đầu tiên. */
  worstShort?: ShortPoint;
  /** Thiếu nhiều nhất (0 = không thiếu ngày nào trong thời gian dự báo). */
  deficit: number;
  /** Kịch bản riêng: nếu người đã hẹn trả lại tiền trả đúng hẹn. */
  ifPromisedShort?: ShortPoint;
  savingShort?: Shortage;
  /** Ngân sách danh mục còn (undefined = danh mục chưa đặt ngân sách). */
  catLeft?: number;
  /** Ngân sách ăn tiêu cả tháng còn. */
  flexLeft?: number;
  /** Hạn mức chi tự đặt của thẻ, kỳ đang chạy còn (chỉ thẻ có đặt). */
  capLeft?: number;
  /** Hạn mức khả dụng ước tính của thẻ (chỉ thẻ có nhập hạn mức tín dụng). */
  limitLeft?: number;
  /** Số dư ví / tài khoản được chọn để trả (undefined = trả bằng thẻ, hoặc chưa nhập số dư). */
  sourceLeft?: number;
  /** Tiền mục tiêu đang giữ mà số dư không đủ che (tổng, hoặc riêng ví được chọn). */
  goalShort: number;
  /** Như `goalShort`, chỉ tính mục tiêu đã khoá. */
  lockShort: number;
  /** Tiền thực tế cuối tháng này (tiền chưa ra khỏi tài khoản thì vẫn còn). */
  endOfMonth: number;
  /** Nghĩa vụ thẻ + trả góp đến hạn tháng sau. */
  nextMonthDue: number;
  /** Số dư cuối từng tháng trong thời gian dự báo. */
  months: ForecastMonth[];
}

export type BuyReason = 'source' | 'lock' | 'goal' | 'srcUnknown' | 'limit' | 'short' | 'shortWorse' | 'cap' | 'cat' | 'flex' | 'saving' | 'verify' | 'ok';

/** Kết luận nếu tiền mục tiêu chưa xác minh thật ra đã ra khỏi ví (`out`) / vẫn còn trong ví (`held`). */
export interface BuyScenario {
  where: 'out' | 'held';
  /** Tiền mục tiêu giữ lại trong kịch bản này. */
  held: number;
  verdict: 'ok' | 'consider' | 'no';
  reason: BuyReason;
  after: BuySide;
  gap?: BuyGap;
}

/** Thiếu bao nhiêu theo đúng lý do kết luận: `had` = đã thiếu trước khi mua, `added` = phát sinh thêm do mua. */
export interface BuyGap {
  had: number;
  added: number;
}

export interface BuyResult {
  before: BuySide;
  after: BuySide;
  verdict: 'ok' | 'consider' | 'no';
  reason: BuyReason;
  gap?: BuyGap;
  /** Thiếu khoản bắt buộc chỉ vì đang giữ tiền mục tiêu (không giữ thì đủ). Chỉ để giải thích, không đổi kết luận. */
  shortByGoal?: boolean;
  /** Nguồn khác trả đủ khoản này mà không lấn tiền mục tiêu, không thiếu khoản bắt buộc. Chỉ gợi ý, không tự đổi. */
  switchTo?: { id: string; name: string }[];
  /** Có khi tiền mục tiêu chưa xác minh làm đổi kết luận (`reason` = 'verify'): đủ các kịch bản (P0-09). */
  scenarios?: BuyScenario[];
  /** Mục tiêu đã khoá đang bị lấn (`reason` = 'lock'). */
  locked?: string[];
  /** Mục tiêu cần xác minh nơi giữ tiền. */
  verify?: { id: string; name: string }[];
  /** Trả bằng thẻ tín dụng. */
  card: boolean;
  /** Hạn trả kỳ sao kê chứa khoản này (thẻ). */
  due?: ISODate;
  /**
   * Trả góp: từng kỳ góp bao nhiêu; `room` = ngân sách tháng đó dư / lố sau khi góp (kế hoạch);
   * `end` = tiền cuối tháng đến hạn (dòng tiền dự kiến). Hai số khác nhau: ngân sách là kế hoạch chi, tiền là số dư thật + dự kiến.
   */
  monthly?: { period: PeriodKey; due: ISODate; amount: number; mine: number; room?: number; end?: number }[];
  /** Dự báo tới tháng nào. */
  until: PeriodKey;
  /** Bình quân ngày (tham khảo, không đổi kết luận). */
  pace?: DayPace;
  /** Nghĩa vụ tăng thêm do khoản mua: trả ngay (tiền mặt), cộng vào một hạn thẻ, hoặc mỗi tháng trong N kỳ góp. */
  added: BuyAdded;
}

export type BuyAdded =
  | { kind: 'cash'; amount: number }
  | { kind: 'card'; amount: number; due: ISODate }
  | { kind: 'inst'; perMonth: number; months: number; from: ISODate; to: ISODate; total: number };

export interface DayPace {
  /** Mức chi bình quân hôm nay của danh mục = (còn lại + đã chi hôm nay) ÷ số ngày còn lại. */
  allowance: number;
  /** Vượt bình quân hôm nay bao nhiêu sau khoản này (> 0 mới cảnh báo). */
  over: number;
}

/** Bình quân ngày của danh mục ăn tiêu (tham khảo): chỉ khi danh mục có ngân sách. */
export function dayPace(data: AppData, today: ISODate, categoryId: string, mine: number, date: ISODate = today): DayPace | undefined {
  if (mine <= 0 || data.categories.find((c) => c.id === categoryId)?.kind !== 'spend') return undefined;
  const month = monthOf(date);
  if (month !== monthOf(today)) return undefined;
  const row = budgetReport(data, month).rows.find((x) => x.categoryId === categoryId);
  if (!row || row.limit <= 0) return undefined;
  const end = monthRange(month).end;
  const daysLeft = Math.round((Date.parse(end) - Date.parse(today)) / 86_400_000) + 1;
  const covered = coveredTxs(data);
  const spentToday = sum(live(data).filter((t) => !t.kind && !covered.has(t.id) && t.categoryId === categoryId && t.date === today).map((t) => t.myShare));
  const allowance = Math.max(0, Math.floor((row.remaining + spentToday) / daysLeft / 1000) * 1000);
  return { allowance, over: spentToday + mine - allowance };
}

const BUY_ID = '__buy';

/** Nguồn trả được cho "Mua được không": người không dùng thẻ / tắt Thẻ thì không có lựa chọn thẻ. */
export const buyAccounts = (data: AppData): Account[] => (showCards(data) ? data.accounts : data.accounts.filter((a) => a.kind !== 'credit'));
export const canInstall = (data: AppData, accountId: string) => data.accounts.find((a) => a.id === accountId)?.kind === 'credit';

/** Dữ liệu sau khi thêm khoản mua (không lưu). */
export function withPurchase(data: AppData, today: ISODate, x: BuyInput): AppData {
  const mine = Math.min(x.amount, Math.max(0, x.myShare ?? x.amount));
  const card = canInstall(data, x.accountId);
  if (card && x.months && x.months > 1) {
    const cs = cardSettings(data, x.accountId);
    const catId = `${BUY_ID}-cat`;
    return {
      ...data,
      categories: [...data.categories, { id: catId, name: '', icon: '', kind: 'installment' }],
      installments: [
        ...data.installments,
        {
          id: BUY_ID,
          name: '',
          accountId: x.accountId,
          categoryId: catId,
          monthly: installmentPayment(x.amount, x.months),
          firstPeriod: periodOf(today, cs.cutoffDay),
          months: x.months,
          principal: x.amount,
          share: mine < x.amount ? mine / x.amount : undefined,
        },
      ],
    };
  }
  const tx: Transaction = {
    id: BUY_ID,
    date: today,
    merchant: '',
    amount: x.amount,
    myShare: mine,
    categoryId: x.categoryId,
    accountId: x.accountId,
    reimbursed: 0,
    splits: mine < x.amount ? [{ person: BUY_ID, amount: x.amount - mine, paid: 0 }] : undefined,
  };
  return { ...data, transactions: [...data.transactions, tx] };
}

/** Hạn mức tín dụng: ngân hàng giữ đủ tổng số tiền giao dịch (trả góp: cả gốc; quẹt hộ: cả phần người khác). */
function limitOf(data: AppData, today: ISODate, x: BuyInput): number | undefined {
  const acc = data.accounts.find((a) => a.id === x.accountId);
  return acc?.kind === 'credit' ? creditAvailable(cardReserve(data, acc, today)) : undefined;
}

/** Một lần so trước / sau. `held` = số tiền mục tiêu giữ lại (bỏ trống = số app đang dùng). */
function decide(data: AppData, sim: AppData, today: ISODate, x: BuyInput, until: PeriodKey, held?: number, as: 'low' | 'est' | 'high' = 'est'): { before: BuySide; after: BuySide; verdict: BuyResult['verdict']; reason: BuyReason; gap?: BuyGap } {
  const src = data.accounts.find((a) => a.id === x.accountId);
  const cash = !!src && src.kind !== 'credit';
  // Chưa nhập số dư ví nào: tiền lấy từ Cài đặt, khoản mua thử phải trừ tay ở đây.
  const fromSettings = cash && !data.accounts.some((a) => a.kind !== 'credit' && a.balanceAdjust !== undefined);
  const before = side(data, today, x, until, held, as);
  const after = side(sim, today, x, until, held, as, fromSettings ? -x.amount : 0);
  const left = limitOf(data, today, x);
  if (left !== undefined) {
    before.limitLeft = left;
    after.limitLeft = left - x.amount;
  }
  return { before, after, ...judge(before, after, cash) };
}

/** Phần tiền mục tiêu mà số dư không che được (không quá chính số đang giữ). */
const uncovered = (held: number, balance: number) => Math.min(held, Math.max(0, held - balance));

/** Tách phần đã thiếu sẵn và phần do khoản mua (số dương = thiếu). */
const gapOf = (had: number, now: number): BuyGap => ({ had: Math.max(0, had), added: Math.max(0, Math.max(0, now) - Math.max(0, had)) });

function judge(before: BuySide, after: BuySide, cash: boolean): { verdict: BuyResult['verdict']; reason: BuyReason; gap?: BuyGap } {
  let verdict: BuyResult['verdict'] = 'ok';
  let reason: BuyReason = 'ok';
  let gap: BuyGap | undefined;
  // Đỏ: vượt hạn mức khả dụng → ngân hàng từ chối giao dịch, xét trước dòng tiền.
  // Đỏ: bất kỳ ngày nào trong thời gian dự báo (trả góp: hết các kỳ) thiếu tiền khoản bắt buộc.
  if (after.limitLeft !== undefined && after.limitLeft < 0) {
    verdict = 'no';
    reason = 'limit';
    gap = gapOf(-(before.limitLeft ?? 0), -after.limitLeft);
  } else if (after.sourceLeft !== undefined && after.sourceLeft < 0) {
    // Đỏ: nguồn được chọn không đủ trả, xét trước mọi thứ khác (P0-10).
    verdict = 'no';
    reason = 'source';
    gap = gapOf(-(before.sourceLeft ?? 0), -after.sourceLeft);
  } else if (after.firstShort) {
    verdict = 'no';
    reason = before.firstShort ? 'shortWorse' : 'short';
    gap = gapOf(before.deficit, after.deficit);
  } else if (cash && after.lockShort > before.lockShort) {
    // Đỏ: quỹ đã khoá không được đụng tới (P0-12). Tiền mục tiêu có thể nhường được tính là phần bị lấn trước.
    verdict = 'no';
    reason = 'lock';
    gap = gapOf(before.lockShort, after.lockShort);
  } else if (cash && after.goalShort > before.goalShort) {
    verdict = 'consider';
    reason = 'goal';
    gap = gapOf(before.goalShort, after.goalShort);
  } else if (cash && after.sourceLeft === undefined) {
    verdict = 'consider';
    reason = 'srcUnknown';
  } else if (after.capLeft !== undefined && after.capLeft < 0) {
    verdict = 'consider';
    reason = 'cap';
  } else if (after.catLeft !== undefined && after.catLeft < 0) {
    verdict = 'consider';
    reason = 'cat';
  } else if (after.flexLeft !== undefined && after.flexLeft < 0) {
    verdict = 'consider';
    reason = 'flex';
  } else if (after.savingShort && !before.savingShort) {
    verdict = 'consider';
    reason = 'saving';
  }
  return { verdict, reason, ...(gap ? { gap } : {}) };
}

function side(data: AppData, today: ISODate, x: BuyInput, until: PeriodKey, held?: number, as: 'low' | 'est' | 'high' = 'est', cashDelta = 0): BuySide {
  const opt = { held, cashDelta };
  const sp = cashflow(data, today, opt);
  const month = monthOf(today);
  const r = budgetReport(data, month);
  const row = r.rows.find((y) => y.categoryId === x.categoryId);
  const acc = data.accounts.find((a) => a.id === x.accountId);
  // Nguồn được chọn: số dư thật của đúng ví đó; chưa nhập ví nào thì là tiền ở Cài đặt (0 = chưa nhập).
  const own = !acc || acc.kind === 'credit' ? undefined : acc.balanceAdjust !== undefined ? accountBalance(data, acc.id, today) : sp.fromSettings && data.settings.cashOnHand > 0 ? sp.cash : undefined;
  const heldHere = acc ? sp.held.byAccount[acc.id] ?? 0 : 0;
  let capLeft: number | undefined;
  if (acc?.kind === 'credit' && acc.spendCap) {
    const run = statement(data, periodOf(today, cardSettings(data, acc.id).cutoffDay), acc.id);
    capLeft = acc.spendCap - (run.purchases + run.refunds);
  }
  const fc = forecast(data, today, until, opt);
  const next = shiftPeriod(month, 1);
  const promised = sp.promised.length ? forecast(data, today, until, { ...opt, withPromised: true }).firstShort : fc.firstShort;
  return {
    spendable: Math.max(0, sp.amount),
    firstShort: fc.firstShort,
    worstShort: fc.worstShort,
    deficit: fc.worstShort?.amount ?? 0,
    ifPromisedShort: promised,
    savingShort: sp.savingShort,
    catLeft: row?.remaining,
    flexLeft: sp.budgetLeft,
    capLeft,
    sourceLeft: own,
    goalShort: Math.max(uncovered(sp.setAway, sp.cash), own === undefined ? 0 : uncovered(heldHere, own)),
    lockShort: Math.max(uncovered(lockedHeld(data, sp.held, as), sp.cash), own === undefined || !acc ? 0 : uncovered(sp.held.lockedAt[acc.id] ?? 0, own)),
    endOfMonth: sp.endOfMonth,
    nextMonthDue: sum(fc.flows.filter((f) => f.month === next && f.out && (f.kind === 'card' || f.kind === 'installment')).map((f) => f.amount)),
    months: fc.months,
  };
}

export function canBuy(data: AppData, today: ISODate, x: BuyInput): BuyResult {
  const sim = withPurchase(data, today, x);
  const card = canInstall(data, x.accountId);
  const cs = card ? cardSettings(data, x.accountId) : undefined;
  const period = cs ? periodOf(today, cs.cutoffDay) : undefined;
  const due = cs && period ? periodInfo(period, cs).due : undefined;
  // Dự báo đủ dài để thấy kỳ trả cuối cùng của khoản mua (trả góp: hết thời hạn), tối thiểu tới hết tháng sau.
  const instTerm = card && x.months && x.months > 1 && cs && period ? periodInfo(shiftPeriod(period, x.months - 1), cs).due : undefined;
  const until = atLeastNext(today, instTerm ?? due);
  const main = decide(data, sim, today, x, until);
  const { before, after } = main;
  let { verdict, reason, gap } = main;
  // Tiền mục tiêu chưa xác minh: thử cả hai đầu. Khác kết luận thì không chốt một câu (P0-09).
  const h = heldForGoals(data, today);
  let scenarios: BuyScenario[] | undefined;
  if (h.low !== h.high) {
    const both = (['out', 'held'] as const).map((where) => {
      const held = where === 'out' ? h.low : h.high;
      const { verdict, reason, after, gap } = decide(data, sim, today, x, until, held, where === 'out' ? 'low' : 'high');
      return { where, held, verdict, reason, after, ...(gap ? { gap } : {}) };
    });
    if (both[0].verdict !== both[1].verdict || (both[0].verdict === 'consider' && (both[0].reason !== both[1].reason || (both[0].reason === 'goal' && both[0].gap!.added !== both[1].gap!.added)))) {
      scenarios = both;
      verdict = 'consider';
      reason = 'verify';
      gap = undefined;
    }
  }
  const shortByGoal = (reason === 'short' || reason === 'shortWorse') && h.est > 0 && !decide(data, sim, today, x, until, 0).after.firstShort;
  const switchTo =
    !card && (reason === 'source' || reason === 'lock' || reason === 'goal')
      ? data.accounts
          .filter((a) => a.kind !== 'credit' && a.id !== x.accountId && a.balanceAdjust !== undefined)
          .filter((a) => {
            const y = { ...x, accountId: a.id };
            const r = decide(data, withPurchase(data, today, y), today, y, until);
            return r.verdict !== 'no' && r.reason !== 'goal';
          })
          .map((a) => ({ id: a.id, name: a.name }))
      : [];

  let monthly: BuyResult['monthly'];
  const inst = sim.installments.find((i) => i.id === BUY_ID);
  if (inst && cs) {
    const share = inst.share ?? 1;
    monthly = Array.from({ length: inst.months ?? 0 }, (_, i) => {
      const p = shiftPeriod(inst.firstPeriod, i);
      const room = budgetRoom(sim, p);
      const due = periodInfo(p, cs).due;
      return {
        period: p,
        due,
        amount: installmentAmount(inst, p),
        mine: Math.round(installmentAmount(inst, p) * share),
        room: room.income > 0 ? room.room - room.flexPlanned : undefined,
        end: after.months.find((m) => m.month === monthOf(due))?.end,
      };
    });
  }

  const pace = card && x.months && x.months > 1 ? undefined : dayPace(data, today, x.categoryId, Math.min(x.amount, x.myShare ?? x.amount));
  const added: BuyAdded =
    monthly && monthly.length
      ? { kind: 'inst', perMonth: monthly[1]?.amount ?? monthly[0].amount, months: monthly.length, from: monthly[0].due, to: monthly[monthly.length - 1].due, total: sum(monthly.map((m) => m.amount)) }
      : card && due
        ? { kind: 'card', amount: x.amount, due }
        : { kind: 'cash', amount: x.amount };
  return { before, after, verdict, reason, ...(gap ? { gap } : {}), ...(shortByGoal ? { shortByGoal } : {}), ...(switchTo.length ? { switchTo } : {}), ...(reason === 'lock' ? { locked: (data.goals ?? []).filter((g) => !g.flexible && (h.byGoal[g.id]?.est ?? 0) > 0).map((g) => g.name) } : {}), ...(scenarios ? { scenarios, verify: goalsToVerify(data, h).map((g) => ({ id: g.id, name: g.name })) } : {}), card, due, monthly, until, pace: pace && pace.over > 0 ? pace : undefined, added };
}
