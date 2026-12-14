/**
 * TASK-0021 Đợt 3b — "Mua được không?": 8 tình huống đã thống nhất với Tèo. Dữ liệu giả lập.
 */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { buyAccounts, canBuy, canInstall, withPurchase } from './canbuy';
import { periodOf, statement } from './calc';
import type { AppData, Transaction } from './types';

const TODAY = '2026-12-14';

/** Thẻ A chốt 1, hạn 16 (kỳ đang quẹt 12 → hạn 16/01). Ngân sách: ăn uống 500k, mua sắm 2tr, cố định 3tr. */
function base(cash: number, extra: Partial<AppData> = {}): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 8, dueDay: 25, salaryDay: 25, cashOnHand: 0 };
  d.accounts = [
    { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: cash },
    { id: 'cc', name: 'Thẻ A', kind: 'credit', cutoffDay: 1, dueDay: 16 },
  ];
  d.budgets = [
    {
      period: '2026-12',
      income: 0,
      lines: [
        { categoryId: 'food', limit: 500_000 },
        { categoryId: 'shopping', limit: 2_000_000 },
        { categoryId: 'family', limit: 3_000_000 },
      ],
    },
  ];
  d.transactions = [];
  d.installments = [];
  return { ...d, ...extra };
}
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

describe('Mua được không — 8 tình huống', () => {
  it('1. Cà phê 50k, ăn uống còn 415k nhưng tiền thật không đủ trả thẻ đến hạn → Chưa nên mua (xét dòng tiền, không chỉ ngân sách)', () => {
    // Tiền 3.410.000 − ăn 85k = 3.325.000; chi cố định 3tr (hôm nay) + thẻ kỳ 12 hạn 16/12 300k → dư 25k. Mua 50k → thiếu 25k ngày 16/12.
    const d = base(3_410_000);
    d.transactions = [tx('an', '2026-12-02', 85_000), tx('the', '2026-11-20', 300_000, { accountId: 'cc', categoryId: 'shopping' })];
    const r = canBuy(d, TODAY, { amount: 50_000, categoryId: 'food', accountId: 'bank' });
    expect(r.before.catLeft).toBe(415_000);
    expect(r.after.catLeft).toBe(365_000);
    expect(r.before.shortage).toBeUndefined();
    expect(r.after.shortage).toMatchObject({ date: '2026-12-16', amount: 25_000 });
    expect(r).toMatchObject({ verdict: 'no', reason: 'short' });
  });

  it('1b. Cùng khoản cà phê, đủ tiền → Mua được; có thể chi hôm nay giảm đúng 50k', () => {
    const d = base(10_000_000);
    d.transactions = [tx('an', '2026-12-02', 85_000)];
    const r = canBuy(d, TODAY, { amount: 50_000, categoryId: 'food', accountId: 'bank' });
    expect(r).toMatchObject({ verdict: 'ok', reason: 'ok' });
    expect(r.before.spendable - r.after.spendable).toBe(50_000);
  });

  it('2. Quẹt 500k vượt trần thẻ (trần 1tr, đã quẹt 700k) → Cân nhắc vì vượt trần', () => {
    const d = base(10_000_000);
    d.accounts[1] = { ...d.accounts[1], spendCap: 1_000_000 };
    d.transactions = [tx('q', '2026-12-05', 700_000, { accountId: 'cc', categoryId: 'shopping' })];
    const r = canBuy(d, TODAY, { amount: 500_000, categoryId: 'shopping', accountId: 'cc' });
    expect(r.before.capLeft).toBe(300_000);
    expect(r.after.capLeft).toBe(-200_000);
    expect(r).toMatchObject({ verdict: 'consider', reason: 'cap', card: true, due: '2027-01-16' });
  });

  it('3. Mua 1tr bằng thẻ, mình chịu 500k → ngân sách giảm 500k, nợ thẻ tăng 1tr', () => {
    const d = base(10_000_000);
    const r = canBuy(d, TODAY, { amount: 1_000_000, categoryId: 'shopping', accountId: 'cc', myShare: 500_000 });
    expect(r.before.catLeft! - r.after.catLeft!).toBe(500_000);
    const p = periodOf(TODAY, 1);
    const sim = withPurchase(d, TODAY, { amount: 1_000_000, categoryId: 'shopping', accountId: 'cc', myShare: 500_000 });
    expect(statement(sim, p, 'cc').total - statement(d, p, 'cc').total).toBe(1_000_000);
    expect(r.verdict).toBe('ok');
  });

  it('4. Trả góp 12 tháng 12tr → dự báo từng tháng 1tr, 12 kỳ liên tiếp', () => {
    const d = base(10_000_000);
    const r = canBuy(d, TODAY, { amount: 12_000_000, categoryId: 'shopping', accountId: 'cc', months: 12 });
    expect(r.monthly).toHaveLength(12);
    expect(r.monthly!.every((m) => m.amount === 1_000_000 && m.mine === 1_000_000)).toBe(true);
    expect(r.monthly![0]).toMatchObject({ period: '2027-01', due: '2027-01-16' });
    expect(r.monthly![11]).toMatchObject({ period: '2027-12' });
    // Trả góp không ăn hết ngân sách mua sắm tháng này một lần.
    expect(r.after.catLeft).toBe(r.before.catLeft);
  });

  it('5. Có hoàn tiền đang chờ → không cộng vào tiền khả dụng', () => {
    const withRefund = base(3_250_000);
    withRefund.transactions = [tx('m', '2026-12-03', 400_000, { refund: { amount: 400_000, status: 'pending', date: '2026-12-20' } })];
    const without = base(3_250_000);
    without.transactions = [tx('m', '2026-12-03', 400_000)];
    const a = canBuy(withRefund, TODAY, { amount: 100_000, categoryId: 'food', accountId: 'bank' });
    const b = canBuy(without, TODAY, { amount: 100_000, categoryId: 'food', accountId: 'bank' });
    expect(a.after.spendable).toBe(b.after.spendable);
    expect(a.after.shortage).toEqual(b.after.shortage);
    expect(a.verdict).toBe(b.verdict);
  });

  it('6. Bạn hẹn trả 500k ngày 15/12 → không tính vào kết luận, chỉ ở kịch bản riêng', () => {
    // Tiền 1,9tr − 1tr (bữa chung) = 900k; thẻ hạn 16/12: 800k. Mua 300k → thiếu 200k ngày 16/12; Lan trả 500k ngày 15/12 thì đủ.
    const d = base(1_900_000);
    d.budgets[0].lines = d.budgets[0].lines.filter((l) => l.categoryId !== 'family');
    d.settings = { ...d.settings, promises: { lan: '2026-12-15' } };
    d.transactions = [
      tx('chung', '2026-12-01', 1_000_000, { myShare: 500_000, splits: [{ person: 'lan', amount: 500_000, paid: 0 }] }),
      tx('the', '2026-11-20', 800_000, { accountId: 'cc', categoryId: 'shopping' }),
    ];
    const r = canBuy(d, TODAY, { amount: 300_000, categoryId: 'shopping', accountId: 'bank' });
    expect(r.before.shortage).toBeUndefined();
    expect(r.after.shortage).toMatchObject({ date: '2026-12-16', amount: 200_000 });
    expect(r.verdict).toBe('no');
    // Nếu Lan trả đúng hẹn thì đủ.
    expect(r.after.shortageIfPromised).toBeUndefined();
  });

  it('6b. Không ai hẹn trả → kịch bản hẹn trả giống như thường (không báo "nếu trả đúng hẹn thì đủ")', () => {
    const d = base(100_000);
    d.budgets[0].lines = d.budgets[0].lines.filter((l) => l.categoryId !== 'family');
    d.transactions = [tx('the', '2026-10-20', 400_000, { accountId: 'cc', categoryId: 'shopping' })];
    const r = canBuy(d, TODAY, { amount: 50_000, categoryId: 'food', accountId: 'bank' });
    expect(r.after.shortageIfPromised).toEqual(r.after.shortage);
  });

  it('7. Người không dùng thẻ → không có lựa chọn thẻ, không trả góp', () => {
    const d = base(5_000_000);
    d.accounts = d.accounts.filter((a) => a.kind !== 'credit');
    expect(buyAccounts(d).some((a) => a.kind === 'credit')).toBe(false);
    expect(canInstall(d, 'bank')).toBe(false);
    const r = canBuy(d, TODAY, { amount: 1_200_000, categoryId: 'shopping', accountId: 'bank', months: 12 });
    expect(r.card).toBe(false);
    expect(r.monthly).toBeUndefined();
    expect(r.before.catLeft! - r.after.catLeft!).toBe(1_200_000);
  });

  it('8. Đã thiếu tiền trước khi mua → báo mức thiếu trước và sau', () => {
    const d = base(100_000);
    d.budgets[0].lines = d.budgets[0].lines.filter((l) => l.categoryId !== 'family');
    d.transactions = [tx('the', '2026-10-20', 400_000, { accountId: 'cc', categoryId: 'shopping' })];
    const r = canBuy(d, TODAY, { amount: 50_000, categoryId: 'food', accountId: 'bank' });
    expect(r.before.shortage).toMatchObject({ date: TODAY, amount: 300_000 });
    expect(r.after.shortage).toMatchObject({ date: TODAY, amount: 350_000 });
    expect(r).toMatchObject({ verdict: 'no', reason: 'shortWorse' });
    expect([r.before.deficit, r.after.deficit]).toEqual([300_000, 350_000]);
  });

  it('8b. Đã thiếu, mua trả góp bằng thẻ → mức thiếu nhiều nhất tăng theo kỳ góp đầu (hạn thẻ sau này)', () => {
    const d = base(100_000);
    d.budgets[0].lines = d.budgets[0].lines.filter((l) => l.categoryId !== 'family');
    d.transactions = [tx('the', '2026-10-20', 400_000, { accountId: 'cc', categoryId: 'shopping' })];
    const r = canBuy(d, TODAY, { amount: 1_200_000, categoryId: 'shopping', accountId: 'cc', months: 12 });
    expect(r.before.shortage?.amount).toBe(r.after.shortage?.amount);
    expect(r.after.deficit - r.before.deficit).toBe(100_000);
    expect(r.reason).toBe('shortWorse');
  });

  it('vượt ngân sách danh mục nhưng đủ tiền bắt buộc → Cân nhắc, không phải Chưa nên mua', () => {
    const d = base(10_000_000);
    const r = canBuy(d, TODAY, { amount: 600_000, categoryId: 'food', accountId: 'bank' });
    expect(r).toMatchObject({ verdict: 'consider', reason: 'cat' });
    expect(r.after.catLeft).toBe(-100_000);
  });

  it('không lưu gì vào dữ liệu khi giả lập', () => {
    const d = base(10_000_000);
    const snap = JSON.stringify(d);
    canBuy(d, TODAY, { amount: 600_000, categoryId: 'food', accountId: 'cc', months: 6 });
    expect(JSON.stringify(d)).toBe(snap);
  });
});
