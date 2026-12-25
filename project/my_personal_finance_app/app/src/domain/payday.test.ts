/** TASK-0026 — tiền tới ngày lương, chia lương, cuối kỳ. Số giả. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { cashflow } from './cashflow';
import { nextPayday, planLiving, proposeSplit, salaryWindow, saveSalaryPlan, dropSalaryPlan, surplus, untilPayday } from './payday';
import { sum } from './calc';
import { homeTodos } from './home';
import type { AppData } from './types';

const M = 1_000_000;
const line = (categoryId: string, limit: number) => ({ categoryId, limit });
const month = (period: string, income = 20 * M) => ({ period, income, lines: [line('family', M), line('saving', 2 * M), line('food', 3 * M)] });
/** `cash` = số dư ví hôm nay, đã gồm các khoản trong `transactions`. */
const make = (x: Partial<AppData> = {}, cash = 15 * M, salaryDay = 5): AppData => {
  const s = starterData();
  const moved = sum((x.transactions ?? []).map((t) => (t.kind === 'income' ? t.amount : -t.amount)));
  return {
    ...s,
    setupPending: undefined,
    settings: { ...s.settings, salaryDay },
    installments: [],
    recurring: [],
    transactions: [],
    goals: [],
    budgets: [month('2026-12'), month('2027-01'), month('2027-02')],
    accounts: [{ id: 'A', name: 'Ví', kind: 'ewallet', balanceAdjust: cash - moved }],
    ...x,
  } as AppData;
};
const salary = (date: string, amount = 20 * M) => ({ id: 's' + date, date, merchant: 'Lương', amount, myShare: amount, categoryId: 'salary', accountId: 'A', kind: 'income', reimbursed: 0 });
const tx = (t: object[]) => t as AppData['transactions'];
const FUND = { id: 'g', name: 'Quỹ', target: 50 * M, deposits: [], plan: { amount: M, day: 3, from: '2026-12-01' }, link: 'separate' as const };

describe('ngày lương kế tiếp: không giả định lương đã về', () => {
  it('chưa tới ngày: tháng này; đã nhận: tháng sau; qua ngày mà chưa ghi: vẫn tính tới tháng sau', () => {
    expect(nextPayday(make(), '2026-12-03')).toBe('2026-12-05');
    expect(nextPayday(make({ transactions: tx([salary('2026-12-04')]) }), '2026-12-04')).toBe('2027-01-05');
    expect(nextPayday(make(), '2026-12-20')).toBe('2027-01-05');
  });
  it('ngày lương 31: tháng 2 lấy ngày cuối tháng', () => {
    expect(nextPayday(make({}, 15 * M, 31), '2027-02-10')).toBe('2027-02-28');
    expect(nextPayday(make({}, 15 * M, 31), '2028-02-10')).toBe('2028-02-29');
  });
});

describe('tiêu được tới ngày lương', () => {
  /** Gửi gia đình đặt ngày 2 hằng tháng (trước ngày lương 5). */
  const dated = (d: AppData): AppData => ({ ...d, categories: d.categories.map((c) => (c.id === 'family' ? { ...c, dueDay: 2 } : c)) });
  it('khoản tháng sau chưa đặt ngày: trả sau lương nên không trừ; sang tháng mới, chờ lương, số vẫn không tụt', () => {
    const d = make({ transactions: tx([salary('2026-12-05')]) }, 3.5 * M);
    expect(untilPayday(d, '2026-12-24')).toMatchObject({ later: [], missing: 0, room: cashflow(d, '2026-12-24').free });
    const paid = make({ transactions: tx([salary('2026-12-05')]), budgets: [{ ...month('2026-12'), lines: [] }, month('2027-01'), month('2027-02')] }, 3.5 * M);
    expect(untilPayday(paid, '2026-12-31').room).toBe(3.5 * M);
    expect(untilPayday(paid, '2027-01-01').room).toBe(3.5 * M);
  });
  it('Hôm nay chỉ báo thiếu khi lương về vẫn không đủ trả thẻ', () => {
    const card = (income: number): AppData => {
      const d = make({ budgets: [{ ...month('2026-12', income), lines: [] }, { ...month('2027-01', income), lines: [] }, { ...month('2027-02', income), lines: [] }] }, 2 * M);
      return { ...d, accounts: [...d.accounts, { id: 'T', name: 'T', kind: 'credit', cutoffDay: 1, dueDay: 25 }], transactions: tx([{ id: 'c', date: '2026-12-10', merchant: 'x', amount: 11 * M, myShare: 11 * M, categoryId: 'shopping', accountId: 'T', reimbursed: 0 }]) } as AppData;
    };
    const short = (d: AppData) => homeTodos(d, cashflow(d, '2026-12-24'), '2026-12-24').some((t) => t.kind === 'short');
    expect(cashflow(card(20 * M), '2026-12-24').shortage?.amount).toBe(9 * M);
    expect([short(card(20 * M)), short(card(5 * M))]).toEqual([false, true]);
    expect(untilPayday(card(20 * M), '2026-12-24').room).toBe(2 * M);
    expect(untilPayday(card(5 * M), '2026-12-24')).toMatchObject({ room: 0, lateNeed: 6 * M, missing: 4 * M, missingLate: 4 * M });
  });
  it('không rõ mức lương: giữ hết như trước', () => {
    const d = make({ budgets: [{ ...month('2026-12', 0) }] }, 15 * M);
    expect(untilPayday(d, '2026-12-24')).toMatchObject({ lateNeed: 0, room: cashflow(d, '2026-12-24').free - M });
  });
  it('trừ khoản tháng sau đến trước ngày lương; để dành tháng sau lấy từ lương sau nên không trừ', () => {
    const d = dated(make({ transactions: tx([salary('2026-12-05')]) }, 15 * M));
    const u = untilPayday(d, '2026-12-24');
    expect(u).toMatchObject({ date: '2027-01-05', days: 12, missing: 0 });
    expect(u.later.map((f) => [f.kind, f.amount])).toEqual([['fixed', M]]);
    expect(u.room).toBe(cashflow(d, '2026-12-24').free - M);
  });
  it('kỳ góp mục tiêu trước ngày lương thì trừ, sau ngày lương thì không', () => {
    const base = make({ transactions: tx([salary('2026-12-05')]) });
    const room = (day: number) => untilPayday({ ...base, goals: [{ ...FUND, plan: { ...FUND.plan, day } }] }, '2026-12-24').room;
    expect(untilPayday(base, '2026-12-24').room - room(3)).toBe(M);
    expect(untilPayday(base, '2026-12-24').room).toBe(room(10));
  });
  it('không đủ thì 0 và nói thiếu bao nhiêu', () => {
    const d = dated(make({ transactions: tx([salary('2026-12-05')]) }, 3.5 * M));
    expect(cashflow(d, '2026-12-24').free).toBe(0.5 * M);
    expect(untilPayday(d, '2026-12-24')).toMatchObject({ room: 0, missing: 0.5 * M });
  });
});

describe('chia lương', () => {
  it('chỉ gợi ý quanh ngày lương, có mức lương; lương chưa về thì ghi rõ chưa về', () => {
    expect(salaryWindow(make(), '2026-12-20')).toBeUndefined();
    expect(salaryWindow(make(), '2026-12-03')).toMatchObject({ period: '2026-12', to: '2027-01-05', arrived: false, pay: 20 * M });
    expect(salaryWindow(make({ transactions: tx([salary('2026-12-05', 21 * M)]) }), '2026-12-06')).toMatchObject({ arrived: true, pay: 21 * M });
    expect(salaryWindow(make({}, 15 * M, 1), '2026-12-30')).toMatchObject({ period: '2027-01', date: '2027-01-01', arrived: false });
    expect(salaryWindow(make({ budgets: [] }), '2026-12-05')).toBeUndefined();
  });
  it('mỗi khoản cố định, để dành đúng một lần trong kỳ, dù mở trước hay trong ngày lương', () => {
    for (const day of ['2026-12-03', '2026-12-05']) {
      const d = make({ transactions: day === '2026-12-05' ? tx([salary('2026-12-05')]) : [] });
      const p = proposeSplit(d, day, salaryWindow(d, day)!);
      expect([sum(p.must.map((x) => x.amount)), sum(p.want.map((x) => x.amount))]).toEqual([M, 2 * M]);
    }
  });
  it('đã trả tiền nhà, đã góp quỹ từ ngày lương: vẫn tính vào kỳ, không tính hai lần', () => {
    const d = make({ transactions: tx([salary('2026-12-05'), { id: 'b', date: '2026-12-06', merchant: 'Điện', amount: M, myShare: M, categoryId: 'family', accountId: 'A', reimbursed: 0 }]) });
    const p = proposeSplit(d, '2026-12-07', salaryWindow(d, '2026-12-07')!);
    expect(p.must.map((x) => [x.done, x.amount])).toEqual([['paid', M]]);
  });
  it('lưu kế hoạch chỉ thêm salaryPlans: giao dịch, ví, mục tiêu giữ nguyên; bỏ thì sạch', () => {
    const d = make();
    const plan = { period: '2026-12', date: '2026-12-05', to: '2027-01-05', pay: 20 * M, must: M, want: 2 * M, ts: 1 };
    const next = saveSalaryPlan(d, plan);
    expect(planLiving(plan)).toBe(17 * M);
    expect({ ...next, salaryPlans: undefined }).toEqual({ ...d, salaryPlans: undefined });
    expect(saveSalaryPlan(next, { ...plan, pay: 1 }).salaryPlans).toHaveLength(1);
    expect(cashflow(next, '2026-12-05')).toEqual(cashflow(d, '2026-12-05'));
    expect(dropSalaryPlan(next, '2026-12')).toEqual(d);
  });
});

describe('cuối kỳ', () => {
  const near = (cash: number, x: Partial<AppData> = {}) => make({ transactions: tx([salary('2026-12-05')]), goals: [{ ...FUND, plan: undefined, link: undefined }], ...x }, cash);
  it('chỉ đề xuất khi còn 1–5 ngày và dư sau khi chừa ăn tiêu', () => {
    const d = near(20 * M);
    expect(surplus(d, '2026-12-24')).toBeUndefined();
    const s = surplus(d, '2026-12-31')!;
    const u = untilPayday(d, '2026-12-31');
    expect(s.amount).toBe(Math.floor((u.room - 3 * M - Math.ceil((3 * M * 4) / 31)) / 1000) * 1000);
    expect(s.share).toEqual([{ goalId: 'g', amount: s.amount }]);
    expect(surplus(near(6 * M), '2026-12-31')).toBeUndefined();
  });
  it('chưa đặt ngân sách ăn tiêu, hoặc không có mục tiêu: không đề xuất', () => {
    expect(surplus(near(20 * M, { budgets: [] }), '2026-12-31')).toBeUndefined();
    expect(surplus(near(20 * M, { goals: [] }), '2026-12-31')).toBeUndefined();
  });
});
