import { personName, splitsOf, unloggedPaid } from './split';
import { L } from '../labels';
import { fold } from '../ai/redact';
import type { Account, AppData, BalanceMark, Budget, GoalDeposit, ISODate, Installment, LeftMark, PaidEntry, PeriodKey, Recurring, Settings, Transaction } from './types';

const pad = (n: number) => String(n).padStart(2, '0');
const periodKey = (y: number, m: number): PeriodKey => `${y}-${pad(m)}`;

export function parsePeriod(p: PeriodKey): [number, number] {
  const [y, m] = p.split('-').map(Number);
  return [y, m];
}

export function shiftPeriod(p: PeriodKey, delta: number): PeriodKey {
  const [y, m] = parsePeriod(p);
  const idx = y * 12 + (m - 1) + delta;
  return periodKey(Math.floor(idx / 12), (idx % 12) + 1);
}

function clampDay(y: number, m: number, d: number): ISODate {
  const last = new Date(y, m, 0).getDate();
  return `${y}-${pad(m)}-${pad(Math.min(d, last))}`;
}

/** Tháng dương lịch (1 → 30/31) của một ngày: dùng cho chi tiêu, ngân sách, báo cáo. */
export const monthOf = (date: ISODate): PeriodKey => date.slice(0, 7);

/** Ngày đầu / cuối của tháng dương lịch. */
export function monthRange(period: PeriodKey): { start: ISODate; end: ISODate } {
  const [y, m] = parsePeriod(period);
  return { start: `${period}-01`, end: clampDay(y, m, 31) };
}

/** Kỳ sao kê thẻ (tháng đến hạn trả) mà một giao dịch thuộc về — chỉ dùng cho thẻ tín dụng. */
export function periodOf(date: ISODate, cutoffDay: number): PeriodKey {
  const key = `${date}|${cutoffDay}`;
  const hit = periodCache.get(key);
  if (hit) return hit;
  const [y, m, d] = date.split('-').map(Number);
  const out = d <= cutoffDay ? periodKey(y, m) : m === 12 ? periodKey(y + 1, 1) : periodKey(y, m + 1);
  if (periodCache.size > 20_000) periodCache.clear();
  periodCache.set(key, out);
  return out;
}

/** Chỉ phụ thuộc ngày + ngày chốt nên nhớ được mãi. */
const periodCache = new Map<string, PeriodKey>();

export interface PeriodInfo {
  period: PeriodKey;
  /** Khoảng ngày giao dịch được tính vào kỳ. */
  start: ISODate;
  end: ISODate;
  /** Ngày đến hạn trả thẻ. */
  due: ISODate;
  /** Ngày nhận lương dùng để trả kỳ này. */
  salary: ISODate;
}

/** Hạn trả: cùng tháng chốt nếu ngày trả sau ngày chốt (chốt 8, trả 25), không thì sang tháng sau (chốt 20, trả 4). */
function dueDate(period: PeriodKey, s: Settings): ISODate {
  const [y, m] = parsePeriod(s.dueDay > s.cutoffDay ? period : shiftPeriod(period, 1));
  return clampDay(y, m, s.dueDay);
}

export function periodInfo(period: PeriodKey, s: Settings): PeriodInfo {
  const [y, m] = parsePeriod(period);
  const [py, pm] = parsePeriod(shiftPeriod(period, -1));
  // Bắt đầu ngay sau ngày chốt của kỳ trước (tháng ngắn thì ngày chốt là ngày cuối tháng).
  const prevEnd = clampDay(py, pm, s.cutoffDay);
  const startDate = new Date(Date.parse(prevEnd + 'T12:00:00') + 86_400_000);
  return {
    period,
    start: `${startDate.getFullYear()}-${pad(startDate.getMonth() + 1)}-${pad(startDate.getDate())}`,
    end: clampDay(y, m, s.cutoffDay),
    due: dueDate(period, s),
    salary: clampDay(y, m, s.salaryDay),
  };
}

/** Khoảng ngày của kỳ sao kê thẻ, vd. "21/10 – 20/11"; chốt cuối tháng thì không cần ghi. */
export function periodRange(period: PeriodKey, s: Settings): string | undefined {
  if (s.cutoffDay >= 28) return undefined;
  const p = periodInfo(period, s);
  const d = (x: ISODate) => `${x.slice(8, 10)}/${x.slice(5, 7)}`;
  return `${d(p.start)} – ${d(p.end)}`;
}

export function todayISO(now = new Date()): ISODate {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Kỳ thẻ gần nhất chưa tới hạn (hôm nay <= ngày đến hạn). */
export function nextDuePeriod(today: ISODate, s: Settings): PeriodKey {
  const [y, m] = today.split('-').map(Number);
  let p = shiftPeriod(periodKey(y, m), -1);
  while (dueDate(p, s) < today) p = shiftPeriod(p, 1);
  return p;
}

export const isIncome = (t: Transaction) => t.kind === 'income';
/** Chuyển tiền giữa hai nguồn của mình — không phải chi, không phải thu. */
export const isTransfer = (t: Transaction) => t.kind === 'transfer';
/** Khoản chi (kể cả hoàn tiền, số âm). Khoản đã chuyển thành trả góp thì không: trả góp tính thay từng kỳ. */
export const isSpending = (t: Transaction) => !t.kind && !t.installmentId;
/** Cho vay / đi vay — không phải chi, không phải thu. */
export const isLoan = (t: Transaction) => t.kind === 'lend' || t.kind === 'borrow';

/** Giao dịch còn hiệu lực (bỏ khoản đã huỷ) — dùng cho mọi phép tính tiền. */
export const live = (data: AppData): Transaction[] => data.transactions.filter((t) => !t.cancelled);

/** Giao dịch trong tháng dương lịch. `withCancelled`: kèm khoản đã huỷ (để hiện trong Sổ chi). */
export function txInPeriod(data: AppData, period: PeriodKey, withCancelled = false): Transaction[] {
  return (withCancelled ? data.transactions : live(data)).filter((t) => monthOf(t.date) === period);
}

/** Giao dịch thuộc kỳ sao kê thẻ (theo ngày chốt). */
/** Ngày chốt / hạn trả của một thẻ: thẻ có ngày riêng thì dùng, không thì lấy ngày chung trong Cài đặt. */
export function cardSettings(data: AppData, cardId?: string): Settings {
  const a = cardId ? data.accounts.find((x) => x.id === cardId) : undefined;
  if (!a?.cutoffDay && !a?.dueDay) return data.settings;
  return { ...data.settings, cutoffDay: a.cutoffDay || data.settings.cutoffDay, dueDay: a.dueDay || data.settings.dueDay };
}

/** Kỳ sao kê của một khoản: kỳ đã gán khi đối soát (`statementPeriod`), không thì theo ngày giao dịch + ngày chốt của thẻ đó. */
export const stmtPeriodOf = (data: AppData, t: Transaction): PeriodKey => t.statementPeriod ?? periodOf(t.date, cardSettings(data, t.accountId).cutoffDay);

/**
 * Nhớ kết quả theo đối tượng dữ liệu: mỗi lần dựng màn hình hỏi lại hàng trăm lần mà dữ liệu không đổi.
 * Dữ liệu đổi (kể cả thay giao dịch / thẻ / số sao kê tại chỗ) thì tính lại.
 */
function perData<T>(compute: (data: AppData) => T): (data: AppData) => T {
  const cache = new WeakMap<AppData, { sig: readonly unknown[]; out: T }>();
  return (data) => {
    const sig = [data.settings, data.settings.cardSettled, data.accounts.length, data.installments.length, ...data.accounts, ...data.accounts.map((a) => a.confirmed), ...data.installments, ...data.transactions];
    const hit = cache.get(data);
    if (hit && hit.sig.length === sig.length && hit.sig.every((x, i) => x === sig[i])) return hit.out;
    const out = compute(data);
    cache.set(data, { sig, out });
    return out;
  };
}

/** Giao dịch còn hiệu lực, chia theo kỳ sao kê. */
const txByStatement = perData((data) => {
  const out = new Map<PeriodKey, Transaction[]>();
  for (const t of live(data)) {
    const p = stmtPeriodOf(data, t);
    const list = out.get(p);
    if (list) list.push(t);
    else out.set(p, [t]);
  }
  return out;
});

/** Kỳ của dòng sao kê mà khoản này đã được người dùng xác nhận khớp (`reconciled` = "kỳ|ngày|số tiền|nơi chi"). */
export const matchedPeriod = (t: Transaction): PeriodKey | undefined => t.reconciled?.match(/^(\d{4}-\d{2})\|/)?.[1];

/**
 * Đổi ngày chốt (chung hoặc riêng một thẻ) không được làm xê dịch giao dịch của kỳ đã xác nhận / đã tất toán / đã đối soát:
 * những khoản đó được giữ ở kỳ cũ (`statementPeriod`). Kỳ chưa xác nhận thì tính lại theo ngày chốt mới. Thẻ khác không đổi.
 */
export function pinOnCutoff(before: AppData, after: AppData): AppData {
  const changed = after.accounts.filter((a) => a.kind === 'credit' && cardSettings(before, a.id).cutoffDay !== cardSettings(after, a.id).cutoffDay);
  if (!changed.length) return after;
  const ids = new Set(changed.map((a) => a.id));
  const locked = (cardId: string, p: PeriodKey) => {
    const a = before.accounts.find((x) => x.id === cardId);
    const h = a?.history;
    return a?.confirmed?.[p] !== undefined || !!before.settings.cardSettled?.includes(`${cardId}:${p}`) || (!!h && p <= h.through) || (a?.paidOutside?.[p] ?? 0) > 0 || !!a?.leftAt?.[p]?.length;
  };
  let moved = false;
  const transactions = after.transactions.map((t) => {
    if (!ids.has(t.accountId) || t.statementPeriod || t.kind) return t;
    const old = periodOf(t.date, cardSettings(before, t.accountId).cutoffDay);
    if (old === periodOf(t.date, cardSettings(after, t.accountId).cutoffDay)) return t;
    if (!locked(t.accountId, old) && !t.reconciled) return t;
    moved = true;
    return { ...t, statementPeriod: old };
  });
  return moved ? { ...after, transactions } : after;
}

/** Giao dịch thuộc kỳ sao kê `period` (mỗi thẻ theo ngày chốt của thẻ đó; kỳ đã gán khi đối soát được ưu tiên). */
export function txInStatement(data: AppData, period: PeriodKey): Transaction[] {
  return txByStatement(data).get(period)?.slice() ?? [];
}

/** Các kỳ hạn trả góp hay gặp. */
export const INSTALLMENT_TERMS = [3, 6, 9, 12, 18, 24, 36];

export function installmentActive(i: Installment, period: PeriodKey): boolean {
  if (period < i.firstPeriod) return false;
  if (i.months == null) return true;
  return period <= shiftPeriod(i.firstPeriod, i.months - 1);
}

/** Tiền trả mỗi kỳ khi trả đều hàng tháng theo gốc, số kỳ và lãi suất %/năm (0% → chia đều). */
export function installmentPayment(principal: number, months: number, ratePerYear = 0): number {
  if (!principal || !months) return 0;
  const r = ratePerYear / 12 / 100;
  return Math.round(r ? (principal * r) / (1 - Math.pow(1 + r, -months)) : principal / months);
}

/**
 * Gốc phải trả của một kỳ theo từng hợp đồng (ngân hàng làm tròn từng hợp đồng: kỳ sau = phần nguyên, kỳ đầu gánh phần lẻ).
 * Không có `parts` / có lãi → chia đều `monthly`.
 */
export function installmentPrincipal(i: Installment, period: PeriodKey): number {
  if (!installmentActive(i, period)) return 0;
  if (!i.parts?.length || !i.months || i.ratePerYear) return i.monthly;
  const n = i.months;
  const first = period === i.firstPeriod;
  return sum(i.parts.map((p) => (first ? p - Math.floor(p / n) * (n - 1) : Math.floor(p / n))));
}

/** Số tiền trả góp tính vào kỳ này: số thực tế đã nhập theo sao kê, không thì gốc theo hợp đồng (+ phí chuyển đổi ở kỳ đầu). */
export function installmentAmount(i: Installment, period: PeriodKey): number {
  if (!installmentActive(i, period)) return 0;
  const actual = i.actual?.[period];
  if (actual !== undefined) return actual;
  return installmentPrincipal(i, period) + (period === i.firstPeriod ? i.fee ?? 0 : 0);
}

/** Nhập số thực tế của một kỳ theo sao kê (bỏ trống = về số app tính). Ghi lịch sử để hoàn tác. */
export function setInstallmentActual(i: Installment, period: PeriodKey, amount: number | undefined, today: ISODate): Installment {
  const from = i.actual?.[period];
  const actual = { ...(i.actual ?? {}) };
  if (amount === undefined) delete actual[period];
  else actual[period] = amount;
  return { ...i, actual, actualLog: [...(i.actualLog ?? []), { period, from, to: amount, at: today }] };
}

/** Các hợp đồng của một khoản gộp: tiền gốc từng khoản quẹt đã chuyển thành trả góp này (dữ liệu cũ chưa có `parts`). */
export function installmentParts(data: AppData, i: Installment): number[] | undefined {
  if (i.parts?.length || i.ratePerYear || !i.months) return i.parts;
  const linked = data.transactions.filter((t) => t.installmentId === i.id && !t.cancelled).map((t) => t.amount);
  if (linked.length < 1 || (i.principal !== undefined && sum(linked) !== i.principal)) return undefined;
  // Chỉ nâng cấp khi số đều hiện tại đúng là tổng gốc chia đều (không phải số người dùng tự nhập khác đi).
  if (Math.abs(i.monthly * i.months - sum(linked)) > i.months) return undefined;
  return linked;
}

/** Phần mình chịu của kỳ trả góp (khoản mua có chia tiền): dùng cho ngân sách; sao kê / số dư thẻ vẫn tính đủ. */
export const installmentMine = (i: Installment, period: PeriodKey) => Math.round(installmentAmount(i, period) * (i.share ?? 1));

/**
 * Gộp các khoản quẹt cùng một thẻ thành một khoản trả góp (như ngân hàng chuyển đổi một lần, phí tính một lần vào kỳ đầu).
 * Kỳ đầu = kỳ sao kê của khoản muộn nhất. Các khoản gốc giữ lại, gắn `installmentId` (không tính chi / sao kê nữa,
 * vẫn theo dõi người khác còn nợ). Có chia tiền thì ngân sách chỉ tính phần mình theo tỉ lệ tổng.
 */
export function mergeInstallment(
  data: AppData,
  txs: Transaction[],
  o: { id: string; categoryId: string; name: string; months: number; fee?: number },
): { item: Installment; txs: Transaction[] } {
  const principal = sum(txs.map((t) => t.amount));
  const mine = sum(txs.map((t) => t.myShare));
  const last = txs.reduce((a, b) => (b.date > a.date ? b : a));
  const item: Installment = {
    id: o.id,
    name: o.name,
    accountId: last.accountId,
    categoryId: o.categoryId,
    monthly: installmentPayment(principal, o.months),
    firstPeriod: periodOf(last.date, cardSettings(data, last.accountId).cutoffDay),
    months: o.months,
    principal,
    fee: o.fee || undefined,
    share: principal > 0 && mine !== principal ? mine / principal : undefined,
    // Mỗi khoản quẹt là một hợp đồng: ngân hàng làm tròn từng hợp đồng.
    parts: txs.length > 1 ? txs.map((t) => t.amount) : undefined,
  };
  return { item, txs: txs.map((t) => ({ ...t, installmentId: o.id })) };
}

/** Đã trả bao nhiêu kỳ (tính cả kỳ đang xem) và còn phải trả bao nhiêu. */
export function installmentProgress(i: Installment, period: PeriodKey) {
  if (!i.months) return null;
  const paid = Math.max(0, Math.min(installmentIndex(i, period), i.months));
  const end = shiftPeriod(i.firstPeriod, i.months - 1);
  // Còn phải trả = tổng các kỳ sau (theo từng hợp đồng / số thực tế đã nhập).
  let amountLeft = 0;
  for (let p = shiftPeriod(i.firstPeriod, paid); p <= end; p = shiftPeriod(p, 1)) amountLeft += installmentAmount(i, p);
  // Kỳ trả cuối (YYYY-MM) để hiện "hết MM/YYYY".
  return { paid, left: i.months - paid, amountLeft, end };
}

export function installmentIndex(i: Installment, period: PeriodKey): number {
  const [y1, m1] = parsePeriod(i.firstPeriod);
  const [y2, m2] = parsePeriod(period);
  return (y2 - y1) * 12 + (m2 - m1) + 1;
}

export interface Statement {
  period: PeriodKey;
  purchases: number;
  refunds: number;
  installments: { item: Installment; amount: number }[];
  total: number;
  transactions: Transaction[];
  /** Hoàn tiền về sau ngày chốt kỳ này, trước hạn trả: ngân hàng trừ vào số phải trả kỳ này (đã tính vào "đã trả"). */
  refundsAfter: number;
}

/** Giao dịch thẻ nằm trong sao kê một kỳ (chưa xét hoàn tiền sau chốt). */
function statementTxs(data: AppData, period: PeriodKey, creditIds: Set<string>): Transaction[] {
  // Cho bạn bè vay bằng thẻ cũng nằm trong sao kê: ngân hàng vẫn đòi đủ.
  return txInStatement(data, period).filter((t) => creditIds.has(t.accountId) && (isSpending(t) || t.kind === 'lend'));
}

function statementInstallments(data: AppData, period: PeriodKey, creditIds: Set<string>) {
  return data.installments
    .filter((i) => creditIds.has(i.accountId) && installmentActive(i, period))
    .map((item) => ({ item, amount: installmentAmount(item, period) }));
}

/**
 * Khoản hoàn `tx` so với số sao kê kỳ `period` (Đợt 3d.6):
 * `open` = kỳ chưa xác nhận số ngân hàng; `in` = người dùng xác nhận sao kê đã trừ khoản này (không trừ nữa);
 * `out` = xác nhận sao kê chưa trừ (trừ một lần); `unsure` = có số ngân hàng nhưng chưa rõ đã trừ chưa (giữ nguyên số ngân hàng).
 */
export function refundOnStatement(data: AppData, tx: Transaction, cardId: string, period: PeriodKey): 'open' | 'in' | 'out' | 'unsure' {
  const total = data.accounts.find((a) => a.id === cardId)?.confirmed?.[period];
  if (total === undefined) return 'open';
  const s = tx.refundStated;
  if (!s || s.period !== period || s.total !== total) return 'unsure';
  return s.included ? 'in' : 'out';
}

/**
 * Tiền hoàn về ngày `date` sau hạn trả của kỳ `period`, và người dùng chưa xác nhận ngoại lệ (Đợt 3d.6.1):
 * hạn đã qua trước lúc có tiền nên không được giảm nghĩa vụ của kỳ đó.
 */
export function refundPastDue(data: AppData, tx: Transaction, cardId: string, period: PeriodKey): boolean {
  if (tx.date <= periodInfo(period, cardSettings(data, cardId)).due) return false;
  return !(tx.refundPastDue?.period === period && tx.refundPastDue.date === tx.date);
}

type LateRefund = { cardId: string; period: PeriodKey; amount: number; held?: 'in' | 'unsure' | 'late' };

/**
 * Hoàn tiền về thẻ sau ngày chốt kỳ trước, tới hạn trả kỳ đó, lúc kỳ đó còn nợ: ngân hàng trừ luôn vào số phải trả
 * kỳ trước (không nằm trong sao kê kỳ sau nữa). Trả về: id khoản hoàn → kỳ được trừ + số tiền được trừ.
 * `held` = không trừ thêm vào kỳ đó: `in` sao kê đã gồm, `unsure` chưa rõ (Đợt 3d.6), `late` tiền về sau hạn kỳ đó mà chưa xác nhận ngoại lệ (3d.6.1).
 */
export const lateRefunds = perData(computeLateRefunds);

function computeLateRefunds(data: AppData): ReadonlyMap<string, LateRefund> {
  const out = new Map<string, LateRefund>();
  for (const card of data.accounts.filter((a) => a.kind === 'credit')) {
    const cs = cardSettings(data, card.id);
    const ids = new Set([card.id]);
    const tx = live(data).filter((t) => t.accountId === card.id || t.toAccountId === card.id);
    const refunds = tx.filter((t) => t.accountId === card.id && isSpending(t) && t.amount < 0).sort((a, b) => a.date.localeCompare(b.date));
    const pays = tx.filter((t) => isTransfer(t) && t.toAccountId === card.id);
    const movedOut = new Map<PeriodKey, number>();
    const movedIn = new Map<PeriodKey, number>();
    for (const r of refunds) {
      const own = stmtPeriodOf(data, r);
      // Đã khớp một dòng của sao kê kỳ này: bằng chứng từ ngân hàng, không đoán sang kỳ khác (Đợt 3d.6.2).
      if (matchedPeriod(r) === own) continue;
      const prev = shiftPeriod(own, -1);
      const info = periodInfo(prev, cs);
      // Người dùng đã chọn kỳ (Đợt 2): theo đúng lựa chọn, không đoán.
      if (r.refundPeriod) {
        const to = r.refundPeriod;
        const on = refundOnStatement(data, r, card.id, to);
        // Đúng kỳ chứa ngày hoàn: đã nằm trong số app tính / số ngân hàng, trừ khi người dùng nói sao kê chưa trừ.
        if (to === own && on !== 'out') continue;
        const held = on === 'in' || on === 'unsure' ? on : refundPastDue(data, r, card.id, to) ? 'late' : undefined;
        out.set(r.id, { cardId: card.id, period: to, amount: -r.amount, ...(held ? { held } : {}) });
        if (!held) movedIn.set(to, (movedIn.get(to) ?? 0) - r.amount);
        movedOut.set(own, (movedOut.get(own) ?? 0) - r.amount);
        continue;
      }
      // Vừa mất khớp sao kê: chưa đủ căn cứ để đoán, chờ người dùng xác nhận lại (Đợt 3d.6.3).
      if (r.refundRecheck) continue;
      if (r.date > info.due || data.settings.cardSettled?.includes(`${card.id}:${prev}`)) continue;
      // Hoàn cho món mua cùng kỳ (mua rồi trả hàng sau ngày chốt): hai khoản bù nhau ở kỳ này, không đụng kỳ trước.
      if (tx.some((p) => p.accountId === card.id && isSpending(p) && p.amount === -r.amount && p.date <= r.date && stmtPeriodOf(data, p) === own)) continue;
      // Ngân hàng chỉ trừ vào số phải trả khi mình trả SAU lúc tiền hoàn về (tới hạn trả). Chưa ghi lần trả đó thì thôi.
      if (!pays.some((p) => p.date >= r.date && p.date <= info.due)) continue;
      const total =
        sum(statementTxs(data, prev, ids).map((t) => t.amount)) +
        sum(statementInstallments(data, prev, ids).map((i) => i.amount)) -
        (movedOut.get(prev) ?? 0);
      // Đã trả trước lúc tiền hoàn về (sau ngày chốt): trả đủ rồi thì tiền hoàn để dành cho kỳ sau.
      const paidBefore = sum(
        pays
          .filter((p) => p.date > info.end && p.date <= r.date)
          .filter((p) => (p.source?.match(/^cardpay:(\d{4}-\d{2})$/)?.[1] ?? prev) === prev)
          .map((p) => p.amount),
      );
      const v = Math.min(-r.amount, total - (movedIn.get(prev) ?? 0) - paidBefore);
      if (v <= 0) continue;
      out.set(r.id, { cardId: card.id, period: prev, amount: v });
      movedIn.set(prev, (movedIn.get(prev) ?? 0) + v);
      movedOut.set(own, (movedOut.get(own) ?? 0) + v);
    }
  }
  return out;
}

/** Sao kê thẻ tín dụng của một kỳ: giao dịch (đã trừ hoàn tiền) + trả góp. */
export function statement(data: AppData, period: PeriodKey, accountId?: string): Statement {
  const creditIds = new Set(
    data.accounts.filter((a) => a.kind === 'credit' && (!accountId || a.id === accountId)).map((a) => a.id),
  );
  const late = lateRefunds(data);
  // Khoản hoàn đã trừ vào kỳ trước: bỏ phần đó khỏi kỳ này (trừ hết thì bỏ hẳn khỏi danh sách).
  const txs = statementTxs(data, period, creditIds).filter((t) => (late.get(t.id)?.amount ?? 0) !== -t.amount);
  const purchases = sum(txs.filter((t) => t.amount > 0).map((t) => t.amount));
  const refunds = sum(txs.filter((t) => t.amount < 0).map((t) => t.amount + (late.get(t.id)?.amount ?? 0)));
  const installments = statementInstallments(data, period, creditIds);
  const into = [...late.values()].filter((x) => x.period === period && creditIds.has(x.cardId));
  const refundsAfter = sum(into.filter((x) => !x.held).map((x) => x.amount));
  return {
    period,
    purchases,
    refunds,
    installments,
    total: purchases + refunds + sum(installments.map((i) => i.amount)),
    transactions: txs,
    refundsAfter,
  };
}

/** Phần người khác chịu trong khoản này (tổng của mọi người). */
export const otherShare = (t: Transaction) => sum(splitsOf(t).map((x) => x.amount));
/** Người khác còn nợ mình bao nhiêu trong khoản này. */
export const outstanding = (t: Transaction) => sum(splitsOf(t).map((x) => x.amount - x.paid));

/** Gom số còn nợ theo từng người. */
function owedBy(txs: Transaction[]) {
  const open = txs.filter((t) => outstanding(t) !== 0);
  const per = new Map<string, { amount: number; count: number }>();
  for (const t of open)
    for (const x of splitsOf(t)) {
      if (x.amount === x.paid) continue;
      const cur = per.get(x.person) ?? { amount: 0, count: 0 };
      per.set(x.person, { amount: cur.amount + x.amount - x.paid, count: cur.count + 1 });
    }
  const byPerson = [...per.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.amount - a.amount);
  return { open, total: sum(open.map(outstanding)), byPerson };
}

/** Mình đang nợ ai bao nhiêu (các khoản đi vay chưa trả hết). */
export const payables = (data: AppData) => owedBy(live(data).filter((t) => t.kind === 'borrow'));

/** Ai đang nợ mình bao nhiêu (chia tiền + cho vay; từng người, chỉ tính khoản chưa trả xong). */
/** Người khác còn nợ mình. Truyền `accountId` = chỉ các khoản đi ra từ nguồn đó (vd. 1 thẻ). */
export const receivables = (data: AppData, accountId?: string) =>
  owedBy(live(data).filter((t) => t.kind !== 'borrow' && (!accountId || t.accountId === accountId)));

export interface BudgetRow {
  categoryId: string;
  limit: number;
  spent: number;
  remaining: number;
}

/**
 * Phần mình chịu của khoản `t` (ghi ở kỳ `from`) tính vào kỳ `period`.
 * Khoản đóng trước nhiều tháng chia đều; tháng cuối nhận phần lẻ cho đủ số.
 */
export function spreadShare(t: Transaction, from: PeriodKey, period: PeriodKey): number {
  const n = Math.max(1, t.spreadMonths ?? 1);
  if (n === 1) return from === period ? t.myShare : 0;
  const [y1, m1] = parsePeriod(from);
  const [y2, m2] = parsePeriod(period);
  const i = (y2 - y1) * 12 + (m2 - m1);
  if (i < 0 || i >= n) return 0;
  const each = Math.round(t.myShare / n);
  return i === n - 1 ? t.myShare - each * (n - 1) : each;
}

/**
 * Khoản chi được cho tiền để trả, người dùng đã xác nhận (id khoản chi → id khoản thu).
 * Một trong hai khoản bị xoá, huỷ, đổi số tiền, chia với người khác hay chuyển trả góp thì hết hiệu lực.
 */
export function coveredTxs(data: AppData): Map<string, string> {
  const out = new Map<string, string>();
  const pairs = Object.entries(data.settings.covered ?? {}).filter(([, inc]) => inc);
  if (!pairs.length) return out;
  const byId = new Map(live(data).map((t) => [t.id, t]));
  const used = new Set<string>();
  for (const [id, incId] of pairs) {
    const t = byId.get(id);
    const inc = byId.get(incId);
    if (!t || !inc || used.has(incId) || !canCover(data, t) || !isIncome(inc) || inc.amount !== t.amount) continue;
    used.add(incId);
    out.set(id, incId);
  }
  return out;
}

/** Chỉ khoản ăn tiêu mình chịu hết: khoản cố định có câu hỏi riêng, khoản chia tiền đã trừ phần người khác. */
export const canCover = (data: AppData, t: Transaction) =>
  isSpending(t) && t.amount > 0 && t.myShare === t.amount && !t.refundOf && data.categories.find((c) => c.id === t.categoryId)?.kind === 'spend';

/** Đã chi theo danh mục của một kỳ — chỉ tính phần mình chịu. */
export function spentByCategory(data: AppData, period: PeriodKey): Map<string, number> {
  const out = new Map<string, number>();
  const covered = coveredTxs(data);
  for (const t of live(data)) {
    if (!isSpending(t) || covered.has(t.id)) continue;
    const share = spreadShare(t, monthOf(t.date), period);
    if (share) out.set(t.categoryId, (out.get(t.categoryId) ?? 0) + share);
  }
  for (const i of data.installments) {
    if (installmentActive(i, period)) out.set(i.categoryId, (out.get(i.categoryId) ?? 0) + installmentMine(i, period));
  }
  return out;
}

/** Các khoản tạo nên số "đã chi" của một mục trong kỳ (phần mình chịu tính vào kỳ đó), mới nhất trước. */
export function spentTxs(data: AppData, period: PeriodKey, categoryId: string): { tx: Transaction; share: number; covered?: boolean }[] {
  const covered = coveredTxs(data);
  return live(data)
    .filter((t) => isSpending(t) && t.categoryId === categoryId)
    .map((tx) => (covered.has(tx.id) ? { tx, share: 0, covered: true } : { tx, share: spreadShare(tx, monthOf(tx.date), period) }))
    .filter((x) => x.share !== 0 || ((x.tx.myShare === 0 || covered.has(x.tx.id)) && monthOf(x.tx.date) === period))
    .sort((a, b) => b.tx.date.localeCompare(a.tx.date));
}

/** Danh mục tiết kiệm (cố định): bỏ tiền vào Mục tiêu cũng là đã đóng tiết kiệm. */
export const isSavingCategory = (c: { id: string; name: string; kind: string }) => c.kind === 'fixed' && (c.id === 'saving' || /tiet kiem|de danh/.test(fold(c.name)));

/** Số tiền giao dịch này lấy ra khỏi các ví app đang cộng (khoản chi bằng thẻ cũng tính: nợ thẻ đã được chừa). */
export function txOut(data: AppData, t: Transaction): number {
  if (t.cancelled || t.amount <= 0) return 0;
  if (!t.kind) return t.amount;
  if (t.kind !== 'transfer') return 0;
  const own = data.accounts.filter((a) => a.kind !== 'credit');
  const tracked = own.filter((a) => a.balanceAdjust !== undefined);
  const cash = (tracked.length ? tracked : own).map((a) => a.id);
  // Trả nợ thẻ không phải là cất tiền.
  if (data.accounts.find((a) => a.id === t.toAccountId)?.kind === 'credit') return 0;
  return cash.includes(t.accountId) && !cash.includes(t.toAccountId ?? '') ? t.amount : 0;
}

/**
 * Lần góp đã nối với giao dịch trừ ví (P0-09): giao dịch giải thích được bao nhiêu. Một giao dịch không giải thích quá số tiền của nó
 * dù nối với nhiều lần góp (ghi trước được trước). Giao dịch đã gộp trùng thì theo khoản được giữ; bị xoá / huỷ thì `explained` = 0.
 */
export function goalLinks(data: AppData): Map<GoalDeposit, { tx?: Transaction; explained: number }> {
  const out = new Map<GoalDeposit, { tx?: Transaction; explained: number }>();
  const left = new Map<string, number>();
  for (const d of (data.goals ?? []).flatMap((g) => g.deposits)) {
    if (d.at !== 'out' || !d.txId || d.amount <= 0) continue;
    const tx = data.transactions.find((t) => t.id === d.txId) ?? data.transactions.find((t) => t.mergeLog?.some((m) => m.dropped.id === d.txId));
    const room = tx ? (left.get(tx.id) ?? txOut(data, tx)) : 0;
    const explained = Math.min(d.amount, room);
    if (tx) left.set(tx.id, room - explained);
    out.set(d, { tx, explained });
  }
  return out;
}

export function budgetReport(data: AppData, period: PeriodKey) {
  const budget: Budget | undefined = data.budgets.find((b) => b.period === period);
  const spent = spentByCategory(data, period);
  // Tiền bỏ vào Mục tiêu trong tháng tính là đã đóng dòng tiết kiệm (lấy số lớn hơn, phòng khi vừa ghi chi vừa bỏ vào mục tiêu cùng một khoản).
  const saving = data.categories.find(isSavingCategory);
  // Đã ghi rõ nơi giữ (P0-09): nối với giao dịch chi thì khoản đó đã nằm trong số đã chi; còn lại là khoản riêng, cộng thêm.
  if (saving && data.goals?.length) {
    const links = goalLinks(data);
    let unsure = 0;
    let own = 0;
    let linked = 0;
    for (const d of data.goals.flatMap((g) => g.deposits).filter((x) => !x.opening && monthOf(x.date) === period)) {
      const l = links.get(d);
      if (!d.at) unsure += d.amount;
      else if (!l) own += d.amount;
      else {
        unsure += d.amount - l.explained;
        if (l.tx?.kind === 'transfer') own += l.explained;
        else if (l.tx?.categoryId === saving.id && monthOf(l.tx.date) === period) linked += l.explained;
      }
    }
    const had = spent.get(saving.id) ?? 0;
    const done = own + linked + Math.max(unsure, had - linked);
    if (done > had) spent.set(saving.id, done);
  }
  const rows: BudgetRow[] = (budget?.lines ?? []).map((l) => {
    const s = spent.get(l.categoryId) ?? 0;
    return { categoryId: l.categoryId, limit: l.limit, spent: s, remaining: l.limit - s };
  });
  const budgeted = new Set(rows.map((r) => r.categoryId));
  const unbudgeted = [...spent.entries()]
    .filter(([id, v]) => !budgeted.has(id) && v !== 0)
    .map(([categoryId, s]) => ({ categoryId, limit: 0, spent: s, remaining: -s }));
  const totalLimit = sum(rows.map((r) => r.limit));
  // Trả góp tính theo số thật của tháng (dòng ngân sách loại trả góp nếu có thì bỏ qua, tránh trừ 2 lần).
  const kind = new Map(data.categories.map((c) => [c.id, c.kind]));
  const planned = sum(rows.filter((r) => kind.get(r.categoryId) !== 'installment').map((r) => r.limit));
  const installments = sum(data.installments.filter((i) => installmentActive(i, period)).map((i) => installmentMine(i, period)));
  return {
    budget,
    rows,
    unbudgeted,
    income: budget?.income ?? 0,
    totalLimit,
    installments,
    /** Lương − các dòng ngân sách − trả góp: số thật sự chưa chia, âm là đặt lố. */
    unallocated: (budget?.income ?? 0) - planned - installments,
    totalSpent: sum([...spent.values()]),
  };
}

/**
 * Kiểm tra đủ tiền trả thẻ: tiền hiện có − các khoản cố định còn phải chi trong kỳ − sao kê.
 * Tương ứng tab "DOC TREN DIEN THOAI" trong file Excel.
 */
/**
 * Tiền trả thẻ được chia cho từng kỳ giống ngân hàng: trả cho sao kê đã chốt còn nợ, cũ nhất trước
 * (trả trễ hạn vẫn tính cho kỳ cũ). Không còn kỳ nào đã chốt mà chưa trả thì mới tính là trả trước cho kỳ đang chạy.
 */
export const cardPayments = (data: AppData, cardId: string): Map<PeriodKey, number> => cardPaid(data, cardId).out;

/** `out`: phần đã trừ khỏi số phải trả (gồm phần chênh mà mốc còn phải trả xác nhận); `real`: chỉ tiền thật sự đã ghi là trả. */
interface Paid {
  out: Map<PeriodKey, number>;
  real: Map<PeriodKey, number>;
}

function cardPaid(data: AppData, cardId: string): Paid {
  // Nhớ theo dữ liệu hiện tại; dữ liệu đổi (kể cả sửa tại chỗ) thì tính lại.
  // Tính cả từng tài khoản: sửa số sao kê / trả ngoài app của một thẻ (kể cả sửa tại chỗ) thì tính lại.
  const sig = [data.transactions, data.transactions.length, data.accounts, data.accounts.length, data.settings, data.installments, ...data.accounts] as const;
  let entry = paymentsCache.get(data);
  if (!entry || entry.sig.some((x, i) => x !== sig[i])) paymentsCache.set(data, (entry = { sig, byCard: new Map() }));
  const byCard = entry.byCard;
  const hit = byCard.get(cardId);
  if (hit) return hit;
  const out = computeCardPayments(data, cardId);
  byCard.set(cardId, out);
  return out;
}

/** Dữ liệu không đổi trong một lần hiển thị: nhớ kết quả chia tiền trả thẻ theo đúng đối tượng dữ liệu. */
const paymentsCache = new WeakMap<AppData, { sig: readonly unknown[]; byCard: Map<string, Paid> }>();

/** Kỳ đầu tiên thẻ có giao dịch / trả góp (để không bỏ sót kỳ cũ còn nợ, dù quá hạn bao lâu). */
export function firstCardPeriod(data: AppData, cardId: string, fallback: PeriodKey): PeriodKey {
  let first = fallback;
  for (const t of data.transactions) if (t.accountId === cardId && !t.cancelled) first = stmtPeriodOf(data, t) < first ? stmtPeriodOf(data, t) : first;
  for (const i of data.installments) if (i.accountId === cardId && i.firstPeriod < first) first = i.firstPeriod;
  // Không giới hạn số năm: khoản nợ cũ chưa tất toán vẫn phải hiện (TASK-0021 Đợt 2.1).
  return first;
}

/** Kỳ cuối cùng thẻ có khoản phải trả (giao dịch / kỳ trả góp cuối). */
function lastCardPeriod(data: AppData, cardId: string, from: PeriodKey): PeriodKey {
  let last = from;
  for (const t of data.transactions) if (t.accountId === cardId && !t.cancelled && stmtPeriodOf(data, t) > last) last = stmtPeriodOf(data, t);
  for (const i of data.installments) {
    if (i.accountId !== cardId || !i.months) continue;
    const end = shiftPeriod(i.firstPeriod, i.months - 1);
    if (end > last) last = end;
  }
  return last;
}

/** Còn phải trả của một kỳ: số phải trả (sao kê đã xác nhận, không thì app tính) − đã trả (gồm trả ngoài app, dư có chuyển sang). Mọi màn dùng chung. */
export function periodLeft(data: AppData, cardId: string, period: PeriodKey): number {
  if (markedSettled(data, cardId, period)) return 0;
  return Math.max(0, periodOwed(data, cardId, period) - (cardPayments(data, cardId).get(period) ?? 0));
}

/** Trả dư: tiền đã trả cho các kỳ sau kỳ `open` (ngân hàng giữ làm số dư có). */
export function cardCredit(data: AppData, cardId: string, open: PeriodKey): number {
  let credit = 0;
  for (const [p, v] of cardPayments(data, cardId)) if (p > open) credit += v;
  // Kỳ đang quẹt nhận nhiều hơn số đang nợ (chưa có kỳ sau để chuyển): phần dư cũng là dư có.
  credit += Math.max(0, (cardPayments(data, cardId).get(open) ?? 0) - periodOwed(data, cardId, open));
  return credit;
}

/** Số phải trả của kỳ: số trên sao kê ngân hàng đã xác nhận, chưa xác nhận thì số app tính. */
export function periodOwed(data: AppData, cardId: string, period: PeriodKey): number {
  const confirmed = data.accounts.find((a) => a.id === cardId)?.confirmed?.[period];
  return confirmed ?? statement(data, period, cardId).total;
}

/** Đánh dấu tay "đã trả xong" (bản cũ), hoặc nằm trong các kỳ người dùng xác nhận đã tất toán (`Account.history`),
 * hoặc là kỳ góp có trước khi ghi thẻ trong app (`assumedSettled`). */
export const markedSettled = (data: AppData, cardId: string, period: PeriodKey) =>
  !!data.settings.cardSettled?.includes(`${cardId}:${period}`) || historySettled(data, cardId, period) || assumedSettled(data, cardId, period);

/** Kỳ nằm trong phần lịch sử người dùng đã xác nhận tất toán. */
export const historySettled = (data: AppData, cardId: string, period: PeriodKey) => {
  const h = data.accounts.find((a) => a.id === cardId)?.history;
  return !!h && period <= h.through;
};

/* ---------- Kỳ góp có trước khi ghi thẻ trong app ---------- */

/** Mỗi thẻ: kỳ đầu tiên có giao dịch ghi trong app, và ngày ghi gần nhất của thẻ (gồm lần trả thẻ). */
const cardSpan = perData((data) => {
  const out = new Map<string, { first?: PeriodKey; last: ISODate }>();
  for (const t of live(data)) {
    for (const id of new Set([t.accountId, t.toAccountId])) {
      if (!id) continue;
      const s = out.get(id) ?? { last: '' };
      if (t.date > s.last) s.last = t.date;
      if (id === t.accountId) {
        const p = stmtPeriodOf(data, t);
        if (!s.first || p < s.first) s.first = p;
      }
      out.set(id, s);
    }
  }
  return out;
});

/**
 * Kỳ chỉ có tiền góp của khoản mua từ trước khi bắt đầu ghi thẻ này: lần trả hồi đó không nằm trong app nên coi như đã trả,
 * để không ăn vào tiền trả các sao kê sau. Không đoán khi: thẻ chưa ghi giao dịch nào; chưa có ghi chép nào sau hạn kỳ đó
 * (có thể còn nợ thật); người dùng đã nhập gì cho kỳ đó; hoặc đã bấm "Vẫn còn nợ" (`oldDue`). Không ghi gì vào dữ liệu.
 */
function assumedSettled(data: AppData, cardId: string, period: PeriodKey, ignoreFlag = false): boolean {
  const span = cardSpan(data).get(cardId);
  if (!span?.first || period >= span.first) return false;
  const a = data.accounts.find((x) => x.id === cardId);
  if (a?.kind !== 'credit' || (a.oldDue && !ignoreFlag)) return false;
  if (a.confirmed?.[period] !== undefined || a.leftAt?.[period]?.length || (a.paidOutside?.[period] ?? 0) > 0) return false;
  if (periodInfo(period, cardSettings(data, cardId)).due >= span.last) return false;
  return !live(data).some((t) => t.toAccountId === cardId && t.source === `cardpay:${period}`);
}

/** Các kỳ đang coi như đã trả và tổng tiền. `ignoreFlag`: cả khi người dùng đã bấm "Vẫn còn nợ" (để hiện nút hoàn tác). */
export function assumedPaid(data: AppData, cardId: string, ignoreFlag = false): { periods: PeriodKey[]; total: number } {
  const periods: PeriodKey[] = [];
  let total = 0;
  const end = cardSpan(data).get(cardId)?.first;
  if (end)
    for (let p = firstCardPeriod(data, cardId, end); p < end; p = shiftPeriod(p, 1)) {
      if (data.settings.cardSettled?.includes(`${cardId}:${p}`) || historySettled(data, cardId, p) || !assumedSettled(data, cardId, p, ignoreFlag)) continue;
      const owed = periodOwed(data, cardId, p);
      if (owed <= 0) continue;
      periods.push(p);
      total += owed;
    }
  return { periods, total };
}

/* ---------- Mốc "còn phải trả" (P0-11) ---------- */

/** Mốc còn phải trả đang dùng của một kỳ. */
export const leftMark = (data: AppData, cardId: string, period: PeriodKey): LeftMark | undefined => data.accounts.find((a) => a.id === cardId)?.leftAt?.[period]?.at(-1);

/** Id của khoản này trong mốc (khoản đã gộp trùng thì theo khoản bị gộp). */
export const seenId = (m: LeftMark, t: Transaction): string | undefined =>
  t.id in m.seen ? t.id : t.mergeLog?.find((x) => x.dropped.id in m.seen)?.dropped.id;

/** Lần trả / hoàn tiền so với mốc: đã nằm trong số xác nhận, xảy ra sau, hay cùng ngày chưa rõ (chưa rõ thì chưa trừ, và hỏi). */
export function leftScope(m: LeftMark, t: Transaction): 'in' | 'after' | 'ask' {
  if (m.after?.includes(t.id)) return 'after';
  if (seenId(m, t) || t.date < m.date) return 'in';
  // Bấm "Ghi nhận thanh toán" cùng ngày: app điền theo số còn phải trả vừa xác nhận, nên là lần trả sau đó.
  if (t.date > m.date || t.source?.startsWith('cardpay:')) return 'after';
  return 'ask';
}

/** Số mốc đưa vào tính: số sao kê được xác nhận SAU mốc mà thấp hơn thì không thể còn nợ nhiều hơn sao kê. */
function markLeft(data: AppData, cardId: string, period: PeriodKey, m: LeftMark): number {
  const c = data.accounts.find((a) => a.id === cardId)?.confirmed?.[period];
  return c !== undefined && c !== m.was.confirmed ? Math.min(m.left, Math.max(0, c)) : m.left;
}

function computeCardPayments(data: AppData, cardId: string): Paid {
  const out = new Map<PeriodKey, number>();
  const add = (p: PeriodKey, v: number) => out.set(p, (out.get(p) ?? 0) + v);
  const marks = new Map<PeriodKey, LeftMark>();
  for (const p of Object.keys(data.accounts.find((a) => a.id === cardId)?.leftAt ?? {})) {
    const m = leftMark(data, cardId, p);
    if (m && !markedSettled(data, cardId, p)) marks.set(p, m);
  }
  // Tiền ghi nhận sau mốc: trừ vào số đã xác nhận, đúng một lần.
  const later = new Map<PeriodKey, number>();
  const split = (p: PeriodKey, v: number, after: boolean) => (after ? later.set(p, (later.get(p) ?? 0) + v) : add(p, v));
  // Tiền hoàn về sau ngày chốt mà ngân hàng trừ vào kỳ trước: tính như đã trả cho kỳ đó.
  for (const [id, x] of lateRefunds(data)) {
    if (x.cardId !== cardId || x.held) continue;
    const m = marks.get(x.period);
    split(x.period, x.amount, !!m && leftScope(m, data.transactions.find((t) => t.id === id)!) === 'after');
  }
  // Đã trả ở ngân hàng, không ghi trong app: tính là đã trả cho đúng kỳ đó (không đụng số sao kê, không trừ ví).
  const outside = data.accounts.find((a) => a.id === cardId)?.paidOutside ?? {};
  for (const [p, v] of Object.entries(outside)) {
    if (v <= 0) continue;
    const before = marks.has(p) ? Math.min(v, marks.get(p)!.was.outside) : v;
    if (before) split(p, before, false);
    if (v > before) split(p, v - before, true);
  }
  // Lần trả đã gắn vào phần lịch sử đã tất toán: tiền đó trả cho các kỳ cũ, không chia cho kỳ nào khác (Đợt 3d.2).
  const history = new Set(data.accounts.find((a) => a.id === cardId)?.history?.pays ?? []);
  // Khoản đã nằm trong mốc thì xếp trước mốc, dù ngày ghi bị sửa.
  const when = (t: Transaction) => [...marks.values()].reduce((d, m) => (m.date < d && leftScope(m, t) !== 'after' ? m.date : d), t.date);
  const rank = (t: Transaction) => [...marks.values()].filter((m) => leftScope(m, t) === 'after').length;
  const pays = live(data)
    .filter((t) => isTransfer(t) && t.toAccountId === cardId && !history.has(t.id))
    .sort((a, b) => when(a).localeCompare(when(b)) || rank(a) - rank(b));
  const cs = cardSettings(data, cardId);
  const cut = cs.cutoffDay;
  const owed = new Map<PeriodKey, number>();
  const left = (p: PeriodKey) => {
    // Kỳ đánh dấu đã trả xong: không nhận thêm tiền trả nào.
    if (markedSettled(data, cardId, p)) return 0;
    if (!owed.has(p)) owed.set(p, periodOwed(data, cardId, p));
    return owed.get(p)! - (out.get(p) ?? 0);
  };
  // Tới mốc: số đã trừ của kỳ = số phải trả − số ngân hàng báo còn, bất kể trước đó app biết bao nhiêu lần trả.
  const known = new Map<PeriodKey, number>();
  const reset = (p: PeriodKey, m: LeftMark) => {
    known.set(p, out.get(p) ?? 0);
    out.set(p, periodOwed(data, cardId, p) - markLeft(data, cardId, p, m) + (later.get(p) ?? 0));
  };
  // Kỳ đầu tiên app có dữ liệu thẻ (giao dịch / trả góp); chưa có gì thì lấy kỳ của lần trả đầu tiên.
  const first = pays.length ? firstCardPeriod(data, cardId, periodOf(pays[pays.length - 1].date, cut)) : '';
  for (const t of pays) {
    for (const [p, m] of marks) if (!known.has(p) && leftScope(m, t) === 'after') reset(p, m);
    let amt = t.amount;
    // Ghi từ nút trả thẻ của một kỳ: trả cho đúng kỳ đó trước (trả 1 phần cũng chỉ tính đúng số đã trả).
    const tagged = t.source?.match(/^cardpay:(\d{4}-\d{2})$/)?.[1];
    if (tagged) {
      const v = Math.min(amt, Math.max(0, left(tagged)));
      add(tagged, v);
      amt -= v;
      if (amt <= 0) continue;
    }
    const open = periodOf(t.date, cut);
    // Giống ngân hàng: trả cho các sao kê đã chốt còn nợ, cũ nhất trước (quá hạn bao lâu cũng vậy).
    for (let p = first; p < open && amt > 0; p = shiftPeriod(p, 1)) {
      if (periodInfo(p, cs).end >= t.date) continue;
      const v = Math.min(amt, left(p));
      if (v <= 0) continue;
      add(p, v);
      amt -= v;
    }
    if (amt <= 0) continue;
    // Không còn sao kê nào nợ → trả trước cho kỳ đang quẹt. Riêng khoản trả cho sao kê từ TRƯỚC khi app có dữ liệu thẻ
    // (kỳ trước còn sớm hơn kỳ đầu tiên app thấy, trả trong 15 ngày sau hạn): bỏ qua, để khỏi báo nợ ít hơn thật.
    const prev = shiftPeriod(open, -1);
    const plus15 = new Date(Date.parse(periodInfo(prev, cs).due) + 15 * 86_400_000).toISOString().slice(0, 10);
    const beforeApp = !tagged && (prev < first || assumedSettled(data, cardId, prev)) && t.date <= plus15;
    // Trả trong hạn của kỳ trước mà kỳ đó đã đánh dấu trả xong / trả ngoài app: tiền này là tiền trả kỳ đó,
    // không tự thành tiền trả trước cho kỳ mới (tránh báo dư sai, Đợt 3d.2).
    // Phần lịch sử đã xác nhận (`history`) thì không áp dụng: lần trả người dùng bỏ chọn được chia như bình thường.
    const prevMarked = !!data.settings.cardSettled?.includes(`${cardId}:${prev}`) || (outside[prev] ?? 0) > 0;
    const forPrev = !tagged && prevMarked && t.date <= periodInfo(prev, cs).due;
    // Ghi muộn một lần trả trước mốc, dư ra so với số app tính: đã nằm trong mốc, không thành tiền trả trước cho kỳ mới (P0-11).
    const inMark = [...marks].some(([p, m]) => (p < open || p === tagged) && leftScope(m, t) !== 'after' && !seenId(m, t));
    if (!beforeApp && !forPrev && !inMark) add(tagged && tagged > open ? tagged : open, amt);
  }
  for (const [p, m] of marks) if (!known.has(p)) reset(p, m);
  const real = new Map<PeriodKey, number>();
  carryCredit(data, cardId, out, known);
  for (const [p, v] of out) {
    const m = marks.get(p);
    real.set(p, m ? known.get(p)! + v - (periodOwed(data, cardId, p) - markLeft(data, cardId, p, m)) : v);
  }
  return { out, real };
}

/**
 * Giữ số dư có: kỳ nào nhận nhiều hơn số phải trả thì phần dư chuyển sang kỳ sau (kể cả kỳ không có giao dịch),
 * tới kỳ cuối cùng thẻ có khoản phải trả / có tiền trả. Phần còn dư sau cùng nằm ở kỳ cuối = dư có.
 */
function carryCredit(data: AppData, cardId: string, out: Map<PeriodKey, number>, known: Map<PeriodKey, number>): void {
  if (!out.size) return;
  const keys = [...out.keys()].sort();
  const last = lastCardPeriod(data, cardId, keys[keys.length - 1]);
  let carry = 0;
  for (let p = keys[0]; p <= last; p = shiftPeriod(p, 1)) {
    if (markedSettled(data, cardId, p)) continue;
    const owed = Math.max(0, periodOwed(data, cardId, p));
    // Kỳ có mốc: dư có chuyển sang đã nằm trong số xác nhận, không trừ thêm; phần vượt mới đi tiếp.
    if (known.has(p)) {
      const absorbed = Math.min(carry, Math.max(0, owed - known.get(p)!));
      known.set(p, known.get(p)! + absorbed);
      const over = Math.max(0, out.get(p)! - owed);
      out.set(p, out.get(p)! - over);
      carry += over - absorbed;
      if (p === last && carry > 0) out.set(shiftPeriod(p, 1), carry);
      continue;
    }
    const have = (out.get(p) ?? 0) + carry;
    if (p === last) {
      if (have) out.set(p, have);
      break;
    }
    carry = Math.max(0, have - owed);
    if (have - carry) out.set(p, have - carry);
    else out.delete(p);
  }
}

/**
 * Kỳ thẻ đã trả xong: tiền đã trả ≥ số phải trả (sao kê đã xác nhận, không thì số app tính),
 * hoặc đã đánh dấu tay. Trả 1 phần thì CHƯA xong.
 */
export const isSettled = (data: AppData, cardId: string, period: PeriodKey) => {
  if (markedSettled(data, cardId, period)) return true;
  const owed = periodOwed(data, cardId, period);
  return owed > 0 && (cardPayments(data, cardId).get(period) ?? 0) >= owed;
};

/** Tiền thật sự đã ghi là trả cho kỳ `period` (một thẻ, hoặc mọi thẻ nếu không truyền). Kỳ đã đánh dấu trả hết = trả đủ. */
export function statementPaid(data: AppData, period: PeriodKey, accountId?: string): number {
  const cards = data.accounts.filter((a) => a.kind === 'credit' && (!accountId || a.id === accountId));
  return sum(cards.map((c) => (markedSettled(data, c.id, period) ? Math.max(0, periodOwed(data, c.id, period)) : (cardPaid(data, c.id).real.get(period) ?? 0))));
}

export function cashCheck(data: AppData, period: PeriodKey, today = todayISO(), accountId?: string) {
  // Khoản cố định + lương lấy theo tháng dương lịch đang chạy (không phải "tháng" của kỳ thẻ).
  const month = monthOf(today);
  const report = budgetReport(data, month);
  const fixedIds = new Set(data.categories.filter((c) => c.kind === 'fixed').map((c) => c.id));
  const obligations = report.rows
    .filter((r) => fixedIds.has(r.categoryId) && r.remaining > 0)
    .map((r) => ({ categoryId: r.categoryId, amount: r.remaining }));
  const st = statement(data, period, accountId);
  // Đã nhập số dư các ví / tài khoản → dùng tổng số dư thật; chưa thì dùng "Tiền đang có" trong Cài đặt.
  const tracked = data.accounts.filter((a) => a.kind !== 'credit' && a.balanceAdjust !== undefined);
  const cashOnHand = tracked.length ? sum(tracked.map((a) => accountBalance(data, a.id, today))) : data.settings.cashOnHand;
  const due = periodInfo(period, cardSettings(data, accountId)).due;
  // Lương tháng này về trước hạn trả thẻ mà chưa ghi: cộng phần thu đã đặt ở Ngân sách còn chưa về.
  const sal = salaryState(data, today);
  const salaryDate = sal.flowDate;
  const incoming = sal.left > 0 && sal.flowDate <= due ? sal.left : 0;
  // Tiền tiêu hằng ngày từ nay tới cuối tháng (ăn uống, đi lại…): tổng ngân sách linh hoạt − tổng đã tiêu
  // (mục lố trừ luôn vào phần còn lại của mục khác, giống "Còn tiêu được" ở màn chính).
  // Chưa đặt ngân sách cho các mục đó thì ước theo mức tiêu tháng trước, chia theo số ngày còn lại.
  const spendIds = new Set(data.categories.filter((c) => c.kind === 'spend').map((c) => c.id));
  const flexRows = [...report.rows, ...report.unbudgeted].filter((r) => spendIds.has(r.categoryId));
  const flexLeft = sum(flexRows.map((r) => r.limit)) - sum(flexRows.map((r) => r.spent));
  const { end: monthEnd } = monthRange(month);
  const daysLeft = Math.round((Date.parse(monthEnd) - Date.parse(today)) / 86_400_000) + 1;
  const daysInMonth = Number(monthEnd.slice(8, 10));
  const lastMonthFlex = sum([...spentByCategory(data, shiftPeriod(month, -1)).entries()].filter(([id]) => spendIds.has(id)).map(([, v]) => v));
  const daily = flexRows.some((r) => r.limit > 0)
    ? Math.max(0, flexLeft)
    : Math.round((Math.max(0, lastMonthFlex - sum([...spentByCategory(data, month).entries()].filter(([id]) => spendIds.has(id)).map(([, v]) => v))) * daysLeft) / daysInMonth);
  const available = cashOnHand + incoming - sum(obligations.map((o) => o.amount)) - daily;
  // Đã chuyển trả thẻ cho kỳ này: tiền đó đã ra khỏi ví rồi, không trừ lần nữa.
  const paid = statementPaid(data, period, accountId);
  const toPay = sum(data.accounts.filter((c) => c.kind === 'credit' && (!accountId || c.id === accountId)).map((c) => periodLeft(data, c.id, period)));
  // Người khác còn nợ mình (người yêu, bạn bè, công ty): trả lại thì cộng vào.
  // Xem 1 thẻ: chỉ tiền người khác nợ từ các khoản quẹt thẻ đó (trả lại để trả nợ thẻ đó).
  const owedBack = receivables(data, accountId).total;
  return {
    cashOnHand,
    /** true: tiền đang có lấy từ số dư các ví; false: lấy số nhập tay ở Cài đặt. */
    fromWallets: tracked.length > 0,
    incoming,
    salaryDate,
    obligations,
    /** Tiêu hằng ngày còn lại tới cuối tháng (đã trừ vào available). */
    daily,
    /** true: lấy theo ngân sách; false: ước theo tháng trước. */
    dailyFromBudget: flexRows.some((r) => r.limit > 0),
    /** Ăn tiêu đã lố ngân sách linh hoạt tháng này (0 nếu chưa lố). */
    flexOver: flexRows.some((r) => r.limit > 0) ? Math.max(0, -flexLeft) : 0,
    available,
    statement: st.total,
    paid,
    toPay,
    owedBack,
    surplus: available - toPay + owedBack,
  };
}

/** Tổng khoản thu trong kỳ (tiền được cho để trả hộ một khoản thì không phải thu nhập của mình). */
export function incomeIn(data: AppData, period: PeriodKey) {
  const forOther = new Set(coveredTxs(data).values());
  return sum(txInPeriod(data, period).filter((t) => isIncome(t) && !forOther.has(t.id)).map((t) => t.amount));
}

/** Danh mục thu là lương: id `salary` hoặc tên bắt đầu bằng "Lương". Thưởng, thu khác, tiền người khác trả, hoàn tiền không tính. */
export function salaryCategoryIds(data: AppData): Set<string> {
  return new Set(data.categories.filter((c) => c.kind === 'income' && (c.id === 'salary' || /^lương/i.test(c.name.trim()))).map((c) => c.id));
}

/** Lương đã ghi trong tháng (chỉ khoản thu thuộc danh mục lương). */
export function salaryIn(data: AppData, period: PeriodKey) {
  const ids = salaryCategoryIds(data);
  return sum(txInPeriod(data, period).filter((t) => isIncome(t) && ids.has(t.categoryId)).map((t) => t.amount));
}

/**
 * Người dùng xác nhận lương của một tháng: `status` (chưa về / đã nằm trong số dư / không có),
 * `date` ngày dự kiến về khi chưa về (không có = chưa rõ ngày), `actual` lương thực tế tháng đó (khác số ở Ngân sách).
 */
export interface SalaryNote {
  status?: 'pending' | 'inBalance' | 'none';
  date?: ISODate;
  actual?: number;
}

export interface SalaryState {
  /** Ngày lương của tháng. */
  date: ISODate;
  /** Lương tháng này: lương thực tế đã xác nhận, không có thì lấy số đặt ở Ngân sách. */
  expected: number;
  /** Lương đã ghi (danh mục lương). */
  got: number;
  /** Phần chưa về = expected − got. */
  rest: number;
  /** Phần cộng vào dự báo; > 0 chỉ khi `upcoming` / `pending` (đã có ngày). */
  left: number;
  /** Ngày dự báo tiền về (upcoming: ngày lương; pending: ngày người dùng chọn). */
  flowDate: ISODate;
  /** Ngày hẹn đã qua mà lương chưa về (status quay lại `unconfirmed`). */
  late?: boolean;
  note?: SalaryNote;
  status: 'noBudget' | 'upcoming' | 'received' | 'unconfirmed' | 'pending' | 'pendingUnknown' | 'inBalance' | 'none';
}

/**
 * Lương tháng này. Không tự đoán: ghi đủ (≥ lương thực tế) mới là đã nhận; ghi thiếu hay chưa ghi sau ngày lương → hỏi.
 * Chỉ `upcoming` / `pending` có ngày được cộng vào dự báo, tránh cộng hai lần khi lương đã nằm trong số dư.
 */
export function salaryState(data: AppData, today: ISODate): SalaryState {
  const month = monthOf(today);
  const note = data.settings.salaryCheck?.[month];
  const expected = note?.actual ?? budgetReport(data, month).income;
  const date = periodInfo(month, data.settings).salary;
  const got = salaryIn(data, month);
  const rest = Math.max(0, expected - got);
  const base = { date, expected, got, rest, left: 0, flowDate: date, note };
  if (expected <= 0) return { ...base, status: 'noBudget' };
  if (rest === 0) return { ...base, status: 'received' };
  if (note?.status === 'inBalance' || note?.status === 'none') return { ...base, status: note.status };
  if (note?.status === 'pending') {
    if (!note.date) return { ...base, status: 'pendingUnknown' };
    if (note.date >= today) return { ...base, left: rest, flowDate: note.date, status: 'pending' };
    return { ...base, late: true, status: 'unconfirmed' };
  }
  if (date > today) return { ...base, left: rest, status: 'upcoming' };
  return { ...base, status: 'unconfirmed' };
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/* ---------- Số dư từng nguồn & tổng tài sản ---------- */

/**
 * Tiền vào (+) / ra (−) của một nguồn tính tới hôm nay: thu, chi, hoàn tiền, chuyển tiền;
 * thẻ tín dụng còn cộng tiền trả góp của các kỳ đã chốt.
 */
/**
 * Người khác trả lại tiền (chia bill, cho vay) thì tiền vào đâu: khoản trả bằng tiền mặt / ví / ngân hàng thì về
 * đúng nguồn đó; khoản quẹt thẻ thì về tài khoản ngân hàng (bạn bè, công ty chuyển khoản chứ không trả vào thẻ).
 */
export function repayAccount(data: AppData, t: Transaction): string {
  const kind = data.accounts.find((a) => a.id === t.accountId)?.kind;
  if (kind !== 'credit') return t.accountId;
  return (data.accounts.find((a) => a.kind === 'bank') ?? data.accounts.find((a) => a.kind !== 'credit'))?.id ?? t.accountId;
}

/** Một dòng tiền vào / ra của một nguồn (để liệt kê như sao kê ví). */
export interface Move {
  date: ISODate;
  label: string;
  amount: number;
  /** Khoá để trả lời "đã nằm trong số dư chưa": id giao dịch, hoặc `người:giờ ghi` của lần nhận. */
  key: string;
  txId?: string;
  /** Tiền người khác trả lại: thuộc lần nhận nào (cùng người + cùng giờ ghi = 1 lần chuyển). */
  receipt?: { person: string; ts: number };
  /** Chuyển giữa hai nguồn của mình. */
  transfer?: boolean;
  /** Cùng ngày xác nhận số dư, chưa rõ trước hay sau: cần hỏi. */
  ask?: boolean;
}

/** So với một mốc số dư: đã phản ánh (`in`), chưa (`out`), chưa rõ (`ask`). */
export type Scope = 'in' | 'out' | 'ask';

function scopeBy(mark: BalanceMark | undefined, date: ISODate, keys: string[]): Scope | undefined {
  if (!mark || date > mark.date) return 'out';
  if (date < mark.date) return 'in';
  if (keys.some((k) => mark.seen.includes(k))) return 'in';
  if (keys.some((k) => mark.after?.includes(k))) return 'out';
  return mark.endOfDay ? 'in' : undefined;
}

export function txScope(t: Transaction, mark: BalanceMark | undefined): Scope {
  // Khoản đã gộp trùng: bản bị gộp nằm trong mốc thì bản giữ lại cũng vậy.
  const keys = [t.id, ...(t.mergeLog ?? []).map((m) => m.dropped.id)];
  return scopeBy(mark, t.date, keys) ?? ((mark!.v ?? 1) >= 4 ? 'ask' : 'out');
}

export const receiptKey = (person: string, ts: number) => `${person}:${ts}`;

/** Lần nhận tiền trả lại: xét theo ngày NHẬN, không theo giờ ghi (TASK-0023). */
export function entryScope(person: string, e: PaidEntry, mark: BalanceMark | undefined): Scope {
  // Mốc nhập trước khi app ghi giờ trả: mọi lần trả có giờ đều ghi sau, giữ cách tính cũ.
  if (mark && !mark.ts) return 'out';
  const s = scopeBy(mark, e.date, [receiptKey(person, e.ts)]);
  if (s) return s;
  if (e.ts <= mark!.ts!) return 'in';
  return (mark!.v ?? 1) >= 4 ? 'ask' : 'out';
}

/** Mọi khoản chưa chắc đã phản ánh trong mốc `since`, gồm cả khoản cần hỏi (`ask`). */
export function pendingMoves(data: AppData, accountId: string, today = todayISO(), since?: BalanceMark): Move[] {
  const out: Move[] = [];
  const isSplit = (t: Transaction) => !isTransfer(t) && !isIncome(t);
  const unlogged = (t: Transaction) => (isSplit(t) ? sum(splitsOf(t).map(unloggedPaid)) : 0);
  const sign = (t: Transaction) => (t.kind === 'borrow' ? -1 : 1);
  for (const t of live(data)) {
    if (t.date > today) continue;
    const backHere = repayAccount(data, t) === accountId;
    // Người khác trả lại có ghi ngày nhận: cộng đúng ngày nhận, không phụ thuộc ngày của khoản chi.
    if (isSplit(t))
      for (const x of splitsOf(t)) {
        // Phần đã cộng vào ví từ log, để dòng sửa bớt chỉ trừ lại đúng phần đó (phần đã nằm trong mốc thì không trừ).
        let counted = 0;
        const asks: Move[] = [];
        for (const e of x.log ?? []) {
          if (e.date > today) continue;
          const here = e.to && data.accounts.some((a) => a.id === e.to) ? e.to === accountId : backHere;
          if (!here) continue;
          let v = e.amount + (e.extra ?? 0);
          let scope = entryScope(x.person, e, since);
          if (v < 0 && since?.ts) {
            for (const a of [...asks].reverse()) {
              const cut = Math.min(Math.abs(a.amount), -v);
              a.amount -= Math.sign(a.amount) * cut;
              v += cut;
            }
            v = -Math.min(-v, counted);
            scope = 'out';
          }
          if (!v || scope === 'in') continue;
          const row: Move = {
            date: e.date,
            label: `${personName(data.settings, x.person)} ${L.wallet.paidBack} · ${t.merchant}`,
            amount: sign(t) * v,
            key: receiptKey(x.person, e.ts),
            txId: t.id,
            receipt: { person: x.person, ts: e.ts },
            ...(scope === 'ask' ? { ask: true } : {}),
          };
          if (scope === 'ask') asks.push(row);
          else counted += v;
          out.push(row);
        }
      }
    const scope = txScope(t, since);
    if (scope === 'in') {
      // Khoản trước mốc, phần trả lại chưa rõ ngày (bản cũ): chỉ tính phần tăng thêm SAU lúc nhập số dư.
      // Mốc nhập bằng bản cũ (chưa lưu `paid`) thì bỏ qua, kẻo cộng lại cả tiền đã trả từ trước;
      // mốc bản 1 chỉ lưu `paid` của khoản thuộc chính nguồn này.
      const tracked = since?.paid && ((since.v ?? 1) >= 2 ? backHere : backHere && t.accountId === accountId);
      if (tracked && isSplit(t)) {
        const delta = unlogged(t) - (since!.paid![t.id] ?? 0);
        if (delta) out.push({ date: t.date, label: `${t.merchant} · ${L.wallet.paidBackLater}`, amount: sign(t) * delta, key: `more:${t.id}`, txId: t.id });
      }
      continue;
    }
    const ask = scope === 'ask' ? { ask: true } : {};
    if (isTransfer(t)) {
      const row = { date: t.date, label: t.merchant, key: t.id, txId: t.id, transfer: true, ...ask };
      if (t.accountId === accountId) out.push({ ...row, amount: -t.amount });
      if (t.toAccountId === accountId) out.push({ ...row, amount: t.amount });
      continue;
    }
    // Đi vay: tiền vào, trả lại thì tiền ra. Cho vay / chia tiền: người khác trả lại thì tiền về `repayAccount`.
    // Khoản đã chuyển trả góp: thẻ bị trừ theo từng kỳ góp (phía dưới), không trừ cả cục.
    if (t.accountId === accountId && !t.installmentId)
      out.push({ date: t.date, label: t.merchant, amount: t.kind === 'borrow' || isIncome(t) ? t.amount : -t.amount, key: t.id, txId: t.id, ...ask });
    // Phần trả lại chưa rõ ngày (bản cũ): tính vào ngày của khoản chi như trước.
    if (backHere)
      for (const x of splitsOf(t)) {
        const u = unloggedPaid(x);
        if (u)
          out.push({
            date: t.date,
            label: `${personName(data.settings, x.person)} ${L.wallet.paidBack} · ${t.merchant}`,
            amount: sign(t) * u,
            key: t.id,
            txId: t.id,
            ...ask,
          });
      }
  }
  const acc = data.accounts.find((a) => a.id === accountId);
  if (acc?.kind === 'credit') {
    for (const i of data.installments.filter((x) => x.accountId === accountId)) {
      let p = i.firstPeriod;
      const cs = cardSettings(data, accountId);
      for (let n = 0; n < 600 && periodInfo(p, cs).end <= today; n++, p = shiftPeriod(p, 1)) {
        const end = periodInfo(p, cs).end;
        if (!since || end > since.date) out.push({ date: end, label: i.name, amount: -installmentAmount(i, p), key: `inst:${i.id}:${p}` });
      }
    }
  }
  return out.filter((m) => m.amount).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Khoản được tính vào số dư. Khoản chưa rõ đã nằm trong số dư hay chưa: tiền vào KHÔNG cộng, tiền ra vẫn trừ
 * (không báo dư hơn thật); chuyển nội bộ tính cả hai đầu để tổng tiền không đổi.
 */
export const isCounted = (m: Move) => !m.ask || m.amount < 0 || !!m.transfer;

/**
 * Từng khoản tiền vào (+) / ra (−) của một nguồn tính tới hôm nay: thu, chi, hoàn tiền, chuyển tiền, người khác trả lại;
 * thẻ tín dụng còn trừ tiền trả góp của các kỳ đã chốt. Có mốc số dư thì chỉ lấy khoản chưa phản ánh trong mốc.
 */
export const accountMoves = (data: AppData, accountId: string, today = todayISO(), since?: BalanceMark): Move[] =>
  pendingMoves(data, accountId, today, since).filter(isCounted);

export function accountFlow(data: AppData, accountId: string, today = todayISO(), since?: Account['balanceAt']): number {
  return sum(accountMoves(data, accountId, today, since).map((m) => m.amount));
}

/** Số dư hiện tại (thẻ tín dụng: số âm = đang nợ). undefined nếu chưa nhập số dư cho nguồn này. */
export function accountBalance(data: AppData, accountId: string, today = todayISO()): number {
  const acc = data.accounts.find((a) => a.id === accountId);
  if (acc?.balanceAdjust === undefined) return 0;
  if (acc.balanceAt) return acc.balanceAt.amount + accountFlow(data, accountId, today, acc.balanceAt);
  // Bản cũ (chưa có mốc): số dư = số chênh + mọi khoản từ trước tới nay.
  return acc.balanceAdjust + accountFlow(data, accountId, today);
}

/** Mốc số dư khi người dùng nhập "số dư hiện tại" hôm nay. */
export function balanceAnchor(data: AppData, accountId: string, balance: number, today = todayISO(), ts = Date.now()): Account['balanceAt'] {
  const mine = live(data).filter((t) => t.accountId === accountId || t.toAccountId === accountId || repayAccount(data, t) === accountId);
  const seen = mine.filter((t) => t.date === today).map((t) => t.id);
  // Phần trả lại chưa rõ ngày của từng khoản (tiền về nguồn này) lúc nhập số dư: tăng thêm về sau mới cộng vào ví.
  // Phần có ghi ngày thì so giờ ghi với `ts`.
  const paid = Object.fromEntries(
    mine
      .filter((t) => t.date <= today && repayAccount(data, t) === accountId)
      .map((t) => [t.id, sum(splitsOf(t).map(unloggedPaid))] as const)
      .filter(([, v]) => v !== 0),
  );
  return { date: today, amount: balance, seen, paid, v: 3, ts };
}

/**
 * Mốc số dư nhập bằng bản cũ (không lưu số đã trả lúc nhập) mà có khoản trước mốc người khác đã trả lại chưa rõ ngày:
 * app không biết tiền đó về trước hay sau mốc nên không cộng → nên nhập lại số dư.
 */
export function staleAnchor(data: AppData, accountId: string): boolean {
  const since = data.accounts.find((a) => a.id === accountId)?.balanceAt;
  if (!since || since.paid) return false;
  return live(data).some(
    (t) => t.date <= since.date && !isTransfer(t) && !isIncome(t) && repayAccount(data, t) === accountId && splitsOf(t).some((x) => unloggedPaid(x) > 0),
  );
}

/** Muốn số dư hiện tại là `balance` thì balanceAdjust phải bằng bao nhiêu. */
export const adjustFor = (data: AppData, accountId: string, balance: number, today = todayISO()) =>
  balance - accountFlow(data, accountId, today);

/** Tổng tài sản = tiền ở các ví / tài khoản − nợ thẻ (chỉ các nguồn đã nhập số dư). */
export function netWorth(data: AppData, today = todayISO()) {
  const rows = data.accounts.filter((a) => a.balanceAdjust !== undefined).map((a) => ({ account: a, balance: accountBalance(data, a.id, today) }));
  return {
    rows,
    assets: sum(rows.filter((r) => r.balance > 0).map((r) => r.balance)),
    debts: sum(rows.filter((r) => r.balance < 0).map((r) => -r.balance)),
    total: sum(rows.map((r) => r.balance)),
  };
}

/* ---------- Khoản định kỳ ---------- */

/** Các ngày tới hạn của một khoản định kỳ mà chưa ghi (sau lần ghi gần nhất, tới hôm nay). */
export function recurringDue(r: Recurring, today = todayISO()): ISODate[] {
  if (r.paused) return [];
  const out: ISODate[] = [];
  let p = r.startDate.slice(0, 7) as PeriodKey;
  for (let n = 0; n < 120; n++, p = shiftPeriod(p, 1)) {
    const [y, m] = parsePeriod(p);
    const d = clampDay(y, m, r.day);
    if (d > today) break;
    // Tháng đã ghi rồi thì thôi (kể cả khi đổi ngày lặp sang ngày sau trong cùng tháng).
    if (d >= r.startDate && (!r.lastDate || (d > r.lastDate && monthOf(d) !== monthOf(r.lastDate)))) out.push(d);
  }
  return out;
}

/** Lần tới của khoản định kỳ (sau hôm nay). */
export function recurringNext(r: Recurring, today = todayISO()): ISODate {
  let p = (r.lastDate && r.lastDate > today ? r.lastDate : today).slice(0, 7) as PeriodKey;
  for (let n = 0; n < 24; n++, p = shiftPeriod(p, 1)) {
    const [y, m] = parsePeriod(p);
    const d = clampDay(y, m, r.day);
    if (d > today && d >= r.startDate && (!r.lastDate || d > r.lastDate)) return d;
  }
  return today;
}
