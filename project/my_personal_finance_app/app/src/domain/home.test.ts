/**
 * TASK-0021 Đợt 3a — trang Hôm nay: tách "Dự kiến cuối tháng", gộp cảnh báo, lương chưa ghi.
 * Dữ liệu giả lập.
 */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { cashflow } from './cashflow';
import { endOfMonthParts, salaryMissing, todoList, todoTone } from './home';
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
    expect(salaryMissing(d, TODAY)).toEqual({ date: '2026-12-07', amount: 20_000_000, got: 0, state: 'ask' });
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

describe('Review 1c94c6a — lương chỉ tính danh mục lương, không cộng hai lần', () => {
  const inc = (id: string, amount: number, categoryId: string, date = '2026-12-02') => tx(id, date, amount, { kind: 'income', categoryId, accountId: 'bank' });

  it('thu nhập khác 131.720đ không làm giảm lương dự kiến', () => {
    const d = base(1_000_000, 21_000_000, 7);
    d.transactions = [inc('o', 131_720, 'other-in')];
    expect(salaryMissing(d, TODAY)).toMatchObject({ date: '2026-12-07', amount: 21_000_000, got: 0 });
  });
  it('thu nhập khác 11 triệu, chưa nhận lương → vẫn hỏi lương', () => {
    const d = base(1_000_000, 21_000_000, 7);
    d.transactions = [inc('o', 11_000_000, 'other-in'), inc('b', 2_000_000, 'bonus'), inc('g', 500_000, 'gift-in')];
    expect(salaryMissing(d, TODAY)).toMatchObject({ date: '2026-12-07', amount: 21_000_000, got: 0 });
  });
  it('chưa tới ngày lương: thu khác không trừ vào lương chờ về', () => {
    const d = base(1_000_000, 21_000_000, 25);
    d.transactions = [inc('o', 131_720, 'other-in')];
    expect(cashflow(d, TODAY).salary).toEqual({ date: '2026-12-25', amount: 21_000_000 });
  });
  it('danh mục tự tạo tên "Lương phụ" vẫn tính là lương', () => {
    const d = base(1_000_000, 21_000_000, 7);
    d.categories = [...d.categories, { id: 'x1', name: 'Lương phụ', icon: '', kind: 'income' }];
    d.transactions = [inc('l', 21_000_000, 'x1', '2026-12-07')];
    expect(salaryMissing(d, TODAY)).toBeUndefined();
  });
  it('xác nhận "Đã nằm trong số dư" → hết hỏi, không cộng lương vào dự báo', () => {
    const d = base(1_000_000, 21_000_000, 7);
    d.settings = { ...d.settings, salaryCheck: { '2026-12': { status: 'inBalance' } } };
    const sp = cashflow(d, TODAY);
    expect(salaryMissing(d, TODAY)).toBeUndefined();
    expect(sp.salary).toBeUndefined();
    expect(endOfMonthParts(sp).income).toBe(0);
    expect(todoList(d, sp, TODAY).some((x) => x.kind === 'salary')).toBe(false);
  });
  it('"Chưa nhận" + chọn ngày 20/12 → cộng lương đúng ngày đó, hết hỏi', () => {
    const d = base(1_000_000, 21_000_000, 7);
    d.settings = { ...d.settings, salaryCheck: { '2026-12': { status: 'pending', date: '2026-12-20' } } };
    const sp = cashflow(d, TODAY);
    expect(sp.salary).toEqual({ date: '2026-12-20', amount: 21_000_000 });
    expect(endOfMonthParts(sp).income).toBe(21_000_000);
    expect(salaryMissing(d, TODAY)).toBeUndefined();
  });
  it('"Chưa nhận" + chưa rõ ngày → không tự giả định ngày mai, không cộng; nhắc nhẹ (xám)', () => {
    const d = base(1_000_000, 21_000_000, 7);
    d.settings = { ...d.settings, salaryCheck: { '2026-12': { status: 'pending' } } };
    const sp = cashflow(d, TODAY);
    expect(sp.salary).toBeUndefined();
    expect(endOfMonthParts(sp).income).toBe(0);
    expect(salaryMissing(d, TODAY)).toMatchObject({ amount: 21_000_000, state: 'unknown' });
    const todo = todoList(d, sp, TODAY).find((x) => x.kind === 'salary');
    expect(todo && todoTone(todo)).toBe('info');
  });
  it('ngày hẹn đã qua mà lương chưa về → hỏi lại', () => {
    const d = base(1_000_000, 21_000_000, 7);
    d.settings = { ...d.settings, salaryCheck: { '2026-12': { status: 'pending', date: '2026-12-10' } } };
    expect(cashflow(d, TODAY).salary).toBeUndefined();
    expect(salaryMissing(d, TODAY)).toMatchObject({ state: 'late', amount: 21_000_000 });
  });
  it('xác nhận "Không có lương" → không hỏi, không cộng', () => {
    const d = base(1_000_000, 21_000_000, 7);
    d.settings = { ...d.settings, salaryCheck: { '2026-12': { status: 'none' } } };
    expect(salaryMissing(d, TODAY)).toBeUndefined();
    expect(cashflow(d, TODAY).salary).toBeUndefined();
  });
  it('xác nhận tháng trước không áp cho tháng này', () => {
    const d = base(1_000_000, 21_000_000, 7);
    d.settings = { ...d.settings, salaryCheck: { '2026-11': { status: 'inBalance' } } };
    expect(salaryMissing(d, TODAY)).toBeDefined();
  });
  it('"Chưa nhận" rồi ghi lương → coi như đã nhận, không cộng thêm lần nữa', () => {
    const d = base(1_000_000, 21_000_000, 7);
    d.settings = { ...d.settings, salaryCheck: { '2026-12': { status: 'pending', date: '2026-12-20' } } };
    d.transactions = [inc('l', 21_000_000, 'salary', '2026-12-13')];
    expect(cashflow(d, TODAY).salary).toBeUndefined();
  });
});

describe('Review 1c94c6a — nhiều kỳ quá hạn cùng thẻ', () => {
  it('kỳ 10 (100k) + kỳ 11 (200k) → 1 dòng, tổng 300k, đánh dấu 2 kỳ để mở bảng chọn kỳ', () => {
    const d = base(10_000_000);
    d.budgets = [];
    d.transactions = [tx('a', '2026-09-20', 100_000), tx('b', '2026-10-20', 200_000)];
    const od = todoList(d, cashflow(d, TODAY), TODAY).filter((x) => x.kind === 'overdue');
    expect(od).toHaveLength(1);
    expect(od[0]).toMatchObject({ amount: 300_000, periods: 2, period: '2026-10' });
    if (od[0].kind === 'overdue') expect(od[0].reserve.periods.filter((p) => p.overdue).map((p) => p.left)).toEqual([100_000, 200_000]);
  });
});

describe('Lương nhận một phần, lương thực tế (bỏ ngưỡng 50%)', () => {
  const inc = (id: string, amount: number, date = '2026-12-07') => tx(id, date, amount, { kind: 'income', categoryId: 'salary', accountId: 'bank' });
  it('đã ghi 15/21 triệu (quá nửa) → vẫn hỏi phần còn 6 triệu, không tự coi là đủ', () => {
    const d = base(1_000_000, 21_000_000, 7);
    d.transactions = [inc('l', 15_000_000)];
    expect(salaryMissing(d, TODAY)).toEqual({ date: '2026-12-07', amount: 6_000_000, got: 15_000_000, state: 'ask' });
  });
  it('xác nhận lương thực tế tháng này 15 triệu → đã nhận đủ, hết hỏi', () => {
    const d = base(1_000_000, 21_000_000, 7);
    d.transactions = [inc('l', 15_000_000)];
    d.settings = { ...d.settings, salaryCheck: { '2026-12': { actual: 15_000_000 } } };
    expect(salaryMissing(d, TODAY)).toBeUndefined();
  });
  it('phần còn lại chưa về, hẹn 20/12 → chỉ cộng 6 triệu còn thiếu vào dự báo', () => {
    const d = base(1_000_000, 21_000_000, 7);
    d.transactions = [inc('l', 15_000_000)];
    d.settings = { ...d.settings, salaryCheck: { '2026-12': { status: 'pending', date: '2026-12-20' } } };
    expect(cashflow(d, TODAY).salary).toEqual({ date: '2026-12-20', amount: 6_000_000 });
  });
  it('lương thực tế cao hơn ngân sách (23 triệu), chưa tới ngày → dự báo cộng 23 triệu', () => {
    const d = base(1_000_000, 21_000_000, 25);
    d.settings = { ...d.settings, salaryCheck: { '2026-12': { actual: 23_000_000 } } };
    expect(cashflow(d, TODAY).salary).toEqual({ date: '2026-12-25', amount: 23_000_000 });
  });
});
