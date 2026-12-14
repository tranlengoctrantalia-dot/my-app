/**
 * Dự báo dòng tiền nhiều tháng (TASK-0021 Đợt 3b.1 / 3c) — dùng chung cho Hôm nay, Mua được không, Trả góp.
 *
 * Tháng này: lấy nguyên `cashflow` (tiền thật, cố định còn lại, các kỳ thẻ đã có, để dành, lương còn chờ)
 * + ngân sách ăn tiêu còn lại (coi như tiêu hết vào cuối tháng).
 * Các tháng sau (dự kiến): lương theo Ngân sách tháng đó (không có thì khoản thu định kỳ) đúng ngày lương,
 * chi cố định đúng ngày (theo khoản định kỳ, không biết thì ngày 1), để dành ngày 1, ăn tiêu cuối tháng,
 * trả góp từng kỳ thẻ đúng hạn. Số dư chuyển tiếp từ tháng này sang tháng sau.
 *
 * Không cộng: hoàn tiền đang chờ, tiền người khác nợ (hẹn trả chỉ ở kịch bản `withPromised`).
 * Thiếu tiền BẮT BUỘC chỉ xét thẻ, trả góp, cố định (không tính để dành, ăn tiêu): ngày thiếu đầu tiên và
 * ngày thiếu lớn nhất tách riêng.
 */
import { cardSettings, installmentAmount, monthOf, monthRange, periodInfo, periodOf, shiftPeriod, sum } from './calc';
import { cashflow, type Flow } from './cashflow';
import { isSaveCategory } from './reserve';
import { budgetOf } from './coach';
import type { AppData, ISODate, PeriodKey } from './types';

export type ForecastKind = Flow['kind'] | 'flex' | 'installment';

export interface ForecastFlow extends Omit<Flow, 'kind'> {
  kind: ForecastKind;
  month: PeriodKey;
  /** Dự kiến (lương, ngân sách, cố định tương lai) — khác với số đã có thật (sao kê, trả góp đã cam kết). */
  expected: boolean;
}

export interface ShortPoint {
  date: ISODate;
  amount: number;
  cause: ForecastFlow;
}

export interface ForecastMonth {
  month: PeriodKey;
  /** Số dư đầu tháng (tháng này = tiền đang có − đã cất). */
  start: number;
  income: number;
  fixed: number;
  cards: number;
  saving: number;
  flex: number;
  /** Số dư cuối tháng (đã trừ mọi khoản, kể cả ăn tiêu dự kiến). */
  end: number;
  /** Tháng hiện tại (gồm số thật) hay tháng dự kiến. */
  current: boolean;
}

export interface Forecast {
  today: ISODate;
  start: number;
  flows: ForecastFlow[];
  months: ForecastMonth[];
  /** Ngày đầu tiên thiếu tiền khoản bắt buộc và số thiếu cuối ngày đó. */
  firstShort?: ShortPoint;
  /** Ngày thiếu nhiều nhất và số thiếu ngày đó (có thể khác ngày đầu tiên). */
  worstShort?: ShortPoint;
}

const pad = (n: number) => String(n).padStart(2, '0');
const dayIn = (month: PeriodKey, day: number) => {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${month}-${pad(Math.min(day, last))}`;
};
const byDate = (a: { date: ISODate; out: boolean }, b: { date: ISODate; out: boolean }) => a.date.localeCompare(b.date) || Number(b.out) - Number(a.out);
/** Khoản bắt buộc: thẻ, trả góp, cố định; tiền vào: lương (+ tiền hẹn trả khi xem kịch bản). Để dành, ăn tiêu không xét thiếu. */
const mandatory = (f: ForecastFlow) => f.kind !== 'saving' && f.kind !== 'flex';

/**
 * Lương / thu dự kiến của một tháng tương lai: Ngân sách tháng đó (chưa đặt thì tháng gần nhất trước đó),
 * không có thì khoản thu định kỳ (không cộng cả hai).
 */
function incomeOf(data: AppData, month: PeriodKey) {
  const b = budgetOf(data, month)?.income ?? 0;
  if (b > 0) return b;
  return sum((data.recurring ?? []).filter((r) => r.kind === 'income').map((r) => r.amount));
}

export function forecast(data: AppData, today: ISODate, until: PeriodKey, opt: { withPromised?: boolean } = {}): Forecast {
  const sp = cashflow(data, today);
  const month = monthOf(today);
  const cat = new Map(data.categories.map((c) => [c.id, c]));
  const flows: ForecastFlow[] = sp.flows.map((f) => ({ ...f, month: monthOf(f.date), expected: f.kind === 'salary' || f.kind === 'fixed' || f.kind === 'saving' }));
  if (opt.withPromised) flows.push(...sp.promised.map((f) => ({ ...f, month: monthOf(f.date), expected: true })));
  if (sp.flexLeft > 0) flows.push({ date: sp.monthEnd, kind: 'flex', label: '', amount: sp.flexLeft, out: true, month, expected: true });

  // Ngày trả cố định: theo khoản định kỳ cùng danh mục.
  const dueDay = new Map<string, number>();
  for (const x of data.recurring ?? []) if (x.kind !== 'income' && !dueDay.has(x.categoryId)) dueDay.set(x.categoryId, x.day);

  const horizonEnd = monthRange(until < month ? month : until).end;
  for (let m = shiftPeriod(month, 1); m <= until; m = shiftPeriod(m, 1)) {
    const lines = budgetOf(data, m)?.lines ?? [];
    const salary = incomeOf(data, m);
    if (salary > 0) flows.push({ date: periodInfo(m, data.settings).salary, kind: 'salary', label: '', amount: salary, out: false, month: m, expected: true });
    for (const row of lines) {
      const c = cat.get(row.categoryId);
      if (!c || row.limit <= 0) continue;
      if (c.kind === 'fixed') {
        const save = isSaveCategory(c);
        flows.push({
          date: save ? `${m}-01` : dayIn(m, dueDay.get(c.id) ?? 1),
          kind: save ? 'saving' : 'fixed',
          label: c.name,
          amount: row.limit,
          out: true,
          month: m,
          expected: true,
          categoryId: c.id,
        });
      }
    }
    const flex = sum(lines.filter((x) => cat.get(x.categoryId)?.kind === 'spend').map((x) => x.limit));
    if (flex > 0) flows.push({ date: monthRange(m).end, kind: 'flex', label: '', amount: flex, out: true, month: m, expected: true });
  }

  // Trả góp các kỳ sau kỳ đang quẹt (kỳ đang quẹt đã nằm trong sao kê ở `cashflow`), đúng hạn từng kỳ.
  for (const card of data.accounts.filter((a) => a.kind === 'credit')) {
    const cs = cardSettings(data, card.id);
    const insts = data.installments.filter((i) => i.accountId === card.id);
    if (!insts.length) continue;
    for (let p = shiftPeriod(periodOf(today, cs.cutoffDay), 1); ; p = shiftPeriod(p, 1)) {
      const due = periodInfo(p, cs).due;
      if (due > horizonEnd) break;
      const amount = sum(insts.map((i) => installmentAmount(i, p)));
      if (amount > 0) flows.push({ date: due, kind: 'installment', label: card.name, amount, out: true, month: monthOf(due), expected: false, cardId: card.id, period: p, due });
    }
  }

  const inRange = flows.filter((f) => f.date <= horizonEnd).sort(byDate);
  const start = sp.cash - sp.setAway;

  // Số dư từng tháng (mọi khoản).
  const months: ForecastMonth[] = [];
  let bal = start;
  for (let m = month; m <= (until < month ? month : until); m = shiftPeriod(m, 1)) {
    const fs = inRange.filter((f) => f.month === m || (m === month && f.date < `${month}-01`));
    const pick = (k: ForecastKind[]) => sum(fs.filter((f) => f.out && k.includes(f.kind)).map((f) => f.amount));
    const income = sum(fs.filter((f) => !f.out).map((f) => f.amount));
    const row = { month: m, start: bal, income, fixed: pick(['fixed']), cards: pick(['card', 'installment']), saving: pick(['saving']), flex: pick(['flex']), end: 0, current: m === month };
    row.end = bal + income - row.fixed - row.cards - row.saving - row.flex;
    bal = row.end;
    months.push(row);
  }

  // Thiếu tiền khoản bắt buộc: ngày đầu tiên và ngày thiếu nhiều nhất, tách riêng.
  let run = start;
  let firstShort: ShortPoint | undefined;
  let worstShort: ShortPoint | undefined;
  const mand = inRange.filter(mandatory);
  let dayCause: ForecastFlow | undefined;
  mand.forEach((f, i) => {
    run += f.out ? -f.amount : f.amount;
    // Khoản đầu tiên trong ngày làm âm tiền = nguyên nhân; số thiếu chốt cuối ngày.
    if (run < 0 && f.out && !dayCause) dayCause = f;
    if (mand[i + 1]?.date === f.date) return;
    if (run < 0) {
      const cause = dayCause ?? f;
      if (!firstShort) firstShort = { date: f.date, amount: -run, cause };
      if (!worstShort || -run > worstShort.amount) worstShort = { date: f.date, amount: -run, cause };
    }
    dayCause = undefined;
  });
  return { today, start, flows: inRange, months, firstShort, worstShort };
}

/** Tháng của khoản đến hạn cuối cùng (để dự báo đủ dài), tối thiểu là tháng sau. */
export const atLeastNext = (today: ISODate, last?: ISODate): PeriodKey => {
  const next = shiftPeriod(monthOf(today), 1);
  const m = last ? monthOf(last) : next;
  return m > next ? m : next;
};
