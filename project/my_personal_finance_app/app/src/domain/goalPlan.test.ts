import { describe, expect, it } from 'vitest';
import { contributions, delayFor, reachDate, saveNeed, type GoalState } from './goalPlan';

const K = 1_000;
const M = 1_000_000;
const TODAY = '2026-12-24';
/** Quỹ 8/10 triệu, góp 1 triệu ngày 05, bắt đầu 05/01 (số giả). */
const fund = (x: Partial<GoalState> = {}): GoalState => ({ target: 10 * M, saved: 8 * M, plan: { amount: M, day: 5, from: '2027-01-01' }, ...x });

describe('TASK-0022 22A lịch góp mục tiêu', () => {
  it('8/10 triệu, góp 1 triệu ngày 05: đạt 05/02', () => {
    expect(contributions(fund(), TODAY)).toEqual([
      { date: '2027-01-05', amount: M, total: 9 * M },
      { date: '2027-02-05', amount: M, total: 10 * M },
    ]);
    expect(reachDate(fund(), TODAY)).toBe('2027-02-05');
  });

  it('thiếu 600k, dời quỹ này: góp 400k ngày 05/01, đạt 05/03, tháng sau không góp bù', () => {
    expect(delayFor(fund(), TODAY, 600 * K, '2027-01-05')).toEqual({ ok: true, date: '2027-01-05', before: M, after: 400 * K, reachBefore: '2027-02-05', reachAfter: '2027-03-05' });
    expect(contributions(fund(), TODAY, { '2027-01-05': 600 * K }).map((c) => c.amount)).toEqual([400 * K, M, 600 * K]);
  });

  it('kỳ góp nhỏ hơn số thiếu: không chọn được; bỏ đúng cả kỳ thì được', () => {
    const trip = fund({ target: 5 * M, saved: M, plan: { amount: 400 * K, day: 5, from: '2027-01-01' } });
    expect(delayFor(trip, TODAY, 600 * K, '2027-01-05')).toEqual({ ok: false, reason: 'tooSmall', max: 400 * K });
    expect(delayFor(trip, TODAY, 400 * K, '2027-01-05')).toMatchObject({ ok: true, after: 0, reachBefore: '2027-10-05', reachAfter: '2027-11-05' });
  });

  it('chỉ lấy từ kỳ góp gần ngày thiếu nhất và không muộn hơn ngày đó', () => {
    const long = fund({ target: 20 * M });
    expect(delayFor(long, TODAY, 100 * K, '2027-02-25')).toMatchObject({ date: '2027-02-05' });
    expect(delayFor(long, TODAY, 100 * K, '2027-02-04')).toMatchObject({ date: '2027-01-05' });
    expect(delayFor(long, TODAY, 100 * K, '2027-01-04')).toEqual({ ok: false, reason: 'noTurn', max: 0 });
  });

  it('kỳ cuối góp ít hơn mức tháng: bớt đúng trên số thật góp', () => {
    const g = fund({ saved: 8.5 * M });
    expect(contributions(g, TODAY).map((c) => c.amount)).toEqual([M, 500 * K]);
    expect(delayFor(g, TODAY, 200 * K, '2027-02-10')).toMatchObject({ date: '2027-02-05', before: 500 * K, after: 300 * K, reachAfter: '2027-03-05' });
    expect(delayFor(g, TODAY, 600 * K, '2027-02-10')).toEqual({ ok: false, reason: 'tooSmall', max: 500 * K });
  });

  it('đã góp một phần tháng này: chỉ tính phần còn lại; góp đủ hoặc quá thì không góp nữa', () => {
    const g = (doneThisMonth: number) => fund({ doneThisMonth, plan: { amount: M, day: 28, from: '2026-01-01' } });
    expect(contributions(g(300 * K), TODAY)[0]).toMatchObject({ date: '2026-12-28', amount: 700 * K });
    expect(delayFor(g(300 * K), TODAY, 200 * K, '2026-12-30')).toMatchObject({ date: '2026-12-28', before: 700 * K, after: 500 * K });
    for (const v of [M, 2 * M]) expect(contributions(g(v), TODAY)[0].date).toBe('2027-01-28');
  });

  it('ngày góp 31: lấy ngày cuối tháng, kể cả năm nhuận', () => {
    const g = fund({ target: 12 * M, plan: { amount: M, day: 31, from: '2028-01-01' } });
    expect(contributions(g, TODAY).map((c) => c.date)).toEqual(['2028-01-31', '2028-02-29', '2028-03-31', '2028-04-30']);
  });

  it('đúng ngày góp thì còn tính; qua ngày góp mà chưa góp thì không tự bù', () => {
    const g = fund({ plan: { amount: M, day: 24, from: '2026-01-01' } });
    expect(contributions(g, '2026-12-24')[0].date).toBe('2026-12-24');
    expect(contributions(g, '2026-12-25')[0].date).toBe('2027-01-24');
  });

  it('chưa có lịch góp, đã đủ, lịch không đạt được', () => {
    expect(reachDate(fund({ plan: undefined }), TODAY)).toBeUndefined();
    expect(delayFor(fund({ plan: undefined }), TODAY, 1, '2027-01-05')).toEqual({ ok: false, reason: 'noPlan', max: 0 });
    expect(reachDate(fund({ saved: 10 * M }), TODAY)).toBe(TODAY);
    expect(reachDate(fund({ plan: { amount: 0, day: 5, from: TODAY } }), TODAY)).toBeUndefined();
    expect(reachDate(fund({ plan: { amount: 1, day: 5, from: TODAY } }), TODAY)).toBeUndefined();
  });

  it('không đổi dữ liệu đầu vào', () => {
    const g = fund();
    const copy = structuredClone(g);
    delayFor(g, TODAY, 600 * K, '2027-01-05');
    expect(g).toEqual(copy);
  });
});

describe('TASK-0022 ngân sách Để dành và lịch góp', () => {
  const need = (budget: number, ...d: [string, number, ('inBudget' | 'separate')?][]) => saveNeed(budget * M, d.map(([id, due, link]) => ({ id, due: due * M, link })));

  it('ngân sách gồm mục tiêu: chỉ thêm phần ngân sách chưa che', () => {
    expect(need(3, ['a', 1, 'inBudget'], ['b', 1, 'inBudget'])).toMatchObject({ covered: 2 * M, uncovered: 0, low: 3 * M, high: 3 * M });
    expect(need(1, ['a', 1, 'inBudget'], ['b', 1, 'inBudget'])).toMatchObject({ covered: M, uncovered: M, low: 2 * M, high: 2 * M });
  });
  it('độc lập: cộng riêng, không lấy số lớn hơn', () => {
    expect(need(3, ['a', 2, 'separate'])).toMatchObject({ covered: 0, uncovered: 0, separate: 2 * M, low: 5 * M, high: 5 * M });
  });
  it('vừa trong vừa ngoài ngân sách', () => {
    expect(need(1, ['a', 2, 'inBudget'], ['b', 1, 'separate'])).toMatchObject({ covered: M, uncovered: M, separate: M, low: 3 * M, high: 3 * M });
  });
  it('chưa chọn quan hệ: trả hai đầu và tên mục tiêu cần hỏi; không có ngân sách thì không cần hỏi', () => {
    expect(need(3, ['a', 2])).toMatchObject({ low: 3 * M, high: 5 * M, ask: ['a'] });
    expect(need(0, ['a', 2])).toMatchObject({ low: 2 * M, high: 2 * M, ask: [] });
    expect(need(3, ['a', 2, 'inBudget'], ['b', 2])).toMatchObject({ low: 4 * M, high: 5 * M, ask: ['b'] });
  });
  it('đã để dành đủ tháng này: khoản góp trong ngân sách còn lại vẫn phải chừa', () => {
    expect(need(0, ['a', 1, 'inBudget'])).toMatchObject({ covered: 0, uncovered: M, low: M });
  });
});
