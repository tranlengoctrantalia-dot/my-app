/**
 * TASK-0021 Đợt 3b — "Mua được không?": 8 tình huống đã thống nhất với Tèo. Dữ liệu giả lập.
 */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { buyAccounts, canBuy, canInstall, withPurchase } from './canbuy';
import { periodOf, statement } from './calc';
import type { AppData, Transaction } from './types';

const TODAY = '2026-12-14';

/** Thẻ A chốt 1, hạn 16 (kỳ đang quẹt 12 → hạn 16/01). Ngân sách mỗi tháng: lương 10tr ngày 25, ăn uống 500k, mua sắm 2tr, cố định 3tr. */
function base(cash: number, extra: Partial<AppData> = {}, income = 10_000_000): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 8, dueDay: 25, salaryDay: 25, cashOnHand: 0 };
  d.accounts = [
    { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: cash },
    { id: 'cc', name: 'Thẻ A', kind: 'credit', cutoffDay: 1, dueDay: 16 },
  ];
  d.budgets = [
    {
      period: '2026-12',
      income,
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
    expect(r.before.firstShort).toBeUndefined();
    expect(r.after.firstShort).toMatchObject({ date: '2026-12-16', amount: 25_000 });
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
    expect(a.after.firstShort).toEqual(b.after.firstShort);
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
    expect(r.before.firstShort).toBeUndefined();
    expect(r.after.firstShort).toMatchObject({ date: '2026-12-16', amount: 200_000 });
    expect(r.verdict).toBe('no');
    // Nếu Lan trả đúng hẹn thì đủ.
    expect(r.after.ifPromisedShort).toBeUndefined();
  });

  it('6b. Không ai hẹn trả → kịch bản hẹn trả giống như thường (không báo "nếu trả đúng hẹn thì đủ")', () => {
    const d = base(100_000);
    d.budgets[0].lines = d.budgets[0].lines.filter((l) => l.categoryId !== 'family');
    d.transactions = [tx('the', '2026-10-20', 400_000, { accountId: 'cc', categoryId: 'shopping' })];
    const r = canBuy(d, TODAY, { amount: 50_000, categoryId: 'food', accountId: 'bank' });
    expect(r.after.ifPromisedShort).toEqual(r.after.firstShort);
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
    expect(r.before.firstShort).toMatchObject({ date: TODAY, amount: 300_000 });
    expect(r.after.firstShort).toMatchObject({ date: TODAY, amount: 350_000 });
    expect(r).toMatchObject({ verdict: 'no', reason: 'shortWorse' });
    expect([r.before.deficit, r.after.deficit]).toEqual([300_000, 350_000]);
  });

  it('8b. Đang thiếu hôm nay, trả góp kỳ đầu hạn 16/01 (sau lương 25/12) → mức thiếu nhiều nhất giữ nguyên, vẫn đỏ, và báo nghĩa vụ tăng', () => {
    const d = base(100_000);
    d.budgets[0].lines = d.budgets[0].lines.filter((l) => l.categoryId !== 'family');
    d.transactions = [tx('the', '2026-10-20', 400_000, { accountId: 'cc', categoryId: 'shopping' })];
    const r = canBuy(d, TODAY, { amount: 1_200_000, categoryId: 'shopping', accountId: 'cc', months: 12 });
    expect(r.before.firstShort?.amount).toBe(r.after.firstShort?.amount);
    expect(r.after.deficit).toBe(r.before.deficit);
    expect(r).toMatchObject({ verdict: 'no', reason: 'shortWorse' });
    // 3c: mức thiếu nhiều nhất không đổi nhưng nghĩa vụ vẫn tăng 100k/tháng × 12 kỳ → phải báo.
    expect(r.added).toEqual({ kind: 'inst', perMonth: 100_000, months: 12, from: '2027-01-16', to: '2027-12-16', total: 1_200_000 });
  });

  it('3c. Nghĩa vụ tăng thêm: quẹt thẻ một lần → cộng vào hạn thẻ; trả bằng tiền → trừ ngay', () => {
    const d = base(10_000_000);
    expect(canBuy(d, TODAY, { amount: 50_000, categoryId: 'food', accountId: 'cc' }).added).toEqual({ kind: 'card', amount: 50_000, due: '2027-01-16' });
    expect(canBuy(d, TODAY, { amount: 50_000, categoryId: 'food', accountId: 'bank' }).added).toEqual({ kind: 'cash', amount: 50_000 });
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

describe('3b.1 — dự báo nhiều tháng, tách ngày thiếu đầu tiên / lớn nhất', () => {
  it('Tèo: tiền 4,5tr, cố định 3tr/tháng, thu nhập 0, trả góp 12tr / 12 tháng → không được xanh', () => {
    const d = base(4_500_000, {}, 0);
    d.budgets[0].lines = [{ categoryId: 'family', limit: 3_000_000 }];
    const r = canBuy(d, TODAY, { amount: 12_000_000, categoryId: 'shopping', accountId: 'cc', months: 12 });
    expect(r.verdict).not.toBe('ok');
    expect(r.verdict).toBe('no');
    // Dự báo đủ dài tới kỳ góp cuối (kỳ 12/2027, hạn 16/12/2027).
    expect(r.until).toBe('2027-12');
    expect(r.monthly).toHaveLength(12);
    // Tháng 1: 4,5tr − 3tr (12/2026) − 3tr (1/2027) → thiếu từ 01/01 (cố định), chưa có khoản mua đã thiếu.
    expect(r.before.firstShort).toMatchObject({ date: '2027-01-01' });
    expect(r.after.deficit).toBeGreaterThan(r.before.deficit);
  });

  it('cùng khoản trả góp, có lương 10tr/tháng → trả đủ 12 kỳ, không thiếu ngày nào → Mua được', () => {
    const d = base(4_500_000);
    d.budgets[0].lines = [{ categoryId: 'family', limit: 3_000_000 }];
    const r = canBuy(d, TODAY, { amount: 12_000_000, categoryId: 'shopping', accountId: 'cc', months: 12 });
    expect(r.after.firstShort).toBeUndefined();
    expect(r.verdict).toBe('ok');
    expect(r.monthly!.every((m) => m.end !== undefined && m.end > 0)).toBe(true);
  });

  it('ngày thiếu đầu tiên và ngày thiếu lớn nhất tách riêng, mỗi số đi với đúng ngày của nó', () => {
    // Tiền 100k; thẻ quá hạn 400k (hôm nay, thiếu 300k); kỳ 12 hạn 16/12 thêm 1tr (thiếu 1,3tr) ; lương 25/12.
    const d = base(100_000);
    d.budgets[0].lines = [];
    d.transactions = [tx('a', '2026-10-20', 400_000, { accountId: 'cc' }), tx('b', '2026-11-20', 1_000_000, { accountId: 'cc' })];
    const r = canBuy(d, TODAY, { amount: 10_000, categoryId: 'food', accountId: 'bank' });
    expect(r.before.firstShort).toMatchObject({ date: TODAY, amount: 300_000 });
    expect(r.before.worstShort).toMatchObject({ date: '2026-12-16', amount: 1_300_000 });
  });

  it('quẹt thẻ 50k: cuối tháng không giảm (tiền chưa ra khỏi tài khoản) nhưng nghĩa vụ tháng sau tăng đúng 50k', () => {
    const d = base(10_000_000);
    const r = canBuy(d, TODAY, { amount: 50_000, categoryId: 'food', accountId: 'cc' });
    // Ngân sách ăn tiêu đã coi như tiêu hết nên phần 50k này không trừ thêm; tiền ra khi trả thẻ (16/01).
    expect(r.after.endOfMonth - r.before.endOfMonth).toBe(50_000);
    expect(r.after.nextMonthDue - r.before.nextMonthDue).toBe(50_000);
    // Cộng cả hai thì không đổi: không cộng trùng, không mất.
    expect(r.after.endOfMonth - r.after.nextMonthDue).toBe(r.before.endOfMonth - r.before.nextMonthDue);
  });

  it('cảnh báo vượt bình quân ngày chỉ để tham khảo, không đổi kết luận', () => {
    const d = base(10_000_000);
    // Ăn uống 500k, còn 18 ngày (14→31/12) → bình quân ~27k/ngày. Mua 100k → vượt.
    const r = canBuy(d, TODAY, { amount: 100_000, categoryId: 'food', accountId: 'bank' });
    expect(r.pace).toMatchObject({ allowance: 27_000, over: 73_000 });
    expect(r.verdict).toBe('ok');
  });
});

describe('3d — hạn mức tín dụng (Tèo tái hiện: tiền 100tr, hạn mức 100k, quẹt 500k vẫn báo Mua được)', () => {
  const withLimit = (limit: number) => {
    const d = base(100_000_000);
    d.accounts[1] = { ...d.accounts[1], creditLimit: limit };
    return d;
  };

  it('mua thường: quẹt 500k, hạn mức 100k → Chưa nên mua, vượt 400k', () => {
    const r = canBuy(withLimit(100_000), TODAY, { amount: 500_000, categoryId: 'shopping', accountId: 'cc' });
    expect(r).toMatchObject({ verdict: 'no', reason: 'limit' });
    expect(r.before.limitLeft).toBe(100_000);
    expect(r.after.limitLeft).toBe(-400_000);
  });

  it('trả góp: tính đủ gốc, không chỉ kỳ góp đầu (12tr / 12 tháng, hạn mức 5tr)', () => {
    const r = canBuy(withLimit(5_000_000), TODAY, { amount: 12_000_000, categoryId: 'shopping', accountId: 'cc', months: 12 });
    expect(r).toMatchObject({ verdict: 'no', reason: 'limit' });
    expect(r.after.limitLeft).toBe(-7_000_000);
  });

  it('quẹt hộ: mình chịu 100k nhưng quẹt 500k → vẫn trừ đủ 500k hạn mức', () => {
    const r = canBuy(withLimit(300_000), TODAY, { amount: 500_000, categoryId: 'shopping', accountId: 'cc', myShare: 100_000 });
    expect(r).toMatchObject({ verdict: 'no', reason: 'limit' });
    expect(r.after.limitLeft).toBe(-200_000);
  });

  it('dư nợ và trả góp các kỳ sau đã chiếm hạn mức → hạn mức khả dụng ước tính trừ cả hai', () => {
    const d = withLimit(10_000_000);
    d.transactions = [tx('q', '2026-12-05', 2_000_000, { accountId: 'cc', categoryId: 'shopping' })];
    d.installments = [{ id: 'i1', name: 'TG', accountId: 'cc', categoryId: 'installment', monthly: 1_000_000, firstPeriod: '2027-01', months: 6, principal: 6_000_000 }];
    const r = canBuy(d, TODAY, { amount: 1_500_000, categoryId: 'shopping', accountId: 'cc' });
    expect(r.before.limitLeft).toBe(2_000_000);
    expect(r.after.limitLeft).toBe(500_000);
    expect(r.reason).not.toBe('limit');
  });

  it('vừa đủ hạn mức → không chặn; thẻ chưa nhập hạn mức → không xét; trả bằng tiền → không xét', () => {
    expect(canBuy(withLimit(500_000), TODAY, { amount: 500_000, categoryId: 'shopping', accountId: 'cc' }).reason).toBe('ok');
    const none = canBuy(base(100_000_000), TODAY, { amount: 500_000, categoryId: 'shopping', accountId: 'cc' });
    expect(none.before.limitLeft).toBeUndefined();
    expect(none.reason).toBe('ok');
    expect(canBuy(withLimit(100_000), TODAY, { amount: 500_000, categoryId: 'shopping', accountId: 'bank' }).before.limitLeft).toBeUndefined();
  });
});
