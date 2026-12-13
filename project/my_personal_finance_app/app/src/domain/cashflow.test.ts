/**
 * TASK-0021 Đợt 1 — test hồi quy theo đúng các lỗi Tèo tìm ra + điều kiện nghiệm thu.
 * Dữ liệu giả lập, không dùng dữ liệu thật.
 */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { isSettled, statement, statementPaid, budgetReport } from './calc';
import { cashflow } from './cashflow';
import { cardReserve } from './reserve';
import type { AppData, Transaction } from './types';

/** Thẻ VP: chốt ngày 1, hạn ngày 16 → quẹt 20/11 vào kỳ 2026-12, hạn 16/12. Lương ngày 25. */
function base(opts: { cash?: number; income?: number; cards?: boolean } = {}): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 8, dueDay: 25, salaryDay: 25, cashOnHand: 0 };
  d.accounts = [
    { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: opts.cash ?? 0 },
    ...(opts.cards === false ? [] : [{ id: 'vp', name: 'VPBank', kind: 'credit' as const, cutoffDay: 1, dueDay: 16 }]),
  ];
  d.budgets = opts.income ? [{ period: '2026-12', income: opts.income, lines: [] }] : [];
  d.transactions = [];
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
const payCard = (id: string, date: string, amount: number, period?: string): Transaction => ({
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

describe('Lỗi 01 — trả thẻ một phần / đủ / dư', () => {
  const setup = () => {
    const d = base({ cash: 5_000_000 });
    d.transactions = [swipe('a', '2026-11-20', 3_000_000)];
    return d;
  };
  it('sao kê 3tr, trả 1tr qua nút trả thẻ → còn 2tr, CHƯA xong', () => {
    const d = setup();
    d.transactions.push(payCard('p', '2026-12-10', 1_000_000, '2026-12'));
    expect(statementPaid(d, '2026-12', 'vp')).toBe(1_000_000);
    expect(isSettled(d, 'vp', '2026-12')).toBe(false);
    expect(cardReserve(d, d.accounts[1], '2026-12-13').left).toBe(2_000_000);
  });
  it('trả 1tr không qua nút (chuyển khoản thường) → cũng còn 2tr', () => {
    const d = setup();
    d.transactions.push(payCard('p', '2026-12-10', 1_000_000));
    expect(cardReserve(d, d.accounts[1], '2026-12-13').left).toBe(2_000_000);
  });
  it('trả đủ 3tr → xong, không còn chừa', () => {
    const d = setup();
    d.transactions.push(payCard('p', '2026-12-10', 3_000_000, '2026-12'));
    expect(isSettled(d, 'vp', '2026-12')).toBe(true);
    expect(cardReserve(d, d.accounts[1], '2026-12-13').left).toBe(0);
  });
  it('trả dư 3,5tr → kỳ xong, phần dư tính trả trước cho kỳ sau', () => {
    const d = setup();
    d.transactions.push(swipe('b', '2026-12-05', 1_000_000), payCard('p', '2026-12-10', 3_500_000, '2026-12'));
    expect(isSettled(d, 'vp', '2026-12')).toBe(true);
    expect(statementPaid(d, '2027-01', 'vp')).toBe(500_000);
    expect(cardReserve(d, d.accounts[1], '2026-12-13').left).toBe(500_000);
  });
  it('số sao kê đã xác nhận khác số app tính → trả theo số đã xác nhận', () => {
    const d = setup();
    d.accounts[1] = { ...d.accounts[1], confirmed: { '2026-12': 3_200_000 } };
    d.transactions.push(payCard('p', '2026-12-10', 3_000_000, '2026-12'));
    expect(isSettled(d, 'vp', '2026-12')).toBe(false);
    expect(cardReserve(d, d.accounts[1], '2026-12-13').left).toBe(200_000);
  });
});

describe('Lỗi 02 — dòng tiền theo ngày: hạn thẻ trước ngày lương', () => {
  it('ví 0đ, thẻ 3tr hạn 16/12, lương 10tr ngày 25/12 → thiếu 3tr ngày 16/12, hôm nay chi được 0đ', () => {
    const d = base({ cash: 0, income: 10_000_000 });
    d.transactions = [swipe('a', '2026-11-20', 3_000_000)];
    const cf = cashflow(d, '2026-12-13');
    expect(cf.shortage).toMatchObject({ date: '2026-12-16', amount: 3_000_000 });
    expect(cf.shortage!.cause).toMatchObject({ kind: 'card', label: 'VPBank' });
    expect(cf.perDay).toBe(0);
    // Dự báo cuối tháng vẫn cộng lương đúng ngày: +7tr.
    expect(cf.endOfMonth).toBe(7_000_000);
  });
  it('lương về TRƯỚC hạn thẻ → không thiếu (dự báo), nhưng hôm nay vẫn không tính lương', () => {
    const d = base({ cash: 0, income: 10_000_000 });
    d.settings = { ...d.settings, salaryDay: 15 };
    d.transactions = [swipe('a', '2026-11-20', 3_000_000)];
    const cf = cashflow(d, '2026-12-13');
    expect(cf.shortage).toBeUndefined();
    expect(cf.free).toBe(-3_000_000);
    expect(cf.perDay).toBe(0);
  });
});

describe('Lỗi 03 — tiền người khác còn nợ không phải tiền có', () => {
  const setup = () => {
    const d = base({ cash: 0 });
    // Quẹt hộ bạn 3tr (phần mình 0).
    d.transactions = [swipe('a', '2026-11-20', 3_000_000, { myShare: 0, splits: [{ person: 'lan', amount: 3_000_000, paid: 0 }] })];
    return d;
  };
  it('bạn chưa hẹn → không tính: vẫn thiếu 3tr ngày 16/12', () => {
    const cf = cashflow(setup(), '2026-12-13');
    expect(cf.shortage).toMatchObject({ date: '2026-12-16', amount: 3_000_000 });
    expect(cf.promised).toEqual([]);
  });
  it('bạn hẹn trả 15/12 → chỉ là kịch bản: số chính vẫn thiếu, kịch bản thì hết thiếu', () => {
    const d = setup();
    d.settings = { ...d.settings, promises: { lan: '2026-12-15' } };
    const cf = cashflow(d, '2026-12-13');
    expect(cf.shortage).toMatchObject({ amount: 3_000_000 });
    expect(cf.free).toBe(-3_000_000);
    expect(cf.promised).toHaveLength(1);
    expect(cf.shortageIfPromised).toBeUndefined();
  });
  it('bạn trễ hẹn → không còn trong kịch bản', () => {
    const d = setup();
    d.settings = { ...d.settings, promises: { lan: '2026-12-10' } };
    expect(cashflow(d, '2026-12-13').promised).toEqual([]);
  });
});

describe('Lỗi 04 — nợ thẻ quá hạn không bị bỏ sót', () => {
  it('kỳ hạn 16/11 chưa trả, tới 13/12 (27 ngày) vẫn còn, tính phải trả ngay hôm nay', () => {
    const d = base({ cash: 10_000_000 });
    d.transactions = [swipe('old', '2026-10-20', 3_000_000), swipe('a', '2026-11-20', 1_000_000)];
    const r = cardReserve(d, d.accounts[1], '2026-12-13');
    expect(r.periods.map((p) => [p.period, p.left, p.overdue])).toEqual([
      ['2026-11', 3_000_000, true],
      ['2026-12', 1_000_000, false],
    ]);
    const cf = cashflow(d, '2026-12-13');
    expect(cf.overdue).toBe(3_000_000);
    expect(cf.flows.find((f) => f.overdue)).toMatchObject({ date: '2026-12-13', due: '2026-11-16', amount: 3_000_000 });
  });
  it('quá hạn 3 tháng vẫn còn', () => {
    const d = base();
    d.transactions = [swipe('old', '2026-08-20', 2_000_000)];
    expect(cardReserve(d, d.accounts[1], '2026-12-13').left).toBe(2_000_000);
  });
  it('trả ngoài app → bấm "Đã trả ngoài app" (đánh dấu) thì hết', () => {
    const d = base();
    d.transactions = [swipe('old', '2026-08-20', 2_000_000)];
    d.settings = { ...d.settings, cardSettled: ['vp:2026-09'] };
    expect(cardReserve(d, d.accounts[1], '2026-12-13').left).toBe(0);
  });
  it('"Đã trả ngoài app" cho kỳ trả thiếu (số sao kê = số đã trả): tiền đã trả ở lại kỳ đó, kỳ sau không bị bớt', () => {
    const d = base();
    d.transactions = [swipe('old', '2026-10-20', 3_000_000), swipe('a', '2026-11-20', 2_000_000), payCard('p', '2026-11-15', 2_800_000)];
    expect(cardReserve(d, d.accounts[1], '2026-12-13').periods.map((x) => [x.period, x.left])).toEqual([
      ['2026-11', 200_000],
      ['2026-12', 2_000_000],
    ]);
    d.accounts[1] = { ...d.accounts[1], confirmed: { '2026-11': 2_800_000 } };
    expect(cardReserve(d, d.accounts[1], '2026-12-13').periods.map((x) => [x.period, x.left])).toEqual([['2026-12', 2_000_000]]);
  });
  it('trả trễ: tiền trả vào kỳ cũ nhất trước, như ngân hàng', () => {
    const d = base();
    d.transactions = [swipe('old', '2026-10-20', 3_000_000), swipe('a', '2026-11-20', 1_000_000), payCard('p', '2026-12-10', 3_500_000)];
    expect(statementPaid(d, '2026-11', 'vp')).toBe(3_000_000);
    expect(statementPaid(d, '2026-12', 'vp')).toBe(500_000);
  });
});

describe('Không tính trùng', () => {
  it('trả thẻ không phải chi tiêu: ngân sách không đổi, tiền rảnh không đổi', () => {
    const d = base({ cash: 5_000_000 });
    d.budgets = [{ period: '2026-12', income: 0, lines: [{ categoryId: 'shopping', limit: 2_000_000 }] }];
    // Thẻ đã dùng từ trước (kỳ 16/11 đã trả xong), giờ quẹt 1tr ở kỳ đang chạy rồi trả trước.
    d.transactions = [swipe('old', '2026-10-20', 1_000_000), payCard('p0', '2026-11-10', 1_000_000), swipe('a', '2026-12-05', 1_000_000)];
    const before = cashflow(d, '2026-12-13');
    d.transactions.push(payCard('p', '2026-12-13', 1_000_000));
    const after = cashflow(d, '2026-12-13');
    expect(after.free).toBe(before.free);
    expect(after.budgetLeft).toBe(before.budgetLeft);
    expect(budgetReport(d, '2026-12').rows.find((r) => r.categoryId === 'shopping')?.spent).toBe(1_000_000);
    expect(after.cards).toBe(0);
  });
  it('trả góp đã nằm trong sao kê: chỉ tính một lần', () => {
    const d = base();
    d.categories = [...d.categories, { id: 'inst', name: 'Góp', icon: '', kind: 'installment' }];
    d.installments = [{ id: 'i', name: 'Điện thoại', accountId: 'vp', categoryId: 'inst', monthly: 1_000_000, firstPeriod: '2026-12', months: 6 }];
    // Khoản mua gốc gắn trả góp: không vào sao kê (chỉ phần góp hằng tháng vào).
    d.transactions = [swipe('phone', '2026-11-20', 6_000_000, { installmentId: 'i' }), swipe('a', '2026-11-21', 500_000)];
    expect(statement(d, '2026-12', 'vp').total).toBe(1_500_000);
    expect(cardReserve(d, d.accounts[1], '2026-12-13').periods[0].left).toBe(1_500_000);
  });
});

describe('Không thẻ / một thẻ / nhiều thẻ', () => {
  it('không có thẻ: cố định có ngày (định kỳ 20) trước lương 25 → thiếu ngày 20', () => {
    const d = base({ cash: 1_000_000, income: 10_000_000, cards: false });
    d.budgets[0].lines = [{ categoryId: 'family', limit: 3_000_000 }];
    d.recurring = [{ id: 'r', merchant: 'Gửi mẹ', amount: 3_000_000, categoryId: 'family', accountId: 'bank', day: 20, startDate: '2026-01-01' }];
    const cf = cashflow(d, '2026-12-13');
    expect(cf.cards).toBe(0);
    expect(cf.shortage).toMatchObject({ date: '2026-12-20', amount: 2_000_000 });
    expect(cf.free).toBe(-2_000_000);
  });
  it('không thẻ, đủ tiền: có thể chi hôm nay = min(tiền rảnh, ngân sách) ÷ số ngày', () => {
    const d = base({ cash: 6_000_000, cards: false });
    d.budgets = [{ period: '2026-12', income: 0, lines: [{ categoryId: 'food', limit: 1_900_000 }] }];
    const cf = cashflow(d, '2026-12-13');
    expect(cf.daysLeft).toBe(19);
    expect(cf.limitedBy).toBe('budget');
    expect(cf.perDay).toBe(100_000);
  });
  it('2 thẻ khác hạn: báo thiếu ở hạn đầu tiên không đủ', () => {
    const d = base({ cash: 4_000_000, income: 10_000_000 });
    d.accounts.push({ id: 'shb', name: 'Shinhan', kind: 'credit', cutoffDay: 8, dueDay: 22 });
    d.transactions = [swipe('a', '2026-11-20', 3_000_000), swipe('b', '2026-12-05', 2_000_000, { accountId: 'shb' })];
    const cf = cashflow(d, '2026-12-13');
    expect(cf.flows.filter((f) => f.kind === 'card').map((f) => [f.label, f.date])).toEqual([
      ['VPBank', '2026-12-16'],
      ['Shinhan', '2026-12-22'],
    ]);
    expect(cf.shortage).toMatchObject({ date: '2026-12-22', amount: 1_000_000 });
    expect(cf.shortage!.cause.label).toBe('Shinhan');
  });
});

describe('Số thiếu theo ngày', () => {
  it('thiếu 1tr ngày 16/12, tới 22/12 thiếu dồn lên 3tr (chưa có lương) → báo 1tr ngày 16/12, nặng nhất 3tr', () => {
    const d = base({ cash: 0 });
    d.accounts.push({ id: 'shb', name: 'Shinhan', kind: 'credit', cutoffDay: 8, dueDay: 22 });
    d.transactions = [swipe('a', '2026-11-20', 1_000_000), swipe('b', '2026-12-05', 2_000_000, { accountId: 'shb' })];
    expect(cashflow(d, '2026-12-13').shortage).toMatchObject({ date: '2026-12-16', amount: 1_000_000, worst: 3_000_000 });
  });
});

describe('Chuyển tháng, chuyển năm', () => {
  it('28/12: kỳ đang quẹt hạn 16/01 năm sau vẫn được chừa; ngân sách theo tháng 12', () => {
    const d = base({ cash: 5_000_000 });
    d.transactions = [swipe('a', '2026-12-20', 2_000_000)];
    const cf = cashflow(d, '2026-12-28');
    expect(cf.daysLeft).toBe(4);
    expect(cf.flows.find((f) => f.kind === 'card')).toMatchObject({ date: '2027-01-16', period: '2027-01' });
    expect(cf.cards).toBe(2_000_000);
    // Hạn tháng sau: không trừ vào dự kiến cuối tháng 12.
    expect(cf.endOfMonth).toBe(5_000_000);
  });
  it('02/01 năm mới: kỳ cũ hạn 16/12 chưa trả → quá hạn', () => {
    const d = base({ cash: 5_000_000 });
    d.transactions = [swipe('a', '2026-11-20', 2_000_000)];
    const cf = cashflow(d, '2027-01-02');
    expect(cf.month).toBe('2027-01');
    expect(cf.overdue).toBe(2_000_000);
  });
});

describe('Sửa / xoá giao dịch', () => {
  it('sửa số tiền khoản quẹt → số chừa đổi theo; xoá → hết', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-11-20', 3_000_000)];
    expect(cashflow(d, '2026-12-13').cards).toBe(3_000_000);
    d.transactions = [{ ...d.transactions[0], amount: 2_000_000, myShare: 2_000_000 }];
    expect(cashflow(d, '2026-12-13').cards).toBe(2_000_000);
    d.transactions = [];
    expect(cashflow(d, '2026-12-13').cards).toBe(0);
  });
  it('xoá khoản trả thẻ → kỳ lại còn nợ', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-11-20', 3_000_000), payCard('p', '2026-12-10', 3_000_000, '2026-12')];
    expect(cashflow(d, '2026-12-13').cards).toBe(0);
    d.transactions = d.transactions.filter((t) => t.id !== 'p');
    expect(cashflow(d, '2026-12-13').cards).toBe(3_000_000);
  });
});

describe('Giữ nguyên dữ liệu cũ', () => {
  it('dữ liệu cũ không có trường mới (confirmed, forCard) vẫn tính được; đánh dấu "đã trả" cũ vẫn giữ', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-11-20', 3_000_000)];
    d.settings = { ...d.settings, cardSettled: ['vp:2026-12'] };
    expect(cashflow(d, '2026-12-13').cards).toBe(0);
    expect(() => cashflow({ ...starterData(), setupPending: undefined } as AppData, '2026-12-13')).not.toThrow();
  });
});
