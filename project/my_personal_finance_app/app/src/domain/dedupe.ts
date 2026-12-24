/**
 * TASK-0021 Đợt 3d.3 — Một bộ nhận diện giao dịch ghi trùng cho mọi nguồn (Gmail, AI đọc ảnh / file sao kê, nhập tay,
 * import, đồng bộ). Chỉ GỢI Ý: không bao giờ tự xoá chỉ vì cùng số tiền và ngày; người dùng chọn Giữ cũ · Giữ mới · Gộp ·
 * Giữ cả hai, và hoàn tác được.
 */
import { fold } from '../ai/redact';
import { cardSettings, matchedPeriod, periodOf } from './calc';
import { splitsOf } from './split';
import type { AppData, ISODate, Transaction, TxSplit } from './types';

/** Lệch ngày tối đa giữa hai bản ghi của cùng một giao dịch (ngày giao dịch / ngày hạch toán, nguồn ghi trễ). */
export const DUP_DAYS = 3;

const days = (a: ISODate, b: ISODate) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

/** Loại giao dịch: mua, hoàn tiền, chuyển khoản, trả thẻ, thu, cho vay, đi vay. Khác loại thì không bao giờ là trùng. */
export function txClass(data: AppData, t: Transaction): string {
  if (t.kind === 'transfer') return data.accounts.find((a) => a.id === t.toAccountId)?.kind === 'credit' ? 'cardpay' : 'transfer';
  if (t.kind) return t.kind;
  return t.amount < 0 ? 'refund' : 'buy';
}

/** Tên nơi chi chuẩn hoá: bỏ dấu, ký tự đặc biệt, khoảng trắng, đuôi hay gặp ("seller", "vn", "jsc"…), gõ nhầm quen thuộc. */
export function normMerchant(s: string): string {
  return fold(s)
    .replace(/shoppe\b/g, 'shopee')
    .replace(/\b(seller|official|store|vn|vietnam|jsc|co|ltd|cty|cong ty|tnhh)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, '');
}

/**
 * Hai tên có thể là một nơi: bằng nhau sau chuẩn hoá, tên này chứa tên kia, hoặc (khi `loose`) chung một từ có nghĩa ≥ 4 chữ.
 * Tên người (tiền vào / chuyển khoản) không dùng `loose`: "Lê Thị Thủy" và "Nguyễn Lê Thùy Linh" là hai người.
 */
export function sameMerchant(a: string, b: string, loose = true): boolean {
  const x = normMerchant(a);
  const y = normMerchant(b);
  if (!x || !y) return false;
  if (x === y || (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x)))) return true;
  if (!loose) return false;
  const words = (s: string) => new Set(fold(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 4));
  const wa = words(a);
  return [...words(b)].some((w) => wa.has(w));
}

/** Ngày gần nhất giữa hai bản ghi, xét cả ngày giao dịch và ngày hạch toán. */
const gap = (a: Transaction, b: Transaction) => Math.min(...[a.date, a.postedDate].filter(Boolean).flatMap((x) => [b.date, b.postedDate].filter(Boolean).map((y) => days(x!, y!))));

export type DupLevel = 'strong' | 'possible';

/** Khoản đọc từ file / ảnh sao kê ngân hàng (không phải email, nhập tay). Nguồn: `ai:file`, `local:file`, `ai:file:<lần nhập>`, `statement:…`. */
export const fromStatement = (t: Transaction) => !!t.source && (/^[a-z]+:file(:|$)/.test(t.source) || t.source.startsWith('statement:'));

/** Mã lần nhập file (Đợt 3d.4): thời điểm nhập, base36. */
export const importBatch = () => Date.now().toString(36);

/**
 * Hai khoản đọc từ CÙNG một lần nhập sao kê (cùng file / cùng bộ ảnh) không. Khác lần nhập → có thể là cùng giao dịch
 * nhập lại (PDF rồi ảnh của cùng sao kê) nên vẫn xét trùng như thường.
 * - Có mã lần nhập: so mã.
 * - Bản cũ chưa có mã (`ai:file`): id mang đuôi thời điểm tạo (4 ký tự base36); cùng lần nhập tạo trong vài giây.
 * - Dòng thêm từ Kiểm tra chênh lệch (`statement:`): cùng bộ dòng sao kê của kỳ đó.
 */
export function sameImport(a: Transaction, b: Transaction): boolean {
  if (!fromStatement(a) || !fromStatement(b)) return false;
  const batch = (t: Transaction) => t.source!.match(/:file:(.+)$/)?.[1];
  const ba = batch(a);
  const bb = batch(b);
  if (ba || bb) return ba === bb;
  const sa = a.source!.startsWith('statement:');
  const sb = b.source!.startsWith('statement:');
  if (sa || sb) return sa && sb && a.statementPeriod === b.statementPeriod && a.accountId === b.accountId;
  const tail = (t: Transaction) => parseInt(t.id.slice(-4), 36);
  if (a.id.length < 8 || b.id.length < 8) return false;
  const d = Math.abs(tail(a) - tail(b));
  return Number.isFinite(d) && Math.min(d, 36 ** 4 - d) <= 5000;
}

/**
 * Hai bản ghi có thể là cùng một giao dịch không.
 * - Cùng mã giao dịch ngân hàng → chắc chắn; khác mã → không trùng.
 * - Hai dòng cùng một lần nhập sao kê → hai giao dịch thật (ngân hàng không ghi trùng); khác lần nhập vẫn xét.
 * - Còn lại: cùng nguồn tiền, cùng loại, cùng số tiền, cách nhau ≤ 3 ngày, tên giống nhau sau chuẩn hoá.
 * - Người dùng đã bấm "Giữ cả hai", hoặc hai khoản đã khớp với hai dòng sao kê khác nhau → không trùng.
 */
export function dupLevel(data: AppData, a: Transaction, b: Transaction): DupLevel | undefined {
  if (a.id === b.id || a.cancelled || b.cancelled) return undefined;
  if (a.distinctFrom?.includes(b.id) || b.distinctFrom?.includes(a.id)) return undefined;
  if (a.reconciled && b.reconciled && a.reconciled !== b.reconciled) return undefined;
  if (a.accountId !== b.accountId || (a.toAccountId ?? '') !== (b.toAccountId ?? '')) return undefined;
  if (txClass(data, a) !== txClass(data, b) || a.amount !== b.amount) return undefined;
  if (a.ref && b.ref) return a.ref === b.ref ? 'strong' : undefined;
  // Hai dòng của CÙNG một lần nhập sao kê: ngân hàng không ghi một giao dịch hai lần → hai giao dịch thật.
  // Hai lần nhập khác nhau (PDF rồi ảnh, nhập lại file) thì vẫn có thể trùng.
  if (sameImport(a, b)) return undefined;
  if (gap(a, b) > DUP_DAYS) return undefined;
  const cls = txClass(data, a);
  if (!sameMerchant(a.merchant, b.merchant, cls === 'buy' || cls === 'refund')) return undefined;
  return a.date === b.date && normMerchant(a.merchant) === normMerchant(b.merchant) ? 'strong' : 'possible';
}

export interface DupPair {
  /** Bản ghi trước (cũ hơn). */
  a: Transaction;
  /** Bản ghi sau. */
  b: Transaction;
  level: DupLevel;
}

/** Rà soát toàn bộ lịch sử: các cặp nghi trùng, mới nhất trước. Bỏ khoản định kỳ tự ghi và khoản đã gộp trả góp. */
export function findDuplicates(data: AppData): DupPair[] {
  const list = data.transactions
    .filter((t) => !t.cancelled && !t.installmentId && !t.source?.startsWith('recurring:'))
    .sort((x, y) => x.date.localeCompare(y.date) || x.id.localeCompare(y.id));
  const out: DupPair[] = [];
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      if (days(list[i].date, list[j].date) > DUP_DAYS + 3) break;
      const level = dupLevel(data, list[i], list[j]);
      if (level) out.push({ a: list[i], b: list[j], level });
    }
  return out.sort((x, y) => y.b.date.localeCompare(x.b.date));
}

/** Khoản đã có trong sổ có thể trùng với khoản sắp lưu (nhập tay / nhập file). */
export function existingDup(data: AppData, t: Transaction): Transaction | undefined {
  return data.transactions.filter((e) => e.id !== t.id && dupLevel(data, e, t)).sort((x, y) => days(x.date, t.date) - days(y.date, t.date))[0];
}

/* ---------- Xử lý: giữ cũ / giữ mới / gộp / giữ cả hai / hoàn tác ---------- */

export type DupChoice = 'old' | 'new' | 'merge';

export interface DupResult {
  /** Khoản được giữ (đã ghi lịch sử để hoàn tác). */
  keep: Transaction;
  /** Khoản bị bỏ (xoá khỏi sổ, bản sao nằm trong `keep.mergeLog`). */
  removeId: string;
  /** Khoản khác trỏ tới khoản bị bỏ (khoản hoàn `refundOf`): trỏ sang khoản giữ. */
  relink: Transaction[];
}

/** Gộp phần chia tiền: giữ người của khoản giữ; người chỉ có ở khoản bỏ thì thêm vào; đã trả lấy số lớn hơn, lịch sử nhận tiền gộp lại. */
function mergeSplits(keep: TxSplit[], drop: TxSplit[]): TxSplit[] {
  const out = keep.map((x) => {
    const y = drop.find((d) => d.person === x.person);
    if (!y) return x;
    const log = [...(x.log ?? [])];
    for (const e of y.log ?? []) if (!log.some((l) => l.ts === e.ts && l.amount === e.amount)) log.push(e);
    return { ...x, paid: Math.max(x.paid, y.paid), ...(log.length ? { log } : {}) };
  });
  for (const y of drop) if (!keep.some((x) => x.person === y.person)) out.push(y);
  return out;
}

/**
 * Xử lý một cặp trùng. `old` = giữ khoản cũ, `new` = giữ khoản mới, `merge` = giữ khoản cũ và lấy thêm thông tin còn thiếu
 * từ khoản kia (ghi chú, mã giao dịch, ngày hạch toán, chia tiền / đã nhận, hoàn tiền đang chờ).
 * Giữ cũ / giữ mới cũng gộp lịch sử chia tiền và đã nhận, để không mất công nợ.
 */
export function resolveDup(data: AppData, pair: { a: Transaction; b: Transaction }, choice: DupChoice, today: ISODate): DupResult {
  const [keep0, drop] = choice === 'new' ? [pair.b, pair.a] : [pair.a, pair.b];
  const { mergeLog: _l, ...prev } = keep0;
  let keep: Transaction = { ...keep0 };
  // Công nợ không được mất: phần chia tiền / đã nhận của khoản bỏ luôn được gộp vào.
  const ks = splitsOf(keep0);
  const ds = splitsOf(drop);
  if (ds.length) {
    if (!ks.length) keep = { ...keep, splits: ds, myShare: drop.myShare, counterparty: undefined, reimbursed: 0 };
    else keep = { ...keep, splits: mergeSplits(ks, ds), counterparty: undefined, reimbursed: 0 };
  }
  if (!keep.refund && drop.refund) {
    keep.refund = drop.refund;
    // Kỳ ngân hàng trừ và câu trả lời về sao kê đi cùng khoản hoàn.
    if (!keep.refundPeriod && drop.refundPeriod) {
      keep.refundPeriod = drop.refundPeriod;
      if (drop.refundStated) keep.refundStated = drop.refundStated;
    }
  }
  // Khoản bỏ đã khớp dòng sao kê mà khoản giữ thì chưa: cùng một giao dịch thật nên giữ lại lần xác nhận đó (Đợt 3d.6.3).
  const p = matchedPeriod(drop);
  if (p && !keep.reconciled && keep.amount === drop.amount && keep.accountId === drop.accountId && !(days(keep.date, drop.reconciled!.split('|')[1]) > DUP_DAYS)) {
    const { statementPeriod: _p, refundRecheck: _c, ...rest } = keep;
    const natural = periodOf(keep.date, cardSettings(data, keep.accountId).cutoffDay);
    const against = keep.amount < 0 && ((!!keep.refundPeriod && keep.refundPeriod !== p) || keep.refundStated?.included === false);
    if (!against) keep = { ...rest, reconciled: drop.reconciled, ...(p !== natural ? { statementPeriod: p } : {}) };
  }
  if (choice === 'merge') {
    if (!keep.ref && drop.ref) keep.ref = drop.ref;
    if (!keep.postedDate && drop.postedDate) keep.postedDate = drop.postedDate;
    if (drop.note && drop.note !== keep.note) keep.note = keep.note ? `${keep.note} · ${drop.note}` : drop.note;
  }
  const relink = data.transactions.filter((t) => t.refundOf === drop.id).map((t) => ({ ...t, refundOf: keep.id }));
  keep.mergeLog = [...(keep0.mergeLog ?? []), { dropped: drop, prev: prev as Transaction, at: today, ...(relink.length ? { relinked: relink.map((t) => t.id) } : {}) }];
  return { keep, removeId: drop.id, relink };
}

/** Giữ cả hai: ghi nhớ để không hỏi lại cặp này. */
export function keepBoth(a: Transaction, b: Transaction): [Transaction, Transaction] {
  return [
    { ...a, distinctFrom: [...new Set([...(a.distinctFrom ?? []), b.id])] },
    { ...b, distinctFrom: [...new Set([...(b.distinctFrom ?? []), a.id])] },
  ];
}

/** Hoàn tác lần gộp gần nhất trên khoản `keep`: khôi phục khoản bị bỏ và khoản giữ như trước, trả lại khoản hoàn đã trỏ đổi. */
export function undoDup(data: AppData, keep: Transaction): { keep: Transaction; restore: Transaction; relink: Transaction[] } | undefined {
  const log = keep.mergeLog ?? [];
  const last = log[log.length - 1] as (typeof log)[number] & { relinked?: string[] };
  if (!last) return undefined;
  const rest = log.slice(0, -1);
  const back: Transaction = { ...last.prev, ...(rest.length ? { mergeLog: rest } : {}) };
  const relink = data.transactions.filter((t) => last.relinked?.includes(t.id)).map((t) => ({ ...t, refundOf: last.dropped.id }));
  return { keep: back, restore: last.dropped, relink };
}
