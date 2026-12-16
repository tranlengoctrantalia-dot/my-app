/**
 * Đối chiếu sao kê thẻ: so các dòng đọc được từ sao kê ngân hàng với các khoản đã ghi trên thẻ đó.
 * 3 mức (TASK-0021): 🟢 khớp chắc (đúng số tiền + ngày gần + tên nơi chi giống),
 * 🟡 cần kiểm tra (đúng số tiền + ngày gần nhưng tên khác; hoặc cùng nơi chi mà lệch số tiền),
 * 🔴 không khớp (sao kê có mà app thiếu / app có mà sao kê không có).
 */
import { fold } from '../ai/redact';
import { cardSettings, installmentActive, installmentAmount, isSpending, live, periodOf, statement, stmtPeriodOf } from './calc';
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

/** Các số tiền trả góp có thể xuất hiện trên sao kê kỳ này: cả kỳ, từng hợp đồng (đã làm tròn như ngân hàng), phí chuyển đổi. */
function instAmounts(data: AppData, cardId: string, period: PeriodKey): { inst: Installment; amount: number }[] {
  const out: { inst: Installment; amount: number }[] = [];
  for (const i of data.installments.filter((x) => x.accountId === cardId && installmentActive(x, period))) {
    out.push({ inst: i, amount: installmentAmount(i, period) });
    const n = i.months ?? 0;
    for (const p of i.parts ?? []) if (n) out.push({ inst: i, amount: period === i.firstPeriod ? p - Math.floor(p / n) * (n - 1) : Math.floor(p / n) });
    if (period === i.firstPeriod && i.fee) out.push({ inst: i, amount: i.fee });
  }
  return out;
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
  const instUsed = new Set<string>();
  for (const l of instLines) {
    const hit = insts.find((x) => x.amount === l.amount && !instUsed.has(`${x.inst.id}|${x.amount}|${instLines.indexOf(l)}`));
    if (hit) instUsed.add(`${hit.inst.id}|${hit.amount}|${instLines.indexOf(l)}`);
    rows.push({ status: hit ? 'ok' : 'check', line: l, inst: hit?.inst ?? insts.find((x) => Math.abs(x.amount - l.amount) <= 2)?.inst });
  }
  // App tính vào kỳ này mà sao kê không có. Cùng số tiền với một khoản đã khớp, gần ngày → nghi trùng.
  for (const t of live(data).filter((x) => x.accountId === cardId && isSpending(x) && inPeriod(x) && !usedTx.has(x.id))) {
    const dup = rows.some((x) => x.tx && x.tx.id !== t.id && x.tx.amount === t.amount && days(x.tx.date, t.date) <= DAY_SLACK && sameMerchant(x.tx.merchant, t.merchant));
    rows.push({ status: dup ? 'dup' : 'extra', tx: t });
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

/** Xác nhận khoản này khớp dòng sao kê (và tính vào đúng kỳ của dòng đó). */
export function confirmLine(data: AppData, tx: Transaction, period: PeriodKey, line: StatementLine): Transaction {
  return { ...assignPeriod(data, tx, period), reconciled: lineKey(period, line) };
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
