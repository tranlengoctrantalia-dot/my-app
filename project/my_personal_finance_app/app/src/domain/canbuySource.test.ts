/** TASK-0021 P0-10 — kiểm tra nguồn trả, tiền mục tiêu, thẻ. Số giả. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { canBuy, type BuyInput } from './canbuy';
import type { AppData, Goal, Transaction } from './types';

const M = 1_000_000;
const TODAY = '2027-01-05';
const tx = (id: string, date: string, amount: number, x: Partial<Transaction> = {}): Transaction => ({ id, date, merchant: id, amount, myShare: amount, categoryId: 'food', accountId: 'A', reimbursed: 0, ...x });
const fund = (m: number, x: Partial<Goal['deposits'][number]> = { at: 'A' }): Goal => ({ id: 'q', name: 'Quỹ', target: 50 * M, flexible: true, deposits: [{ date: '2026-12-01', amount: m * M, ...x }] });
/** Ví A, ví B (triệu); thẻ chốt 1 hạn 16. Không ngân sách, không nghĩa vụ. */
const make = (a: number, b?: number, x: Partial<AppData> = {}): AppData =>
  ({
    ...starterData(),
    setupPending: undefined,
    budgets: [],
    installments: [],
    recurring: [],
    transactions: [],
    goals: [],
    accounts: [
      { id: 'A', name: 'Ví A', kind: 'ewallet', balanceAdjust: a * M },
      ...(b === undefined ? [] : [{ id: 'B', name: 'Ví B', kind: 'bank', balanceAdjust: b * M }]),
      { id: 'cc', name: 'Thẻ', kind: 'credit', cutoffDay: 1, dueDay: 16, creditLimit: 20 * M },
    ],
    ...x,
  }) as AppData;
const buy = (d: AppData, amount: number, x: Partial<BuyInput> = {}) => canBuy(d, TODAY, { amount, categoryId: 'food', accountId: 'A', ...x });

describe('P0-10 bốn tình huống của Tèo', () => {
  it('ví 10, mua 12: Chưa nên mua, thiếu 2', () => {
    expect(buy(make(10), 12 * M)).toMatchObject({ verdict: 'no', reason: 'source', gap: { had: 0, added: 2 * M } });
  });
  it('ví A 2, ví B 10, chọn A mua 5: A thiếu 3, gợi ý đổi sang B, không tự đổi', () => {
    const r = buy(make(2, 10), 5 * M);
    expect(r).toMatchObject({ verdict: 'no', reason: 'source', gap: { added: 3 * M }, switchTo: [{ id: 'B', name: 'Ví B' }] });
    expect(r.after.sourceLeft).toBe(-3 * M);
    expect(buy(make(2, 10), 5 * M, { accountId: 'B' })).toMatchObject({ verdict: 'ok' });
  });
  it('ví 10, giữ mục tiêu 3, mua 9: cần đánh đổi 2', () => {
    expect(buy(make(10, undefined, { goals: [fund(3)] }), 9 * M)).toMatchObject({ verdict: 'consider', reason: 'goal', gap: { had: 0, added: 2 * M } });
  });
  it('ví 10, mua đúng 10, không nghĩa vụ: đủ, còn 0', () => {
    const r = buy(make(10), 10 * M);
    expect(r).toMatchObject({ verdict: 'ok', reason: 'ok' });
    expect([r.after.sourceLeft, r.after.endOfMonth]).toEqual([0, 0]);
  });
});

describe('P0-10 biên ±1đ', () => {
  it('số dư nguồn', () => {
    expect([10 * M - 1, 10 * M, 10 * M + 1].map((v) => buy(make(10), v).verdict)).toEqual(['ok', 'ok', 'no']);
    expect(buy(make(10), 10 * M + 1).gap).toEqual({ had: 0, added: 1 });
  });
  it('tiền mục tiêu', () => {
    const d = make(10, undefined, { goals: [fund(3)] });
    expect([7 * M - 1, 7 * M, 7 * M + 1, 10 * M, 10 * M + 1].map((v) => buy(d, v).reason)).toEqual(['ok', 'ok', 'goal', 'goal', 'source']);
    expect(buy(d, 7 * M + 1).gap).toEqual({ had: 0, added: 1 });
  });
  it('hạn mức tín dụng', () => {
    const d = make(100);
    expect([20 * M, 20 * M + 1].map((v) => buy(d, v, { accountId: 'cc' }).reason)).toEqual(['ok', 'limit']);
  });
  it('nghĩa vụ tương lai: nợ thẻ 4 hạn 16/01', () => {
    const d = make(10, undefined, { transactions: [tx('q', '2026-12-10', 4 * M, { accountId: 'cc' })] });
    expect([6 * M, 6 * M + 1].map((v) => buy(d, v).reason)).toEqual(['ok', 'short']);
    expect(buy(d, 6 * M + 1).gap).toEqual({ had: 0, added: 1 });
  });
});

describe('P0-10 nhiều nguồn', () => {
  it('không cộng ví khác, không cộng hạn mức thẻ vào tiền mặt; không ví nào đủ thì không gợi ý', () => {
    const r = buy(make(3, 4), 5 * M);
    expect(r).toMatchObject({ verdict: 'no', reason: 'source', gap: { added: 2 * M } });
    expect(r.switchTo).toBeUndefined();
  });
  it('ví kia đủ tiền nhưng là tiền mục tiêu: không gợi ý', () => {
    expect(buy(make(2, 6, { goals: [fund(3, { at: 'B' })] }), 5 * M).switchTo).toBeUndefined();
  });
  it('tổng còn thừa nhưng ví được chọn đang giữ tiền mục tiêu: đánh đổi ở ví đó, gợi ý ví kia', () => {
    expect(buy(make(5, 10, { goals: [fund(4)] }), 3 * M)).toMatchObject({ verdict: 'consider', reason: 'goal', gap: { added: 2 * M }, switchTo: [{ id: 'B' }] });
  });
  it('đổi nguồn mà vẫn thiếu khoản bắt buộc thì không gợi ý', () => {
    const d = make(1, 6, { transactions: [tx('q', '2026-12-10', 4 * M, { accountId: 'cc' })] });
    expect(buy(d, 5 * M).switchTo).toBeUndefined();
  });
  it('nguồn chưa nhập số dư: chưa biết, không ghi Mua được', () => {
    const d = make(10);
    d.accounts.push({ id: 'S', name: 'Sổ', kind: 'bank' });
    expect(buy(d, M, { accountId: 'S' })).toMatchObject({ verdict: 'consider', reason: 'srcUnknown' });
  });
  it('chưa nhập ví nào: so với tiền ở Cài đặt; chưa nhập cả hai thì chưa biết', () => {
    const d = make(0);
    d.accounts[0] = { id: 'A', name: 'Ví A', kind: 'ewallet' };
    d.settings = { ...d.settings, cashOnHand: 10 * M };
    expect([10 * M, 10 * M + 1].map((v) => buy(d, v).reason)).toEqual(['ok', 'source']);
    expect(buy(d, 4 * M).after.endOfMonth).toBe(6 * M);
    d.settings = { ...d.settings, cashOnHand: 0 };
    expect(buy(d, 1).reason).toBe('srcUnknown');
  });
});

describe('P0-10 thiếu sẵn và thiếu thêm', () => {
  it('ví đã âm trước khi mua', () => {
    expect(buy(make(-1, 0), 2 * M)).toMatchObject({ reason: 'source', gap: { had: M, added: 2 * M } });
  });
  it('đã thiếu tiền thẻ trước khi mua', () => {
    const d = make(3, undefined, { transactions: [tx('q', '2026-12-10', 4 * M, { accountId: 'cc' })] });
    expect(buy(d, M)).toMatchObject({ verdict: 'no', reason: 'shortWorse', gap: { had: M, added: M } });
  });
  it('tiền mục tiêu đã lớn hơn số dư từ trước', () => {
    expect(buy(make(2, undefined, { goals: [fund(3)] }), M)).toMatchObject({ reason: 'goal', gap: { had: M, added: M } });
  });
});

describe('P0-10 ứng hộ, trả góp, thẻ, hoàn tiền', () => {
  it('ứng hộ: phải đủ trả cả giao dịch, không chỉ phần mình', () => {
    expect(buy(make(2), 3 * M, { myShare: M })).toMatchObject({ verdict: 'no', reason: 'source', gap: { added: M } });
    expect(buy(make(3), 3 * M, { myShare: 0 })).toMatchObject({ verdict: 'ok' });
    expect(buy(make(100), 21 * M, { accountId: 'cc', myShare: M })).toMatchObject({ reason: 'limit' });
  });
  it('thẻ còn hạn mức nhưng tới hạn sao kê không đủ tiền: Chưa nên mua', () => {
    const r = buy(make(5), 6 * M, { accountId: 'cc' });
    expect(r).toMatchObject({ verdict: 'no', reason: 'short', due: '2027-02-16', gap: { had: 0, added: M } });
    expect(buy(make(5), 5 * M, { accountId: 'cc' }).verdict).toBe('ok');
  });
  it('thẻ: tiền mục tiêu không được coi là tiền trả sao kê', () => {
    const d = make(5, undefined, { goals: [fund(2)] });
    expect(buy(d, 3 * M, { accountId: 'cc' }).verdict).toBe('ok');
    expect(buy(d, 4 * M, { accountId: 'cc' })).toMatchObject({ verdict: 'no', reason: 'short', shortByGoal: true, gap: { added: M } });
  });
  it('trả góp: xét hết các kỳ, không chỉ kỳ đầu', () => {
    expect(buy(make(11), 12 * M, { accountId: 'cc', months: 12 })).toMatchObject({ verdict: 'no', reason: 'short', gap: { added: M } });
    expect(buy(make(12), 12 * M, { accountId: 'cc', months: 12 }).verdict).toBe('ok');
  });
  it('tiền hoàn chưa về không bù cho nguồn trả', () => {
    const d = make(2, undefined, { transactions: [tx('ao', '2026-12-20', 0)] });
    d.transactions[0] = { ...tx('ao', '2026-12-20', 3 * M), refund: { status: 'pending', amount: 3 * M, date: '2026-12-21', approved: '2026-12-22', expect: '2027-01-10' } } as Transaction;
    d.accounts[0].balanceAdjust = 5 * M;
    expect(buy(d, 3 * M)).toMatchObject({ reason: 'source', gap: { added: M } });
  });
  it('thiếu khoản bắt buộc chỉ vì đang giữ mục tiêu: vẫn Chưa nên mua, ghi rõ lý do', () => {
    const d = make(10, undefined, { goals: [fund(3)], transactions: [tx('q', '2026-12-10', 5 * M, { accountId: 'cc' })] });
    expect(buy(d, 4 * M)).toMatchObject({ verdict: 'no', reason: 'short', shortByGoal: true, gap: { had: 0, added: 2 * M } });
    expect(buy(d, 6 * M).shortByGoal).toBeUndefined();
  });
  it('mục tiêu chưa rõ nơi giữ làm đổi số phải đánh đổi: hiện hai kịch bản', () => {
    const r = buy(make(10, undefined, { goals: [fund(3, { opening: true })] }), 9 * M);
    expect(r.reason).toBe('verify');
    expect(r.scenarios!.map((s) => [s.verdict, s.gap?.added])).toEqual([['ok', undefined], ['consider', 2 * M]]);
    expect(buy(make(10, undefined, { goals: [fund(3, { opening: true })] }), 12 * M)).toMatchObject({ verdict: 'no', reason: 'source' });
  });
  it('mua thử không đổi dữ liệu', () => {
    const d = make(2, 10, { goals: [fund(1)] });
    const copy = structuredClone(d);
    for (const x of [{}, { accountId: 'B' }, { accountId: 'cc' }, { accountId: 'cc', months: 6 }]) buy(d, 5 * M, x);
    expect(d).toEqual(copy);
  });
});
