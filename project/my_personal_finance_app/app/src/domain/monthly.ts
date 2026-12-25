/**
 * Hỏi đúng lúc thay vì bắt người dùng tự nhập (25/12):
 * - đã ghi trả thẻ mà app vẫn tính còn nợ → hỏi ngân hàng báo hết nợ kỳ này chưa;
 * - khoản cố định tới hạn / gần hết tháng mà chưa ghi → hỏi đã đóng chưa.
 * App không tự kết luận: chỉ đổi số sau khi người dùng trả lời.
 */
import { budgetReport, isSavingCategory, live, monthOf, monthRange, periodInfo, cardSettings } from './calc';
import { fixedDueDay } from './cashflow';
import type { CardReserve } from './reserve';
import type { Account, AppData, Category, ISODate, PeriodKey, Settings } from './types';

/** Mấy ngày cuối tháng thì hỏi khoản cố định chưa đặt ngày trả. */
export const FIXED_ASK_DAYS = 7;

export interface FixedAsk {
  category: Category;
  amount: number;
}

/** Khoản cố định tháng này chưa ghi đồng nào, đã tới ngày trả (chưa đặt ngày: còn ≤ 7 ngày là hết tháng). */
export function fixedAsks(data: AppData, today: ISODate): FixedAsk[] {
  const month = monthOf(today);
  const lastDay = Number(monthRange(month).end.slice(8));
  const day = Number(today.slice(8));
  const skip = new Set(data.settings.fixedSkip?.[month] ?? []);
  return budgetReport(data, month).rows.flatMap((r) => {
    const category = data.categories.find((c) => c.id === r.categoryId);
    // Để dành vào mục tiêu có màn góp riêng; khoản định kỳ đang chạy thì app tự ghi.
    if (category?.kind !== 'fixed' || isSavingCategory(category) || skip.has(category.id) || r.limit <= 0 || r.spent > 0) return [];
    if ((data.recurring ?? []).some((x) => x.kind !== 'income' && x.categoryId === category.id && !x.paused)) return [];
    const due = fixedDueDay(data, category.id);
    const ask = due ? day >= Math.min(due, lastDay) : lastDay - day <= FIXED_ASK_DAYS;
    return ask ? [{ category, amount: r.remaining }] : [];
  });
}

/** "Tháng này không đóng" / đã đóng xong dù ít hơn ngân sách: thôi chừa phần còn lại của tháng. `on` = false: chừa lại. */
export function skipFixed(settings: Settings, month: PeriodKey, categoryId: string, on = true): Partial<Settings> {
  const rest = (settings.fixedSkip?.[month] ?? []).filter((x) => x !== categoryId);
  return { fixedSkip: { ...(settings.fixedSkip ?? {}), [month]: on ? [...rest, categoryId] : rest } };
}

export interface SettledAsk {
  card: Account;
  period: PeriodKey;
  due: ISODate;
  /** Số phải trả theo app, đã trả, còn lại theo app. */
  total: number;
  paid: number;
  left: number;
  /** Lần trả mới nhất của kỳ: trả lời "Còn nợ" thì chỉ hỏi lại khi có lần trả mới hơn. */
  payId: string;
}

const stillKey = (cardId: string, period: PeriodKey, payId: string) => `${cardId}:${period}:${payId}`;

/** Kỳ đã chốt, đã ghi trả thẻ mà app vẫn tính còn nợ, người dùng chưa cho biết ngân hàng báo còn bao nhiêu. */
export function settledAsks(data: AppData, reserves: CardReserve[]): SettledAsk[] {
  const still = new Set(data.settings.stillOwed ?? []);
  return reserves.flatMap(({ card, periods }) =>
    periods.flatMap((p) => {
      if (p.status === 'running' || p.left <= 0 || p.paid <= 0 || card.leftAt?.[p.period]?.length) return [];
      const end = periodInfo(p.period, cardSettings(data, card.id)).end;
      const pay = live(data)
        .filter((t) => t.kind === 'transfer' && t.toAccountId === card.id && (t.source?.startsWith('cardpay:') ? t.source === `cardpay:${p.period}` : t.date > end))
        .sort((a, b) => a.date.localeCompare(b.date))
        .at(-1);
      if (!pay || still.has(stillKey(card.id, p.period, pay.id))) return [];
      return [{ card, period: p.period, due: p.due, total: p.total, paid: p.paid, left: p.left, payId: pay.id }];
    }),
  );
}

/** Người dùng trả lời "Còn nợ": giữ nguyên số app tính, thôi hỏi tới lần trả sau. */
export const answerStillOwed = (settings: Settings, a: SettledAsk): Partial<Settings> => ({
  stillOwed: [...(settings.stillOwed ?? []).filter((x) => !x.startsWith(`${a.card.id}:${a.period}:`)), stillKey(a.card.id, a.period, a.payId)],
});
