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
import { cardSettings, installmentAmount, monthOf, monthRange, periodInfo, periodOf, salaryState, shiftPeriod, sum } from './calc';
import { owedIncoming } from './advice';
import { cashflow, fixedDueDay, type Flow } from './cashflow';
import { isSaveCategory } from './reserve';
import { budgetOf } from './coach';
import type { AppData, Installment, ISODate, PeriodKey } from './types';

export type ForecastKind = Flow['kind'] | 'flex' | 'installment' | 'refund' | 'owed';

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

export interface ForecastOptions {
  /** Kịch bản: người đã hẹn trả lại tiền trả đúng hẹn. */
  withPromised?: boolean;
  /** Mô phỏng cân đối: các khoản tiền vào / ra giả định thêm (không ghi giao dịch). */
  extra?: ForecastFlow[];
  /** Mô phỏng cân đối: bỏ các khoản này khỏi dự báo (vd. tạm dời để dành tháng này). */
  drop?: (f: ForecastFlow) => boolean;
}

export function forecast(data: AppData, today: ISODate, until: PeriodKey, opt: ForecastOptions = {}): Forecast {
  const sp = cashflow(data, today);
  const month = monthOf(today);
  const cat = new Map(data.categories.map((c) => [c.id, c]));
  const flows: ForecastFlow[] = sp.flows.map((f) => ({ ...f, month: monthOf(f.date), expected: f.kind === 'salary' || f.kind === 'fixed' || f.kind === 'saving' }));
  if (opt.withPromised) flows.push(...sp.promised.map((f) => ({ ...f, month: monthOf(f.date), expected: true })));
  if (sp.flexLeft > 0) flows.push({ date: sp.monthEnd, kind: 'flex', label: '', amount: sp.flexLeft, out: true, month, expected: true });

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
        const day = save ? 1 : fixedDueDay(data, c.id);
        flows.push({
          date: dayIn(m, day ?? 1),
          assumed: !day || undefined,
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

  if (opt.extra) flows.push(...opt.extra);
  const inRange = flows.filter((f) => f.date <= horizonEnd && !opt.drop?.(f)).sort(byDate);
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

/** Thiếu tiền ngay hôm nay (ưu tiên trên trang chủ); thiếu ở ngày sau thì không tính là "hôm nay". */
export const shortToday = (fc: Forecast): ShortPoint | undefined => (fc.firstShort?.date === fc.today ? fc.firstShort : undefined);

/** Khoản cố định trong dự báo chưa có ngày trả (ngày đang dùng là giả định). */
export const assumedFixed = (fc: Forecast) => {
  const seen = new Map<string, string>();
  for (const f of fc.flows) if (f.kind === 'fixed' && f.assumed && f.categoryId) seen.set(f.categoryId, f.label);
  return [...seen].map(([categoryId, label]) => ({ categoryId, label }));
};

export type LeverKey = 'salary' | 'owed' | 'refund' | 'saving';
export interface Lever {
  key: LeverKey;
  /** Số tiền thử (≤ `max`). */
  amount: number;
  /** Ngày tiền về (thử). */
  date: ISODate;
  /** Tối đa: toàn bộ số đang chờ. */
  max?: number;
  /** Hoàn tiền: về ví (cộng tiền ngày đó) hay trừ vào thẻ `cardId` (giảm số phải trả kỳ chứa ngày đó, tính ở hạn kỳ). */
  to?: 'wallet' | 'card';
  cardId?: string;
  /** Tiền ứng hộ: từng người về theo ngày hẹn riêng (chưa hẹn: hạn thẻ của khoản đó / cuối tháng). Đổi ngày / số tiền thì bỏ. */
  parts?: { amount: number; date: ISODate }[];
}

/** Ngày hẹn / dự kiến muộn nhất còn chưa qua; không có thì hôm nay (người dùng đổi được). */
const latest = (dates: (ISODate | undefined)[], today: ISODate) => dates.filter((d): d is ISODate => !!d && d >= today).sort().pop() ?? today;

/**
 * Các phương án cân đối có thể mô phỏng (không ghi giao dịch): lương chưa xác nhận về, người khác trả nợ,
 * hoàn tiền về, tạm dời để dành tháng này. Kết luận chính KHÔNG cộng các khoản này.
 * Đợt 3d.4: không giả định mọi khoản về hôm nay — mặc định theo ngày hẹn / ngày dự kiến (chưa có thì hôm nay),
 * hoàn tiền của khoản quẹt thẻ mặc định trừ vào thẻ đó.
 */
export function balanceLevers(data: AppData, today: ISODate): Lever[] {
  const out: Lever[] = [];
  const sal = salaryState(data, today);
  if ((sal.status === 'unconfirmed' || sal.status === 'pendingUnknown') && sal.rest > 0)
    out.push({ key: 'salary', amount: sal.rest, max: sal.rest, date: sal.date > today ? sal.date : today });
  const owedList = owedIncoming(data, today);
  const owed = sum(owedList.map((x) => x.amount));
  if (owed > 0)
    out.push({
      key: 'owed',
      amount: owed,
      max: owed,
      date: latest(owedList.map((x) => x.date), today),
      parts: owedList.map((x) => ({ amount: x.amount, date: x.date < today ? today : x.date })),
    });
  const pend = data.transactions.filter((x) => !x.cancelled && x.refund?.status === 'pending');
  const refund = sum(pend.map((x) => x.refund?.amount ?? 0));
  if (refund > 0) {
    const cards = [...new Set(pend.map((x) => x.accountId))].filter((id) => data.accounts.find((a) => a.id === id)?.kind === 'credit');
    const allCard = cards.length > 0 && pend.every((x) => cards.includes(x.accountId));
    out.push({
      key: 'refund',
      amount: refund,
      max: refund,
      date: latest(pend.map((x) => x.refund?.expect), today),
      to: allCard ? 'card' : 'wallet',
      ...(cards[0] ? { cardId: cards[0] } : {}),
    });
  }
  const saving = cashflow(data, today).saving;
  if (saving > 0) out.push({ key: 'saving', amount: saving, max: saving, date: today });
  return out;
}

/** Ngày tiền của phương án thật sự tác động: hoàn về thẻ → hạn của kỳ thẻ chứa ngày hoàn (giảm số phải trả kỳ đó). */
export function leverDate(data: AppData, l: Lever): ISODate {
  if (l.key !== 'refund' || l.to !== 'card' || !l.cardId) return l.date;
  const cs = cardSettings(data, l.cardId);
  return periodInfo(periodOf(l.date, cs.cutoffDay), cs).due;
}

/** Dự báo khi giả định các phương án đã chọn xảy ra (đúng ngày, đúng số tiền, đúng nơi nhận). */
export function simulate(data: AppData, today: ISODate, until: PeriodKey, levers: Lever[]): Forecast {
  const month = monthOf(today);
  const extra: ForecastFlow[] = levers
    .filter((l) => l.key !== 'saving' && l.amount > 0)
    .flatMap((l) => (l.parts?.length ? l.parts.map((p) => ({ ...l, ...p, parts: undefined })) : [l]))
    .map((l) => {
      const date = leverDate(data, l) < today ? today : leverDate(data, l);
      return { date, kind: l.key === 'salary' ? 'salary' : l.key, label: '', amount: l.amount, out: false, month: monthOf(date), expected: true };
    });
  const skipSaving = levers.some((l) => l.key === 'saving');
  return forecast(data, today, until, { extra, drop: skipSaving ? (f) => f.kind === 'saving' && f.month === month : undefined });
}

export interface InstMonthItem {
  inst: Installment;
  amount: number;
  /** Kỳ thứ mấy / tổng số kỳ (null = chưa rõ số kỳ). */
  k: number;
  n: number | null;
  due: ISODate;
}
export interface InstMonth {
  /** Tháng đến hạn (tiền ra khỏi tài khoản). */
  month: PeriodKey;
  total: number;
  items: InstMonthItem[];
}

/** Lịch trả góp theo tháng đến hạn: mọi kỳ có hạn từ hôm nay trở đi tới kỳ cuối (khoản chưa rõ số kỳ: 12 kỳ tới). */
export function installmentSchedule(data: AppData, today: ISODate): InstMonth[] {
  const map = new Map<PeriodKey, InstMonth>();
  for (const i of data.installments) {
    const cs = cardSettings(data, i.accountId);
    let shown = 0;
    for (let p = i.firstPeriod, k = 1; i.months == null ? shown < 12 : k <= i.months; p = shiftPeriod(p, 1), k++) {
      const due = periodInfo(p, cs).due;
      if (due < today) continue;
      const amount = installmentAmount(i, p);
      if (amount <= 0) continue;
      shown++;
      const m = monthOf(due);
      const row = map.get(m) ?? { month: m, total: 0, items: [] };
      row.items.push({ inst: i, amount, k, n: i.months, due });
      row.total += amount;
      map.set(m, row);
    }
  }
  return [...map.values()].sort((a, b) => a.month.localeCompare(b.month));
}

export interface InstSummary {
  /** Tháng góp gần nhất (từ hôm nay) và tổng góp tháng đó. */
  month: PeriodKey;
  now: number;
  /** Tháng đầu tiên tổng góp giảm, giảm bao nhiêu, còn góp bao nhiêu mỗi tháng. */
  drop?: { month: PeriodKey; amount: number; rest: number };
  /** Tháng góp kỳ cuối cùng; undefined khi có khoản chưa rõ số kỳ. */
  end?: PeriodKey;
}

/** Tóm tắt lịch trả góp: đang góp mỗi tháng, tháng nào bắt đầu nhẹ gánh, kết thúc toàn bộ khi nào. */
export function installmentSummary(sched: InstMonth[]): InstSummary | undefined {
  if (!sched.length) return undefined;
  const [first, ...rest] = sched;
  // Tháng sau có thể tạm thời không có kỳ (cột 0) chỉ khi đã hết hẳn: lịch chỉ gồm tháng có kỳ góp.
  let drop: InstSummary['drop'];
  for (let i = 0, prev = first.month; i < rest.length; prev = rest[i].month, i++) {
    // Tháng bị bỏ trống giữa hai tháng có kỳ góp = tháng đó góp 0.
    const gap = shiftPeriod(prev, 1) !== rest[i].month;
    if (gap) {
      drop = { month: shiftPeriod(prev, 1), amount: first.total, rest: 0 };
      break;
    }
    if (rest[i].total < first.total) {
      drop = { month: rest[i].month, amount: first.total - rest[i].total, rest: rest[i].total };
      break;
    }
  }
  const last = sched[sched.length - 1];
  const open = sched.some((m) => m.items.some((x) => x.n == null));
  if (!drop && !open && sched.length) drop = { month: shiftPeriod(last.month, 1), amount: first.total, rest: 0 };
  return { month: first.month, now: first.total, drop, end: open ? undefined : last.month };
}
