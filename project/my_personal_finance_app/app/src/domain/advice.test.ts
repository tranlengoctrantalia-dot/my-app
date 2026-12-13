import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { statement } from './calc';
import { cashflow } from './cashflow';
import type { AppData } from './types';

/**
 * Hôm nay 02/11, lương 10tr về 07/11, ví 2tr.
 * Shinhan (ngày chung: chốt 8, hạn 25): 4tr. VP (riêng: chốt 15, hạn 10 tháng sau): 3tr, hạn 10/11.
 * Kế hoạch tháng 11: gửi mẹ 5tr, tiết kiệm 2tr, ăn uống 3tr.
 */
const base = () => {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 8, dueDay: 25, salaryDay: 7, cashOnHand: 2_000_000, savingsFund: 5_000_000 };
  d.accounts = [
    { id: 'shb', name: 'Shinhan', kind: 'credit' },
    { id: 'vp', name: 'VP', kind: 'credit', cutoffDay: 15, dueDay: 10 },
  ];
  d.budgets = [
    {
      period: '2026-11',
      income: 10_000_000,
      lines: [
        { categoryId: 'family', limit: 5_000_000 },
        { categoryId: 'saving', limit: 2_000_000 },
        { categoryId: 'food', limit: 3_000_000 },
      ],
    },
  ];
  d.transactions = [
    { id: 'v', date: '2026-10-10', merchant: 'x', amount: 3_000_000, myShare: 3_000_000, categoryId: 'shopping', accountId: 'vp', reimbursed: 0 },
    { id: 's', date: '2026-11-01', merchant: 'y', amount: 4_000_000, myShare: 4_000_000, categoryId: 'shopping', accountId: 'shb', reimbursed: 0 },
  ];
  return d;
};
const today = '2026-11-02';

describe('ngày chốt / hạn trả riêng từng thẻ', () => {
  it('VP chốt 15 → quẹt 10/10 vào kỳ trả 10/11; Shinhan vẫn theo ngày chung', () => {
    const d = base();
    expect(statement(d, '2026-10', 'vp').total).toBe(3_000_000);
    expect(statement(d, '2026-11', 'shb').total).toBe(4_000_000);
    expect(cashflow(d, today).flows.filter((f) => f.kind === 'card').map((c) => [c.label, c.date, c.amount])).toEqual([
      ['VP', '2026-11-10', 3_000_000],
      ['Shinhan', '2026-11-25', 4_000_000],
    ]);
  });
});
