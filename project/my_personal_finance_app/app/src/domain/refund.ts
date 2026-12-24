/**
 * Hoàn tiền có trạng thái (TASK-0021 Đợt 2, 3d.5):
 *   Chờ hoàn  → mới yêu cầu: chưa tính là tiền (không cộng ví, không trừ nợ thẻ, ngân sách vẫn tính khoản chi).
 *   Đã duyệt  → shop / ngân hàng xác nhận: tính vào dự báo theo ngày dự kiến (vẫn chưa phải tiền đã nhận).
 *   Hoàn một phần → chỉ ghi phần thực nhận; phần còn lại giữ trạng thái và ngày dự kiến.
 *   Đã về     → thành một khoản hoàn (số âm) vào đúng thẻ / ví nhận; thẻ thì chọn được trừ vào kỳ nào.
 *   Không về  → giữ cờ "không về" để nhắc người dùng xử lý.
 */
import { cardSettings, lateRefunds, markedSettled, matchedPeriod, periodInfo, periodOf, refundOnStatement, refundPastDue, statement, stmtPeriodOf } from './calc';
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
  const { refund: _drop, refundStated: _s, refundPastDue: _d, ...rest } = tx;
  return rest;
};

/** Thông tin một khoản hoàn đã về. `pastDue` = người dùng xác nhận ngân hàng vẫn trừ vào kỳ đã quá hạn lúc tiền về (Đợt 3d.6.1). */
export type Arrived = { date: ISODate; accountId: string; amount?: number; period?: PeriodKey; stated?: Transaction['refundStated']; pastDue?: boolean };

const onPeriod = (o: Arrived): Partial<Transaction> =>
  o.period ? { refundPeriod: o.period, ...(o.stated ? { refundStated: o.stated } : {}), ...(o.pastDue ? { refundPastDue: { period: o.period, date: o.date } } : {}) } : {};

/** Tiền hoàn đã về: trả [khoản chi gốc (bỏ cờ chờ), khoản hoàn mới]. Phần mình được hoàn theo tỉ lệ phần mình của khoản gốc. */
export function refundArrived(tx: Transaction, opts: Arrived): [Transaction, Transaction] {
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
    ...onPeriod(opts),
  };
  // Về ít hơn số đang chờ: Hoàn một phần, phần còn lại vẫn Chờ hoàn (Đợt 3d.2).
  const wait = tx.refund?.amount ?? 0;
  const rest = wait - amount;
  // Câu trả lời "sao kê đã trừ chưa" là của phần vừa về, không áp cho phần còn chờ (Đợt 3d.6).
  const { refundStated: _s, ...tx1 } = tx;
  const orig = tx.refund && rest > 0 ? { ...tx1, refund: { ...tx.refund, amount: rest, status: 'pending' as const } } : dropRefund(tx);
  return [orig, back];
}

/** Sửa khoản hoàn đã về (số, ngày, nơi nhận, kỳ trừ): sửa đúng khoản hoàn đó, không tạo thêm. */
export function editArrived(back: Transaction, orig: Transaction | undefined, opts: Arrived & { amount: number }): Transaction {
  const base = orig ?? { ...back, amount: -back.amount, myShare: -back.myShare };
  const mine = base.amount ? Math.round((base.myShare / base.amount) * opts.amount) : opts.amount;
  const { refundPeriod: _p, refundStated: _s, refundPastDue: _d, ...rest } = back;
  return { ...rest, date: opts.date, accountId: opts.accountId, amount: -opts.amount, myShare: -mine, ...onPeriod(opts) };
}

/** Bấm nhầm "Đã về": xoá khoản hoàn, khoản gốc quay lại Đang chờ. Trả [khoản gốc đã sửa, id khoản hoàn cần xoá]. */
export function undoArrived(back: Transaction, orig: Transaction): [Transaction, string] {
  // Hoàn một phần: cộng lại vào phần còn chờ. Giữ ngày dự kiến / trạng thái duyệt của phần còn lại (Đợt 3d.5).
  const wait = orig.refund?.amount ?? 0;
  return [{ ...orig, refund: { ...(orig.refund ?? {}), amount: wait - back.amount, status: 'pending', date: orig.refund?.date ?? back.date } }, back.id];
}

/** Đánh dấu shop / ngân hàng đã duyệt hoàn (bỏ đánh dấu = về Chờ hoàn). Không ghi nhận tiền về. */
export function approveRefund(tx: Transaction, on: boolean, today: ISODate): Transaction {
  if (!tx.refund) return tx;
  const { approved: _a, ...r } = tx.refund;
  return { ...tx, refund: on ? { ...r, approved: today } : r };
}

/** Kỳ ngân hàng trừ khoản hoàn đang chờ (chọn tay; bỏ trống = app ước tính theo ngày dự kiến). */
export function setRefundPeriod(tx: Transaction, period: PeriodKey | undefined): Transaction {
  const { refundPeriod: _p, refundStated: _s, refundPastDue: _d, ...rest } = tx;
  return period ? { ...rest, refundPeriod: period } : rest;
}

/** Câu trả lời "số sao kê kỳ này đã trừ khoản hoàn chưa" (Đợt 3d.6). undefined = chưa rõ, hoặc kỳ chưa có số ngân hàng. */
export function stateOn(data: AppData, cardId: string, period: PeriodKey, included: boolean | undefined): Transaction['refundStated'] {
  const total = data.accounts.find((a) => a.id === cardId)?.confirmed?.[period];
  return total === undefined || included === undefined ? undefined : { period, total, included };
}

/** Ghi câu trả lời cho khoản đang chờ (kèm chọn đúng kỳ đó). Chưa rõ = bỏ câu trả lời, giữ kỳ. Không đụng số sao kê. */
export function setRefundStated(data: AppData, tx: Transaction, period: PeriodKey, included: boolean | undefined): Transaction {
  const stated = stateOn(data, tx.accountId, period, included);
  const next = setRefundPeriod(tx, period);
  return stated ? { ...next, refundStated: stated } : next;
}

/**
 * Khoản hoàn cần kiểm tra lại (Đợt 3d.6.1) — MỘT nguồn cho tab Thẻ, danh sách theo dõi, Tổng quan và form Hoàn tiền:
 * `unsure` = kỳ có số ngân hàng mà chưa rõ sao kê đã trừ chưa; `check` = tiền về / dự kiến về sau hạn của kỳ đã chọn.
 * Cả hai: app chưa trừ vào số phải trả. `recheck` = vừa mất khớp sao kê do sửa, đang tính theo ngày, cần xác nhận lại kỳ (3d.6.3).
 */
export interface RefundCheck {
  tx: Transaction;
  amount: number;
  cardId: string;
  period: PeriodKey;
  due: ISODate;
  status: 'unsure' | 'check' | 'recheck';
  /** Tiền đã về (khoản hoàn `refundOf` / khoản hoàn ghi tay); không có = còn đang chờ. */
  arrived: boolean;
}

export function refundChecks(data: AppData, today: ISODate): RefundCheck[] {
  const out: RefundCheck[] = [];
  const moved = lateRefunds(data);
  for (const tx of data.transactions) {
    if (tx.cancelled || tx.kind || tx.amount >= 0) continue;
    const cardId = tx.accountId;
    if (data.accounts.find((a) => a.id === cardId)?.kind !== 'credit') continue;
    const own = stmtPeriodOf(data, tx);
    // Đã khớp dòng sao kê: ngân hàng đã trừ ở đúng kỳ đó, không cần hỏi (3d.6.2).
    if (matchedPeriod(tx) === own) continue;
    const cs = cardSettings(data, cardId);
    const add = (period: PeriodKey, status: RefundCheck['status']) => out.push({ tx, amount: -tx.amount, cardId, period, due: periodInfo(period, cs).due, status, arrived: true });
    const p = tx.refundPeriod;
    if (p) {
      const on = refundOnStatement(data, tx, cardId, p);
      if (on === 'unsure') add(p, 'unsure');
      else if (on !== 'in' && refundPastDue(data, tx, cardId, p)) add(p, 'check');
      continue;
    }
    // Để Tự động: chỉ hỏi khi số sao kê đã xác nhận khác số app tính của đúng kỳ đó, và chưa khớp với dòng sao kê nào.
    if ((!tx.refundOf && !tx.refundRecheck) || moved.has(tx.id) || markedSettled(data, cardId, own)) continue;
    if (refundOnStatement(data, tx, cardId, own) === 'unsure' && statement(data, own, cardId).total !== data.accounts.find((a) => a.id === cardId)!.confirmed![own]) add(own, 'unsure');
    else if (tx.refundRecheck) add(own, 'recheck');
  }
  for (const b of refundBacks(data, today))
    if (b.land.to === 'card' && (b.status === 'unsure' || b.status === 'check'))
      out.push({ tx: b.tx, amount: b.amount, cardId: b.tx.accountId, period: b.land.period, due: b.land.due, status: b.status, arrived: false });
  return out;
}

export type RefundState = 'pending' | 'approved' | 'partial' | 'done' | 'failed';

/** Trạng thái hoàn tiền của khoản chi: Chờ hoàn · Đã duyệt · Hoàn một phần (đã về một phần, còn chờ) · Đã hoàn · Không về. */
export function refundState(data: AppData, tx: Transaction): RefundState | undefined {
  const came = data.transactions.some((x) => x.refundOf === tx.id && !x.cancelled);
  if (tx.refund?.status === 'failed') return 'failed';
  if (tx.refund) return came ? 'partial' : tx.refund.approved ? 'approved' : 'pending';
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

/* ---------- Đợt 3d.5: tiền có thể về ví / dự kiến giảm tiền trả thẻ ---------- */

/**
 * Trạng thái một khoản có thể về: `requested` = Chờ hoàn (chưa duyệt, không tính) · `counted` = đã duyệt, có ngày → đã tính vào dự báo ·
 * `undated` = chưa rõ ngày về · `late` = đã quá hẹn / quá ngày dự kiến · `promised` = có ngày hẹn (tiền ứng hộ, chưa tính vào kết luận) ·
 * Đợt 3d.6: `inBank` = về thẻ, người dùng xác nhận sao kê đã trừ khoản này → không trừ lần nữa ·
 * `unsure` = kỳ có số ngân hàng nhưng chưa rõ đã trừ chưa → giữ nguyên số ngân hàng, không trừ thêm ·
 * `check` = kỳ đã chọn đến hạn trước ngày dự kiến hoàn → không thể giảm kỳ đó, không tính, cần chọn lại.
 */
export type BackStatus = 'requested' | 'counted' | 'undated' | 'late' | 'promised' | 'inBank' | 'unsure' | 'check' | 'recheck';

export interface RefundBack {
  tx: Transaction;
  amount: number;
  status: BackStatus;
  /** Ngày tiền thật sự tác động: về ví = ngày dự kiến; về thẻ = hạn của kỳ bị trừ. */
  date?: ISODate;
  land: RefundLanding;
  /** Về thẻ: kỳ là app ước tính (người dùng chưa chọn). */
  estimated: boolean;
}

/** Mỗi khoản chờ hoàn (phần còn chờ): về đâu, ngày nào, trạng thái. */
export function refundBacks(data: AppData, today: ISODate): RefundBack[] {
  return data.transactions
    .filter((t) => !t.cancelled && t.refund?.status === 'pending' && t.refund.amount > 0)
    .map((tx) => {
      const r = tx.refund!;
      const land = refundLanding(data, tx, today);
      const estimated = land.to === 'card' && !tx.refundPeriod;
      const on = land.to === 'card' ? refundOnStatement(data, tx, tx.accountId, land.period) : 'open';
      const late = !!r.expect && r.expect < today;
      const early = land.to === 'card' && !!r.expect && land.due < r.expect;
      const status: BackStatus =
        on === 'in' ? 'inBank' : !r.approved ? 'requested' : late ? 'late' : !r.expect ? 'undated' : early ? 'check' : on === 'unsure' ? 'unsure' : 'counted';
      const date = r.expect && !late && !early ? (land.to === 'card' ? land.due : r.expect) : undefined;
      return { tx, amount: r.amount, status, date, land, estimated };
    });
}
