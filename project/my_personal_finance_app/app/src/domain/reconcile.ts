/**
 * Đối chiếu sao kê thẻ: so các dòng đọc được từ sao kê ngân hàng với các khoản đã ghi trên thẻ đó.
 * 3 mức (TASK-0021): 🟢 khớp chắc (đúng số tiền + ngày gần + tên nơi chi giống),
 * 🟡 cần kiểm tra (đúng số tiền + ngày gần nhưng tên khác; hoặc cùng nơi chi mà lệch số tiền),
 * 🔴 không khớp (sao kê có mà app thiếu / app có mà sao kê không có).
 */
import { fold } from '../ai/redact';
import { sameMerchant as dupSame } from './dedupe';
import { cardSettings, installmentActive, installmentAmount, installmentPrincipal, isSpending, live, matchedPeriod, periodOf, statement, stmtPeriodOf } from './calc';
import type { AppData, ISODate, Installment, PeriodKey, Transaction } from './types';

/** Một dòng trên sao kê. amount: dương = chi, âm = hoàn tiền. */
export interface StatementLine {
  date: ISODate;
  merchant: string;
  amount: number;
}

export interface Reconciled {
  /** 🟢 Khớp chắc. */
  matched: { line: StatementLine; tx: Transaction }[];
  /** 🟡 Đúng số tiền, ngày gần, nhưng tên nơi chi khác: người dùng xác nhận mới tính là khớp. */
  review: { line: StatementLine; tx: Transaction }[];
  missing: StatementLine[];
  extra: { tx: Transaction; dup: boolean }[];
  mismatched: { line: StatementLine; tx: Transaction }[];
}

/** Lệch ngày tối đa giữa ngày giao dịch trên sao kê và ngày đã ghi (ngân hàng hay ghi ngày hạch toán trễ 1–3 ngày). */
const DAY_SLACK = 3;

const days = (a: ISODate, b: ISODate) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
const shift = (d: ISODate, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10);

/** Hai tên nơi chi có chung một từ "có nghĩa" (≥ 3 chữ, bỏ dấu) không. */
function sameMerchant(a: string, b: string) {
  const words = (s: string) => new Set(fold(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 3));
  const wa = words(a);
  return [...words(b)].some((w) => wa.has(w));
}

/**
 * `range`: kỳ sao kê (theo ngày chốt). Khoản trong app ngoài kỳ không bị báo thừa (kỳ trước đã trả / kỳ sau chưa chốt),
 * nhưng vẫn được ghép khớp nếu ngân hàng ghi lệch ngày.
 */
export function reconcile(data: AppData, accountId: string, lines: StatementLine[], range?: { start: ISODate; end: ISODate }): Reconciled {
  if (!lines.length) return { matched: [], review: [], missing: [], extra: [], mismatched: [] };
  const dates = lines.map((l) => l.date).sort();
  const from = shift(dates[0], -DAY_SLACK);
  const to = shift(dates[dates.length - 1], DAY_SLACK);
  const txs = data.transactions.filter((t) => t.accountId === accountId && isSpending(t) && t.date >= from && t.date <= to);

  const used = new Set<string>();
  const matched: Reconciled['matched'] = [];
  const left: StatementLine[] = [];
  const near = (t: Transaction, line: StatementLine) => !used.has(t.id) && t.amount === line.amount && days(t.date, line.date) <= DAY_SLACK;
  const closest = (list: Transaction[], line: StatementLine) => list.sort((a, b) => days(a.date, line.date) - days(b.date, line.date))[0];
  const sorted = [...lines].sort((a, b) => a.date.localeCompare(b.date));
  // Lượt 1 (🟢): đúng số tiền, ngày gần, tên nơi chi giống.
  const rest: StatementLine[] = [];
  for (const line of sorted) {
    const best = closest(txs.filter((t) => near(t, line) && sameMerchant(t.merchant, line.merchant)), line);
    if (best) {
      used.add(best.id);
      matched.push({ line, tx: best });
    } else rest.push(line);
  }
  // Lượt 2 (🟡): đúng số tiền, ngày gần, tên khác (vd. app ghi "Coffee", sao kê "Hotel"): không tự tính là khớp.
  const review: Reconciled['review'] = [];
  for (const line of rest) {
    const best = closest(txs.filter((t) => near(t, line)), line);
    if (best) {
      used.add(best.id);
      review.push({ line, tx: best });
    } else left.push(line);
  }
  // Lượt 3 (🟡): cùng nơi chi, ngày gần → ghi lệch số tiền.
  const mismatched: Reconciled['mismatched'] = [];
  const missing: StatementLine[] = [];
  for (const line of left) {
    const sameShop = txs.find((t) => !used.has(t.id) && days(t.date, line.date) <= DAY_SLACK && sameMerchant(t.merchant, line.merchant));
    if (sameShop) {
      used.add(sameShop.id);
      mismatched.push({ line, tx: sameShop });
    } else missing.push(line);
  }
  // Khoản đã huỷ mà sao kê có dòng hoàn đúng số tiền: cặp trừ + hoàn coi là khớp.
  for (const tx of txs.filter((t) => t.cancelled)) {
    const i = missing.findIndex((l) => l.amount === -tx.amount && l.date >= shift(tx.date, -DAY_SLACK));
    if (i >= 0) matched.push({ line: missing.splice(i, 1)[0], tx });
  }
  // Còn lại trong app: thừa (khoản đã huỷ thì không). Có khoản khớp cùng số tiền, gần ngày → nhiều khả năng ghi trùng.
  const extra = txs
    .filter((t) => !used.has(t.id) && !t.cancelled && (!range || (t.date >= range.start && t.date <= range.end)))
    .map((tx) => ({ tx, dup: matched.some((m) => m.tx.amount === tx.amount && days(m.tx.date, tx.date) <= DAY_SLACK) }));
  return { matched, review, missing, extra, mismatched };
}

/* ---------- Đợt 3d.3: đối soát một kỳ sao kê, từng dòng ---------- */

export type RecStatus = 'ok' | 'dup' | 'shifted' | 'missing' | 'extra' | 'check';

export interface RecRow {
  status: RecStatus;
  line?: StatementLine;
  tx?: Transaction;
  /** 🟣 trả góp: khoản trả góp của app tương ứng (nếu có). */
  inst?: Installment;
  /** 🟣 lệch số tiền với khoản đã ghi. */
  appAmount?: number;
  /** 🟡 nghi trùng: các khoản đã khớp sao kê mà khoản này có thể là bản ghi trùng (đúng số tiền, gần ngày, cùng nơi chi). */
  twins?: Transaction[];
}

export interface PeriodCheck {
  rows: RecRow[];
  /** Tổng ngân hàng: số sao kê đã xác nhận, chưa có thì cộng các dòng đọc được. */
  bank: number;
  /** Tổng app tự tính cho kỳ (giao dịch + trả góp), chưa xét số đã xác nhận. */
  app: number;
  /** Còn chênh: app − ngân hàng (dương = app tính cao hơn). */
  diff: number;
  /** Số dòng chưa đối soát xong (không phải 🟢). */
  open: number;
}

const lineKey = (period: PeriodKey, l: StatementLine) => `${period}|${l.date}|${l.amount}|${l.merchant}`;
export const recKey = lineKey;

/**
 * Các số tiền trả góp có thể xuất hiện trên sao kê kỳ này. Mỗi thành phần chỉ khớp MỘT dòng:
 * `whole` = cả kỳ của khoản trả góp, `part` = từng hợp đồng (đã làm tròn như ngân hàng), `fee` = phí chuyển đổi.
 * Ngân hàng ghi hoặc cả kỳ, hoặc từng hợp đồng: đã khớp cả kỳ thì không khớp hợp đồng nữa và ngược lại.
 */
export interface InstPart {
  inst: Installment;
  amount: number;
  kind: 'whole' | 'part' | 'fee';
}
export function instAmounts(data: AppData, cardId: string, period: PeriodKey): InstPart[] {
  const out: InstPart[] = [];
  for (const i of data.installments.filter((x) => x.accountId === cardId && installmentActive(x, period))) {
    out.push({ inst: i, amount: installmentAmount(i, period), kind: 'whole' });
    const n = i.months ?? 0;
    const fee = period === i.firstPeriod && i.fee ? i.fee : 0;
    for (const p of i.parts ?? []) if (n) out.push({ inst: i, amount: period === i.firstPeriod ? p - Math.floor(p / n) * (n - 1) : Math.floor(p / n), kind: 'part' });
    // Kỳ đầu có phí: ngân hàng có thể ghi gốc và phí thành 2 dòng.
    if (fee && !(i.parts ?? []).length) out.push({ inst: i, amount: installmentPrincipal(i, period), kind: 'part' });
    if (fee) out.push({ inst: i, amount: fee, kind: 'fee' });
  }
  return out;
}

/** Ghép dòng trả góp với thành phần trả góp, một-một. Trả về thành phần khớp cho từng dòng (theo thứ tự dòng). */
export function matchInstLines(insts: InstPart[], lines: StatementLine[]): (InstPart | undefined)[] {
  const used = new Set<number>();
  const mode = new Map<string, 'whole' | 'part'>();
  const free = (x: InstPart, k: number) => {
    if (used.has(k)) return false;
    const m = mode.get(x.inst.id);
    // Cả kỳ đã gồm phí: dùng cả kỳ thì không dùng gốc / từng hợp đồng / phí nữa, và ngược lại.
    return !m || m === (x.kind === 'whole' ? 'whole' : 'part');
  };
  // Ưu tiên khớp cả kỳ trước (ngân hàng thường ghi 1 dòng / khoản), rồi từng hợp đồng, rồi phí.
  const order = (x: InstPart) => (x.kind === 'whole' ? 0 : x.kind === 'part' ? 1 : 2);
  const idx = insts.map((_, k) => k).sort((a, b) => order(insts[a]) - order(insts[b]));
  return lines.map((l) => {
    const k = idx.find((j) => insts[j].amount === l.amount && free(insts[j], j));
    if (k === undefined) return undefined;
    const x = insts[k];
    used.add(k);
    mode.set(x.inst.id, x.kind === 'whole' ? 'whole' : 'part');
    return x;
  });
}

/**
 * Đối soát một kỳ sao kê thẻ với các dòng ngân hàng. Mỗi dòng / khoản rơi vào đúng một trạng thái:
 * 🟢 khớp · 🟡 nghi trùng · 🟠 lệch kỳ (có trong app nhưng đang tính vào kỳ khác) · 🔴 thiếu trong app ·
 * 🔴 dư trong app (app tính vào kỳ này, sao kê không có) · 🟣 cần kiểm tra (trả góp, phí, lệch số tiền, tên khác).
 * Không đổi dữ liệu: mọi xử lý do người dùng bấm.
 */
export function checkPeriod(data: AppData, cardId: string, period: PeriodKey, lines: StatementLine[]): PeriodCheck {
  const inPeriod = (t: Transaction) => stmtPeriodOf(data, t) === period;
  // Dòng trả góp / phí: so với lịch trả góp của app, không so với giao dịch.
  const insts = instAmounts(data, cardId, period);
  const instLines: StatementLine[] = [];
  const txLines: StatementLine[] = [];
  for (const l of lines) {
    const isInst = INST_WORDS.test(fold(l.merchant)) || insts.some((x) => Math.abs(x.amount - l.amount) <= 2);
    (isInst ? instLines : txLines).push(l);
  }
  // Giao dịch đã đối soát ở kỳ khác thì không dùng để ghép nữa.
  const pool = { ...data, transactions: data.transactions.filter((t) => !t.reconciled || t.reconciled.startsWith(`${period}|`)) };
  const r = reconcile(pool, cardId, txLines);
  const rows: RecRow[] = [];
  const usedTx = new Set<string>();
  for (const m of r.matched) {
    usedTx.add(m.tx.id);
    rows.push({ status: m.tx.cancelled || inPeriod(m.tx) ? 'ok' : 'shifted', line: m.line, tx: m.tx });
  }
  for (const m of r.review) {
    usedTx.add(m.tx.id);
    rows.push({ status: m.tx.reconciled === lineKey(period, m.line) ? (inPeriod(m.tx) ? 'ok' : 'shifted') : 'check', line: m.line, tx: m.tx });
  }
  for (const m of r.mismatched) {
    usedTx.add(m.tx.id);
    rows.push({ status: 'check', line: m.line, tx: m.tx, appAmount: m.tx.amount });
  }
  for (const l of r.missing) rows.push({ status: 'missing', line: l });
  // Dòng trả góp: khớp số app tính (từng kỳ hoặc từng hợp đồng) là 🟢, còn lại 🟣.
  // Mỗi thành phần trả góp chỉ khớp một dòng: dòng thứ hai cùng số tiền là 🟣 (ngân hàng thu 2 lần, hoặc app thiếu 1 khoản).
  const hits = matchInstLines(insts, instLines);
  instLines.forEach((l, k) => {
    const hit = hits[k];
    rows.push({ status: hit ? 'ok' : 'check', line: l, inst: hit?.inst ?? insts.find((x) => Math.abs(x.amount - l.amount) <= 2)?.inst });
  });
  // App tính vào kỳ này mà sao kê không có. Cùng số tiền với một khoản đã khớp, gần ngày → nghi trùng.
  for (const t of live(data).filter((x) => x.accountId === cardId && isSpending(x) && inPeriod(x) && !usedTx.has(x.id))) {
    // Chỉ lấy khoản đã khớp một dòng sao kê làm cặp: khác nơi chi (vd. Grab vs Shopee cùng 150k) thì không phải cặp.
    const twins = rows
      .filter((x) => x.tx && x.line && x.tx.id !== t.id && !t.distinctFrom?.includes(x.tx.id) && x.tx.amount === t.amount && days(x.tx.date, t.date) <= DAY_SLACK && (sameMerchant(x.tx.merchant, t.merchant) || dupSame(x.tx.merchant, t.merchant)))
      .map((x) => x.tx!);
    rows.push(twins.length ? { status: 'dup', tx: t, twins } : { status: 'extra', tx: t });
  }
  const app = statement(data, period, cardId).total;
  const confirmed = data.accounts.find((a) => a.id === cardId)?.confirmed?.[period];
  const bank = confirmed ?? lines.reduce((a, l) => a + l.amount, 0);
  const order: RecStatus[] = ['missing', 'extra', 'dup', 'shifted', 'check', 'ok'];
  rows.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  return { rows, bank, app, diff: app - bank, open: rows.filter((x) => x.status !== 'ok').length };
}

const INST_WORDS = /tra gop|installment|phi chuyen doi|phi tra gop|ky \d+\/\d+/;

/* ---------- Xử lý từng dòng (người dùng bấm; mỗi bước hoàn tác được) ---------- */

/** Gán khoản vào kỳ sao kê thực tế (bỏ trống = theo ngày giao dịch như cũ). */
export function assignPeriod(data: AppData, tx: Transaction, period: PeriodKey | undefined): Transaction {
  const { statementPeriod: _p, ...rest } = tx;
  const natural = periodOf(tx.date, cardSettings(data, tx.accountId).cutoffDay);
  return period && period !== natural ? { ...rest, statementPeriod: period } : rest;
}

/**
 * Xác nhận khoản này khớp dòng sao kê (và tính vào đúng kỳ của dòng đó). Khoản hoàn: lựa chọn tay trái với dòng sao kê thì bỏ,
 * cùng kỳ thì giữ. Từ đây `refundPeriod` / `refundStated` chỉ là điều NGƯỜI DÙNG chọn; điều app suy ra từ lần khớp
 * (đúng kỳ này, sao kê đã trừ) luôn đọc từ `reconciled`, không ghi vào hai trường đó (Đợt 3d.6.3).
 */
export function confirmLine(data: AppData, tx: Transaction, period: PeriodKey, line: StatementLine): Transaction {
  const { refundRecheck: _c, ...rest } = tx;
  const against = tx.amount < 0 && ((!!tx.refundPeriod && tx.refundPeriod !== period) || tx.refundStated?.included === false);
  return { ...assignPeriod(data, against ? dropRefundPeriod(rest) : rest, period), reconciled: lineKey(period, line) };
}

/** Khoản hoàn: bỏ kỳ trừ chọn tay, câu trả lời về sao kê, xác nhận ngoại lệ. */
function dropRefundPeriod(tx: Transaction): Transaction {
  const { refundPeriod: _p, refundStated: _s, refundPastDue: _d, ...rest } = tx;
  return rest;
}

/** Bỏ khớp dòng sao kê và kỳ đã gán: khoản trở về kỳ theo ngày giao dịch. */
function dropMatch(tx: Transaction): Transaction {
  const { statementPeriod: _p, reconciled: _r, ...rest } = tx;
  return rest;
}

/**
 * Khoản hoàn mất căn cứ kỳ trừ (mất khớp dòng sao kê, hoặc mất lựa chọn tay vì đổi nguồn tiền), hay vốn đang chờ xác nhận lại:
 * nhắc đến khi người dùng tự chọn hoặc khớp lại. Không phụ thuộc nguồn mới là gì: ở ví / ngân hàng thì cờ nằm chờ
 * (`refundChecks` chỉ báo ở thẻ tín dụng), chuyển về thẻ là báo lại (Đợt 3d.6.4).
 */
const askAgain = (before: Transaction, next: Transaction): Transaction =>
  (before.reconciled || before.refundRecheck || before.refundPeriod) && next.amount < 0 && !next.kind && !next.refundPeriod && !next.reconciled ? { ...next, refundRecheck: true } : next;

/** Bỏ mọi thông tin đối soát của thẻ cũ. Giữ mã giao dịch `ref` (định danh của ngân hàng). */
function stripCard(tx: Transaction): Transaction {
  const { hold: _h, postedDate: _d, refundRecheck: _c, ...rest } = dropRefundPeriod(dropMatch(tx));
  return rest;
}

/** Khoản chuyển sang nguồn tiền khác mà không qua form (gộp nguồn): khoản hoàn mất căn cứ kỳ trừ thì phải xác nhận lại. */
export const dropCardMatch = (tx: Transaction): Transaction => askAgain(tx, stripCard(tx));

/** Ngày này còn được coi là cùng dòng sao kê đã khớp không (cùng mức lệch ngày mà đối soát chấp nhận). */
export const nearLine = (reconciled: string, date: ISODate): boolean => !(days(date, reconciled.split('|')[1]) > DAY_SLACK);

/**
 * Sau khi sửa khoản `before` thành `next` (Đợt 3d.6.2, dùng chung cho mọi form): đối soát cũ còn đúng không?
 * - Đổi nguồn tiền: bỏ hết thông tin đối soát của thẻ cũ.
 * - Đổi số tiền / loại: không còn khớp dòng cũ → bỏ khớp và kỳ suy ra từ lần khớp; câu "Đã trừ" của số tiền cũ cũng bỏ.
 * - Đổi ngày: còn trong khoảng lệch ngày mà đối soát chấp nhận thì giữ đúng kỳ đã khớp; xa hơn thì bỏ.
 * - Khoản hoàn: chọn kỳ trừ khác kỳ đã khớp, hoặc trả lời "Chưa trừ" → theo lựa chọn mới, bỏ khớp.
 * - Mất khớp: lựa chọn tay còn hợp lệ thì giữ, không có thì nhắc xác nhận lại (`refundRecheck`, Đợt 3d.6.3).
 * `chosen` = người dùng vừa tự chọn kỳ / Tự động / trả lời trong form: đã xác nhận, không nhắc nữa.
 */
export function keepMatch(data: AppData, before: Transaction | undefined, next: Transaction, chosen = false): Transaction {
  if (!before) return next;
  const { refundRecheck: _c, ...plain } = next;
  const out = settle(data, before, plain);
  if (before.accountId !== next.accountId && chosen) {
    // Lựa chọn trong form là của thẻ mới (form đã xoá lựa chọn cũ khi đổi thẻ); các form khác không có lựa chọn nào để giữ.
    const { refundPeriod, refundStated, refundPastDue } = next;
    return { ...out, ...(refundPeriod ? { refundPeriod } : {}), ...(refundStated ? { refundStated } : {}), ...(refundPastDue ? { refundPastDue } : {}) };
  }
  return chosen ? out : askAgain(before, out);
}

function settle(data: AppData, before: Transaction, next: Transaction): Transaction {
  if (before.accountId !== next.accountId) return stripCard(next);
  if (before.amount !== next.amount && next.refundOf && next.refundStated?.included && next.refundStated === before.refundStated) {
    const { refundStated: _s, ...rest } = next;
    next = rest;
  }
  const p = matchedPeriod(before);
  if (before.kind !== next.kind) return dropMatch(next);
  if (p ? before.amount !== next.amount : !next.statementPeriod) return p ? dropMatch(next) : next;
  if (p && next.amount < 0 && ((next.refundPeriod && next.refundPeriod !== p) || (next.refundStated?.period === p && !next.refundStated.included))) return dropMatch(next);
  if (before.date === next.date) return next;
  if (p ? !nearLine(before.reconciled!, next.date) : days(next.date, before.date) > DAY_SLACK) return dropMatch(next);
  return p ? assignPeriod(data, next, p) : next;
}

/** Thêm khoản ngân hàng có mà app chưa ghi, vào đúng kỳ sao kê đang đối soát. */
export function missingTx(data: AppData, cardId: string, period: PeriodKey, line: StatementLine, id: string, categoryId: string): Transaction {
  const base: Transaction = {
    id,
    date: line.date,
    merchant: line.merchant,
    amount: line.amount,
    myShare: line.amount,
    categoryId,
    accountId: cardId,
    reimbursed: 0,
    source: `statement:${line.date}|${line.amount}|${line.merchant}`,
  };
  return confirmLine(data, base, period, line);
}

/**
 * Khoản dư trên sao kê (app có, ngân hàng không có) — Đợt 3d.4. Không xoá: đánh dấu để không tính, hoàn tác được.
 * `cancelled` = đơn đã huỷ; `wrong` = ghi nhận nhầm (không có giao dịch này). Cả hai vẫn hiện gạch ngang trong Sổ chi.
 */
export function voidTx(tx: Transaction, reason: 'cancelled' | 'wrong'): Transaction {
  const { hold: _h, cancelReason: _r, ...rest } = tx;
  return reason === 'wrong' ? { ...rest, cancelled: true, cancelReason: 'wrong' } : { ...rest, cancelled: true };
}

/** Chờ xác minh: vẫn tính vào kỳ, vẫn là dòng chưa xử lý xong (không cho xác nhận số sao kê). */
export function holdTx(tx: Transaction, on: boolean): Transaction {
  const { hold: _h, ...rest } = tx;
  return on ? { ...rest, hold: true } : rest;
}

/** Chỉ cho xác nhận số sao kê khi đã hết chênh lệch VÀ hết dòng chưa xử lý (gồm Chờ xác minh). */
export const canConfirm = (r: PeriodCheck) => r.diff === 0 && r.open === 0;
