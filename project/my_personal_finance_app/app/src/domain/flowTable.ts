/**
 * Bảng dòng tiền dạng sổ: mỗi khoản một dòng, kèm số còn lại. Cùng bộ dự báo với Hôm nay (`forecast`), chỉ khác cách bày.
 * Chỉ khoản bắt buộc và tiền vào nằm trong bảng (nên câu Thiếu / Đủ khớp cột Còn lại); để dành, ăn tiêu trừ ở cuối.
 */
import { cardSettings, monthOf, monthRange, periodInfo, shiftPeriod, sum } from './calc';
import { forecast, type ForecastFlow } from './forecast';
import type { AppData, ISODate, PeriodKey } from './types';

export interface FlowLine {
  key: string;
  date: ISODate;
  flow: ForecastFlow;
  /** Có dấu: âm = tiền ra. */
  amount: number;
  left: number;
  /** Chưa chắc: khoản cố định chưa có ngày trả, kỳ thẻ đang quẹt. */
  estimate: boolean;
}

export interface FlowTable {
  start: number;
  rows: FlowLine[];
  /** Bảng tính tới ngày này: hạn thẻ của tháng cuối, không có thẻ thì cuối tháng. */
  end: ISODate;
  /** Tháng kế tiếp chưa hiện. */
  next: PeriodKey;
  /** Ngày đầu tiên thiếu: `key` / `flow` là dòng cuối ngày đó (số Còn lại = số thiếu), `count` = mấy khoản chi trong ngày. */
  short?: { date: ISODate; amount: number; key: string; flow: ForecastFlow; count: number };
  saving: number;
  flex: number;
  /** Còn lại sau khi trừ để dành và ăn tiêu dự tính. */
  after: number;
}

export function flowTable(data: AppData, today: ISODate, more = 0): FlowTable {
  const until = shiftPeriod(monthOf(today), 1 + more);
  const fc = forecast(data, today, until);
  const isCard = (f: ForecastFlow) => f.out && (f.kind === 'card' || f.kind === 'installment');
  const end = fc.flows.filter((f) => isCard(f) && monthOf(f.date) === until).map((f) => f.date).sort().at(-1) ?? monthRange(until).end;
  const inside = fc.flows.filter((f) => f.date <= end);
  // Hoàn về thẻ không phải tiền vào ví: trừ thẳng vào dòng trả thẻ của kỳ đó.
  const back = new Map<string, number>();
  const cardKey = (f: ForecastFlow) => `${f.cardId}|${f.period}`;
  for (const f of inside) if (!f.out && f.cardId) back.set(cardKey(f), (back.get(cardKey(f)) ?? 0) + f.amount);
  const list = inside.flatMap((f) => {
    if (f.kind === 'saving' || f.kind === 'flex' || (!f.out && f.cardId)) return [];
    if (!isCard(f)) return [f];
    const cut = Math.min(f.amount, back.get(cardKey(f)) ?? 0);
    back.set(cardKey(f), (back.get(cardKey(f)) ?? 0) - cut);
    return f.amount > cut ? [{ ...f, amount: f.amount - cut }] : [];
  });
  // Cùng ngày: tiền vào trước, để cột Còn lại chỉ âm khi cuối ngày đó thật sự thiếu.
  list.sort((a, b) => a.date.localeCompare(b.date) || Number(a.out) - Number(b.out));
  let left = fc.start;
  const rows = list.map((f, i): FlowLine => {
    const amount = f.out ? -f.amount : f.amount;
    left += amount;
    const running = f.kind === 'card' && !!f.period && !!f.cardId && periodInfo(f.period, cardSettings(data, f.cardId)).end >= today;
    return { key: `${f.date}|${f.kind}|${f.cardId ?? f.categoryId ?? ''}|${f.period ?? ''}|${i}`, date: f.date, flow: f, amount, left, estimate: !!f.assumed || running };
  });
  const first = rows.find((r) => r.left < 0 && r.flow.out);
  const day = rows.filter((r) => r.date === first?.date && r.flow.out);
  const last = day.at(-1);
  const short = last && { date: last.date, amount: -last.left, key: last.key, flow: last.flow, count: day.length };
  const saving = sum(inside.filter((f) => f.kind === 'saving').map((f) => f.amount));
  // Ăn tiêu tính vào cuối tháng; tháng cuối chỉ tính tới ngày `end`.
  const flex = sum(
    fc.flows
      .filter((f) => f.kind === 'flex')
      .map((f) => (f.date <= end ? f.amount : Math.round((f.amount * Number(end.slice(8))) / Number(f.date.slice(8)) / 1000) * 1000)),
  );
  return { start: fc.start, rows, end, next: shiftPeriod(until, 1), short, saving, flex, after: left - saving - flex };
}
