/**
 * Tiền mục tiêu đang nằm trong số dư ví (TASK-0021 P0-09): phần này không được coi là tiền có thể chi.
 *
 * Mỗi lần góp có hai câu hỏi khác nhau: `opening` = có tính là để dành của tháng không; `at` / `txId` = tiền đang ở đâu.
 * - Chắc chắn: người dùng đã ghi nơi giữ, hoặc đã nối với giao dịch trừ ví.
 * - Ước tính: lần góp cũ chưa ghi nơi giữ. Vẫn giữ qua các tháng; giao dịch Để dành cùng tháng chỉ được TẠM coi là khoản đó.
 * - Chưa xác minh: tiền có từ trước chưa rõ nơi giữ (chưa trừ), hoặc giao dịch / ví đã ghi không còn (vẫn giữ, chờ xem lại).
 * `low` / `est` / `high`: số giữ nếu mọi khoản chưa chắc đều đã ra khỏi ví / số đang dùng / nếu đều còn trong ví.
 * Chỉ đọc dữ liệu: không ghi nơi giữ, không tạo giao dịch.
 */
import { accountBalance, goalLinks, live, monthOf, sum, txOut } from './calc';
import { isSaveCategory } from './reserve';
import type { AppData, Goal, GoalDeposit, ISODate, Transaction } from './types';

export type DepositState =
  /** Còn trong ví đã ghi. */
  | 'held'
  /** Người dùng ghi đã ra ngoài ví. */
  | 'out'
  /** Ra ngoài ví, có giao dịch trừ ví đủ số. */
  | 'linked'
  /** Chưa ghi nơi giữ. */
  | 'unsure'
  /** Chưa ghi nơi giữ, tạm coi giao dịch Để dành cùng tháng là khoản này. */
  | 'guess'
  /** Có từ trước, chưa ghi nơi giữ. */
  | 'opening'
  /** Giao dịch đã nối bị xoá / huỷ / đổi, hoặc không đủ số tiền. */
  | 'broken'
  /** Ví đã ghi không còn. */
  | 'gone';

export interface HeldMoney {
  low: number;
  est: number;
  high: number;
  byGoal: Record<string, { low: number; est: number; high: number }>;
  /** Phần đã ghi rõ đang ở từng ví. */
  byAccount: Record<string, number>;
  /** Phần trong `byAccount` thuộc mục tiêu đang khoá (P0-12). */
  lockedAt: Record<string, number>;
  /** Trạng thái từng lần góp, cùng thứ tự `deposits`. */
  states: Record<string, DepositState[]>;
  /** Tiền mục tiêu nhiều hơn số dư thật: chỉ báo, không tự bớt phần giữ. Không có `accountId` = so với tổng các ví. */
  over: { accountId?: string; held: number; balance: number; missing: number }[];
}

/** Nguồn đang được cộng vào "Tiền đang có". */
export function cashAccounts(data: AppData): Set<string> {
  const own = data.accounts.filter((a) => a.kind !== 'credit');
  const tracked = own.filter((a) => a.balanceAdjust !== undefined);
  return new Set((tracked.length ? tracked : own).map((a) => a.id));
}

export const NEEDS_CHECK: readonly DepositState[] = ['unsure', 'guess', 'opening', 'broken', 'gone'];

export function heldForGoals(data: AppData, today: ISODate): HeldMoney {
  const goals = data.goals ?? [];
  const out: HeldMoney = { low: 0, est: 0, high: 0, byGoal: {}, byAccount: {}, lockedAt: {}, states: {}, over: [] };
  if (!goals.some((g) => g.deposits.length)) return out;
  const cash = cashAccounts(data);
  const links = goalLinks(data);
  const save = new Set(data.categories.filter(isSaveCategory).map((c) => c.id));
  // Giao dịch Để dành trong tháng, trừ phần đã nối chắc chắn với một lần góp khác.
  const used = new Map<string, number>();
  for (const l of links.values()) if (l.tx) used.set(l.tx.id, (used.get(l.tx.id) ?? 0) + l.explained);
  const room = new Map<string, number>();
  for (const t of live(data))
    if (!t.kind && save.has(t.categoryId) && t.accountId) {
      const m = monthOf(t.date);
      room.set(m, (room.get(m) ?? 0) + t.myShare - (used.get(t.id) ?? 0));
    }

  for (const g of goals) {
    const at = new Map<string, number>();
    const gone = new Map<string, number>();
    const old = new Map<string, number>();
    let broken = 0;
    let opening = 0;
    const states: DepositState[] = g.deposits.map(() => 'unsure');
    const rows = g.deposits.map((d, i) => ({ d, i })).sort((a, b) => a.d.date.localeCompare(b.d.date) || a.i - b.i);
    const add = (m: Map<string, number>, k: string, v: number) => m.set(k, Math.max(0, (m.get(k) ?? 0) + v));
    for (const { d, i } of rows) {
      const past = d.date <= today;
      if (d.at === 'out') {
        const l = links.get(d);
        const missing = l ? d.amount - l.explained : 0;
        states[i] = !l ? 'out' : missing > 0 ? 'broken' : 'linked';
        if (past) broken += Math.max(0, missing);
      } else if (d.at) {
        const acc = data.accounts.find((a) => a.id === d.at);
        const ok = !!acc && acc.kind !== 'credit';
        states[i] = !ok ? 'gone' : cash.has(d.at) ? 'held' : 'out';
        if (past && states[i] !== 'out') add(ok ? at : gone, d.at, d.amount);
      } else if (d.opening) {
        states[i] = 'opening';
        if (past) opening += d.amount;
      } else if (past) old.set(monthOf(d.date), (old.get(monthOf(d.date)) ?? 0) + d.amount);
    }
    let est = 0;
    let gross = 0;
    for (const [m, net] of [...old].sort(([a], [b]) => a.localeCompare(b))) {
      const cover = Math.min(Math.max(0, net), Math.max(0, room.get(m) ?? 0));
      if (cover > 0) {
        room.set(m, room.get(m)! - cover);
        g.deposits.forEach((d, i) => {
          if (states[i] === 'unsure' && d.amount > 0 && monthOf(d.date) === m) states[i] = 'guess';
        });
      }
      est = Math.max(0, est + net - cover);
      gross = Math.max(0, gross + net);
    }
    // Không giữ nhiều hơn số mục tiêu đang ghi (vd. rút mà chưa ghi rút từ đâu).
    const saved = Math.max(0, sum(g.deposits.filter((d) => d.date <= today).map((d) => d.amount)));
    const known = sum([...at.values()]);
    const lost = broken + sum([...gone.values()]);
    const row = { low: Math.min(saved, known), est: Math.min(saved, known + est + lost), high: Math.min(saved, known + gross + lost + Math.max(0, opening)) };
    out.byGoal[g.id] = row;
    out.states[g.id] = states;
    out.low += row.low;
    out.est += row.est;
    out.high += row.high;
    let left = row.low;
    for (const [id, v] of at) {
      const take = Math.min(v, left);
      left -= take;
      if (take > 0) out.byAccount[id] = (out.byAccount[id] ?? 0) + take;
      if (take > 0 && !g.flexible) out.lockedAt[id] = (out.lockedAt[id] ?? 0) + take;
    }
  }

  const tracked = data.accounts.filter((a) => a.kind !== 'credit' && a.balanceAdjust !== undefined);
  for (const a of tracked) {
    const held = out.byAccount[a.id] ?? 0;
    const balance = accountBalance(data, a.id, today);
    if (held > 0 && held > balance) out.over.push({ accountId: a.id, held, balance, missing: held - balance });
  }
  const total = tracked.length ? sum(tracked.map((a) => accountBalance(data, a.id, today))) : data.settings.cashOnHand;
  if (!out.over.length && out.est > 0 && out.est > total) out.over.push({ held: out.est, balance: total, missing: out.est - total });
  return out;
}

/** Tiền đang giữ của các mục tiêu khoá (không bật "Có thể nhường"). */
export const lockedHeld = (data: AppData, h: HeldMoney, as: 'low' | 'est' | 'high' = 'est') => sum((data.goals ?? []).filter((g) => !g.flexible).map((g) => h.byGoal[g.id]?.[as] ?? 0));

/** Mục tiêu còn lần góp cần người dùng cho biết tiền đang ở đâu (và câu trả lời có thể đổi số tiền giữ). */
export const goalsToVerify = (data: AppData, h: HeldMoney): Goal[] => (data.goals ?? []).filter((g) => h.byGoal[g.id] && h.byGoal[g.id].low !== h.byGoal[g.id].high);

/** Mục tiêu đang có bao nhiêu ở từng nơi (`''` = chưa rõ), để rút đúng chỗ. */
export function goalPlaces(g: Goal): { at: string; amount: number }[] {
  const m = new Map<string, number>();
  for (const d of g.deposits) m.set(d.at ?? '', (m.get(d.at ?? '') ?? 0) + d.amount);
  return [...m].map(([at, amount]) => ({ at, amount })).filter((x) => x.amount > 0).sort((a, b) => b.amount - a.amount);
}

/** Giao dịch có thể đã trừ ví cho lần góp `d`: Để dành hoặc chuyển ra ngoài, lệch tối đa 31 ngày, còn phần chưa giải thích khoản nào. */
export function linkChoices(data: AppData, d: GoalDeposit): { tx: Transaction; left: number }[] {
  const save = new Set(data.categories.filter(isSaveCategory).map((c) => c.id));
  const used = new Map<string, number>();
  for (const [x, l] of goalLinks(data)) if (x !== d && l.tx) used.set(l.tx.id, (used.get(l.tx.id) ?? 0) + l.explained);
  return live(data)
    .filter((t) => t.id === d.txId || ((t.kind === 'transfer' || (!t.kind && save.has(t.categoryId))) && Math.abs(Date.parse(t.date) - Date.parse(d.date)) <= 31 * 86_400_000))
    .map((tx) => ({ tx, left: txOut(data, tx) - (used.get(tx.id) ?? 0) }))
    .filter((x) => x.left > 0)
    .sort((a, b) => b.tx.date.localeCompare(a.tx.date))
    .slice(0, 20);
}
