/**
 * TASK-0019 — 3 dòng ở Tổng quan:
 *   1. Còn tiêu được = min(tiền rảnh thật, ngân sách ăn tiêu còn lại); thẻ chưa chốt → "Chưa chốt".
 *   2. Tiền thẻ cần chừa: từng thẻ, từng kỳ còn phải trả; phần người khác trả lại đã "để riêng trả thẻ" thì trừ ra.
 *   3. Mục tiêu để dành tháng: các dòng cố định kiểu góp quỹ / tiết kiệm; chỉ đạt khi đã chuyển thật.
 * Không cộng tiền người khác còn nợ, không cộng lương chưa về: chỉ tiền đang có thật.
 */
import { fold } from '../ai/redact';
import { budgetReport, installmentProgress, cardSettings, firstCardPeriod, isSettled, live, periodInfo, periodOf, periodOwed, shiftPeriod, statement, statementPaid, sum } from './calc';
import { splitsOf } from './split';
import type { Account, AppData, ISODate, PeriodKey } from './types';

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
  // Trả dư dồn vào kỳ đang quẹt: phần vượt số đang nợ của kỳ đó là số dư có (không để mất).
  const credit = Math.max(0, statementPaid(data, open, card.id) - periodOwed(data, card.id, open));
  for (let p = firstCardPeriod(data, card.id, open); p <= open; p = shiftPeriod(p, 1)) {
    if (isSettled(data, card.id, p)) continue;
    const info = periodInfo(p, cs);
    const st = statement(data, p, card.id);
    const confirmed = card.confirmed?.[p];
    const total = periodOwed(data, card.id, p);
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
