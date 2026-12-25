/**
 * Đối soát số dư (TASK-0023). Số dư = mốc xác nhận gần nhất + khoản chưa phản ánh trong mốc (`calc.pendingMoves`).
 * Phần chênh giữa số app tính và số xác nhận để riêng: không tạo giao dịch, không vào thu / chi.
 * Hàm thuần: trả dữ liệu mới, không sửa `data`.
 */
import {
  accountMoves, adjustFor, balanceAnchor, installmentAmount, isIncome, leftMark, leftScope, live, markedSettled, pendingMoves, periodLeft, periodOwed, receiptKey, seenId,
  statement, statementPaid, stmtPeriodOf, sum, type Move,
} from './calc';
import { uid } from './format';
import { repaidTwice } from './match';
import { splitsOf } from './split';
import type { Account, AppData, BalanceMark, FigureCheck, ISODate, LeftMark, PaidEntry, PeriodKey, Review, Transaction } from './types';

/** Quá số ngày này chưa xác nhận lại thì nhắc cập nhật. */
export const STALE_DAYS = 14;

const daysBetween = (a: ISODate, b: ISODate) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const endTs = (d: ISODate) => Date.parse(`${d}T23:59:59+07:00`);

export const markId = (m: BalanceMark) => m.id ?? `old:${m.date}:${m.ts ?? 0}`;
const raw = (a?: Account): BalanceMark[] => (a ? [...(a.marks ?? []), ...(a.balanceAt ? [a.balanceAt] : [])] : []);
const find = (data: AppData, id: string) => data.accounts.find((a) => a.id === id);
const setAccount = (data: AppData, id: string, f: (a: Account) => Account): AppData => ({ ...data, accounts: data.accounts.map((a) => (a.id === id ? f(a) : a)) });

/** Lịch sử xác nhận số dư, cũ → mới (mốc cuối là mốc đang dùng). */
export const marksOf = (data: AppData, accountId: string) => raw(find(data, accountId)).map((m) => ({ ...m, id: markId(m) }));

const order = (a: BalanceMark, b: BalanceMark) => a.date.localeCompare(b.date) || (a.ts ?? 0) - (b.ts ?? 0);

/* ---------- Xác nhận, hoàn tác ---------- */

export interface Confirm {
  accountId: string;
  /** Thẻ tín dụng: số âm = đang nợ. */
  balance: number;
  date: ISODate;
  ts: number;
  endOfDay?: boolean;
  source?: BalanceMark['source'];
}

export function confirmBalance(data: AppData, c: Confirm): AppData {
  const acc = find(data, c.accountId);
  if (!acc) return data;
  // Số cuối ngày của hôm nay: hiệu lực tới lúc nhập, chưa phải hết ngày.
  const ts = c.endOfDay ? Math.min(endTs(c.date), c.ts) : c.ts;
  const mark: BalanceMark = {
    ...balanceAnchor(data, acc.id, c.balance, c.date, ts)!,
    v: 4,
    id: uid(),
    enteredAt: c.ts,
    source: c.source ?? (c.endOfDay ? 'statement' : 'user'),
    ...(c.endOfDay && endTs(c.date) <= c.ts ? { endOfDay: true } : {}),
  };
  const cur = acc.balanceAt;
  // Số của ngày cũ hơn mốc đang dùng: chỉ thêm vào lịch sử.
  if (cur && order(mark, cur) < 0) return setAccount(data, acc.id, (a) => ({ ...a, marks: [...(a.marks ?? []), mark].sort(order) }));
  return setAccount(data, acc.id, (a) => ({
    ...a,
    balanceAdjust: adjustFor(data, acc.id, c.balance, c.date),
    balanceAt: { ...mark, wasAdjust: acc.balanceAdjust },
    ...(cur ? { marks: [...(a.marks ?? []), cur] } : {}),
  }));
}

/** Bỏ một lần xác nhận. Là mốc đang dùng thì về đúng mốc trước, khoản ghi từ đó tới nay vẫn được tính. */
export function undoMark(data: AppData, accountId: string, id: string): AppData {
  return setAccount(data, accountId, (a) => {
    const marks = a.marks ?? [];
    const withMarks = (rest: Account, list: BalanceMark[]): Account => (list.length ? { ...rest, marks: list } : rest);
    const { marks: _m, ...bare } = a;
    if (!a.balanceAt || markId(a.balanceAt) !== id) return withMarks(bare, marks.filter((m) => markId(m) !== id));
    const { balanceAt, balanceAdjust: _b, ...rest } = bare;
    const prev = marks[marks.length - 1];
    const adjust = balanceAt!.wasAdjust ?? (prev ? 0 : undefined);
    return withMarks({ ...rest, ...(adjust === undefined ? {} : { balanceAdjust: adjust }), ...(prev ? { balanceAt: prev } : {}) }, marks.slice(0, -1));
  });
}

/** Thôi theo dõi số dư: lịch sử vẫn giữ, xác nhận lại lúc nào cũng được. */
export const stopTracking = (data: AppData, accountId: string) =>
  setAccount(data, accountId, ({ balanceAt, balanceAdjust: _b, ...a }) => ({ ...a, ...(balanceAt ? { marks: [...(a.marks ?? []), balanceAt] } : {}) }));

const mapMarks = (a: Account, f: (m: BalanceMark) => BalanceMark): Account => ({
  ...a,
  ...(a.balanceAt ? { balanceAt: f(a.balanceAt) } : {}),
  ...(a.marks ? { marks: a.marks.map(f) } : {}),
});

export const patchMark = (data: AppData, accountId: string, id: string, patch: Partial<Pick<BalanceMark, 'later' | 'closed' | 'causes'>>) =>
  setAccount(data, accountId, (a) => mapMarks(a, (m) => (markId(m) === id ? { ...m, ...patch } : m)));

/* ---------- Khoản cùng ngày chưa rõ ---------- */

export interface Ask extends Move {
  accountId: string;
  mark: BalanceMark;
}

/** Khoản cùng ngày xác nhận số dư, ghi sau đó: đã nằm trong số dư chưa? Mỗi lần nhận tiền là một câu. */
export function openAsks(data: AppData, today: ISODate, accountId?: string): Ask[] {
  const out: Ask[] = [];
  for (const a of data.accounts) {
    if (!a.balanceAt || (accountId && a.id !== accountId)) continue;
    const byKey = new Map<string, Ask>();
    for (const m of pendingMoves(data, a.id, today, a.balanceAt)) {
      if (!m.ask) continue;
      const x = byKey.get(m.key);
      if (x) x.amount += m.amount;
      else byKey.set(m.key, { ...m, accountId: a.id, mark: a.balanceAt });
    }
    out.push(...byKey.values());
  }
  return out;
}

export function answerScope(data: AppData, accountId: string, key: string, scope: 'in' | 'after'): AppData {
  return setAccount(data, accountId, (a) => {
    const cur = a.balanceAt;
    if (!cur) return a;
    const drop = (xs?: string[]) => (xs ?? []).filter((k) => k !== key);
    const next: BalanceMark = scope === 'in' ? { ...cur, seen: [...drop(cur.seen), key], after: drop(cur.after) } : { ...cur, seen: drop(cur.seen), after: [...drop(cur.after), key] };
    // Xảy ra sau mốc này thì cũng sau các mốc trước đó trong ngày.
    const marks = scope === 'after' ? a.marks?.map((m) => (m.date === cur.date && !m.endOfDay ? { ...m, seen: drop(m.seen), after: [...drop(m.after), key] } : m)) : a.marks;
    return { ...a, balanceAt: next, ...(marks ? { marks } : {}) };
  });
}

/* ---------- Phần chênh ---------- */

/** Khoản app đã tính từ mốc trước tới mốc này (đã phản ánh trong mốc này). */
function between(data: AppData, accountId: string, prev: BalanceMark, mark: BalanceMark): Move[] {
  const later = new Set(pendingMoves(data, accountId, mark.date, mark).map((m) => m.key));
  return accountMoves(data, accountId, mark.date, prev).filter((m) => !later.has(m.key));
}

export interface Gap {
  id: string;
  mark: BalanceMark;
  prev: BalanceMark;
  /** Số app tính tại lúc xác nhận, theo dữ liệu hiện có. */
  expected: number;
  /** Số xác nhận − số app tính. */
  gap: number;
  /** Phần chưa rõ nguyên nhân. */
  left: number;
  state: 'none' | 'open' | 'later' | 'done';
}

/** Phần chênh của một mốc (mặc định: mốc đang dùng). Không có mốc trước thì không có gì để so. */
export function gapOf(data: AppData, accountId: string, id?: string): Gap | undefined {
  const list = marksOf(data, accountId);
  const i = id ? list.findIndex((m) => m.id === id) : list.length - 1;
  if (i < 1 || (!id && !find(data, accountId)?.balanceAt)) return undefined;
  const [prev, mark] = [list[i - 1], list[i]];
  const expected = prev.amount + sum(between(data, accountId, prev, mark).map((m) => m.amount));
  const gap = mark.amount - expected;
  const left = gap + sum((mark.causes ?? []).map((c) => c.amount));
  return { id: mark.id, mark, prev, expected, gap, left, state: gap === 0 ? 'none' : left === 0 || mark.closed ? 'done' : mark.later ? 'later' : 'open' };
}

export interface Cause {
  key: string;
  /**
   * `twice`: khoản Thu trùng một lần trả lại; `guess`: tiền trả lại mà ví nhận là app đoán; `goal`: góp mục tiêu ra ngoài ví
   * nhưng không có giao dịch trừ; `ask`: cùng ngày mốc trước, chưa rõ; còn lại: khoản app đã tính trong khoảng này.
   */
  kind: 'twice' | 'guess' | 'receipt' | 'goal' | 'ask' | 'transfer' | 'income' | 'spend';
  date: ISODate;
  label: string;
  /** App tính dư (+) / thiếu (−) bao nhiêu nếu đây là nguyên nhân. */
  amount: number;
  /** Đúng bằng phần chênh còn lại. */
  exact: boolean;
  picked: boolean;
  txId?: string;
  receipt?: Move['receipt'];
}

/** Khoản có thể gây chênh, khả nghi nhất trước. Chỉ gợi ý, không kết luận. */
export function gapCauses(data: AppData, accountId: string, id?: string): Cause[] {
  const g = gapOf(data, accountId, id);
  if (!g || !g.gap) return [];
  const twice = new Set(repaidTwice(data).map((r) => r.tx.id));
  const picked = new Set((g.mark.causes ?? []).map((c) => c.key));
  const byKey = new Map<string, Cause>();
  const add = (c: Omit<Cause, 'exact' | 'picked'>) => {
    const x = byKey.get(c.key);
    if (x) x.amount += c.amount;
    else byKey.set(c.key, { ...c, exact: false, picked: picked.has(c.key) });
  };
  const guessed = (m: Move) => {
    const t = data.transactions.find((x) => x.id === m.txId);
    const e = t && splitsOf(t).find((x) => x.person === m.receipt!.person)?.log?.find((x) => x.ts === m.receipt!.ts);
    return !!t && t.accountId !== accountId && !e?.to;
  };
  for (const m of between(data, accountId, g.prev, g.mark)) {
    const t = m.txId ? data.transactions.find((x) => x.id === m.txId) : undefined;
    const kind: Cause['kind'] = m.receipt ? (guessed(m) ? 'guess' : 'receipt') : m.ask ? 'ask' : m.transfer ? 'transfer' : t && twice.has(t.id) ? 'twice' : m.amount > 0 ? 'income' : 'spend';
    add({ key: m.key, kind, date: m.date, label: m.receipt ? m.label.split(' · ')[0] : m.label, amount: m.amount, txId: m.txId, receipt: m.receipt });
  }
  // Tiền vào cùng ngày mốc trước, chưa trả lời nên chưa cộng.
  const later = new Set(pendingMoves(data, accountId, g.mark.date, g.mark).map((m) => m.key));
  for (const m of pendingMoves(data, accountId, g.mark.date, g.prev))
    if (m.ask && m.amount > 0 && !m.transfer && !later.has(m.key)) add({ key: m.key, kind: 'ask', date: m.date, label: m.label, amount: -m.amount, txId: m.txId, receipt: m.receipt });
  for (const goal of data.goals ?? [])
    goal.deposits.forEach((d, i) => {
      if (d.at === 'out' && !d.txId && !d.opening && d.amount > 0 && d.date > g.prev.date && d.date <= g.mark.date) add({ key: `goal:${goal.id}:${i}`, kind: 'goal', date: d.date, label: goal.name, amount: d.amount });
    });
  const rank = (c: Cause) => (c.exact ? 0 : c.kind === 'twice' ? 1 : c.kind === 'guess' ? 2 : c.kind === 'ask' || c.kind === 'goal' ? 3 : 4);
  return [...byKey.values()]
    .map((c) => ({ ...c, exact: c.amount === -(c.picked ? g.gap : g.left) }))
    .sort((a, b) => Number(b.picked) - Number(a.picked) || rank(a) - rank(b) || Math.abs(b.amount) - Math.abs(a.amount));
}

/* ---------- Độ chắc của từng số ---------- */

export type FigureState = 'confirmed' | 'estimate' | 'open' | 'stale' | 'missing';

export function accountState(data: AppData, accountId: string, today: ISODate): { state: FigureState; date?: ISODate; ts?: number } {
  const a = find(data, accountId);
  if (!a || a.balanceAdjust === undefined) return { state: 'missing' };
  const m = a.balanceAt;
  if (!m) return { state: 'estimate' };
  const at = { date: m.date, ts: m.ts };
  if (openAsks(data, today, accountId).length || gapOf(data, accountId)?.state === 'open') return { state: 'open', ...at };
  if (daysBetween(m.date, today) >= STALE_DAYS) return { state: 'stale', ...at };
  return { state: accountMoves(data, accountId, today, m).length ? 'estimate' : 'confirmed', ...at };
}

/**
 * Cần nhập lại số dư: mốc đã quá `STALE_DAYS` ngày. Vừa nhập mà còn chênh thì không nhắc nữa
 * (phần chênh vẫn xem được ở chi tiết ví); khoản cùng ngày chưa rõ được đếm riêng (`openAsks`).
 */
export function needsBalance(data: AppData, accountId: string, today: ISODate): boolean {
  const s = accountState(data, accountId, today);
  return s.state === 'stale' || (s.state === 'open' && !!s.date && daysBetween(s.date, today) >= STALE_DAYS);
}

/* ---------- Tiền trả lại ---------- */

const entryOf = (x: { person: string }, e: PaidEntry, r: { person: string; ts: number }) => x.person === r.person && e.ts === r.ts;

const mapEntries = (t: Transaction, r: { person: string; ts: number }, f: (e: PaidEntry, i: number) => PaidEntry): Transaction =>
  t.splits?.some((x) => x.log?.some((e) => entryOf(x, e, r))) ? { ...t, splits: t.splits.map((x) => (x.log ? { ...x, log: x.log.map((e, i) => (entryOf(x, e, r) ? f(e, i) : e)) } : x)) } : t;

export function receiptTotal(data: AppData, r: { person: string; ts: number }): number {
  return sum(live(data).flatMap((t) => (t.splits ?? []).flatMap((x) => (x.log ?? []).filter((e) => entryOf(x, e, r)).map((e) => e.amount + (e.extra ?? 0)))));
}

/** Đổi ví nhận của một lần trả lại. */
export const receiveInto = (data: AppData, r: { person: string; ts: number }, to: string): AppData => ({ ...data, transactions: data.transactions.map((t) => mapEntries(t, r, (e) => ({ ...e, to }))) });

/** Khoản Thu có thể chính là lần trả lại này (cùng số tiền, lệch tối đa 3 ngày). */
export function incomesFor(data: AppData, r: { person: string; ts: number; date: ISODate }): Transaction[] {
  const total = receiptTotal(data, r);
  return live(data).filter((t) => isIncome(t) && t.amount === total && Math.abs(daysBetween(t.date, r.date)) <= 3);
}

/** Khoản Thu `incomeId` chính là lần trả lại này: ví cộng một lần, vào đúng ví và ngày của khoản Thu. Khác số tiền thì không nối. */
export function linkReceipt(data: AppData, r: { person: string; ts: number; incomeId: string }): AppData {
  const inc = data.transactions.find((t) => t.id === r.incomeId);
  if (!inc || inc.cancelled || !isIncome(inc) || inc.amount !== receiptTotal(data, r)) return data;
  const was: NonNullable<Transaction['linked']>['was'] = [];
  const transactions = data.transactions.map((t) =>
    mapEntries(t, r, (e) => {
      was.push({ txId: t.id, date: e.date, ...(e.to ? { to: e.to } : {}) });
      return { ...e, date: inc.date, to: inc.accountId };
    }),
  );
  const key = receiptKey(r.person, r.ts);
  const copy = (xs?: string[]) => (xs?.includes(inc.id) && !xs.includes(key) ? [...xs, key] : xs);
  return {
    ...data,
    transactions: transactions.map((t) => (t.id === inc.id ? { ...t, cancelled: true, linked: { person: r.person, ts: r.ts, was } } : t)),
    accounts: data.accounts.map((a) => mapMarks(a, (m) => ({ ...m, seen: copy(m.seen)!, ...(m.after ? { after: copy(m.after) } : {}) }))),
  };
}

export function unlinkReceipt(data: AppData, incomeId: string): AppData {
  const inc = data.transactions.find((t) => t.id === incomeId);
  const r = inc?.linked;
  if (!r) return data;
  const key = receiptKey(r.person, r.ts);
  const drop = (xs?: string[]) => (xs?.includes(incomeId) ? xs.filter((k) => k !== key) : xs);
  return {
    ...data,
    transactions: data.transactions.map((t) => {
      if (t.id === incomeId) {
        const { cancelled: _c, linked: _l, ...rest } = t;
        return rest;
      }
      return mapEntries(t, r, (e) => {
        const w = r.was.find((x) => x.txId === t.id);
        const { to: _t, ...rest } = e;
        return w ? { ...rest, date: w.date, ...(w.to ? { to: w.to } : {}) } : e;
      });
    }),
    accounts: data.accounts.map((a) => mapMarks(a, (m) => ({ ...m, seen: drop(m.seen)!, ...(m.after ? { after: drop(m.after) } : {}) }))),
  };
}

/** Lần trả lại bị xoá / đổi số tiền thì khoản Thu đã nối trở lại sổ, để tiền không biến mất. */
export function healLinks(data: AppData): AppData {
  return data.transactions.filter((t) => t.linked && receiptTotal(data, t.linked) !== t.amount).reduce((d, t) => unlinkReceipt(d, t.id), data);
}

/* ---------- Cập nhật nhanh ---------- */

export interface QuickUpdate {
  date: ISODate;
  ts: number;
  balances: { accountId: string; balance: number }[];
  /** Còn phải trả của kỳ sao kê đã chốt. */
  cards: { accountId: string; period: PeriodKey; left: number }[];
  checks: FigureCheck[];
}

/* ---------- Mốc "còn phải trả" của thẻ (P0-11) ---------- */

const withLeft = (a: Account, p: PeriodKey, list: LeftMark[]): Account => {
  const { [p]: _p, ...others } = a.leftAt ?? {};
  const { leftAt: _l, ...rest } = a;
  const leftAt = list.length ? { ...others, [p]: list } : others;
  return Object.keys(leftAt).length ? { ...rest, leftAt } : rest;
};

/** Khoản có thể làm giảm số còn phải trả của thẻ: lần trả thẻ, hoàn tiền về thẻ. */
const lowers = (t: Transaction, cardId: string) => (t.kind === 'transfer' && t.toAccountId === cardId) || (!t.kind && t.accountId === cardId && t.amount < 0);
const convOf = (data: AppData, cardId: string, p: PeriodKey) => {
  const moved = data.transactions.filter((t) => t.installmentId && t.accountId === cardId && stmtPeriodOf(data, t) === p);
  return `${moved.length}:${sum(moved.map((t) => t.amount))}:${sum(data.installments.filter((i) => i.accountId === cardId).map((i) => installmentAmount(i, p)))}`;
};

/**
 * Người dùng xác nhận kỳ này CÒN phải trả `left`. Chỉ thêm mốc: không đổi số sao kê, không tạo giao dịch, không ghi trả ngoài app.
 * Phần chênh với số app tính để là "chưa rõ" cho tới khi người dùng giải thích.
 */
export function setCardLeft(data: AppData, cardId: string, period: PeriodKey, left: number, date: ISODate, ts: number): AppData {
  const card = find(data, cardId);
  if (card?.kind !== 'credit' || markedSettled(data, cardId, period)) return data;
  const mark: LeftMark = {
    id: uid(),
    date,
    ts,
    left: Math.max(0, left),
    seen: Object.fromEntries(live(data).filter((t) => lowers(t, cardId) && t.date <= date).map((t) => [t.id, t.amount])),
    was: {
      ...(card.confirmed?.[period] === undefined ? {} : { confirmed: card.confirmed[period] }),
      app: statement(data, period, cardId).total,
      outside: card.paidOutside?.[period] ?? 0,
      conv: convOf(data, cardId, period),
    },
  };
  return setAccount(data, cardId, (a) => withLeft(a, period, [...(a.leftAt?.[period] ?? []), mark]));
}

/** Bỏ một lần xác nhận: về mốc trước đó, không có thì về số app tính. Khoản ghi sau đó vẫn giữ. */
export const dropCardLeft = (data: AppData, cardId: string, period: PeriodKey, id: string) =>
  setAccount(data, cardId, (a) => withLeft(a, period, (a.leftAt?.[period] ?? []).filter((m) => m.id !== id)));

/** Trả lời khoản cùng ngày: đã nằm trong số vừa xác nhận, hay xảy ra sau. */
export function answerCardLeft(data: AppData, cardId: string, period: PeriodKey, txId: string, scope: 'in' | 'after'): AppData {
  const t = data.transactions.find((x) => x.id === txId);
  if (!t) return data;
  return setAccount(data, cardId, (a) => {
    const list = a.leftAt?.[period] ?? [];
    const m = list[list.length - 1];
    if (!m) return a;
    const { [txId]: _s, ...seen } = m.seen;
    const after = (m.after ?? []).filter((x) => x !== txId);
    return withLeft(a, period, [...list.slice(0, -1), scope === 'in' ? { ...m, seen: { ...seen, [txId]: t.amount }, after } : { ...m, seen, after: [...after, txId] }]);
  });
}

export interface LeftView {
  mark: LeftMark;
  /** Số sao kê (đã xác nhận, không thì app tính). */
  owed: number;
  /** Đã ghi là trả trong app (gồm hoàn tiền trừ vào kỳ). */
  paid: number;
  /** Người dùng ghi đã trả ngoài app. */
  outside: number;
  left: number;
  /** Sao kê − đã trả − còn phải trả: chưa rõ vì sao. Âm = ngân hàng đòi nhiều hơn số app biết. */
  unknown: number;
  /** Khoản cùng ngày chưa rõ trước hay sau mốc. */
  asks: Transaction[];
  /**
   * Căn cứ của mốc đã đổi: `statement` số sao kê mới mâu thuẫn; `payment` lần trả / hoàn đã tính trong mốc bị sửa, xoá;
   * `less` giao dịch của kỳ bớt đi; `installment` đổi trả góp; `outside` khoản trả ngoài app bị bỏ.
   */
  why: ('statement' | 'payment' | 'less' | 'installment' | 'outside')[];
}

/** Mốc còn phải trả của một kỳ và tình trạng hiệu lực. */
export function leftView(data: AppData, cardId: string, period: PeriodKey): LeftView | undefined {
  const mark = leftMark(data, cardId, period);
  const card = find(data, cardId);
  if (!mark || !card || markedSettled(data, cardId, period)) return undefined;
  const { was } = mark;
  const owed = periodOwed(data, cardId, period);
  const left = periodLeft(data, cardId, period);
  const outside = card.paidOutside?.[period] ?? 0;
  const paid = statementPaid(data, period, cardId) - outside;
  const confirmed = card.confirmed?.[period];
  const cards = live(data).filter((t) => lowers(t, cardId));
  const why: LeftView['why'] = [];
  // Số sao kê mới: còn nợ nhiều hơn sao kê, hoặc sao kê − đã trả lại ít hơn số còn.
  if (confirmed !== was.confirmed && (owed < mark.left || (confirmed !== undefined && owed - paid - outside < left))) why.push('statement');
  if (
    Object.entries(mark.seen).some(([id, amount]) => {
      const t = cards.find((x) => seenId(mark, x) === id);
      return !t || t.amount !== amount || t.date > mark.date;
    })
  )
    why.push('payment');
  if (convOf(data, cardId, period) !== was.conv) why.push('installment');
  else if (confirmed === undefined && statement(data, period, cardId).total < was.app) why.push('less');
  if (outside < was.outside) why.push('outside');
  return { mark, owed, paid, outside, left, unknown: owed - paid - outside - left, asks: cards.filter((t) => leftScope(mark, t) === 'ask'), why };
}

/** Mốc cần người dùng xem lại (mọi thẻ). */
export const leftChecks = (data: AppData) =>
  data.accounts
    .filter((a) => a.leftAt)
    .flatMap((a) => Object.keys(a.leftAt!).map((period) => ({ cardId: a.id, period, view: leftView(data, a.id, period) })))
    .filter((x): x is { cardId: string; period: PeriodKey; view: LeftView } => !!x.view && (x.view.why.length > 0 || x.view.asks.length > 0))
    .sort((a, b) => a.period.localeCompare(b.period));

/* ---------- Khoản "trả ngoài app" do bản cũ tự ghi ---------- */

export interface OutsideGuess {
  cardId: string;
  period: PeriodKey;
  amount: number;
  reviewId: string;
  date: ISODate;
}

const dropReviewCard = (data: AppData, reviewId: string, cardId: string, period: PeriodKey): AppData => ({
  ...data,
  reviews: data.reviews?.map((r) => (r.id === reviewId ? { ...r, cards: r.cards.filter((c) => c.accountId !== cardId || c.period !== period) } : r)),
});

/** Có dấu vết trong lịch sử Cập nhật nhanh là app tự ghi. Không có dấu vết thì không kết luận. */
export const outsideGuesses = (data: AppData): OutsideGuess[] =>
  (data.reviews ?? []).flatMap((r) =>
    r.cards.flatMap((c) => {
      const amount = Math.min((c.now?.outside ?? 0) - (c.was?.outside ?? 0), find(data, c.accountId)?.paidOutside?.[c.period] ?? 0);
      return amount > 0 ? [{ cardId: c.accountId, period: c.period, amount, reviewId: r.id, date: r.date }] : [];
    }),
  );

/** Người dùng trả lời: `paid` = có trả thật (giữ, ghi rõ nguồn); không thì bỏ đúng phần app tự ghi. */
export function answerOutside(data: AppData, g: OutsideGuess, paid: boolean, ts: number): AppData {
  const d = dropReviewCard(data, g.reviewId, g.cardId, g.period);
  return setAccount(d, g.cardId, (a) => (paid ? { ...a, outsideLog: [...(a.outsideLog ?? []), { period: g.period, amount: g.amount, date: g.date, ts }] } : lessOutside(a, g.period, g.amount)));
}

const lessOutside = (a: Account, p: PeriodKey, amount: number): Account => {
  const { [p]: cur = 0, ...rest } = a.paidOutside ?? {};
  const { paidOutside: _o, ...acc } = a;
  const paidOutside = cur > amount ? { ...rest, [p]: cur - amount } : rest;
  return Object.keys(paidOutside).length ? { ...acc, paidOutside } : acc;
};

/* ---------- Lượt cập nhật ---------- */

export function quickUpdate(data: AppData, q: QuickUpdate): AppData {
  if (!q.balances.length && !q.cards.length && !q.checks.length) return data;
  let d = data;
  const review: Review = { id: uid(), date: q.date, ts: q.ts, marks: [], cards: [], checks: q.checks };
  for (const b of q.balances) {
    const before = new Set(marksOf(d, b.accountId).map((m) => m.id));
    d = confirmBalance(d, { ...b, date: q.date, ts: q.ts, source: 'quick' });
    const made = marksOf(d, b.accountId).find((m) => !before.has(m.id));
    if (made) review.marks.push({ accountId: b.accountId, markId: made.id });
  }
  for (const c of q.cards) {
    const n = find(d, c.accountId)?.leftAt?.[c.period]?.length ?? 0;
    d = setCardLeft(d, c.accountId, c.period, c.left, q.date, q.ts);
    const made = find(d, c.accountId)?.leftAt?.[c.period]?.[n];
    if (made) review.cards.push({ accountId: c.accountId, period: c.period, markId: made.id });
  }
  return { ...d, reviews: [review, ...(data.reviews ?? [])].slice(0, 30) };
}

/** Hoàn tác cả lượt: chỉ bỏ các mốc của lượt đó. Số sao kê, khoản trả ghi sau đó giữ nguyên. */
export function undoReview(data: AppData, id: string): AppData {
  const r = data.reviews?.find((x) => x.id === id);
  if (!r) return data;
  let d = r.marks.reduce((x, m) => undoMark(x, m.accountId, m.markId), data);
  for (const c of [...r.cards].reverse()) {
    if (c.markId) {
      d = dropCardLeft(d, c.accountId, c.period, c.markId);
      continue;
    }
    // Lượt của bản cũ: bỏ đúng phần app đã tự ghi, số người dùng sửa sau đó giữ nguyên.
    d = setAccount(d, c.accountId, (a) => {
      const extra = (c.now?.outside ?? 0) - (c.was?.outside ?? 0);
      const x = extra > 0 ? lessOutside(a, c.period, extra) : extra < 0 && a.paidOutside?.[c.period] === c.now?.outside ? { ...a, paidOutside: { ...a.paidOutside, [c.period]: c.was!.outside! } } : a;
      if (c.now?.confirmed === c.was?.confirmed || x.confirmed?.[c.period] !== c.now?.confirmed) return x;
      const { [c.period]: _c, ...rest } = x.confirmed ?? {};
      const confirmed = c.was?.confirmed === undefined ? rest : { ...rest, [c.period]: c.was.confirmed };
      const { confirmed: _x, ...acc } = x;
      return Object.keys(confirmed).length ? { ...acc, confirmed } : acc;
    });
  }
  return { ...d, reviews: d.reviews!.filter((x) => x.id !== id) };
}
