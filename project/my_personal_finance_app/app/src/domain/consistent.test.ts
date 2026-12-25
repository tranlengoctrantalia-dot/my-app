/** Hôm nay và Mua được không không được nói ngược nhau. Quét nhiều tình huống, số giả. */
import { expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { cashflow } from './cashflow';
import { plannedGoals } from './goalFit';
import { goalImpact } from './goalImpact';
import { overUntil, untilPayday } from './payday';
import type { AppData } from './types';

const M = 1_000_000;
const make = (cash: number, card: number, flexible: boolean, plan: boolean): AppData =>
  ({
    ...starterData(),
    setupPending: undefined,
    recurring: [],
    installments: [],
    settings: { ...starterData().settings, salaryDay: 5 },
    accounts: [
      { id: 'A', name: 'A', kind: 'ewallet', balanceAdjust: cash * M },
      { id: 'T', name: 'T', kind: 'credit', cutoffDay: 1, dueDay: 25 },
    ],
    transactions: [{ id: 'c', date: '2026-12-10', merchant: 'x', amount: card * M, myShare: card * M, categoryId: 'shopping', accountId: 'T', reimbursed: 0 }],
    budgets: ['2026-12', '2027-01', '2027-02'].map((period) => ({ period, income: 20 * M, lines: [{ categoryId: 'family', limit: M }, { categoryId: 'saving', limit: 2 * M }, { categoryId: 'food', limit: 3 * M }] })),
    goals: [{ id: 'g', name: 'Q', target: 50 * M, flexible, link: 'separate', plan: plan ? { amount: 2 * M, day: 3, from: '2027-01-01' } : undefined, deposits: [{ date: '2026-12-01', amount: 3 * M, at: 'A' }] }],
  }) as unknown as AppData;
const cases = [6, 12, 30].flatMap((cash) => [0.1, 5].flatMap((card) => [true, false].flatMap((flex) => [true, false].flatMap((plan) => ['2026-12-20', '2026-12-28', '2027-01-06'].map((day) => ({ cash, card, flex, plan, day }))))));
const buy = (amount: number, accountId = 'A') => ({ amount, accountId, categoryId: 'fun', myShare: amount });

it.each(cases)('ví $cash tr, thẻ $card tr, nhường $flex, có lịch $plan, ngày $day', ({ cash, card, flex, plan, day }) => {
  const d = make(cash, card, flex, plan);
  const u = untilPayday(d, day);
  // Số thiếu tách hai phần, cộng lại đúng tổng; phần thẻ hạn sau ngày lương không quá số nợ thẻ.
  expect(u.missingLate).toBeLessThanOrEqual(u.missing);
  expect(u.missingLate).toBeLessThanOrEqual(cashflow(d, day).cards);
  // Mua trong số "tiêu được tới ngày lương": không bao giờ bị chặn vì thiếu tiền, và không báo phải chờ lương.
  if (u.room > 0) {
    expect(goalImpact(d, day, buy(u.room), plannedGoals(d, day)).status).not.toBe('blocked');
    expect(overUntil(d, day, buy(u.room))).toBeUndefined();
  }
  // Mua vượt số đó: hoặc bị chặn, hoặc phải nói rõ vượt bao nhiêu. Ví hay thẻ như nhau.
  for (const at of ['A', 'T']) expect(overUntil(d, day, buy(u.room + M, at))?.amount).toBe(M);
});

it('thẻ đến hạn sau ngày lương: lương đủ trả thì không báo thiếu; lương không đủ mới báo đúng phần thiếu', () => {
  const d = make(6, 5, true, false);
  expect(untilPayday(d, '2026-12-28')).toMatchObject({ missing: 0, missingLate: 0 });
  // Lương 3tr, sau lương phải trả thẻ 5tr + cố định 1tr: giữ lại 3tr.
  const low = { ...d, budgets: d.budgets.map((b) => ({ ...b, income: 3 * M })) };
  expect(untilPayday(low, '2026-12-28').lateNeed).toBe(3 * M);
});
