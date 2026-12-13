/**
 * Tiền người khác còn nợ: cần nhận trước ngày nào (để nhắc đòi).
 * KHÔNG dùng để tính tiền có — tiền có / dòng tiền nằm ở domain/cashflow.ts (TASK-0021).
 */
import { cardSettings, live, monthOf, monthRange, periodInfo, periodOf } from './calc';
import { splitsOf } from './split';
import type { AppData, ISODate } from './types';

export interface Incoming {
  person: string;
  amount: number;
  /** Ngày cần nhận: ngày hẹn (nếu có) hoặc hạn của thẻ đã quẹt khoản đó / cuối tháng. */
  date: ISODate;
  promised: boolean;
  /** Đã qua ngày hẹn mà chưa trả. */
  late: boolean;
}

export function owedIncoming(data: AppData, today: ISODate): Incoming[] {
  const monthEnd = monthRange(monthOf(today)).end;
  const promises = data.settings.promises ?? {};
  const credit = new Set(data.accounts.filter((a) => a.kind === 'credit').map((a) => a.id));
  const out: Incoming[] = [];
  for (const t of live(data)) {
    if (t.kind === 'borrow') continue;
    for (const s of splitsOf(t)) {
      const amount = s.amount - s.paid;
      if (amount <= 0) continue;
      const promise = promises[s.person];
      // Chưa hẹn: khoản quẹt thẻ thì cần nhận trước hạn thẻ đó, khoản trả bằng ví thì cuối tháng.
      let date = credit.has(t.accountId) ? periodInfo(periodOf(t.date, cardSettings(data, t.accountId).cutoffDay), cardSettings(data, t.accountId)).due : monthEnd;
      if (date < today) date = today;
      out.push({ person: s.person, amount, date: promise ?? date, promised: !!promise, late: !!promise && promise < today });
    }
  }
  return out;
}
