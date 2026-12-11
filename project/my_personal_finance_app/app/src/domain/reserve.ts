/**
 * TASK-0019 — 3 dòng ở Tổng quan:
 *   1. Còn tiêu được = min(tiền rảnh thật, ngân sách ăn tiêu còn lại); thẻ chưa chốt → "Chưa chốt".
 *   2. Tiền thẻ cần chừa: từng thẻ, từng kỳ còn phải trả; phần người khác trả lại đã "để riêng trả thẻ" thì trừ ra.
 *   3. Mục tiêu để dành tháng: các dòng cố định kiểu góp quỹ / tiết kiệm; chỉ đạt khi đã chuyển thật.
 * Không cộng tiền người khác còn nợ, không cộng lương chưa về: chỉ tiền đang có thật.
 */
import { fold } from '../ai/redact';
import {
  accountBalance,
  budgetReport,
  cardSettings,
  isSettled,
  live,
  monthOf,
  periodInfo,
  periodOf,
  shiftPeriod,
  statement,
  statementPaid,
  sum,
} from './calc';
import { splitsOf } from './split';
import type { Account, AppData, ISODate, PeriodKey } from './types';

const addDays = (d: ISODate, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10);

/** Kỳ quá hạn lâu hơn chừng này mà app vẫn thấy chưa trả: coi như đã trả ngoài app, không chừa nữa. */
const STALE_DAYS = 15;

export type PeriodStatus =
  /** Đang quẹt, chưa tới ngày chốt: chừa số đã quẹt tới hôm nay. */
  | 'running'
  /** Đã qua ngày chốt nhưng chưa xác nhận số trên sao kê ngân hàng. */
  | 'unconfirmed'
  /** Đã xác nhận số sao kê. */
  | 'confirmed';

export interface CardPeriod {
  period: PeriodKey;
  end: ISODate;
  due: ISODate;
  status: PeriodStatus;
  /** Số app tính từ giao dịch. */
  appTotal: number;
  /** Số phải trả: số đã xác nhận (nếu có), không thì số app tính. */
  total: number;
  paid: number;
  left: number;
  /** Tiền người khác trả lại cho các khoản của kỳ này, đã "để riêng trả thẻ". */
  setAside: number;
}

export interface CardReserve {
  card: Account;
  periods: CardPeriod[];
  left: number;
  setAside: number;
  /** Phải lấy thêm từ tiền của mình = còn phải trả − đã để riêng. */
  need: number;
  unconfirmed: boolean;
  /** Hạn gần nhất còn phải trả. */
  due?: ISODate;
}

/** Tiền người khác trả lại cho khoản của thẻ `cardId` trong kỳ, đã bấm "Để riêng trả thẻ". */
function setAsideFor(data: AppData, cardId: string, txIds: Set<string>): number {
  return sum(
    live(data)
      .filter((t) => t.accountId === cardId && txIds.has(t.id))
      .flatMap((t) => splitsOf(t).flatMap((x) => (x.log ?? []).filter((e) => e.forCard === cardId).map((e) => e.amount + (e.extra ?? 0)))),
  );
}

export function cardReserve(data: AppData, card: Account, today: ISODate): CardReserve {
  const cs = cardSettings(data, card.id);
  const open = periodOf(today, cs.cutoffDay);
  const periods: CardPeriod[] = [];
  for (const p of [-3, -2, -1, 0].map((i) => shiftPeriod(open, i))) {
    if (isSettled(data, card.id, p)) continue;
    const info = periodInfo(p, cs);
    if (addDays(info.due, STALE_DAYS) < today) continue;
    const st = statement(data, p, card.id);
    const confirmed = card.confirmed?.[p];
    const total = confirmed ?? st.total;
    const paid = statementPaid(data, p, card.id);
    const left = Math.max(0, total - paid);
    if (left <= 0) continue;
    const running = info.end >= today;
    const setAside = Math.min(left, setAsideFor(data, card.id, new Set(st.transactions.map((t) => t.id))));
    periods.push({
      period: p,
      end: info.end,
      due: info.due,
      status: running ? 'running' : confirmed !== undefined ? 'confirmed' : 'unconfirmed',
      appTotal: st.total,
      total,
      paid,
      left,
      setAside,
    });
  }
  const left = sum(periods.map((x) => x.left));
  const setAside = sum(periods.map((x) => x.setAside));
  return {
    card,
    periods,
    left,
    setAside,
    need: Math.max(0, left - setAside),
    unconfirmed: periods.some((x) => x.status === 'unconfirmed'),
    due: periods.map((x) => x.due).sort()[0],
  };
}

export const cardReserves = (data: AppData, today: ISODate) => data.accounts.filter((a) => a.kind === 'credit').map((a) => cardReserve(data, a, today));

/* ---------- Mục tiêu để dành tháng ---------- */

/** Danh mục cố định kiểu để dành: tiết kiệm, để dành, góp quỹ. */
export const isSaveCategory = (c: { id: string; name: string; kind: string }) =>
  c.kind === 'fixed' && (c.id === 'saving' || c.id === 'fund' || /tiet kiem|de danh|gop quy|(^|\s)quy(\s|$)/.test(fold(c.name)));

export interface SaveLine {
  categoryId: string;
  target: number;
  /** Đã chuyển thật (giao dịch / bỏ vào mục tiêu trong tháng). */
  done: number;
}

export function saveGoal(data: AppData, month: PeriodKey) {
  const r = budgetReport(data, month);
  const cats = data.categories.filter(isSaveCategory);
  const lines: SaveLine[] = cats
    .map((c) => {
      const row = r.rows.find((x) => x.categoryId === c.id);
      return { categoryId: c.id, target: row?.limit ?? 0, done: Math.max(0, row?.spent ?? r.unbudgeted.find((x) => x.categoryId === c.id)?.spent ?? 0) };
    })
    .filter((l) => l.target > 0 || l.done > 0);
  const target = sum(lines.map((l) => l.target));
  const done = sum(lines.map((l) => Math.min(l.done, l.target)));
  return { lines, cats, target, done, missing: Math.max(0, target - done), reached: target > 0 && lines.every((l) => l.done >= l.target) };
}

/* ---------- Còn tiêu được ---------- */

export interface Spendable {
  /** Tiền đang có thật trong ví + tài khoản (không tính thẻ, không tính người khác còn nợ). */
  cash: number;
  /** Khoản cố định còn phải chi tháng này (gửi gia đình, gym…), không tính phần để dành. */
  fixed: number;
  /** Tiền thẻ cần chừa (tổng còn phải trả của các thẻ). */
  cards: number;
  /** Để dành tháng này còn thiếu. */
  saving: number;
  /** Đã bỏ vào Mục tiêu trong tháng mà không trừ ví: tiền đã cất riêng, không tiêu được. */
  setAway: number;
  /** Tiền rảnh = cash − fixed − cards − saving − setAway. */
  free: number;
  /** Ngân sách ăn tiêu còn lại (undefined = chưa đặt). */
  budgetLeft?: number;
  /** Còn tiêu được = số nhỏ hơn giữa tiền rảnh và ngân sách còn lại. */
  amount: number;
  /** Số nào đang giới hạn. */
  limitedBy: 'cash' | 'budget';
  /** Có thẻ đã qua ngày chốt mà chưa xác nhận số sao kê. */
  pending: Account[];
  /** Chưa nhập số dư ví / tài khoản nào: tiền đang có lấy từ Cài đặt. */
  fromSettings: boolean;
  reserves: CardReserve[];
  goal: ReturnType<typeof saveGoal>;
}

export function spendable(data: AppData, today: ISODate): Spendable {
  const month = monthOf(today);
  const tracked = data.accounts.filter((a) => a.kind !== 'credit' && a.balanceAdjust !== undefined);
  const cash = tracked.length ? sum(tracked.map((a) => accountBalance(data, a.id, today))) : data.settings.cashOnHand;
  const r = budgetReport(data, month);
  const kind = new Map(data.categories.map((c) => [c.id, c]));
  const saveIds = new Set(data.categories.filter(isSaveCategory).map((c) => c.id));
  const fixed = sum(r.rows.filter((x) => kind.get(x.categoryId)?.kind === 'fixed' && !saveIds.has(x.categoryId) && x.remaining > 0).map((x) => x.remaining));
  const reserves = cardReserves(data, today);
  const cards = sum(reserves.map((x) => x.left));
  const goal = saveGoal(data, month);
  // Bỏ vào Mục tiêu (không phải tiền có từ trước) mà không có giao dịch trừ ví tương ứng: vẫn nằm trong ví nhưng đã cất riêng.
  const deposited = sum((data.goals ?? []).flatMap((g) => g.deposits.filter((d) => !d.opening && monthOf(d.date) === month && d.date <= today).map((d) => d.amount)));
  const savedByTx = sum(
    live(data)
      .filter((t) => !t.kind && saveIds.has(t.categoryId) && monthOf(t.date) === month && t.accountId && kind.get(t.categoryId))
      .map((t) => t.myShare),
  );
  const setAway = Math.max(0, deposited - savedByTx);
  const free = cash - fixed - cards - goal.missing - setAway;
  const flex = [...r.rows, ...r.unbudgeted].filter((x) => kind.get(x.categoryId)?.kind === 'spend');
  const limit = sum(flex.map((x) => x.limit));
  const budgetLeft = limit > 0 ? limit - sum(flex.map((x) => x.spent)) : undefined;
  const limitedBy = budgetLeft !== undefined && budgetLeft < free ? 'budget' : 'cash';
  return {
    cash,
    fixed,
    cards,
    saving: goal.missing,
    setAway,
    free,
    budgetLeft,
    amount: limitedBy === 'budget' ? budgetLeft! : free,
    limitedBy,
    pending: reserves.filter((x) => x.unconfirmed).map((x) => x.card),
    fromSettings: !tracked.length,
    reserves,
    goal,
  };
}
