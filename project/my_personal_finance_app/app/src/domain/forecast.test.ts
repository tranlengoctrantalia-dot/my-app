/**
 * TASK-0021 Đợt 3c — dự báo nhiều tháng dùng chung: ngày trả khoản cố định + giả định, thiếu hôm nay,
 * thử cân đối (không ghi giao dịch), lịch trả góp. Dữ liệu giả lập.
 */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { cashflow } from './cashflow';
import { assumedFixed, balanceLevers, forecast, installmentSchedule, shortToday, installmentSummary, simulate } from './forecast';
import type { AppData, Transaction } from './types';

const TODAY = '2026-12-14';

/** Ngân sách mỗi tháng: lương 10tr ngày 25, ăn uống 500k, cố định "family" 3tr (chưa có ngày trả). Thẻ A chốt 1, hạn 16. */
function base(cash: number): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 8, dueDay: 25, salaryDay: 25, cashOnHand: 0 };
  d.accounts = [
    { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: cash },
    { id: 'cc', name: 'Thẻ A', kind: 'credit', cutoffDay: 1, dueDay: 16 },
  ];
  d.budgets = [
    {
      period: '2026-12',
      income: 10_000_000,
      lines: [
        { categoryId: 'food', limit: 500_000 },
        { categoryId: 'family', limit: 3_000_000 },
      ],
    },
  ];
  d.recurring = [];
  d.transactions = [];
  d.installments = [];
  return d;
}
const withDay = (d: AppData, day: number): AppData => ({ ...d, categories: d.categories.map((c) => (c.id === 'family' ? { ...c, dueDay: day } : c)) });
const tx = (id: string, date: string, amount: number, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  date,
  merchant: id,
  amount,
  myShare: amount,
  categoryId: 'food',
  accountId: 'bank',
  reimbursed: 0,
  ...extra,
});

describe('3c: ngày trả khoản cố định', () => {
  it('chưa có ngày → tháng này chừa ngay hôm nay, tháng sau trả ngay sau ngày lương (25), ghi rõ là giả định', () => {
    const d = base(10_000_000);
    const fixed = cashflow(d, TODAY).flows.find((f) => f.kind === 'fixed');
    expect(fixed).toMatchObject({ date: TODAY, assumed: true });
    const fc = forecast(d, TODAY, '2027-01');
    expect(fc.flows.find((f) => f.kind === 'fixed' && f.month === '2027-01')).toMatchObject({ date: '2027-01-26', assumed: true });
    expect(assumedFixed(fc).map((x) => x.categoryId)).toEqual(['family']);
  });

  it('đặt ngày 20 ở danh mục → đúng ngày 20 mỗi tháng, hết giả định', () => {
    const d = withDay(base(10_000_000), 20);
    const fc = forecast(d, TODAY, '2027-01');
    const fixed = fc.flows.filter((f) => f.kind === 'fixed');
    expect(fixed.map((f) => f.date)).toEqual(['2026-12-20', '2027-01-20']);
    expect(fixed.every((f) => !f.assumed)).toBe(true);
    expect(assumedFixed(fc)).toEqual([]);
  });

  it('ngày đã qua trong tháng (vd. ngày 5, chưa trả) → chừa ngay hôm nay, không giả định', () => {
    const d = withDay(base(10_000_000), 5);
    expect(cashflow(d, TODAY).flows.find((f) => f.kind === 'fixed')).toMatchObject({ date: TODAY });
    expect(cashflow(d, TODAY).flows.find((f) => f.kind === 'fixed')?.assumed).toBeUndefined();
  });
});

describe('3c: thiếu hôm nay ưu tiên, thiếu nhiều nhất để ở chi tiết', () => {
  it('tiền 2tr, cố định 3tr chưa có ngày → thiếu hôm nay 1tr', () => {
    const fc = forecast(base(2_000_000), TODAY, '2027-01');
    expect(shortToday(fc)).toMatchObject({ date: TODAY, amount: 1_000_000 });
  });

  it('cùng số nhưng cố định trả ngày 20 → hôm nay không thiếu; sắp thiếu 1tr ngày 20/12', () => {
    const fc = forecast(withDay(base(2_000_000), 20), TODAY, '2027-01');
    expect(shortToday(fc)).toBeUndefined();
    expect(fc.firstShort).toMatchObject({ date: '2026-12-20', amount: 1_000_000 });
  });

  it('thiếu hôm nay nhỏ, thiếu nhiều nhất lớn hơn ở ngày sau → tách riêng', () => {
    const d = base(2_000_000);
    d.transactions = [tx('q', '2026-12-03', 4_000_000, { accountId: 'cc', categoryId: 'shopping' })];
    // Hôm nay thiếu 1tr (cố định), 16/01 thẻ 4tr — nhưng lương 25/12 +10tr về trước → không thiếu thêm.
    const fc = forecast(d, TODAY, '2027-01');
    expect(shortToday(fc)?.amount).toBe(1_000_000);
    expect(fc.worstShort?.date).toBe(TODAY);
  });
});

describe('3c: thử cân đối — chỉ mô phỏng, kết luận chính không cộng', () => {
  it('hoàn tiền đang chờ 400k: có trong phương án, không có trong kết luận chính', () => {
    const d = base(2_000_000);
    d.transactions = [tx('h', '2026-12-10', 400_000, { categoryId: 'shopping', refund: { amount: 400_000, status: 'pending', date: '2026-12-10' } })];
    const levers = balanceLevers(d, TODAY);
    const refund = levers.find((l) => l.key === 'refund');
    // 3d.5: chưa có ngày dự kiến → không tự giả định hôm nay; người dùng bấm "Hôm nay" mới tính.
    expect(refund).toMatchObject({ amount: 400_000, status: 'undated' });
    expect(refund!.date).toBeUndefined();
    const main = forecast(d, TODAY, '2027-01');
    expect(shortToday(simulate(d, TODAY, '2027-01', [refund!]))!.amount).toBe(shortToday(main)!.amount);
    const sim = simulate(d, TODAY, '2027-01', [{ ...refund!, date: TODAY }]);
    expect(shortToday(sim)!.amount).toBe(shortToday(main)!.amount - 400_000);
    // Không ghi giao dịch: dữ liệu giữ nguyên.
    expect(d.transactions).toHaveLength(1);
  });

  it('lương chưa xác nhận → phương án "lương về", cộng đúng phần còn lại', () => {
    const d = base(2_000_000);
    const late = '2026-12-28';
    const levers = balanceLevers(d, late);
    const sal = levers.find((l) => l.key === 'salary');
    expect(sal).toMatchObject({ amount: 10_000_000, date: late });
    const sim = simulate(d, late, '2027-01', [sal!]);
    expect(shortToday(sim)).toBeUndefined();
  });
});

describe('3c: lịch trả góp theo tháng đến hạn', () => {
  it('1tr × 3 kỳ từ kỳ 12 (hạn 16/12, chưa tới hạn) + phí 100k kỳ đầu → 3 tháng, kỳ 1/3…3/3', () => {
    const d = base(10_000_000);
    d.installments = [{ id: 'i1', name: 'Máy', accountId: 'cc', categoryId: 'shopping', monthly: 1_000_000, firstPeriod: '2026-12', months: 3, fee: 100_000 }];
    const s = installmentSchedule(d, TODAY);
    expect(s.map((m) => [m.month, m.total])).toEqual([
      ['2026-12', 1_100_000],
      ['2027-01', 1_000_000],
      ['2027-02', 1_000_000],
    ]);
    expect(s.map((m) => m.items[0].k)).toEqual([1, 2, 3]);
    expect(s[0].items[0]).toMatchObject({ n: 3, due: '2026-12-16' });
  });

  it('kỳ đã qua hạn không hiện; khoản chưa rõ số kỳ → tối đa 12 tháng', () => {
    const d = base(10_000_000);
    d.installments = [
      { id: 'old', name: 'Cũ', accountId: 'cc', categoryId: 'shopping', monthly: 500_000, firstPeriod: '2026-06', months: 8 },
      { id: 'open', name: 'Mở', accountId: 'cc', categoryId: 'shopping', monthly: 200_000, firstPeriod: '2026-12', months: null },
    ];
    const s = installmentSchedule(d, TODAY);
    const old = s.flatMap((m) => m.items.filter((x) => x.inst.id === 'old'));
    expect(old.map((x) => x.k)).toEqual([7, 8]);
    expect(s.flatMap((m) => m.items.filter((x) => x.inst.id === 'open'))).toHaveLength(12);
  });
});

describe('3d — tóm tắt lịch trả góp', () => {
  const m = (month: string, total: number, open = false) => ({ month, total, items: [{ inst: {} as never, amount: total, k: 1, n: open ? null : 6, due: `${month}-16` }] });

  it('đang góp, tháng giảm, số giảm, còn góp, tháng kết thúc', () => {
    const s = installmentSummary([m('2026-12', 4_830_113), m('2027-01', 4_830_113), m('2027-02', 2_784_000), m('2027-09', 2_784_000)] as never);
    expect(s).toMatchObject({ month: '2026-12', now: 4_830_113, end: '2027-09' });
    expect(s?.drop).toEqual({ month: '2027-02', amount: 2_046_113, rest: 2_784_000 });
  });

  it('không giảm giữa chừng → kết thúc tháng sau kỳ cuối; có khoản chưa rõ số kỳ → chưa rõ ngày kết thúc', () => {
    expect(installmentSummary([m('2026-12', 1_000), m('2027-01', 1_000)] as never)).toMatchObject({ end: '2027-01', drop: { month: '2027-02', rest: 0 } });
    expect(installmentSummary([m('2026-12', 1_000, true)] as never)?.end).toBeUndefined();
    expect(installmentSummary([])).toBeUndefined();
  });
});
