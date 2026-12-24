import type { Transaction } from './types';

/**
 * Sửa khoản đã có: giữ các thông tin form không hiện (Đợt 3d.4) — hoàn tiền, mã GD, ngày hạch toán, lịch sử gộp,
 * "Giữ cả hai", chờ xác minh. Kỳ sao kê / đã khớp dòng sao kê chỉ giữ khi số tiền và nguồn tiền không đổi.
 * Kỳ ngân hàng trừ khoản hoàn là của đúng thẻ đó: đổi nguồn tiền thì bỏ. Câu trả lời "sao kê đã trừ chưa" của khoản đã về
 * còn gắn với số tiền: đổi số tiền thì hỏi lại (Đợt 3d.6.1).
 */
export function keptFields(tx: Transaction | undefined, cancelled: boolean, amount: number, accountId: string): Partial<Transaction> {
  if (!tx) return {};
  const { refund, refundOf, refundPeriod, refundStated, refundPastDue, ref, postedDate, distinctFrom, mergeLog, hold, cancelReason, statementPeriod, reconciled } = tx;
  const same = tx.amount === amount && tx.accountId === accountId;
  const out: Partial<Transaction> = { refund, refundOf, ref, postedDate, distinctFrom, mergeLog, hold };
  if (tx.accountId === accountId) Object.assign(out, { refundPeriod, refundPastDue, refundStated: same || !refundOf ? refundStated : undefined });
  if (cancelled && cancelReason) out.cancelReason = cancelReason;
  if (same) Object.assign(out, { statementPeriod, reconciled });
  for (const k of Object.keys(out) as (keyof Transaction)[]) if (out[k] === undefined) delete out[k];
  return out;
}
