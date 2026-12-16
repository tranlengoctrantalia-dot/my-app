/**
 * Hoàn tiền có trạng thái (TASK-0021 Đợt 2):
 *   Đang chờ  → chưa tính là tiền (không cộng ví, không trừ nợ thẻ, ngân sách vẫn tính khoản chi).
 *   Đã về     → thành một khoản hoàn (số âm) vào đúng thẻ / ví nhận; thẻ thì chọn được trừ vào kỳ nào.
 *   Không về  → giữ cờ "không về" để nhắc người dùng xử lý.
 */
import { cardSettings, periodInfo, periodOf } from './calc';
import { uid } from './format';
import type { AppData, ISODate, PeriodKey, Transaction } from './types';

export const requestRefund = (tx: Transaction, amount: number, date: ISODate, expect?: ISODate): Transaction => ({
  ...tx,
  refund: { amount, status: 'pending', date, ...(expect ? { expect } : {}) },
});

/** Đổi ngày dự kiến hoàn (bỏ trống = chưa rõ). */
export const setRefundExpect = (tx: Transaction, expect: ISODate | undefined): Transaction => {
  if (!tx.refund) return tx;
  const { expect: _e, ...r } = tx.refund;
  return { ...tx, refund: expect ? { ...r, expect } : r };
};

export const refundFailed = (tx: Transaction): Transaction => (tx.refund ? { ...tx, refund: { ...tx.refund, status: 'failed' } } : tx);

export const dropRefund = (tx: Transaction): Transaction => {
  const { refund: _drop, ...rest } = tx;
  return rest;
};

/** Tiền hoàn đã về: trả [khoản chi gốc (bỏ cờ chờ), khoản hoàn mới]. Phần mình được hoàn theo tỉ lệ phần mình của khoản gốc. */
export function refundArrived(tx: Transaction, opts: { date: ISODate; accountId: string; amount?: number; period?: PeriodKey }): [Transaction, Transaction] {
  const amount = opts.amount ?? tx.refund?.amount ?? tx.amount;
  const mine = tx.amount ? Math.round((tx.myShare / tx.amount) * amount) : amount;
  const back: Transaction = {
    id: uid(),
    date: opts.date,
    merchant: tx.merchant,
    amount: -amount,
    myShare: -mine,
    categoryId: tx.categoryId,
    accountId: opts.accountId,
    reimbursed: 0,
    refundOf: tx.id,
    ...(opts.period ? { refundPeriod: opts.period } : {}),
  };
  // Về ít hơn số đang chờ: Hoàn một phần, phần còn lại vẫn Chờ hoàn (Đợt 3d.2).
  const wait = tx.refund?.amount ?? 0;
  const rest = wait - amount;
  const orig = tx.refund && rest > 0 ? { ...tx, refund: { ...tx.refund, amount: rest, status: 'pending' as const } } : dropRefund(tx);
  return [orig, back];
}

/** Sửa khoản hoàn đã về (số, ngày, nơi nhận, kỳ trừ): sửa đúng khoản hoàn đó, không tạo thêm. */
export function editArrived(back: Transaction, orig: Transaction | undefined, opts: { date: ISODate; accountId: string; amount: number; period?: PeriodKey }): Transaction {
  const base = orig ?? { ...back, amount: -back.amount, myShare: -back.myShare };
  const mine = base.amount ? Math.round((base.myShare / base.amount) * opts.amount) : opts.amount;
  const { refundPeriod: _p, ...rest } = back;
  return { ...rest, date: opts.date, accountId: opts.accountId, amount: -opts.amount, myShare: -mine, ...(opts.period ? { refundPeriod: opts.period } : {}) };
}

/** Bấm nhầm "Đã về": xoá khoản hoàn, khoản gốc quay lại Đang chờ. Trả [khoản gốc đã sửa, id khoản hoàn cần xoá]. */
export function undoArrived(back: Transaction, orig: Transaction): [Transaction, string] {
  // Hoàn một phần: cộng lại vào phần còn chờ.
  const wait = orig.refund?.amount ?? 0;
  return [{ ...orig, refund: { amount: wait - back.amount, status: 'pending', date: orig.refund?.date ?? back.date } }, back.id];
}

export type RefundState = 'pending' | 'partial' | 'done' | 'failed';

/** Trạng thái hoàn tiền của khoản chi: Chờ hoàn · Hoàn một phần (đã về một phần, còn chờ) · Đã hoàn · Không về. */
export function refundState(data: AppData, tx: Transaction): RefundState | undefined {
  const came = data.transactions.some((x) => x.refundOf === tx.id && !x.cancelled);
  if (tx.refund?.status === 'failed') return 'failed';
  if (tx.refund) return came ? 'partial' : 'pending';
  return came ? 'done' : undefined;
}

/** Đã về bao nhiêu cho khoản chi này. */
export const refundCame = (data: AppData, tx: Transaction) =>
  data.transactions.filter((x) => x.refundOf === tx.id && !x.cancelled).reduce((a, x) => a - x.amount, 0);

/** Tổng tiền còn chờ hoàn (không phải tiền đang có, không phải công nợ). */
export const refundPending = (data: AppData) =>
  data.transactions.filter((t) => !t.cancelled && t.refund?.status === 'pending').reduce((a, t) => a + t.refund!.amount, 0);

/** Các khoản đang chờ hoàn / hoàn không về (khoản chi còn hiệu lực). */
export const refundsOpen = (data: AppData) => data.transactions.filter((t) => t.refund && !t.cancelled).sort((a, b) => a.refund!.date.localeCompare(b.refund!.date));

/* ---------- Đợt 3d.4: hoàn tiền về đâu, quá ngày dự kiến, có bù kịp ngày thiếu không ---------- */

/** Hoàn về ví / tài khoản (cộng tiền), hay về thẻ (trừ vào kỳ sao kê `period`: kỳ đang chạy hay kỳ sau). */
export type RefundLanding = { to: 'wallet' } | { to: 'card'; period: PeriodKey; due: ISODate; current: boolean };

/** Khoản hoàn đang chờ đã quá ngày dự kiến mà chưa về. */
export const refundLate = (tx: Transaction, today: ISODate) => tx.refund?.status === 'pending' && !!tx.refund.expect && tx.refund.expect < today;

/**
 * Hoàn về đâu: khoản chi bằng thẻ thì ngân hàng hoàn về thẻ, trừ vào kỳ chứa ngày hoàn (người dùng chọn kỳ thì theo kỳ đó);
 * chưa có ngày dự kiến / đã quá ngày thì tính từ hôm nay. Khoản chi bằng ví / tài khoản thì hoàn về đó.
 */
export function refundLanding(data: AppData, tx: Transaction, today: ISODate): RefundLanding {
  const acc = data.accounts.find((a) => a.id === tx.accountId);
  if (acc?.kind !== 'credit') return { to: 'wallet' };
  const cs = cardSettings(data, acc.id);
  const at = tx.refund?.expect && tx.refund.expect > today ? tx.refund.expect : today;
  const period = tx.refundPeriod ?? periodOf(at, cs.cutoffDay);
  return { to: 'card', period, due: periodInfo(period, cs).due, current: period === periodOf(today, cs.cutoffDay) };
}

/**
 * Một khoản chờ hoàn bù được phần thiếu ở ngày `date` không:
 * `timed` = chắc về trước ngày đó (về ví có ngày dự kiến ≤ ngày thiếu; về thẻ trừ vào kỳ đến hạn ≤ ngày thiếu, có ngày dự kiến);
 * `undated` = chưa rõ ngày (có thể kịp); `after` = về sau ngày thiếu (vd. trừ vào kỳ thẻ sau) → không bù được;
 * `late` = quá ngày dự kiến mà chưa về → không coi là nguồn bù chắc chắn.
 */
export function refundCover(data: AppData, tx: Transaction, today: ISODate, date: ISODate): 'timed' | 'undated' | 'after' | 'late' {
  if (refundLate(tx, today)) return 'late';
  const land = refundLanding(data, tx, today);
  if (land.to === 'card' && land.due > date) return 'after';
  if (!tx.refund?.expect) return 'undated';
  return tx.refund.expect <= date ? 'timed' : 'after';
}
