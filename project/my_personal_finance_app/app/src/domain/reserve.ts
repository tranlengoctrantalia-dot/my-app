/**
 * TASK-0019 — 3 dòng ở Tổng quan:
 *   1. Còn tiêu được = min(tiền rảnh thật, ngân sách ăn tiêu còn lại); thẻ chưa chốt → "Chưa chốt".
 *   2. Tiền thẻ cần chừa: từng thẻ, từng kỳ còn phải trả; phần người khác trả lại đã "để riêng trả thẻ" thì trừ ra.
 *   3. Mục tiêu để dành tháng: các dòng cố định kiểu góp quỹ / tiết kiệm; chỉ đạt khi đã chuyển thật.
 * Không cộng tiền người khác còn nợ, không cộng lương chưa về: chỉ tiền đang có thật.
 */
import { fold } from '../ai/redact';
import { budgetReport, cardCredit, installmentProgress, cardSettings, firstCardPeriod, live, periodInfo, periodLeft, periodOf, periodOwed, shiftPeriod, statement, statementPaid, sum } from './calc';

const monthEnd = (d: ISODate) => {
  const y = Number(d.slice(0, 4));
  const m = Number(d.slice(5, 7));
  return `${d.slice(0, 7)}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
};
import { splitsOf } from './split';
import type { Account, AppData, ISODate, PeriodKey, Transaction } from './types';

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
  /** Đã qua hạn trả mà chưa trả đủ. */
  overdue: boolean;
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
  /** Các kỳ đã chốt còn nợ (quá hạn + sao kê chờ trả): số cần trả trước hạn gần nhất. */
  dueNow: number;
  /** Quá hạn: các kỳ đã qua hạn mà chưa trả đủ. */
  overdueLeft: number;
  /** Cần trả trong tháng (dương lịch): kỳ đã chốt, chưa quá hạn, hạn trong tháng này. */
  monthLeft: number;
  /** Tất cả kỳ đã chốt còn nợ (không gồm kỳ đang quẹt). */
  closedLeft: number;
  /** Trả dư: ngân hàng giữ làm số dư có, trừ vào sao kê sau. */
  credit: number;
  /** Trả góp các kỳ sau kỳ đang quẹt (chưa tới, không cộng vào còn phải trả). */
  instLater: number;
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
  // Mọi kỳ từ lúc thẻ có giao dịch: kỳ cũ còn nợ thì vẫn chừa, quá hạn bao lâu cũng vậy (TASK-0021).
  // Trả dư: số dư có giữ qua các kỳ (calc.carryCredit), ở đây chỉ đọc ra.
  const credit = cardCredit(data, card.id, open);
  for (let p = firstCardPeriod(data, card.id, open); p <= open; p = shiftPeriod(p, 1)) {
    const info = periodInfo(p, cs);
    const st = statement(data, p, card.id);
    const confirmed = card.confirmed?.[p];
    const total = periodOwed(data, card.id, p);
    const paid = statementPaid(data, p, card.id);
    const left = periodLeft(data, card.id, p);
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
      overdue: info.due < today,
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
    dueNow: sum(periods.filter((x) => x.status !== 'running').map((x) => x.left)),
    overdueLeft: sum(periods.filter((x) => x.overdue).map((x) => x.left)),
    monthLeft: sum(periods.filter((x) => x.status !== 'running' && !x.overdue && x.due <= monthEnd(today)).map((x) => x.left)),
    closedLeft: sum(periods.filter((x) => x.status !== 'running').map((x) => x.left)),
    credit,
    instLater: sum(
      data.installments
        .filter((i) => i.accountId === card.id)
        .map((i) => {
          const pr = installmentProgress(i, open);
          return pr ? pr.amountLeft : 0;
        }),
    ),
  };
}

/** "Đã trả ngoài app": người dùng xác nhận đã trả ở ngân hàng cho kỳ (cộng dồn). Số sao kê giữ nguyên, ví không đổi. */
export function markPaidOutside(card: Account, period: PeriodKey, amount: number, date?: ISODate, ts = 0): Account {
  const was = card.paidOutside?.[period] ?? 0;
  return { ...card, paidOutside: { ...(card.paidOutside ?? {}), [period]: was + amount }, ...(date ? { outsideLog: [...(card.outsideLog ?? []), { period, amount, date, ts }] } : {}) };
}

/** Hoàn tác "Đã trả ngoài app" của một kỳ. */
export function undoPaidOutside(card: Account, period: PeriodKey): Account {
  const rest = { ...(card.paidOutside ?? {}) };
  delete rest[period];
  const { outsideLog, ...acc } = card;
  const log = (outsideLog ?? []).filter((x) => x.period !== period);
  return { ...acc, paidOutside: rest, ...(log.length ? { outsideLog: log } : {}) };
}

/** Phần trả ngoài app không có lần xác nhận nào của người dùng (ghi từ bản cũ). */
export const outsideUnknown = (card: Account, period: PeriodKey) =>
  Math.max(0, (card.paidOutside?.[period] ?? 0) - sum((card.outsideLog ?? []).filter((x) => x.period === period).map((x) => x.amount)));

/* ---------- Kỳ cũ đã tất toán ở ngân hàng (Đợt 3d.2) ---------- */

/**
 * Lần trả có thể là tiền trả cho các kỳ ≤ `through`: trả vào thẻ trước khi kỳ kế tiếp chốt (lúc đó kỳ mới nhất đã chốt
 * vẫn là kỳ ≤ `through`). Người dùng xem và bỏ chọn được trước khi xác nhận.
 */
export function historyPayments(data: AppData, card: Account, through: PeriodKey): Transaction[] {
  const end = periodInfo(shiftPeriod(through, 1), cardSettings(data, card.id)).end;
  return live(data)
    .filter((t) => t.kind === 'transfer' && t.toAccountId === card.id && t.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Xác nhận ngân hàng báo đã tất toán mọi kỳ tới `through`. Chỉ đổi thẻ: giao dịch, ví, trả góp giữ nguyên. */
export const confirmHistory = (card: Account, through: PeriodKey, pays: string[], today: ISODate): Account => ({ ...card, history: { through, pays, at: today } });

/** Hoàn tác xác nhận tất toán: quay về đúng như trước. */
export function undoHistory(card: Account): Account {
  const { history: _h, ...rest } = card;
  return rest;
}

/**
 * Hạn mức khả dụng ước tính = hạn mức ngân hàng cấp − dư nợ còn phải trả (gồm kỳ đang quẹt) − gốc trả góp các kỳ sau.
 * Ước tính vì app chưa đối chiếu trực tiếp với ngân hàng. Thẻ chưa nhập hạn mức → undefined.
 */
export const creditAvailable = (r: CardReserve): number | undefined => (r.card.creditLimit ? r.card.creditLimit - r.left - r.instLater : undefined);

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
      const done = Math.max(0, row?.spent ?? r.unbudgeted.find((x) => x.categoryId === c.id)?.spent ?? 0);
      // Người dùng báo tháng này không đóng (nữa): chỉ tính phần đã đóng.
      const limit = row?.limit ?? 0;
      return { categoryId: c.id, target: data.settings.fixedSkip?.[month]?.includes(c.id) ? Math.min(limit, done) : limit, done };
    })
    .filter((l) => l.target > 0 || l.done > 0);
  const target = sum(lines.map((l) => l.target));
  const done = sum(lines.map((l) => Math.min(l.done, l.target)));
  return { lines, cats, target, done, missing: Math.max(0, target - done), reached: target > 0 && lines.every((l) => l.done >= l.target) };
}
