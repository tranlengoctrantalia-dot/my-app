/** Hỏi hết nợ thẻ, hỏi đã đóng khoản cố định, bảng dòng tiền. Dữ liệu giả lập. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { accountBalance } from './calc';
import { cashflow } from './cashflow';
import { flowTable } from './flowTable';
import { forecast } from './forecast';
import { setCardLeft } from './marks';
import { answerStillOwed, fixedAsks, settledAsks, skipFixed } from './monthly';
import { cardReserves } from './reserve';
import type { AppData, Transaction } from './types';

const M = 1_000_000;
const TODAY = '2026-12-25';
const tx = (id: string, date: string, amount: number, x: Partial<Transaction> = {}): Transaction => ({ id, date, merchant: id, amount, myShare: amount, categoryId: 'shopping', accountId: 'c', reimbursed: 0, ...x });
const pay = (id: string, date: string, amount: number, x: Partial<Transaction> = {}) => tx(id, date, amount, { accountId: 'v', toAccountId: 'c', kind: 'transfer', categoryId: '', myShare: 0, ...x });

/** Ví 10tr trước khi trả thẻ; kỳ 12 (hạn 25/12) app tính 9tr; đã trả 7,5tr. Gym 500k, quỹ 1tr chưa ghi. */
function base(x: Partial<AppData> = {}): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 6, dueDay: 25, salaryDay: 5 };
  d.accounts = [
    { id: 'v', name: 'Ví', kind: 'ewallet', balanceAdjust: 10 * M },
    { id: 'c', name: 'Thẻ T', kind: 'credit' },
  ];
  d.categories = [...d.categories.filter((c) => c.id !== 'gym' && c.id !== 'fund'), { id: 'gym', name: 'Gym', icon: '', kind: 'fixed' }, { id: 'fund', name: 'Góp quỹ', icon: '', kind: 'fixed' }];
  d.recurring = [];
  d.goals = [];
  d.installments = [];
  const lines = [{ categoryId: 'gym', limit: 500_000 }, { categoryId: 'fund', limit: M }, { categoryId: 'food', limit: 3 * M }];
  d.budgets = ['2026-12', '2027-01'].map((period) => ({ period, income: 20 * M, lines }));
  d.transactions = [tx('luong', '2026-12-05', 0, { accountId: 'v', kind: 'income', categoryId: 'salary', amount: 20 * M, myShare: 20 * M }), tx('chi', '2026-12-06', 20 * M, { accountId: 'v', categoryId: 'family' }), tx('mua', '2026-11-20', 9 * M), tx('mua2', '2026-12-20', 2 * M), pay('tra', TODAY, 7.5 * M, { source: 'cardpay:2026-12' })];
  return { ...d, ...x };
}
const asks = (d: AppData, today = TODAY) => settledAsks(d, cardReserves(d, today));

describe('Hỏi hết nợ kỳ thẻ', () => {
  it('đã ghi trả mà app còn tính nợ: hỏi đúng kỳ, đúng số', () => {
    expect(asks(base())).toMatchObject([{ period: '2026-12', total: 9 * M, paid: 7.5 * M, left: 1.5 * M, payId: 'tra' }]);
  });
  it('"Hết rồi": kỳ về 0, hết hỏi, ví và giao dịch giữ nguyên', () => {
    const d = base();
    const after = setCardLeft(d, 'c', '2026-12', 0, TODAY, 1);
    expect(asks(after)).toEqual([]);
    expect(cardReserves(after, TODAY)[0].periods.map((p) => p.period)).toEqual(['2027-01']);
    expect(accountBalance(after, 'v', TODAY)).toBe(accountBalance(d, 'v', TODAY));
    expect(after.transactions).toEqual(d.transactions);
  });
  it('"Còn nợ": số giữ nguyên, chỉ hỏi lại khi có lần trả mới', () => {
    const d = base();
    d.settings = { ...d.settings, ...answerStillOwed(d.settings, asks(d)[0]) };
    expect(asks(d)).toEqual([]);
    expect(cardReserves(d, TODAY)[0].dueNow).toBe(1.5 * M);
    d.transactions = [...d.transactions, pay('tra2', '2026-12-26', M, { source: 'cardpay:2026-12' })];
    expect(asks(d, '2026-12-26')).toMatchObject([{ payId: 'tra2', left: 500_000 }]);
  });
  it('chưa trả đồng nào, trả đủ, hoặc kỳ đang quẹt: không hỏi', () => {
    const d = base();
    expect(asks({ ...d, transactions: d.transactions.filter((t) => t.id !== 'tra') })).toEqual([]);
    expect(asks({ ...d, transactions: d.transactions.map((t) => (t.id === 'tra' ? { ...t, amount: 9 * M } : t)) })).toEqual([]);
  });
});

describe('Hỏi khoản cố định chưa ghi', () => {
  it('7 ngày cuối tháng thì hỏi; đặt ngày trả thì hỏi từ ngày đó', () => {
    const d = base();
    expect(fixedAsks(d, '2026-12-23')).toEqual([]);
    expect(fixedAsks(d, TODAY).map((a) => [a.category.id, a.amount])).toEqual([['gym', 500_000], ['fund', M]]);
    d.categories = d.categories.map((c) => (c.id === 'gym' ? { ...c, dueDay: 10 } : c));
    expect(fixedAsks(d, '2026-12-10').map((a) => a.category.id)).toEqual(['gym']);
  });
  it('đã ghi, hoặc có khoản định kỳ tự ghi: không hỏi', () => {
    const d = base();
    d.transactions = [...d.transactions, tx('gym', '2026-12-12', 500_000, { accountId: 'v', categoryId: 'gym' })];
    d.recurring = [{ id: 'r', merchant: 'Quỹ', amount: M, categoryId: 'fund', accountId: 'v', day: 28, startDate: '2026-01-01' }];
    expect(fixedAsks(d, TODAY)).toEqual([]);
  });
  it('"Tháng này không đóng": thôi chừa đúng khoản đó tháng này, tháng sau vẫn tính, hoàn tác được', () => {
    const d = base();
    const off = { ...d, settings: { ...d.settings, ...skipFixed(d.settings, '2026-12', 'gym') } };
    off.settings = { ...off.settings, ...skipFixed(off.settings, '2026-12', 'fund') };
    expect(cashflow(off, TODAY).free - cashflow(d, TODAY).free).toBe(1.5 * M);
    expect(fixedAsks(off, TODAY)).toEqual([]);
    expect(forecast(off, TODAY, '2027-01').flows.filter((f) => f.categoryId === 'gym').map((f) => f.month)).toEqual(['2027-01']);
    const back = { ...off, settings: { ...off.settings, ...skipFixed(off.settings, '2026-12', 'gym', false) } };
    expect(fixedAsks(back, TODAY).map((a) => a.category.id)).toEqual(['gym']);
    expect(off.budgets).toEqual(d.budgets);
  });
});

describe('Bảng dòng tiền', () => {
  it('cột Còn lại cộng dồn đúng; câu Thiếu khớp dự báo của Hôm nay', () => {
    for (const cash of [10 * M, 8 * M]) {
      const d = base();
      d.accounts = [{ ...d.accounts[0], balanceAdjust: cash }, d.accounts[1]];
      const f = flowTable(d, TODAY);
      let bal = f.start;
      for (const r of f.rows) expect(r.left).toBe((bal += r.amount));
      const fc = forecast(d, TODAY, '2027-01').firstShort;
      expect(f.short && { date: f.short.date, amount: f.short.amount }).toEqual(fc && { date: fc.date, amount: fc.amount });
      if (f.short) expect(f.rows.find((r) => r.key === f.short!.key)!.left).toBe(-f.short.amount);
      expect(f.after).toBe(bal - f.saving - f.flex);
    }
  });
  it('tính tới hạn thẻ tháng sau, bấm thêm thì dài thêm một tháng', () => {
    const f = flowTable(base(), TODAY);
    expect(f.end).toBe('2027-01-25');
    expect(f.next).toBe('2027-02');
    expect(f.rows.every((r) => r.date <= f.end)).toBe(true);
    expect(flowTable(base(), TODAY, 1).end).toBe('2027-02-28');
  });
  it('lương về cùng ngày với khoản chi: không báo âm giữa ngày', () => {
    const d = base();
    d.accounts = [{ ...d.accounts[0], balanceAdjust: 9.6 * M }, d.accounts[1]];
    d.categories = d.categories.map((c) => (c.id === 'gym' ? { ...c, dueDay: 5 } : c));
    d.settings = { ...d.settings, ...skipFixed(d.settings, '2026-12', 'gym') };
    const f = flowTable(d, TODAY);
    const day = f.rows.filter((r) => r.date === '2027-01-05');
    expect(day.map((r) => r.amount > 0)).toEqual([true, false]);
  });
});
