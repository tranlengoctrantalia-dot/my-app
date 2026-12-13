/**
 * TASK-0021 Đợt 2.1 — test hồi quy theo review của Tèo (commit aa1c88f).
 * Dữ liệu giả lập.
 */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { cardCredit, cashCheck, firstCardPeriod, periodLeft, statement } from './calc';
import { cashflow } from './cashflow';
import { moneyEvents } from './insights';
import { cardReserve, markPaidOutside, undoPaidOutside } from './reserve';
import type { AppData, Transaction } from './types';

/** Thẻ VP: chốt ngày 1, hạn ngày 16 → quẹt 20/11 vào kỳ 2026-12 (hạn 16/12). */
function base(cash = 10_000_000): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 8, dueDay: 25, salaryDay: 25, cashOnHand: 0 };
  d.accounts = [
    { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: cash },
    { id: 'vp', name: 'VPBank', kind: 'credit', cutoffDay: 1, dueDay: 16 },
  ];
  d.budgets = [];
  d.transactions = [];
  d.installments = [];
  return d;
}
const swipe = (id: string, date: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  date,
  merchant: id,
  amount,
  myShare: amount,
  categoryId: 'shopping',
  accountId: 'vp',
  reimbursed: 0,
  ...extra,
});
const pay = (id: string, date: string, amount: number, period?: string): Transaction => ({
  id,
  date,
  merchant: 'Trả thẻ',
  amount,
  myShare: 0,
  categoryId: 'other',
  accountId: 'bank',
  toAccountId: 'vp',
  reimbursed: 0,
  kind: 'transfer',
  ...(period ? { source: `cardpay:${period}` } : {}),
});
const TODAY = '2026-12-13';
const vp = (d: AppData) => d.accounts.find((a) => a.id === 'vp')!;
const setVp = (d: AppData, patch: Partial<AppData['accounts'][number]>) => {
  d.accounts = d.accounts.map((a) => (a.id === 'vp' ? { ...a, ...patch } : a));
};

describe('P0-1 Một số phải trả cho mọi màn (ưu tiên sao kê đã xác nhận)', () => {
  it('khối thẻ = màn Thẻ (cashCheck) = Sắp tới (Tổng quan) = Dòng tiền', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-11-20', 3_000_000), pay('p', '2026-12-05', 1_000_000, '2026-12')];
    setVp(d, { confirmed: { '2026-12': 3_250_000 } });
    const want = 2_250_000;
    expect(periodLeft(d, 'vp', '2026-12')).toBe(want);
    expect(cardReserve(d, vp(d), TODAY).periods.find((p) => p.period === '2026-12')!.left).toBe(want);
    expect(cashCheck(d, '2026-12', TODAY, 'vp').toPay).toBe(want);
    const up = moneyEvents(d, '2026-12', { card: 'Thẻ', salary: 'Lương' }).find((x) => x.kind === 'card');
    expect(up?.amount).toBe(want);
    const cf = cashflow(d, TODAY);
    expect(cf.flows.filter((f) => f.kind === 'card' && f.period === '2026-12').reduce((a, f) => a + f.amount, 0)).toBe(want);
  });
});

describe('P0-2 Trả ngoài app tách khỏi số sao kê', () => {
  it('ghi trả ngoài app: kỳ xong, số sao kê giữ nguyên, ví không đổi; hoàn tác được', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-10-20', 3_000_000), pay('p', '2026-11-15', 2_000_000)];
    setVp(d, { confirmed: { '2026-11': 3_100_000 } });
    const cash = cashflow(d, TODAY).cash;
    expect(periodLeft(d, 'vp', '2026-11')).toBe(1_100_000);

    setVp(d, markPaidOutside(vp(d), '2026-11', 1_100_000));
    expect(vp(d).confirmed!['2026-11']).toBe(3_100_000);
    expect(periodLeft(d, 'vp', '2026-11')).toBe(0);
    expect(cardReserve(d, vp(d), TODAY).left).toBe(0);
    expect(cashflow(d, TODAY).cash).toBe(cash);

    setVp(d, undoPaidOutside(vp(d), '2026-11'));
    expect(periodLeft(d, 'vp', '2026-11')).toBe(1_100_000);
  });

  it('khoản trả sau đó trong app không bị "nuốt" vào kỳ đã trả ngoài app', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-10-20', 3_000_000), swipe('b', '2026-11-20', 1_000_000)];
    setVp(d, markPaidOutside(vp(d), '2026-11', 3_000_000));
    d.transactions.push(pay('p', '2026-12-10', 1_000_000));
    expect(periodLeft(d, 'vp', '2026-11')).toBe(0);
    expect(periodLeft(d, 'vp', '2026-12')).toBe(0);
  });
});

describe('P0-3 Số dư có giữ qua nhiều kỳ', () => {
  it('trả dư 2tr → qua kỳ không có giao dịch → trừ dần vào các sao kê sau', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-11-20', 1_000_000), pay('p', '2026-12-10', 3_000_000, '2026-12')];
    let r = cardReserve(d, vp(d), TODAY);
    expect(r.left).toBe(0);
    expect(r.credit).toBe(2_000_000);
    // Kỳ 2027-01 (quẹt 02/12–01/01) không có gì; quẹt 500k ngày 10/01 → kỳ 2027-02.
    d.transactions.push(swipe('b', '2027-01-10', 500_000));
    r = cardReserve(d, vp(d), '2027-01-20');
    expect(r.left).toBe(0);
    expect(r.credit).toBe(1_500_000);
    // Tháng sau quẹt thêm 2tr → còn nợ 500k, hết dư có.
    d.transactions.push(swipe('c', '2027-02-10', 2_000_000));
    r = cardReserve(d, vp(d), '2027-02-20');
    expect(r.left).toBe(500_000);
    expect(r.credit).toBe(0);
  });

  it('số sao kê xác nhận thấp hơn số đã trả → phần dư thành dư có', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-11-20', 3_000_000), pay('p', '2026-12-10', 3_000_000)];
    setVp(d, { confirmed: { '2026-12': 2_800_000 } });
    expect(cardCredit(d, 'vp', '2027-01')).toBe(200_000);
  });

  it('dư có trừ vào trả góp các kỳ sau', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-11-20', 1_000_000), pay('p', '2026-12-10', 2_500_000, '2026-12')];
    d.installments = [{ id: 'i', name: 'Laptop', accountId: 'vp', categoryId: 'inst-i', monthly: 1_000_000, firstPeriod: '2027-01', months: 3 }];
    const r = cardReserve(d, vp(d), TODAY);
    // Kỳ đang quẹt 2027-01 có 1tr trả góp → dư có đã trả hết, còn 500k cho các kỳ sau.
    expect(r.periods.find((p) => p.period === '2027-01')).toBeUndefined();
    expect(r.credit).toBe(500_000);
  });
});

describe('P0-4 Không giới hạn 36 tháng', () => {
  it('khoản quẹt 4 năm trước chưa trả vẫn là nợ quá hạn', () => {
    const d = base();
    d.transactions = [swipe('old', '2022-11-20', 700_000)];
    expect(firstCardPeriod(d, 'vp', '2027-01')).toBe('2022-12');
    const r = cardReserve(d, vp(d), TODAY);
    expect(r.periods[0]).toMatchObject({ period: '2022-12', left: 700_000, overdue: true });
    expect(r.overdueLeft).toBe(700_000);
  });
  it('đã trả đủ từ lâu thì không hiện', () => {
    const d = base();
    d.transactions = [swipe('old', '2022-11-20', 700_000), pay('p', '2022-12-10', 700_000)];
    expect(cardReserve(d, vp(d), TODAY).left).toBe(0);
  });
});

describe('P1 Tách quá hạn / trong tháng / đã chốt / toàn bộ', () => {
  it('quá hạn, cần trả trong tháng, kỳ đang quẹt tách riêng', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-10-20', 400_000), swipe('b', '2026-11-20', 2_000_000), swipe('c', '2026-12-05', 300_000)];
    const r = cardReserve(d, vp(d), TODAY);
    expect(r.overdueLeft).toBe(400_000);
    expect(r.monthLeft).toBe(2_000_000);
    expect(r.closedLeft).toBe(2_400_000);
    expect(r.left).toBe(2_700_000);
  });
});

describe('P1-13 Thiếu tiền bắt buộc ≠ thiếu để dành', () => {
  const withSaving = (cash: number) => {
    const d = base(cash);
    d.categories = [...d.categories.filter((c) => c.id !== 'saving'), { id: 'saving', name: 'Tiết kiệm', kind: 'fixed', icon: '💰' } as AppData['categories'][number]];
    d.budgets = [{ period: '2026-12', income: 0, lines: [{ categoryId: 'saving', limit: 1_000_000 }] }];
    d.transactions = [swipe('a', '2026-11-20', 2_000_000)];
    return d;
  };
  it('đủ trả thẻ, thiếu cho để dành → chỉ báo thiếu để dành', () => {
    const cf = cashflow(withSaving(2_500_000), TODAY);
    expect(cf.shortage).toBeUndefined();
    expect(cf.savingShort?.amount).toBe(500_000);
  });
  it('không đủ trả thẻ → báo thiếu bắt buộc, không báo để dành', () => {
    const cf = cashflow(withSaving(1_500_000), TODAY);
    expect(cf.shortage).toMatchObject({ amount: 500_000, date: '2026-12-16' });
    expect(cf.shortage!.cause.kind).toBe('card');
    expect(cf.savingShort).toBeUndefined();
  });
  it('số sao kê mà app tính vẫn hiện trên sao kê (không bị thay bằng số đã trả)', () => {
    const d = withSaving(5_000_000);
    expect(statement(d, '2026-12', 'vp').total).toBe(2_000_000);
  });
});
