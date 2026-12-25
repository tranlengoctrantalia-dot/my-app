/** P0-12 — quỹ đã khoá: mua lấn là Chưa nên mua; chỉ khoản góp tương lai của mục tiêu có thể nhường mới là đánh đổi. Số giả. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { canBuy, type BuyInput } from './canbuy';
import { goalImpact, maxKeep, tryDelay } from './goalImpact';
import { plannedGoals } from './goalFit';
import type { AppData, Goal } from './types';

const M = 1_000_000;
const TODAY = '2027-01-05';
const fund = (id: string, m: number, x: Partial<Goal> = {}, at = 'A'): Goal => ({ id, name: `Quỹ ${id}`, target: 50 * M, deposits: m ? [{ date: '2026-12-01', amount: m * M, at }] : [], ...x });
const soft = (id: string, m: number, x: Partial<Goal> = {}, at = 'A') => fund(id, m, { flexible: true, ...x }, at);
const make = (goals: Goal[], a = 10, b?: number, x: Partial<AppData> = {}): AppData =>
  ({
    ...starterData(),
    setupPending: undefined,
    budgets: [],
    installments: [],
    recurring: [],
    transactions: [],
    goals,
    accounts: [
      { id: 'A', name: 'Ví A', kind: 'ewallet', balanceAdjust: a * M },
      ...(b === undefined ? [] : [{ id: 'B', name: 'Ví B', kind: 'bank', balanceAdjust: b * M }]),
      { id: 'cc', name: 'Thẻ', kind: 'credit', cutoffDay: 1, dueDay: 16, creditLimit: 50 * M },
    ],
    ...x,
  }) as AppData;
const input = (amount: number, x: Partial<BuyInput> = {}): BuyInput => ({ amount, categoryId: 'food', accountId: 'A', ...x });
const buy = (d: AppData, amount: number, x: Partial<BuyInput> = {}) => canBuy(d, TODAY, input(amount, x));
const impact = (d: AppData, amount: number, x: Partial<BuyInput> = {}) => goalImpact(d, TODAY, input(amount, x), plannedGoals(d, TODAY));
const max = (d: AppData, amount: number, x: Partial<BuyInput> = {}) => maxKeep(d, TODAY, input(amount, x), plannedGoals(d, TODAY));

describe('ví 10tr, quỹ khoá 3tr', () => {
  const d = make([fund('k', 3)]);
  it('mua 7tr: Mua được', () => expect(buy(d, 7 * M)).toMatchObject({ verdict: 'ok', reason: 'ok' }));
  it('mua 7tr + 1đ: Chưa nên mua, lấn đúng 1đ', () => {
    expect(buy(d, 7 * M + 1)).toMatchObject({ verdict: 'no', reason: 'lock', gap: { had: 0, added: 1 }, locked: ['Quỹ k'] });
    expect(max(d, 7 * M + 1)).toBe(7 * M);
  });
  it('mua 9tr: Chưa nên mua, lấn 2tr, tối đa 7tr', () => {
    expect(buy(d, 9 * M)).toMatchObject({ verdict: 'no', reason: 'lock', gap: { had: 0, added: 2 * M } });
    expect(impact(d, 9 * M).status).toBe('blocked');
    expect(max(d, 9 * M)).toBe(7 * M);
  });
  it('mua quá số dư: vẫn báo thiếu tiền ở nguồn trước', () => expect(buy(d, 12 * M).reason).toBe('source'));
  it('quỹ đã bị lấn từ trước: tách phần thiếu sẵn và phần lấn thêm; không có mức nào giữ nguyên kế hoạch', () => {
    const x = make([fund('k', 3)], 2);
    expect(buy(x, M)).toMatchObject({ verdict: 'no', reason: 'lock', gap: { had: M, added: M } });
    expect(max(x, M)).toBe(0);
  });
});

describe('nhiều mục tiêu khoá và linh hoạt cùng ví', () => {
  const d = make([fund('k1', 2), fund('k2', 1), soft('n', 3)]);
  it('trong phần tự do: Mua được; lấn mục tiêu có thể nhường: Cần đánh đổi, app không tự lấy; lấn tới quỹ khoá: Chưa nên mua', () => {
    expect([4 * M, 4 * M + 1, 7 * M, 7 * M + 1].map((v) => buy(d, v).reason)).toEqual(['ok', 'goal', 'goal', 'lock']);
    expect(buy(d, 7 * M).verdict).toBe('consider');
    expect(buy(d, 9 * M)).toMatchObject({ verdict: 'no', gap: { had: 0, added: 2 * M }, locked: ['Quỹ k1', 'Quỹ k2'] });
    expect(max(d, 9 * M)).toBe(4 * M);
  });
});

describe('nơi giữ tiền', () => {
  it('mục tiêu nằm ngoài hệ thống ví: không liên quan tới số dư ví', () => {
    expect(buy(make([fund('k', 3, {}, 'out')]), 9 * M).verdict).toBe('ok');
  });
  it('mục tiêu thuộc ví khác: mua hết ví A được, ví B không bị đụng', () => {
    const d = make([fund('k', 3, {}, 'B')], 10, 3);
    expect(buy(d, 10 * M).verdict).toBe('ok');
    expect(buy(d, M, { accountId: 'B' })).toMatchObject({ verdict: 'no', reason: 'lock', gap: { added: M }, switchTo: [{ id: 'A' }] });
  });
  it('tổng còn thừa nhưng ví đang chọn giữ quỹ khoá: chặn ở ví đó, cho thử ví kia', () => {
    const d = make([fund('k', 4)], 5, 10);
    expect(buy(d, 3 * M)).toMatchObject({ verdict: 'no', reason: 'lock', gap: { added: 2 * M }, switchTo: [{ id: 'B', name: 'Ví B' }] });
    expect(buy(d, 3 * M, { accountId: 'B' }).verdict).toBe('ok');
    expect(max(d, 3 * M)).toBe(M);
  });
  it('chưa rõ tiền quỹ khoá còn trong ví không: chưa kết luận, nêu cả hai trường hợp', () => {
    const d = make([{ ...fund('k', 0), deposits: [{ date: '2026-12-01', amount: 3 * M, opening: true }] }]);
    expect(buy(d, 9 * M)).toMatchObject({ verdict: 'consider', reason: 'verify', scenarios: [{ verdict: 'ok' }, { verdict: 'no', reason: 'lock' }] });
  });
});

describe('thẻ, trả góp, ứng hộ', () => {
  const d = make([fund('k', 3)]);
  it('quẹt thẻ: tới hạn phải lấy vào quỹ khoá thì Chưa nên mua, tối đa 7tr', () => {
    expect(buy(d, 7 * M, { accountId: 'cc' }).verdict).toBe('ok');
    expect(buy(d, 9 * M, { accountId: 'cc' })).toMatchObject({ verdict: 'no', reason: 'short', shortByGoal: true, gap: { added: 2 * M } });
    expect(max(d, 9 * M, { accountId: 'cc' })).toBe(7 * M);
  });
  it('trả góp: xét đủ mọi kỳ', () => {
    expect(buy(d, 6 * M, { accountId: 'cc', months: 3 }).verdict).toBe('ok');
    expect(buy(d, 9 * M, { accountId: 'cc', months: 3 })).toMatchObject({ verdict: 'no', shortByGoal: true });
    const top = max(d, 9 * M, { accountId: 'cc', months: 3 })!;
    expect(buy(d, top, { accountId: 'cc', months: 3 }).verdict).toBe('ok');
    expect(buy(d, top + 3, { accountId: 'cc', months: 3 }).verdict).toBe('no');
  });
  it('ứng hộ: tính cả phần người khác, vì ví phải trả đủ', () => {
    expect(buy(d, 9 * M, { myShare: M })).toMatchObject({ verdict: 'no', reason: 'lock', gap: { added: 2 * M } });
    expect(max(d, 9 * M, { myShare: 0 })).toBe(7 * M);
  });
});

describe('khoản góp tương lai', () => {
  const plan = { amount: M, day: 5, from: '2027-02-01' };
  it('lấn khoản góp sắp tới của mục tiêu có thể nhường: Cần đánh đổi và dời được; tiền đã góp giữ nguyên', () => {
    const d = make([soft('n', 3, { target: 10 * M, plan, link: 'separate' })], 4);
    const r = impact(d, 600_000);
    expect(r.status).toBe('tradeoff');
    expect(tryDelay(d, TODAY, input(600_000), plannedGoals(d, TODAY), 'n', r)?.solved).toBe(true);
    // Lấn vào tiền đã góp: dời kỳ góp không giải quyết được, app không tự rút.
    const deep = impact(d, 2 * M);
    expect(deep.buy).toMatchObject({ verdict: 'consider', reason: 'goal' });
    expect(tryDelay(d, TODAY, input(2 * M), plannedGoals(d, TODAY), 'n', deep)?.solved ?? false).toBe(false);
  });
  it('mục tiêu khoá không nằm trong danh sách dời góp', () => {
    const d = make([fund('k', 3, { target: 10 * M, plan, link: 'separate' })], 4);
    const r = impact(d, 600_000);
    expect(r.status).toBe('tradeoff');
    expect(r.goals.every((g) => g.locked && !g.delay)).toBe(true);
    expect(max(d, 600_000)).toBe(0);
  });
});

describe('quỹ khoá và khoản góp đã tính vào ngân sách', () => {
  const budget = { budgets: [{ period: '2027-01', income: 0, lines: [{ categoryId: 'saving', limit: 2 * M }] }] };
  it('đã góp 2tr trong tháng: giữ một lần, không chừa thêm ngân sách Để dành', () => {
    const d = make([{ ...fund('k', 0), deposits: [{ date: '2027-01-03', amount: 2 * M, at: 'A' }] }], 10, undefined, budget);
    expect([8 * M, 8 * M + 1].map((v) => buy(d, v).reason)).toEqual(['ok', 'lock']);
    expect(max(d, 9 * M)).toBe(8 * M);
  });
  it('lịch góp trong ngân sách: chưa góp 2tr thì chừa đúng 2tr, không cộng trùng', () => {
    const d = make([fund('k', 3, { plan: { amount: 2 * M, day: 20, from: '2027-01-01' }, link: 'inBudget' })], 10, undefined, budget);
    expect(impact(d, 5 * M).status).not.toBe('blocked');
    expect(buy(d, 7 * M + 1).reason).toBe('lock');
  });
});
