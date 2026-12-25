/** P0-11: "còn phải trả" là một mốc riêng, không sinh khoản trả ngoài app. Dữ liệu giả. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { accountBalance, cardCredit, periodLeft, pinOnCutoff, statementPaid } from './calc';
import { markPaidOutside, outsideUnknown, undoPaidOutside } from './reserve';
import { answerCardLeft, answerOutside, leftChecks, leftView, outsideGuesses, quickUpdate, undoReview } from './marks';
import type { Account, AppData, Transaction } from './types';

const M = 1_000_000;
const P = '2026-12';
const N = '2027-01';
const D = '2026-12-10';
const at = (h: number, d = D) => Date.parse(`${d}T${String(h).padStart(2, '0')}:00:00+07:00`);
const tx = (id: string, date: string, amount: number, p: Partial<Transaction> = {}): Transaction => ({
  id, date, merchant: id, amount, myShare: amount, categoryId: 'shopping', accountId: 'card', reimbursed: 0, ...p,
});
const pay = (id: string, date: string, amount: number, p: Partial<Transaction> = {}) => tx(id, date, amount, { kind: 'transfer', accountId: 'momo', toAccountId: 'card', myShare: 0, categoryId: '', ...p });
const base = (...txs: Transaction[]): AppData => ({
  ...starterData(),
  setupPending: undefined,
  accounts: [
    { id: 'card', name: 'Thẻ', kind: 'credit', cutoffDay: 6, dueDay: 25 },
    { id: 'momo', name: 'Ví', kind: 'ewallet', balanceAdjust: 50 * M },
  ],
  transactions: txs,
});
const card = (d: AppData) => d.accounts[0];
const setCard = (d: AppData, p: Partial<Account>): AppData => ({ ...d, accounts: d.accounts.map((a) => (a.id === 'card' ? { ...a, ...p } : a)) });
const stated = (d: AppData, n: number) => setCard(d, { confirmed: { ...card(d).confirmed, [P]: n } });
const add = (d: AppData, ...t: Transaction[]): AppData => ({ ...d, transactions: [...d.transactions, ...t] });
const quick = (d: AppData, left: number, date = D, h = 10, period = P) => quickUpdate(d, { date, ts: at(h, date), balances: [], cards: [{ accountId: 'card', period, left }], checks: [] });
const left = (d: AppData, p = P) => periodLeft(d, 'card', p);
const undo = (d: AppData, i = 0) => undoReview(d, d.reviews![i].id);
const buy21 = () => base(tx('mua', '2026-11-20', 21 * M));

describe('tái hiện lỗi P0-11', () => {
  it('app 21tr → nhập còn 19tr → xác nhận sao kê 19tr: vẫn còn 19tr, không có khoản trả ngoài app', () => {
    let d = quick(buy21(), 19 * M);
    expect(left(d)).toBe(19 * M);
    expect(card(d).paidOutside).toBeUndefined();
    expect(card(d).confirmed).toBeUndefined();
    d = stated(d, 19 * M);
    expect(left(d)).toBe(19 * M);
    expect(statementPaid(d, P, 'card')).toBe(0);
  });
  it('hoàn tác lượt sau khi đã xác nhận sao kê: giữ số sao kê, không để lại khoản trả giả', () => {
    const d = undo(stated(quick(buy21(), 19 * M), 19 * M));
    expect(card(d).paidOutside).toBeUndefined();
    expect(card(d).confirmed).toEqual({ [P]: 19 * M });
    expect(left(d)).toBe(19 * M);
  });
});

describe('tách sao kê, còn phải trả, đã trả, trả ngoài app', () => {
  it('phần chênh để "chưa rõ", không thành khoản trả; ví và giao dịch không đổi', () => {
    const d0 = buy21();
    const d = quick(d0, 19 * M);
    expect(leftView(d, 'card', P)).toMatchObject({ owed: 21 * M, paid: 0, outside: 0, left: 19 * M, unknown: 2 * M, why: [], asks: [] });
    expect(d.transactions).toBe(d0.transactions);
    expect(accountBalance(d, 'momo', D)).toBe(accountBalance(d0, 'momo', D));
    expect(undo(d).accounts).toEqual(d0.accounts);
  });
  it('nhập đúng số app đang tính: không tự chốt số sao kê', () => {
    const d = quick(buy21(), 21 * M);
    expect(card(d).confirmed).toBeUndefined();
    expect(left(d)).toBe(21 * M);
  });
  it('nhập 0đ: hết nợ, xác nhận sao kê sau đó vẫn 0', () => {
    const d = stated(quick(buy21(), 0), 21 * M);
    expect(left(d)).toBe(0);
    expect(statementPaid(d, P, 'card')).toBe(0);
    expect(leftView(d, 'card', P)).toMatchObject({ unknown: 21 * M, why: [] });
  });
  it('ngân hàng báo nhiều hơn app: theo số ngân hàng, không sửa sao kê', () => {
    const d = quick(buy21(), 23 * M);
    expect(left(d)).toBe(23 * M);
    expect(card(d).confirmed).toBeUndefined();
    expect(left(add(d, pay('p', '2026-12-12', 23 * M)))).toBe(0);
  });
});

describe('lần trả so với mốc', () => {
  it('trả sau mốc trừ đúng một lần, kể cả khi xác nhận sao kê sau đó', () => {
    const d = add(quick(buy21(), 19 * M), pay('p', '2026-12-12', 4 * M));
    expect(left(d)).toBe(15 * M);
    expect(left(stated(d, 19 * M))).toBe(15 * M);
    expect(statementPaid(stated(d, 19 * M), P, 'card')).toBe(4 * M);
    expect(left(add(d, pay('q', '2026-12-13', 15 * M)))).toBe(0);
  });
  it('trả trước mốc nhập muộn: không trừ lại, và giải thích được phần chênh', () => {
    const d = add(quick(buy21(), 19 * M), pay('muon', '2026-12-08', 2 * M));
    expect(left(d)).toBe(19 * M);
    expect(leftView(d, 'card', P)).toMatchObject({ paid: 2 * M, unknown: 0, why: [] });
  });
  it('trả trước mốc nhập muộn, lớn hơn số app biết: phần dư không thành tiền trả trước cho kỳ mới', () => {
    const d = add(quick(base(tx('mua', '2026-11-20', 10 * M), tx('moi', '2026-12-08', 5 * M)), 0), pay('muon', '2026-12-09', 12 * M));
    expect(left(d)).toBe(0);
    expect(left(d, N)).toBe(5 * M);
  });
  it('đã trả một phần trước mốc: không trừ lần hai; mốc đọc số ngân hàng', () => {
    const d = quick(add(buy21(), pay('p1', '2026-12-08', 5 * M)), 16 * M);
    expect(left(d)).toBe(16 * M);
    expect(leftView(d, 'card', P)).toMatchObject({ paid: 5 * M, unknown: 0 });
    expect(left(add(d, pay('p2', '2026-12-11', 6 * M)))).toBe(10 * M);
  });
  it('trả trước cho kỳ đang quẹt đã ghi trước mốc vẫn giữ', () => {
    const d = add(base(tx('mua', '2026-11-20', 10 * M), tx('moi', '2026-12-08', 5 * M)), pay('p', '2026-12-09', 12 * M));
    expect(left(quick(d, 0), N)).toBe(3 * M);
  });
  it('cùng ngày mốc, chưa rõ: chưa trừ và hỏi; trả lời xong trừ đúng một lần hoặc không trừ', () => {
    const d = add(quick(buy21(), 19 * M), pay('p', D, 4 * M));
    expect(left(d)).toBe(19 * M);
    expect(leftView(d, 'card', P)!.asks.map((t) => t.id)).toEqual(['p']);
    const after = answerCardLeft(d, 'card', P, 'p', 'after');
    expect(left(after)).toBe(15 * M);
    expect(leftView(after, 'card', P)!.asks).toEqual([]);
    const before = answerCardLeft(after, 'card', P, 'p', 'in');
    expect(left(before)).toBe(19 * M);
    expect(leftView(before, 'card', P)!.asks).toEqual([]);
  });
  it('trả bằng nút Ghi nhận thanh toán ngay sau khi xác nhận: trừ luôn, không hỏi', () => {
    const d = add(quick(buy21(), 19 * M), pay('p', D, 19 * M, { source: `cardpay:${P}` }));
    expect(left(d)).toBe(0);
    expect(leftChecks(d)).toEqual([]);
  });
  it('trả ngoài app do người dùng xác nhận sau mốc: trừ một lần, bỏ thì về số của mốc', () => {
    const d = quick(buy21(), 19 * M);
    const x: AppData = { ...d, accounts: [markPaidOutside(card(d), P, 19 * M, '2026-12-12', at(9, '2026-12-12')), d.accounts[1]] };
    expect(left(x)).toBe(0);
    expect(left(stated(x, 19 * M))).toBe(0);
    expect(outsideUnknown(card(x), P)).toBe(0);
    expect(left({ ...x, accounts: [undoPaidOutside(card(x), P), x.accounts[1]] })).toBe(19 * M);
  });
  it('trả ngoài app có từ trước mốc: đã nằm trong mốc', () => {
    const d0 = buy21();
    const d = quick({ ...d0, accounts: [markPaidOutside(card(d0), P, 5 * M), d0.accounts[1]] }, 15 * M);
    expect(left(d)).toBe(15 * M);
    expect(leftView(d, 'card', P)).toMatchObject({ outside: 5 * M, unknown: M });
  });
});

describe('hoàn tiền về thẻ', () => {
  const back = (date: string) => tx('hoan', date, -3 * M, { refundPeriod: P });
  it('về sau mốc: trừ một lần', () => {
    const d = add(quick(buy21(), 19 * M), back('2026-12-12'));
    expect(left(d)).toBe(16 * M);
    expect(leftView(d, 'card', P)!.why).toEqual([]);
  });
  it('về trước mốc nhưng ghi muộn: không trừ lại', () => expect(left(add(quick(buy21(), 19 * M), back('2026-12-08')))).toBe(19 * M));
  it('đã ghi trước mốc: không trừ lần hai', () => expect(left(quick(add(buy21(), back('2026-12-08')), 18 * M))).toBe(18 * M));
});

describe('nhiều lần cập nhật, nhiều kỳ', () => {
  it('mốc sau thay mốc trước, lịch sử giữ đủ; hoàn tác lần giữa không đổi số đang dùng', () => {
    let d = quick(buy21(), 19 * M);
    d = add(d, pay('p', '2026-12-11', 4 * M));
    d = quick(d, 14 * M, '2026-12-12');
    expect(left(d)).toBe(14 * M);
    d = add(d, pay('q', '2026-12-13', M));
    expect(left(d)).toBe(13 * M);
    expect(card(d).leftAt![P].map((m) => m.left)).toEqual([19 * M, 14 * M]);
    expect(left(undo(d, 1))).toBe(13 * M);
    expect(left(undo(d, 0))).toBe(14 * M);
    expect(left(undo(undo(d, 0), 0))).toBe(16 * M);
  });
  it('hoàn tác giữ lần trả ghi sau đó', () => {
    const d = undo(add(quick(buy21(), 19 * M), pay('p', '2026-12-12', 4 * M)));
    expect(left(d)).toBe(17 * M);
    expect(d.transactions).toHaveLength(2);
  });
  it('mốc của một kỳ không đổi kỳ khác; trả sau mốc trừ kỳ cũ trước', () => {
    const d0 = base(tx('t11', '2026-10-20', 3 * M), tx('t12', '2026-11-20', 8 * M), tx('t1', '2026-12-08', 2 * M));
    const d = quick(d0, 5 * M);
    expect([left(d, '2026-11'), left(d), left(d, N)]).toEqual([3 * M, 5 * M, 2 * M]);
    const x = add(d, pay('p', '2026-12-12', 6 * M));
    expect([left(x, '2026-11'), left(x), left(x, N)]).toEqual([0, 2 * M, 2 * M]);
    const y = add(d, pay('p', '2026-12-12', 9 * M));
    expect([left(y, '2026-11'), left(y), left(y, N)]).toEqual([0, 0, M]);
  });
  it('trả dư chuyển từ kỳ trước đã nằm trong mốc, không trừ thêm và không mất', () => {
    const d0 = setCard(add(base(tx('t11', '2026-10-20', 3 * M), tx('t12', '2026-11-20', 8 * M)), pay('p', '2026-11-10', 3 * M)), { confirmed: { '2026-11': 2 * M } });
    expect(left(d0)).toBe(7 * M);
    expect(left(quick(d0, 7 * M))).toBe(7 * M);
    expect(cardCredit(quick(d0, 7 * M), 'card', N)).toBe(0);
  });
  it('trả nhiều hơn số còn lại: phần dư thành dư có, không mất', () => {
    const d = add(quick(buy21(), 19 * M), pay('p', '2026-12-12', 20 * M));
    expect(left(d)).toBe(0);
    expect(cardCredit(d, 'card', N)).toBe(M);
  });
});

describe('mốc mất căn cứ thì báo, không tự bỏ', () => {
  const why = (d: AppData) => leftView(d, 'card', P)!.why;
  it('sao kê mới thấp hơn số còn phải trả: tính theo sao kê và báo', () => {
    const d = stated(quick(buy21(), 19 * M), 15 * M);
    expect(left(d)).toBe(15 * M);
    expect(why(d)).toEqual(['statement']);
    expect(leftChecks(d)).toHaveLength(1);
    // Xác nhận lại là hết.
    expect(why(quick(d, 15 * M, '2026-12-11'))).toEqual([]);
  });
  it('sao kê mới trừ số đã trả ít hơn số còn: báo', () => {
    const d = quick(add(buy21(), pay('p', '2026-12-08', 5 * M)), 16 * M);
    expect(why(stated(d, 21 * M))).toEqual([]);
    expect(why(stated(d, 18 * M))).toEqual(['statement']);
  });
  it('sửa, xoá hoặc dời ngày lần trả đã nằm trong mốc: giữ số ngân hàng, báo', () => {
    const d = quick(add(buy21(), pay('p', '2026-12-08', 5 * M)), 16 * M);
    const edit = (f: (t: Transaction) => Transaction[]) => ({ ...d, transactions: d.transactions.flatMap((t) => (t.id === 'p' ? f(t) : [t])) });
    for (const x of [edit(() => []), edit((t) => [{ ...t, amount: 6 * M }]), edit((t) => [{ ...t, date: '2026-12-20' }]), edit((t) => [{ ...t, cancelled: true }])]) {
      expect(left(x)).toBe(16 * M);
      expect(why(x)).toEqual(['payment']);
    }
  });
  it('chuyển khoản mua sang trả góp sau mốc: báo xem lại', () => {
    const d = quick(base(tx('mua', '2026-11-20', 15 * M), tx('to', '2026-11-21', 6 * M)), 19 * M);
    const x: AppData = {
      ...d,
      transactions: d.transactions.map((t) => (t.id === 'to' ? { ...t, installmentId: 'g' } : t)),
      installments: [{ id: 'g', name: 'G', accountId: 'card', categoryId: 'inst-new', monthly: 2 * M, firstPeriod: P, months: 3 }],
    };
    expect(left(x)).toBe(19 * M);
    expect(why(x)).toEqual(['installment']);
  });
  it('khoản của kỳ bị dời sang kỳ khác: báo', () => {
    const d = quick(base(tx('mua', '2026-11-20', 15 * M), tx('to', '2026-11-21', 6 * M)), 19 * M);
    const x = { ...d, transactions: d.transactions.map((t) => (t.id === 'to' ? { ...t, statementPeriod: N } : t)) };
    expect(left(x)).toBe(19 * M);
    expect(why(x)).toEqual(['less']);
  });
  it('đổi ngày chốt thẻ: khoản của kỳ có mốc ở yên', () => {
    const d = quick(base(tx('mua', '2026-12-05', 21 * M)), 19 * M);
    const x = pinOnCutoff(d, setCard(d, { cutoffDay: 1 }));
    expect(left(x)).toBe(19 * M);
    expect(why(x)).toEqual([]);
  });
  it('trạng thái không phụ thuộc máy: qua JSON (sao lưu, Drive) vẫn y nguyên', () => {
    const d = add(quick(buy21(), 19 * M), pay('p', '2026-12-12', 4 * M));
    const x = JSON.parse(JSON.stringify(d)) as AppData;
    expect(left(x)).toBe(15 * M);
    expect(leftView(x, 'card', P)).toEqual(leftView(d, 'card', P));
  });
});

describe('dữ liệu cũ đã có paidOutside', () => {
  const old = (extra = 0): AppData => {
    const d = stated(setCard(buy21(), { paidOutside: { [P]: 2 * M + extra } }), 19 * M);
    return { ...d, reviews: [{ id: 'r', date: D, ts: 1, marks: [], checks: [], cards: [{ accountId: 'card', period: P, was: {}, now: { outside: 2 * M } }] }] };
  };
  it('còn dấu vết Cập nhật nhanh: nêu ra để hỏi, chưa tự sửa', () => {
    expect(outsideGuesses(old())).toEqual([{ cardId: 'card', period: P, amount: 2 * M, reviewId: 'r', date: D }]);
    expect(left(old())).toBe(17 * M);
  });
  it('trả lời "không trả": bỏ đúng phần app tự ghi, phần khác giữ', () => {
    const d = old(M);
    const x = answerOutside(d, outsideGuesses(d)[0], false, 5);
    expect(card(x).paidOutside).toEqual({ [P]: M });
    expect(outsideGuesses(x)).toEqual([]);
  });
  it('trả lời "có trả": giữ và ghi rõ nguồn', () => {
    const d = old();
    const x = answerOutside(d, outsideGuesses(d)[0], true, 5);
    expect(left(x)).toBe(17 * M);
    expect(outsideUnknown(card(x), P)).toBe(0);
    expect(outsideGuesses(x)).toEqual([]);
  });
  it('hoàn tác lượt cũ sau khi đã xác nhận sao kê: hết khoản trả giả, sao kê giữ', () => {
    const x = undo(old());
    expect(card(x).paidOutside).toBeUndefined();
    expect(left(x)).toBe(19 * M);
  });
  it('không có dấu vết: không kết luận, không xoá', () => {
    const d = { ...old(), reviews: undefined };
    expect(outsideGuesses(d)).toEqual([]);
    expect(outsideUnknown(card(d), P)).toBe(2 * M);
  });
});
