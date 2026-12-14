/**
 * "Mua được không?" (TASK-0021 Đợt 3b): giả lập thêm một khoản mua vào dữ liệu (không lưu), tính lại
 * dòng tiền, ngân sách, trần quẹt — so trước / sau, trả về đúng MỘT kết luận.
 *
 * - Quẹt thẻ: ngân sách, trần quẹt, dư nợ thẻ ăn ngay; tiền ra khỏi tài khoản tính vào ngày đến hạn kỳ sao kê.
 * - Trả góp: mỗi tháng cộng số góp vào sao kê; ngân sách chỉ tính phần mình chịu.
 * - Phần mình chịu < số tiền: ngân sách tính phần mình, tiền ra / nợ thẻ tính đủ.
 * - Hoàn tiền đang chờ, tiền người khác hẹn trả: không cộng vào tiền khả dụng (hẹn trả chỉ ở kịch bản riêng).
 * - 🔴 Chưa nên mua: bất kỳ ngày nào thiếu tiền cho khoản bắt buộc (thẻ, cố định).
 * - 🟡 Cân nhắc: đủ tiền bắt buộc nhưng vượt ngân sách danh mục / ngân sách ăn tiêu / trần quẹt / ảnh hưởng để dành.
 * - 🟢 Mua được: còn lại.
 */
import { budgetReport, cardSettings, installmentPayment, monthOf, periodInfo, periodOf, shiftPeriod, statement } from './calc';
import { cashflow, type Shortage } from './cashflow';
import { budgetRoom } from './coach';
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
  /** Ngày đầu tiên thiếu tiền khoản bắt buộc (nếu có). */
  shortage?: Shortage;
  /** Thiếu nhiều nhất trên cả dòng tiền khoản bắt buộc (gồm hạn thẻ sau này); 0 = không thiếu ngày nào. */
  deficit: number;
  /** Có thiếu nếu người đã hẹn trả lại tiền trả đúng hẹn (kịch bản riêng). */
  shortageIfPromised?: Shortage;
  savingShort?: Shortage;
  /** Ngân sách danh mục còn (undefined = danh mục chưa đặt ngân sách). */
  catLeft?: number;
  /** Ngân sách ăn tiêu cả tháng còn. */
  flexLeft?: number;
  /** Trần quẹt kỳ đang chạy còn (chỉ thẻ có đặt trần). */
  capLeft?: number;
  endOfMonth: number;
}

export type BuyReason = 'short' | 'shortWorse' | 'cap' | 'cat' | 'flex' | 'saving' | 'ok';

export interface BuyResult {
  before: BuySide;
  after: BuySide;
  verdict: 'ok' | 'consider' | 'no';
  reason: BuyReason;
  /** Trả bằng thẻ tín dụng. */
  card: boolean;
  /** Hạn trả kỳ sao kê chứa khoản này (thẻ). */
  due?: ISODate;
  /** Trả góp: từng tháng góp bao nhiêu, ngân sách tháng đó dư / thiếu bao nhiêu sau khi góp. */
  monthly?: { period: PeriodKey; due: ISODate; amount: number; mine: number; room?: number }[];
}

const BUY_ID = '__buy';

/** Nguồn trả được cho "Mua được không": người không dùng thẻ thì không có lựa chọn thẻ. */
export const buyAccounts = (data: AppData): Account[] => data.accounts;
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

function side(data: AppData, today: ISODate, x: BuyInput): BuySide {
  const sp = cashflow(data, today);
  const month = monthOf(today);
  const r = budgetReport(data, month);
  const row = r.rows.find((y) => y.categoryId === x.categoryId);
  const acc = data.accounts.find((a) => a.id === x.accountId);
  let capLeft: number | undefined;
  if (acc?.kind === 'credit' && acc.spendCap) {
    const run = statement(data, periodOf(today, cardSettings(data, acc.id).cutoffDay), acc.id);
    capLeft = acc.spendCap - (run.purchases + run.refunds);
  }
  let bal = sp.cash - sp.setAway;
  let min = 0;
  for (const f of sp.flows) {
    if (f.kind === 'saving' || f.kind === 'promise') continue;
    bal += f.out ? -f.amount : f.amount;
    min = Math.min(min, bal);
  }
  return {
    spendable: Math.max(0, sp.amount),
    deficit: -min,
    shortage: sp.shortage,
    // Không ai hẹn trả (chưa tới hẹn) thì kịch bản = như thường.
    shortageIfPromised: sp.promised.length ? sp.shortageIfPromised : sp.shortage,
    savingShort: sp.savingShort,
    catLeft: row?.remaining,
    flexLeft: sp.budgetLeft,
    capLeft,
    endOfMonth: sp.endOfMonth,
  };
}

export function canBuy(data: AppData, today: ISODate, x: BuyInput): BuyResult {
  const sim = withPurchase(data, today, x);
  const before = side(data, today, x);
  const after = side(sim, today, x);
  const card = canInstall(data, x.accountId);
  const cs = card ? cardSettings(data, x.accountId) : undefined;
  const period = cs ? periodOf(today, cs.cutoffDay) : undefined;
  const due = cs && period ? periodInfo(period, cs).due : undefined;

  let monthly: BuyResult['monthly'];
  const inst = sim.installments.find((i) => i.id === BUY_ID);
  if (inst && cs) {
    const share = inst.share ?? 1;
    monthly = Array.from({ length: inst.months ?? 0 }, (_, i) => {
      const p = shiftPeriod(inst.firstPeriod, i);
      const room = budgetRoom(sim, p);
      return {
        period: p,
        due: periodInfo(p, cs).due,
        amount: inst.monthly,
        mine: Math.round(inst.monthly * share),
        room: room.income > 0 ? room.room - room.flexPlanned : undefined,
      };
    });
  }

  let verdict: BuyResult['verdict'] = 'ok';
  let reason: BuyReason = 'ok';
  if (after.shortage) {
    verdict = 'no';
    reason = before.shortage ? 'shortWorse' : 'short';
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
  return { before, after, verdict, reason, card, due, monthly };
}
