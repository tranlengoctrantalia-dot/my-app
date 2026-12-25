/** Kỳ trả góp có trước khi bắt đầu ghi thẻ trong app: coi như đã trả, bấm lại được. Dữ liệu giả lập. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { accountBalance, assumedPaid, cardCredit, periodLeft } from './calc';
import { cardReserve } from './reserve';
import type { Account, AppData, Transaction } from './types';

const TODAY = '2026-12-14';
const swipe = (id: string, date: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id, date, merchant: id, amount, myShare: amount, categoryId: 'shopping', accountId: 'c', reimbursed: 0, ...extra,
});
const pay = (id: string, date: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id, date, merchant: 'Trả thẻ', amount, myShare: 0, categoryId: 'other', accountId: 'bank', toAccountId: 'c', reimbursed: 0, kind: 'transfer', ...extra,
});

/** Thẻ chốt 8, hạn 25. Máy cũ góp 500k từ kỳ 08; app ghi thẻ từ kỳ 10; mỗi sao kê đều trả đủ. */
function base(txs?: Transaction[], card: Partial<Account> = {}): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 8, dueDay: 25, salaryDay: 25, cashOnHand: 0 };
  d.accounts = [
    { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: 20_000_000 },
    { id: 'c', name: 'Thẻ', kind: 'credit', ...card },
  ];
  d.budgets = [];
  d.goals = [];
  d.installments = [{ id: 'i', name: 'Máy cũ', monthly: 500_000, firstPeriod: '2026-08', months: 6, accountId: 'c', categoryId: 'other' }];
  d.transactions = txs ?? [
    swipe('s10', '2026-09-15', 1_000_000),
    swipe('s11', '2026-10-15', 2_000_000),
    swipe('s12', '2026-11-15', 3_000_000),
    pay('p10', '2026-10-27', 1_500_000),
    pay('p11', '2026-11-22', 2_500_000),
  ];
  return d;
}
const res = (d: AppData) => cardReserve(d, d.accounts[1], TODAY);
const left = (d: AppData, p: string) => periodLeft(d, 'c', p);

describe('Kỳ góp trước khi ghi thẻ trong app', () => {
  it('coi như đã trả: tiền trả thẻ không bị kỳ cũ ăn mất, không còn quá hạn ảo', () => {
    const d = base();
    expect(assumedPaid(d, 'c')).toEqual({ periods: ['2026-08', '2026-09'], total: 1_000_000 });
    expect(res(d).overdueLeft).toBe(0);
    expect(left(d, '2026-12')).toBe(3_500_000);
  });

  it('"Vẫn còn nợ" đưa về cách tính cũ; ví, giao dịch, lịch góp giữ nguyên', () => {
    const d = base();
    const owe = base(undefined, { oldDue: true });
    expect(res(owe).overdueLeft).toBe(1_000_000);
    expect(assumedPaid(owe, 'c').periods).toEqual([]);
    expect(assumedPaid(owe, 'c', true).total).toBe(1_000_000);
    expect(accountBalance(owe, 'bank', TODAY)).toBe(accountBalance(d, 'bank', TODAY));
    expect(owe.transactions).toEqual(d.transactions);
    expect(owe.installments).toEqual(d.installments);
  });

  it('thiếu thật ở kỳ đã ghi vẫn báo quá hạn', () => {
    const d = base();
    d.transactions = d.transactions.map((t) => (t.id === 'p11' ? { ...t, amount: 2_300_000 } : t));
    expect(res(d).overdueLeft).toBe(200_000);
  });

  it('kỳ góp chưa qua hạn lúc mới dùng app: vẫn còn phải trả', () => {
    const d = base([swipe('s1', '2026-12-10', 100_000)]);
    expect(left(d, '2026-12')).toBe(500_000);
    expect(assumedPaid(d, 'c').periods).toEqual(['2026-08', '2026-09', '2026-10', '2026-11']);
  });

  it('thẻ chưa ghi giao dịch nào: không đoán', () => {
    const d = base([]);
    expect(assumedPaid(d, 'c').periods).toEqual([]);
    expect(res(d).overdueLeft).toBe(2_000_000);
  });

  it('kỳ đã có số người dùng xác nhận / ghi trả một phần: không đoán đè', () => {
    expect(left(base(undefined, { confirmed: { '2026-09': 700_000 } }), '2026-08')).toBe(0);
    expect(assumedPaid(base(undefined, { confirmed: { '2026-09': 700_000 } }), 'c').periods).toEqual(['2026-08']);
    expect(assumedPaid(base(undefined, { paidOutside: { '2026-09': 100_000 } }), 'c').periods).toEqual(['2026-08']);
    const part = base();
    part.transactions = [...part.transactions, pay('x', '2026-09-20', 100_000, { source: 'cardpay:2026-09' })];
    expect(assumedPaid(part, 'c').periods).toEqual(['2026-08']);
  });

  it('tiền trả cho sao kê cũ không thành tiền trả trước cho kỳ mới', () => {
    const d = base();
    d.transactions = [...d.transactions, pay('p9', '2026-09-20', 500_000)];
    expect(res(d).overdueLeft).toBe(0);
    expect(left(d, '2026-12')).toBe(3_500_000);
    expect(cardCredit(d, 'c', '2027-01')).toBe(0);
  });

  it('khoản góp chuyển từ giao dịch đã ghi: không bị coi là đã trả', () => {
    const d = base([swipe('s9', '2026-08-15', 1_500_000, { installmentId: 'i' }), swipe('s12', '2026-11-15', 1_000_000)]);
    d.installments = [{ ...d.installments[0], firstPeriod: '2026-09', months: 3 }];
    expect(assumedPaid(d, 'c').periods).toEqual([]);
    expect(res(d).overdueLeft).toBe(1_500_000);
  });
});
