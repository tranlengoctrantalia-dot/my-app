/**
 * TASK-0021 Đợt 3a — trang Hôm nay: tách "Dự kiến cuối tháng", gộp cảnh báo, lương chưa ghi.
 * Dữ liệu giả lập.
 */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { cashflow } from './cashflow';
import { endOfMonthParts, salaryMissing, todoList } from './home';
import type { AppData, Transaction } from './types';

const TODAY = '2026-12-13';

/** Thẻ A: chốt 1, hạn 16 → quẹt 20/10 vào kỳ 11 (hạn 16/11, đã quá hạn); quẹt 20/11 vào kỳ 12 (hạn 16/12). Lương ngày 25. */
function base(cash: number, income = 0, salaryDay = 25): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 8, dueDay: 25, salaryDay, cashOnHand: 0 };
  d.accounts = [
    { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: cash },
    { id: 'cc', name: 'Thẻ A', kind: 'credit', cutoffDay: 1, dueDay: 16 },
  ];
  d.budgets = [
    {
      period: '2026-12',
      income,
      lines: [
        { categoryId: 'family', limit: 3_000_000 },
        { categoryId: 'shopping', limit: 2_000_000 },
      ],
    },
  ];
  d.transactions = [];
  d.installments = [];
  return d;
}
const tx = (id: string, date: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  date,
  merchant: id,
  amount,
  myShare: amount,
  categoryId: 'shopping',
  accountId: 'cc',
  reimbursed: 0,
  ...extra,
});

describe('Dự kiến cuối tháng: các phần cộng lại đúng bằng số hiện trên màn', () => {
  it('tiền có + lương − cố định − thẻ đến hạn − để dành − ngân sách còn = endOfMonth', () => {
    const d = base(5_000_000, 15_000_000);
    d.transactions = [tx('a', '2026-11-20', 1_200_000), tx('b', '2026-12-10', 300_000)];
    const sp = cashflow(d, TODAY);
    const p = endOfMonthParts(sp);
    expect(p.total).toBe(sp.endOfMonth);
    expect(p.income).toBe(15_000_000);
    expect(p.fixed).toBe(3_000_000);
    // Kỳ 12 (hạn 16/12) tính; kỳ đang quẹt (quẹt 10/12, hạn 16/01) không tính vào tháng này.
    expect(p.cards).toBe(1_200_000);
    expect(p.cardFlows.map((f) => f.period)).toEqual(['2026-12']);
    // Ngân sách mua sắm 2tr, đã quẹt 300k trong tháng → còn 1,7tr coi như sẽ tiêu. Không trừ lại phần đã quẹt.
    expect(p.flex).toBe(1_700_000);
    expect(p.total).toBe(5_000_000 + 15_000_000 - 3_000_000 - 1_200_000 - 1_700_000);
  });
});

describe('Cần xử lý: gộp cảnh báo trùng', () => {
  it('thẻ quá hạn mà thiếu tiền trả → 1 dòng (quá hạn + còn thiếu), không thêm dòng "thiếu"', () => {
    const d = base(100_000);
    d.budgets = [];
    d.transactions = [tx('a', '2026-10-20', 400_000)];
    const sp = cashflow(d, TODAY);
    const list = todoList(d, sp, TODAY);
    const od = list.filter((x) => x.kind === 'overdue');
    expect(od).toHaveLength(1);
    expect(od[0]).toMatchObject({ amount: 400_000, short: 300_000, period: '2026-11' });
    expect(list.some((x) => x.kind === 'short')).toBe(false);
  });

  it('đủ tiền trả quá hạn → dòng quá hạn không có "còn thiếu"', () => {
    const d = base(1_000_000);
    d.budgets = [];
    d.transactions = [tx('a', '2026-10-20', 400_000)];
    const list = todoList(d, cashflow(d, TODAY), TODAY);
    expect(list[0]).toMatchObject({ kind: 'overdue', amount: 400_000 });
    expect(list[0].kind === 'overdue' && list[0].short).toBeUndefined();
  });

  it('thiếu tiền ở hạn thẻ sau này (không quá hạn) → dòng "thiếu" riêng', () => {
    const d = base(100_000);
    d.budgets = [];
    d.transactions = [tx('a', '2026-11-20', 400_000)];
    const list = todoList(d, cashflow(d, TODAY), TODAY);
    // Dòng đỏ "thiếu" đứng đầu; sao kê chưa xác nhận là dòng cam phía sau.
    expect(list.map((x) => x.kind)).toEqual(['short', 'statement']);
  });

  it('bạn trễ hẹn trả → dòng lối tắt chia tiền', () => {
    const d = base(10_000_000);
    d.budgets = [];
    d.settings = { ...d.settings, promises: { lan: '2026-12-10' } };
    d.transactions = [tx('a', '2026-12-02', 600_000, { accountId: 'bank', myShare: 300_000, splits: [{ person: 'lan', amount: 300_000, paid: 0 }] })];
    const list = todoList(d, cashflow(d, TODAY), TODAY);
    expect(list.find((x) => x.kind === 'late')).toMatchObject({ person: 'lan', amount: 300_000, date: '2026-12-10' });
  });
});

describe('Lương đã tới ngày mà chưa ghi', () => {
  it('qua ngày lương, chưa có thu → nhắc; không tự cộng vào dự báo', () => {
    const d = base(1_000_000, 20_000_000, 7);
    expect(salaryMissing(d, TODAY)).toEqual({ date: '2026-12-07', amount: 20_000_000 });
    expect(endOfMonthParts(cashflow(d, TODAY)).income).toBe(0);
    expect(todoList(d, cashflow(d, TODAY), TODAY).some((x) => x.kind === 'salary')).toBe(true);
  });
  it('đã ghi lương → không nhắc', () => {
    const d = base(1_000_000, 20_000_000, 7);
    d.transactions = [tx('l', '2026-12-07', 20_000_000, { kind: 'income', categoryId: 'salary', accountId: 'bank' })];
    expect(salaryMissing(d, TODAY)).toBeUndefined();
  });
  it('chưa tới ngày lương → không nhắc (dự báo đã cộng lương đúng ngày)', () => {
    const d = base(1_000_000, 20_000_000, 25);
    expect(salaryMissing(d, TODAY)).toBeUndefined();
    expect(endOfMonthParts(cashflow(d, TODAY)).income).toBe(20_000_000);
  });
});
