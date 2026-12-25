import type { Transaction } from './types';

/**
 * Sửa khoản đã có: giữ các thông tin form không hiện (Đợt 3d.4) — hoàn tiền, mã GD, ngày hạch toán, lịch sử gộp,
 * "Giữ cả hai", chờ xác minh. Kỳ sao kê / đã khớp dòng sao kê chỉ giữ khi số tiền và nguồn tiền không đổi.
 * Kỳ ngân hàng trừ khoản hoàn là của đúng thẻ đó: đổi nguồn tiền thì bỏ. Câu trả lời "sao kê đã trừ chưa" của khoản đã về
 * còn gắn với số tiền: đổi số tiền thì câu "Đã trừ" phải hỏi lại, "Chưa trừ" vẫn đúng (Đợt 3d.6.1, 3d.6.3).
 * Kỳ gán tay mà chưa khớp dòng sao kê nào thì không phụ thuộc số tiền: giữ (3d.6.3).
 */
export function keptFields(tx: Transaction | undefined, cancelled: boolean, amount: number, accountId: string): Partial<Transaction> {
  if (!tx) return {};
  const { refund, refundOf, refundPeriod, refundStated, refundPastDue, refundRecheck, ref, postedDate, distinctFrom, mergeLog, hold, cancelReason, linked, statementPeriod, reconciled } = tx;
  const same = tx.amount === amount && tx.accountId === accountId;
  const out: Partial<Transaction> = { refund, refundOf, ref, postedDate, distinctFrom, mergeLog, hold };
  if (tx.accountId === accountId) Object.assign(out, { refundPeriod, refundPastDue, refundRecheck, refundStated: same || !refundOf || !refundStated?.included ? refundStated : undefined });
  if (cancelled && cancelReason) out.cancelReason = cancelReason;
  if (cancelled && same && linked) out.linked = linked;
  if (same) Object.assign(out, { statementPeriod, reconciled });
  else if (tx.accountId === accountId && !reconciled) out.statementPeriod = statementPeriod;
  for (const k of Object.keys(out) as (keyof Transaction)[]) if (out[k] === undefined) delete out[k];
  return out;
}
