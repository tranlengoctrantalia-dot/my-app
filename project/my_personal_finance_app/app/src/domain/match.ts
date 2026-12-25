/**
 * Khớp các dòng vừa đọc từ sao kê / email với dữ liệu đã có, để không cộng 2 lần:
 * tiền bạn bè trả lại đã ghi bằng nút "Đã trả", khoản chi đã ghi tay / đọc Gmail.
 * Kèm dò lệch số dư theo cột "số dư sau giao dịch" trên sao kê. Hàm thuần, không dùng React.
 */
import { accountBalance, accountMoves, isIncome, isTransfer, live, sum } from './calc';
import { payOldestFirst, received, setPaid, splitsOf } from './split';
import type { Account, AppData, ISODate, Transaction } from './types';
import { DUP_DAYS, dupLevel, sameMerchant, txClass } from './dedupe';

/** Lệch ngày tối đa giữa ngày trên sao kê và ngày đã ghi trong app. */
export const SLACK = 2;
const days = (a: ISODate, b: ISODate) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
/** Người chuyển hay làm tròn / lệch vài trăm đồng so với số đã ghi. */
const ROUND = 100;

/** Dòng sao kê này đã có trong app: không thêm nữa. */
export type Match =
  /** Tiền vào là tiền người khác trả lại, đã ghi bằng nút "Đã trả" (một mình hoặc gộp với vài dòng khác). */
  | { kind: 'paid'; txId: string; person: string }
  /** Trùng một khoản đã có trong sổ. */
  | { kind: 'same'; txId: string };

/** Gợi ý ghi khác đi (người dùng bấm ✓ mới áp dụng; gợi ý chắc chắn thì bật sẵn). */
export type Suggest = (
  /** Tiền vào = người đó trả lại: ghi vào khoản chia `txId` (bỏ trống = trừ khoản cũ nhất trước), không thêm Thu khác. */
  | { kind: 'repay'; person: string; txId?: string }
  /** Tiền ra cho một người = cho vay. */
  | { kind: 'lend'; person: string }
  /** Dòng này trùng khoản đã có: bỏ qua. */
  | { kind: 'skip'; txId?: string }
) & { ai?: boolean; reason?: string };

/** Một lần nhận tiền đã ghi trong app (các dòng log cùng người + cùng giờ ghi = 1 lần chuyển). */
interface Receipt {
  person: string;
  date: ISODate;
  amount: number;
  txIds: string[];
  used: boolean;
}

function receipts(data: AppData): Receipt[] {
  const map = new Map<string, Receipt>();
  for (const t of data.transactions) {
    if (t.cancelled || isIncome(t) || isTransfer(t) || t.kind === 'borrow') continue;
    for (const x of splitsOf(t))
      for (const e of x.log ?? []) {
        const v = e.amount + (e.extra ?? 0);
        if (v <= 0) continue;
        const k = `${x.person}|${e.ts}`;
        const r = map.get(k) ?? { person: x.person, date: e.date, amount: 0, txIds: [], used: false };
        r.amount += v;
        if (!r.txIds.includes(t.id)) r.txIds.push(t.id);
        map.set(k, r);
      }
  }
  return [...map.values()];
}

/** Tìm 2–4 dòng có tổng đúng bằng `target` (vd. 3 bạn mỗi người chuyển 78k cho bill 234k). */
function subsetSum(items: { i: number; amount: number }[], target: number): number[] | undefined {
  const xs = items.slice(0, 14);
  const pick: number[] = [];
  function go(start: number, left: number): boolean {
    if (left === 0) return pick.length >= 2;
    if (pick.length === 4) return false;
    for (let k = start; k < xs.length; k++) {
      if (xs[k].amount > left) continue;
      pick.push(xs[k].i);
      if (go(k + 1, left - xs[k].amount)) return true;
      pick.pop();
    }
    return false;
  }
  return go(0, target) ? [...pick] : undefined;
}

const owed = (t: Transaction, person: string) => {
  const x = splitsOf(t).find((s) => s.person === person);
  return x ? x.amount - x.paid : 0;
};

/**
 * Khớp từng dòng mới với dữ liệu đã có. Mỗi khoản cũ / lần nhận tiền chỉ khớp với 1 dòng.
 * Trả về theo đúng thứ tự `rows`.
 */
export function matchRows(data: AppData, rows: Transaction[]): { match?: Match; suggest?: Suggest }[] {
  const out: { match?: Match; suggest?: Suggest }[] = rows.map(() => ({}));
  const pool = receipts(data);
  const usedTx = new Set<string>();
  const incomeRows = rows.map((t, i) => ({ t, i })).filter(({ t }) => isIncome(t) && t.amount > 0);
  const free = (i: number) => !out[i].match;

  // 1. Tiền vào đúng bằng một lần "Đã trả" đã ghi, gần ngày.
  for (const { t, i } of incomeRows) {
    const r = pool
      .filter((p) => !p.used && Math.abs(p.amount - t.amount) <= ROUND && days(p.date, t.date) <= SLACK)
      .sort((a, b) => Math.abs(a.amount - t.amount) - Math.abs(b.amount - t.amount) || days(a.date, t.date) - days(b.date, t.date))[0];
    if (!r) continue;
    r.used = true;
    out[i].match = { kind: 'paid', txId: r.txIds[0], person: r.person };
  }
  // 2. Nhiều người chuyển, cộng lại đúng một lần "Đã trả".
  for (const r of pool.filter((p) => !p.used)) {
    const cands = incomeRows.filter(({ t, i }) => free(i) && t.amount < r.amount && days(r.date, t.date) <= SLACK).map(({ t, i }) => ({ i, amount: t.amount }));
    const hit = cands.length >= 2 ? subsetSum(cands, r.amount) : undefined;
    if (!hit) continue;
    r.used = true;
    for (const i of hit) out[i].match = { kind: 'paid', txId: r.txIds[0], person: r.person };
  }

  // 3. Trùng khoản đã có trong sổ: cùng số tiền, cùng nguồn (hoặc là chuyển tiền tới/đi nguồn đó), gần ngày.
  //    Cùng ngày hoặc cùng tên → chắc trùng, bỏ luôn. Khác ngày khác tên → chỉ gợi ý (có thể là 2 khoản thật).
  rows.forEach((t, i) => {
    if (!free(i)) return;
    const inc = isIncome(t);
    const hit = data.transactions
      .filter(
        (e) =>
          !usedTx.has(e.id) &&
          !e.cancelled &&
          e.amount === t.amount &&
          isIncome(e) === inc &&
          // Đợt 3d.3: ±3 ngày (ngày giao dịch / hạch toán), cùng loại (mua / hoàn / chuyển / trả thẻ), mã giao dịch khác nhau thì không trùng.
          days(e.date, t.date) <= DUP_DAYS &&
          !(e.ref && t.ref && e.ref !== t.ref) &&
          (e.accountId === t.accountId ? txClass(data, e) === txClass(data, t) : e.toAccountId === t.accountId),
      )
      .sort((a, b) => days(a.date, t.date) - days(b.date, t.date))[0];
    if (!hit) return;
    usedTx.add(hit.id);
    const sure = (!!hit.ref && hit.ref === t.ref) || (days(hit.date, t.date) <= SLACK && (hit.date === t.date || sameMerchant(hit.merchant, t.merchant)));
    if (sure) out[i].match = { kind: 'same', txId: hit.id };
    else out[i].suggest = { kind: 'skip', txId: hit.id, reason: 'dup' };
  });

  // 3b. Trùng ngay trong cùng một lần nhập (vd. cùng khoản vừa có email vừa có trong file): chỉ gợi ý bỏ, người dùng quyết.
  rows.forEach((t, i) => {
    if (!free(i) || out[i].suggest) return;
    const j = rows.findIndex((x, k) => k < i && free(k) && dupLevel(data, x, t));
    if (j >= 0) out[i].suggest = { kind: 'skip', reason: 'batch' };
  });

  // 4. Tiền vào chưa khớp: đúng bằng phần một người còn nợ → gợi ý ghi là người đó trả lại.
  const open = live(data).filter((t) => !isIncome(t) && !isTransfer(t) && t.kind !== 'borrow');
  for (const { t, i } of incomeRows) {
    if (!free(i) || out[i].suggest) continue;
    let best: { person: string; txId?: string; gap: number } | undefined;
    for (const e of open) {
      if (e.date > t.date) continue;
      for (const x of splitsOf(e))
        if (x.amount - x.paid === t.amount && (!best || days(e.date, t.date) < best.gap)) best = { person: x.person, txId: e.id, gap: days(e.date, t.date) };
    }
    // Trả một cục cho tất cả khoản đang nợ.
    if (!best) {
      const people = [...new Set(open.flatMap((e) => splitsOf(e).map((x) => x.person)))];
      const p = people.find((who) => sum(open.filter((e) => e.date <= t.date).map((e) => owed(e, who))) === t.amount);
      if (p) best = { person: p, gap: 0 };
    }
    if (best) out[i].suggest = { kind: 'repay', person: best.person, txId: best.txId };
  }
  return out;
}

/* ---------- Lưu ---------- */

export interface ImportRow {
  tx: Transaction;
  checked: boolean;
  suggest?: Suggest;
  /** Người dùng đồng ý gợi ý. */
  useSuggest?: boolean;
  /**
   * Dòng đúng ngày nhập số dư của nguồn `anchorOf`: người dùng xác nhận số dư lúc nhập ĐÃ gồm khoản này
   * → không cộng / trừ lần nữa.
   */
  inAnchor?: boolean;
  anchorOf?: string;
}

export type ImportPlan = { add: Transaction[]; update: Transaction[]; seen?: Record<string, string[]> };

/** Mốc số dư của nguồn rơi đúng ngày `date` (để hỏi "có trong số dư chưa?"). */
export function anchorOn(data: AppData, accountId: string, date: ISODate) {
  const a = data.accounts.find((x) => x.id === accountId)?.balanceAt;
  return a && a.date === date ? a : undefined;
}

/** Dựng phần dữ liệu thêm / sửa từ các dòng đã chọn. Không đổi `data`. */
export function planImport(data: AppData, rows: ImportRow[], now = Date.now()): ImportPlan {
  const add: Transaction[] = [];
  const seen: Record<string, string[]> = {};
  const changed = new Map<string, Transaction>();
  const cur = (id: string) => changed.get(id) ?? data.transactions.find((t) => t.id === id);
  for (const r of rows) {
    if (!r.checked) continue;
    const s = r.useSuggest ? r.suggest : undefined;
    if (s?.kind === 'skip') continue;
    // Đã có trong số dư lúc nhập: khoản mới thì ghi vào danh sách "đã có" của mốc; tiền trả lại thì ghi giờ trước mốc.
    const anchor = r.inAnchor && r.anchorOf ? anchorOn(data, r.anchorOf, r.tx.date) : undefined;
    const ts = anchor?.ts ? anchor.ts - 1 : now;
    if (anchor && s?.kind !== 'repay') seen[r.anchorOf!] = [...(seen[r.anchorOf!] ?? []), r.tx.id];
    if (s?.kind === 'lend') {
      add.push({ ...r.tx, kind: 'lend', categoryId: 'lend', myShare: 0, splits: [{ person: s.person, amount: r.tx.amount, paid: 0 }] });
      continue;
    }
    if (s?.kind === 'repay') {
      const target = s.txId ? cur(s.txId) : undefined;
      if (target) {
        const x = splitsOf(target).find((y) => y.person === s.person);
        if (x) {
          const next = setPaid(x, received(x) + r.tx.amount, r.tx.date, ts);
          changed.set(target.id, { ...target, splits: splitsOf(target).map((y) => (y.person === s.person ? next : y)), counterparty: undefined, reimbursed: 0 });
          continue;
        }
      }
      const pool = live({ ...data, transactions: data.transactions.map((t) => changed.get(t.id) ?? t) }).filter((t) => !isIncome(t) && !isTransfer(t) && t.kind !== 'borrow');
      const res = payOldestFirst(pool, s.person, r.tx.amount, r.tx.date, ts);
      if (res.txs.length) {
        for (const t of res.txs) changed.set(t.id, t);
        continue;
      }
    }
    add.push(r.tx);
  }
  return { add, update: [...changed.values()], seen };
}

/** Dữ liệu sau khi lưu (để xem trước số dư). */
export function withImport(data: AppData, plan: ImportPlan, accounts: Account[] = []): AppData {
  const upd = new Map(plan.update.map((t) => [t.id, t]));
  const mark = (a: Account): Account =>
    plan.seen?.[a.id]?.length && a.balanceAt ? { ...a, balanceAt: { ...a.balanceAt, seen: [...a.balanceAt.seen, ...plan.seen[a.id]] } } : a;
  return {
    ...data,
    accounts: [...data.accounts, ...accounts.filter((a) => !data.accounts.some((x) => x.id === a.id))].map(mark),
    transactions: [...data.transactions.map((t) => upd.get(t.id) ?? t), ...plan.add],
  };
}

/**
 * Nguồn sau khi nhập, kèm kết quả đối chiếu với sao kê. Lấy từ dữ liệu SAU khi lưu: dùng bản trước đó
 * sẽ xoá mất các khoản vừa chọn "đã có trong số dư" và ví bị trừ lần nữa.
 */
export function checkedAccount(data: AppData, plan: ImportPlan, report: BalanceReport, at = Date.now()): Account | undefined {
  const acc = withImport(data, plan).accounts.find((a) => a.id === report.accountId);
  return acc && report.last && !report.noAnchor ? { ...acc, checked: { date: report.last.date, bank: report.last.bank, app: report.last.app, from: report.from, at } } : undefined;
}

/* ---------- Dò lệch số dư theo sao kê ---------- */

/** Một dòng sao kê có số dư: `effect` = tiền vào (+) / ra (−) của nguồn đó, `balance` = số dư sau giao dịch. */
export interface BalanceLine {
  date: ISODate;
  effect: number;
  balance: number;
}

export interface DayCheck {
  date: ISODate;
  bank: number;
  app: number;
  diff: number;
}

export interface BalanceReport {
  accountId: string;
  days: DayCheck[];
  /** Ngày cuối có số dư trên sao kê. */
  last?: DayCheck;
  /** Lệch bắt đầu từ ngày này (khoảng giữa ngày khớp trước đó và ngày này). */
  from?: ISODate;
  /** Ngày cuối còn khớp trước khi lệch. */
  okUntil?: ISODate;
  /** Các khoản trong app ở khoảng bắt đầu lệch, khoản có số tiền đúng bằng phần lệch đứng đầu. */
  suspects: { date: ISODate; label: string; amount: number; txId?: string; exact: boolean }[];
  /** Không so được: nguồn chưa nhập số dư, hoặc sao kê không có ngày nào sau mốc số dư. */
  noAnchor: boolean;
}

/** Số dư cuối ngày trên sao kê: dòng có số dư không phải "số dư trước" của dòng nào khác cùng ngày. Không rõ thì bỏ ngày đó. */
export function endOfDay(lines: BalanceLine[]): Map<ISODate, number> {
  const by = new Map<ISODate, BalanceLine[]>();
  for (const l of lines) by.set(l.date, [...(by.get(l.date) ?? []), l]);
  const out = new Map<ISODate, number>();
  for (const [d, ls] of by) {
    const before = new Set(ls.map((l) => l.balance - l.effect));
    const ends = [...new Set(ls.map((l) => l.balance).filter((b) => !before.has(b)))];
    if (ends.length === 1) out.set(d, ends[0]);
  }
  return out;
}

export function balanceCheck(data: AppData, accountId: string, lines: BalanceLine[]): BalanceReport {
  const acc = data.accounts.find((a) => a.id === accountId);
  const eod = [...endOfDay(lines).entries()].sort((a, b) => a[0].localeCompare(b[0]));
  const report: BalanceReport = { accountId, days: [], suspects: [], noAnchor: false };
  if (!eod.length) return report;
  const anchor = acc?.balanceAt?.date;
  if (acc?.balanceAdjust === undefined) return { ...report, noAnchor: true, last: { date: eod[eod.length - 1][0], bank: eod[eod.length - 1][1], app: 0, diff: 0 } };
  // Có mốc số dư: chỉ so được từ ngày mốc trở đi.
  const usable = eod.filter(([d]) => !anchor || d >= anchor);
  if (!usable.length) return { ...report, noAnchor: true, last: { date: eod[eod.length - 1][0], bank: eod[eod.length - 1][1], app: 0, diff: 0 } };
  report.days = usable.map(([date, bank]) => {
    const app = accountBalance(data, accountId, date);
    return { date, bank, app, diff: app - bank };
  });
  report.last = report.days[report.days.length - 1];
  if (report.last.diff === 0) return report;
  // Ngày cuối còn khớp; lệch bắt đầu ở ngày so được kế tiếp.
  let k = report.days.length - 1;
  while (k > 0 && report.days[k - 1].diff !== 0) k--;
  const okUntil = k > 0 ? report.days[k - 1].date : undefined;
  const first = report.days[k];
  report.from = first.date;
  report.okUntil = okUntil;
  const delta = first.diff - (k > 0 ? report.days[k - 1].diff : 0);
  const moves = accountMoves(data, accountId, first.date, acc?.balanceAt).filter((m) => (!okUntil || m.date > okUntil) && m.date <= first.date);
  report.suspects = moves
    .map((m) => ({ date: m.date, label: m.label, amount: m.amount, txId: m.txId, exact: m.amount === delta }))
    .sort((a, b) => Number(b.exact) - Number(a.exact) || b.date.localeCompare(a.date))
    .slice(0, 8);
  return report;
}

/** Ngày giờ cuối ngày (giờ Việt Nam) — dùng làm giờ mốc khi lấy số dư từ sao kê. */
export const endOfDayTs = (d: ISODate) => Date.parse(`${d}T23:59:59+07:00`);

/* ---------- Dò trùng trong dữ liệu đã có ---------- */

/**
 * Khoản thu đã lưu (thường do nhập sao kê) mà thật ra là tiền người khác trả lại, đã ghi bằng nút "Đã trả":
 * ví bị cộng 2 lần. Trả về khoản thu + khoản chia nó trùng.
 */
export function repaidTwice(data: AppData): { tx: Transaction; of: string; person: string }[] {
  const incomes = live(data).filter((t) => isIncome(t) && t.amount > 0 && !t.splits?.length);
  const res = matchRows({ ...data, transactions: data.transactions.filter((t) => !incomes.includes(t)) }, incomes);
  return res.flatMap((r, i) => (r.match?.kind === 'paid' ? [{ tx: incomes[i], of: r.match.txId, person: r.match.person }] : []));
}
