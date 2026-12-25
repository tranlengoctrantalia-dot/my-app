/** TASK-0024: lịch góp lưu trong mục tiêu, thứ tự ưu tiên, ngân sách Để dành, dòng tiền. Số giả. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { cashflow } from './cashflow';
import { forecast } from './forecast';
import { goalState, linksToAsk, moveGoal, planFlows, sortGoals } from './goalBook';
import { fitGoals, plannedGoals, shareSurplus } from './goalFit';
import { goalImpact } from './goalImpact';
import { contributions, reachDate } from './goalPlan';
import type { AppData, Goal } from './types';

const M = 1_000_000;
const TODAY = '2026-12-24';
const goal = (id: string, x: Partial<Goal> = {}): Goal => ({ id, name: id, target: 10 * M, deposits: [], ...x });
const plan = (amount: number, day = 5, from = '2026-12-01') => ({ amount, day, from });
const make = (goals: Goal[], cash = 20 * M, save = 0): AppData =>
  ({
    ...starterData(),
    setupPending: undefined,
    installments: [],
    recurring: [],
    transactions: [],
    budgets: save ? ['2026-12', '2027-01'].map((period) => ({ period, income: 0, lines: [{ categoryId: 'saving', limit: save }] })) : [],
    goals,
    accounts: [{ id: 'vi', name: 'Ví', kind: 'ewallet', balanceAdjust: cash }],
  }) as AppData;
const reach = (d: AppData, i = 0) => reachDate(goalState(d, d.goals![i], TODAY), TODAY);

describe('lịch góp', () => {
  it('đã góp tính tới hôm nay; tiền có từ trước không tính là kỳ góp tháng này', () => {
    const d = make([goal('g', { deposits: [{ date: '2026-12-02', amount: 3 * M, opening: true }, { date: '2026-12-10', amount: M }, { date: '2027-01-10', amount: M }], plan: plan(M, 28) })]);
    expect(goalState(d, d.goals![0], TODAY)).toMatchObject({ saved: 4 * M, doneThisMonth: M });
  });
  it('theo ngày lương, ngày 31, năm nhuận', () => {
    const d = make([goal('g', { target: 3 * M, plan: { ...plan(M, 1), onSalary: true } })]);
    d.settings.salaryDay = 31;
    expect(contributions(goalState(d, d.goals![0], '2028-01-31'), '2028-01-31').map((c) => c.date)).toEqual(['2028-01-31', '2028-02-29', '2028-03-31']);
  });
  it('góp thêm một lần làm đạt sớm hơn; kỳ cuối góp vừa đủ', () => {
    const g = goal('g', { target: 2.5 * M, plan: plan(M) });
    expect(reach(make([g]))).toBe('2027-03-05');
    const d = make([{ ...g, extras: [{ date: '2027-01-20', amount: M }] }]);
    expect(reach(d)).toBe('2027-02-05');
    expect(contributions(goalState(d, d.goals![0], TODAY), TODAY).map((c) => c.amount)).toEqual([M, M, 0.5 * M]);
  });
  it('đã đồng ý bớt một kỳ: đạt muộn hơn, không tự góp bù', () => {
    const g = goal('g', { target: 2 * M, plan: plan(M) });
    expect(reach(make([g]))).toBe('2027-02-05');
    const d = make([{ ...g, less: { '2027-01-05': 600_000 } }]);
    expect(contributions(goalState(d, d.goals![0], TODAY), TODAY).map((c) => c.amount)).toEqual([400_000, M, 600_000]);
  });
  it('không có lịch thì không có ngày đạt, kể cả đã đặt hạn', () => {
    const d = make([goal('g', { deadline: '2027-06-01' })]);
    expect(reach(d)).toBeUndefined();
    expect(fitGoals(d, TODAY).g).toEqual({ id: 'g', status: 'noPlan' });
  });
});

describe('ngân sách Để dành', () => {
  const amounts = (link: Goal['link'], save: number) => planFlows(make([goal('g', { plan: plan(3 * M), link })]), TODAY, '2027-01', save).map((x) => x.amount);
  it('trong ngân sách: chỉ chừa phần chưa che; khoản riêng: chừa đủ; chưa chọn: hỏi', () => {
    expect(amounts('inBudget', 2 * M)).toEqual([M]);
    expect(amounts('inBudget', 3 * M)).toEqual([]);
    expect(amounts('separate', 2 * M)).toEqual([3 * M]);
    expect(linksToAsk(make([goal('g', { plan: plan(3 * M) })]), TODAY, '2027-01', 2 * M)).toEqual(['g']);
    expect(linksToAsk(make([goal('g', { plan: plan(3 * M), link: 'separate' })]), TODAY, '2027-01', 2 * M)).toEqual([]);
  });
  it('đã đồng ý góp ít đi: ngân sách Để dành tháng đó giảm đúng phần ấy, tháng khác giữ nguyên', () => {
    const at = (link: Goal['link'], save: number) => {
      const d = make([goal('g', { plan: plan(M, 5), link, less: { '2027-01-05': 600_000 } })], 20 * M, save);
      return forecast(d, TODAY, '2027-02').months.map((m) => m.saving);
    };
    expect(at('inBudget', M)).toEqual([M, 400_000, M]);
    expect(at('inBudget', 2 * M)).toEqual([2 * M, 1_400_000, 2 * M]);
    expect(at('inBudget', 500_000)).toEqual([500_000, 500_000, M].map((v, i) => (i === 1 ? 400_000 : v)));
    expect(at('separate', M)).toEqual([M, 1_400_000, 2 * M]);
  });
  it('dòng tiền và dự báo có lịch góp đúng một lần', () => {
    const at = (x: Partial<Goal>, save: number) => {
      const d = make([goal('g', x)], 20 * M, save);
      return [cashflow(d, TODAY).saving, forecast(d, TODAY, '2027-01').months.map((m) => m.saving)];
    };
    expect(at({}, 2 * M)).toEqual([2 * M, [2 * M, 2 * M]]);
    expect(at({ plan: plan(3 * M, 28), link: 'inBudget' }, 2 * M)).toEqual([3 * M, [3 * M, 3 * M]]);
    expect(at({ plan: plan(3 * M, 28), link: 'separate' }, 2 * M)).toEqual([5 * M, [5 * M, 5 * M]]);
  });
});

describe('ưu tiên', () => {
  const three = [goal('a'), goal('b'), goal('c')];
  it('ghim lên đầu, đổi thứ tự trong nhóm, không vượt nhóm ghim', () => {
    const pin = three.map((g) => (g.id === 'c' ? { ...g, pinned: true } : g));
    expect(sortGoals(pin).map((g) => g.id)).toEqual(['c', 'a', 'b']);
    expect(sortGoals(moveGoal(pin, 'b', -1)).map((g) => g.id)).toEqual(['c', 'b', 'a']);
    expect(moveGoal(pin, 'a', -1)).toBe(pin);
  });
  it('tiền chỉ đủ cho mục tiêu đầu: báo đúng mục tiêu sau; đổi thứ tự thì đổi theo', () => {
    const x = { plan: plan(M), link: 'separate' as const };
    const d = make([goal('a', x), goal('b', x)], 3 * M);
    expect([fitGoals(d, TODAY).a.status, fitGoals(d, TODAY).b]).toMatchObject(['ok', { status: 'short', shortOn: '2027-02-05', missing: 3 * M }]);
    const swapped = { ...d, goals: moveGoal(d.goals!, 'b', -1) };
    expect([fitGoals(swapped, TODAY).a.status, fitGoals(swapped, TODAY).b.status]).toEqual(['short', 'ok']);
  });
  it('chia tiền dư: đủ mục tiêu trước rồi tới mục tiêu sau, không vượt số còn thiếu', () => {
    const d = make([goal('a', { target: M }), goal('b', { target: 5 * M })]);
    expect(shareSurplus(d, TODAY, 3 * M)).toEqual([{ goalId: 'a', amount: M }, { goalId: 'b', amount: 2 * M }]);
    expect(shareSurplus(d, TODAY, 9 * M)).toEqual([{ goalId: 'a', amount: M }, { goalId: 'b', amount: 5 * M }]);
    expect(shareSurplus(d, TODAY, -1)).toEqual([]);
  });
});

it('mua lấn lịch góp: chỉ mục tiêu cho phép nhường mới có phương án; quỹ khoá thì không', () => {
  const x = { deposits: [{ date: '2026-12-01', amount: 8 * M, at: 'vi' }], plan: plan(M), link: 'separate' as const };
  const d = make([goal('khoa', x), goal('nhuong', { ...x, flexible: true })], 18_300_000);
  const r = goalImpact(d, TODAY, { amount: 900_000, categoryId: 'food', accountId: 'vi' }, plannedGoals(d, TODAY));
  expect(r).toMatchObject({ status: 'tradeoff', gap: { had: 0, added: 600_000 } });
  expect(r.goals[0]).toMatchObject({ id: 'khoa', locked: true });
  expect(r.goals[0].delay).toBeUndefined();
  expect(r.goals[1].delay).toBeDefined();
});
