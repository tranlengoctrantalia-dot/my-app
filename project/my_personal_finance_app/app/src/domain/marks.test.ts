/** TASK-0023: đối soát số dư. Dữ liệu giả. Số thứ tự theo bảng nghiệm thu 23.8. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { accountBalance, balanceAnchor, incomeIn, netWorth } from './calc';
import { answerScope, confirmBalance, gapCauses, gapOf, accountState, linkReceipt, marksOf, openAsks, patchMark, quickUpdate, undoMark, undoReview, unlinkReceipt } from './marks';
import { matchRows, planImport, withImport } from './match';
import { setPaid, undoReceipt } from './split';
import { heldForGoals } from './goalMoney';
import type { AppData, Transaction } from './types';

const M = 1_000_000;
const D = '2026-12-10';
const at = (h: number, d = D) => Date.parse(`${d}T${String(h).padStart(2, '0')}:00:00+07:00`);
const tx = (id: string, date: string, amount: number, p: Partial<Transaction> = {}): Transaction => ({
  id, date, merchant: id, amount, myShare: amount, categoryId: 'food', accountId: 'momo', reimbursed: 0, ...p,
});
const base = (txs: Transaction[] = []): AppData => ({
  ...starterData(),
  setupPending: undefined,
  accounts: [
    { id: 'card', name: 'Thẻ', kind: 'credit', cutoffDay: 1, dueDay: 25 },
    { id: 'momo', name: 'MoMo', kind: 'ewallet' },
    { id: 'bank', name: 'NH', kind: 'bank' },
  ],
  transactions: txs,
});
const mark = (d: AppData, amount: number, date = D, ts = at(9, date), id = 'momo') => confirmBalance(d, { accountId: id, balance: amount, date, ts });
const add = (d: AppData, ...t: Transaction[]): AppData => ({ ...d, transactions: [...d.transactions, ...t] });
const put = (d: AppData, t: Transaction): AppData => ({ ...d, transactions: d.transactions.map((x) => (x.id === t.id ? t : x)) });
const bal = (d: AppData, id = 'momo', day = D) => accountBalance(d, id, day);
const lent = (id: string, date: string, amount: number, p: Partial<Transaction> = {}) =>
  tx(id, date, amount, { kind: 'lend', categoryId: 'lend', myShare: 0, splits: [{ person: 'p1', amount, paid: 0 }], ...p });
const repay = (t: Transaction, amount: number, date: string, ts: number): Transaction => ({ ...t, splits: [setPaid(t.splits![0], amount, date, ts)] });

describe('mốc số dư', () => {
  it('1-4, 15: 10tr → chi cũ không trừ → chi mới còn 9,5 → xác nhận 9, chênh 500k riêng → hoàn tác đúng 9,5', () => {
    let d = mark(base(), 10 * M);
    expect(bal(d)).toBe(10 * M);
    d = add(d, tx('cu', '2026-12-08', 2 * M));
    expect(bal(d)).toBe(10 * M);
    d = add(d, tx('moi', '2026-12-11', 500_000));
    expect(bal(d, 'momo', '2026-12-11')).toBe(9_500_000);
    const n = d.transactions.length;
    const before = d;
    d = mark(d, 9 * M, '2026-12-12', at(9, '2026-12-12'));
    expect(bal(d, 'momo', '2026-12-12')).toBe(9 * M);
    expect(gapOf(d, 'momo')).toMatchObject({ gap: -500_000, left: -500_000, state: 'open' });
    expect(d.transactions).toHaveLength(n);
    expect(incomeIn(d, '2026-12')).toBe(0);
    d = undoMark(d, 'momo', marksOf(d, 'momo').at(-1)!.id!);
    expect(bal(d, 'momo', '2026-12-12')).toBe(9_500_000);
    expect(d.accounts).toEqual(before.accounts);
  });

  it('hoàn tác mốc đầu tiên: ví về đúng chưa theo dõi', () => {
    const d0 = base();
    const d = mark(d0, 10 * M);
    expect(undoMark(d, 'momo', marksOf(d, 'momo')[0].id!).accounts).toEqual(d0.accounts);
  });

  it('13: sửa / xoá khoản cũ đã phản ánh không đổi số dư mới', () => {
    const d = mark(base([tx('cu', '2026-12-08', 2 * M)]), 10 * M);
    expect(bal(put(d, tx('cu', '2026-12-08', 5 * M)))).toBe(10 * M);
    expect(bal({ ...d, transactions: [] })).toBe(10 * M);
  });

  it('14: cùng ngày, có trước lúc xác nhận thì đã phản ánh; thêm sau thì hỏi, chi vẫn trừ, thu chưa cộng', () => {
    let d = mark(base([tx('sang', D, 100_000)]), 10 * M);
    expect(bal(d)).toBe(10 * M);
    expect(openAsks(d, D)).toEqual([]);
    d = add(d, tx('chi', D, 500_000), tx('thu', D, M, { kind: 'income', categoryId: 'other-in' }));
    expect(bal(d)).toBe(9_500_000);
    expect(openAsks(d, D).map((a) => a.txId).sort()).toEqual(['chi', 'thu']);
    const ask = (id: string) => openAsks(d, D).find((a) => a.txId === id)!;
    d = answerScope(d, 'momo', ask('chi').key, 'in');
    d = answerScope(d, 'momo', ask('thu').key, 'after');
    expect(bal(d)).toBe(11 * M);
    expect(openAsks(d, D)).toEqual([]);
  });

  it('19: nhiều mốc một ngày, trả lời theo đúng mốc, hoàn tác về mốc trước', () => {
    let d = mark(base(), 10 * M, D, at(8));
    d = add(d, tx('a', D, M));
    d = mark(d, 9 * M, D, at(12));
    expect(gapOf(d, 'momo')).toMatchObject({ gap: 0, state: 'none' });
    d = add(d, tx('b', D, 2 * M));
    d = answerScope(d, 'momo', openAsks(d, D)[0].key, 'after');
    expect(bal(d)).toBe(7 * M);
    d = undoMark(d, 'momo', marksOf(d, 'momo').at(-1)!.id!);
    expect(bal(d)).toBe(7 * M);
  });

  it('19: xác nhận bổ sung cho ngày cũ không đè mốc mới hơn', () => {
    let d = mark(base(), 10 * M);
    d = confirmBalance(d, { accountId: 'momo', balance: 3 * M, date: '2026-12-05', ts: at(20), endOfDay: true });
    expect(bal(d)).toBe(10 * M);
    expect(marksOf(d, 'momo').map((m) => m.amount)).toEqual([3 * M, 10 * M]);
    expect(gapOf(d, 'momo')?.gap).toBe(7 * M);
  });

  it('số cuối ngày trên sao kê: ghi bù khoản cùng ngày đó không trừ lần nữa', () => {
    let d = confirmBalance(base(), { accountId: 'momo', balance: 10 * M, date: D, ts: at(20, '2026-12-12'), endOfDay: true });
    d = add(d, tx('bu', D, M));
    expect(bal(d, 'momo', '2026-12-12')).toBe(10 * M);
    expect(openAsks(d, '2026-12-12')).toEqual([]);
  });

  it('12: 30 ngày không ghi gì, xác nhận lại dùng được ngay', () => {
    let d = mark(base(), 10 * M, '2026-11-10');
    expect(accountState(d, 'momo', D).state).toBe('stale');
    d = mark(d, 4 * M, D);
    expect(bal(d)).toBe(4 * M);
    expect(gapOf(d, 'momo')?.gap).toBe(-6 * M);
    const id = marksOf(d, 'momo').at(-1)!.id!;
    d = patchMark(d, 'momo', id, { later: true });
    expect(gapOf(d, 'momo')?.state).toBe('later');
    d = patchMark(d, 'momo', id, { later: undefined });
    expect(gapOf(d, 'momo')?.state).toBe('open');
  });

  it('chênh tự nhỏ lại khi ghi khoản thiếu trước mốc, số dư giữ nguyên', () => {
    let d = mark(mark(base(), 10 * M, '2026-12-01'), 9 * M);
    expect(gapOf(d, 'momo')?.gap).toBe(-M);
    d = add(d, tx('quen', '2026-12-05', M));
    expect(gapOf(d, 'momo')).toMatchObject({ gap: 0, state: 'none' });
    expect(bal(d)).toBe(9 * M);
  });
});

describe('tiền người khác trả lại', () => {
  const start = () => mark(base([lent('vay', '2026-12-01', 3 * M)]), 10 * M);

  it('6: nhận trước mốc, ghi vào app sau mốc: không cộng lần nữa', () => {
    const d = start();
    const x = put(d, repay(d.transactions[0], M, '2026-12-09', at(20)));
    expect(bal(x)).toBe(10 * M);
  });
  it('7: nhận mới sau mốc: cộng đúng một lần', () => {
    const d = start();
    const x = put(d, repay(d.transactions[0], M, '2026-12-11', at(9, '2026-12-11')));
    expect(bal(x, 'momo', '2026-12-11')).toBe(11 * M);
  });
  it('cùng ngày mốc, ghi sau: hỏi, chưa cộng; trả lời "nhận sau" thì cộng một lần', () => {
    const d = start();
    let x = put(d, repay(d.transactions[0], M, D, at(20)));
    expect(bal(x)).toBe(10 * M);
    x = answerScope(x, 'momo', openAsks(x, D)[0].key, 'after');
    expect(bal(x)).toBe(11 * M);
  });
  it('sửa bớt số đã trả từ trước mốc: số dư đã xác nhận không đổi', () => {
    const d = mark(base([repay(lent('vay', '2026-12-01', 3 * M), 2 * M, '2026-12-05', at(9, '2026-12-05'))]), 10 * M);
    const x = put(d, repay(d.transactions[0], M, '2026-12-11', at(9, '2026-12-11')));
    expect(bal(x, 'momo', '2026-12-11')).toBe(10 * M);
  });
  it('ghi ví nhận: khoản quẹt thẻ được trả vào MoMo, không tự về ngân hàng', () => {
    let d = mark(mark(base([lent('the', '2026-12-01', M, { accountId: 'card' })]), 10 * M), 5 * M, D, at(9), 'bank');
    const t = repay(d.transactions[0], M, '2026-12-11', at(9, '2026-12-11'));
    t.splits![0].log![0].to = 'momo';
    d = put(d, t);
    expect([bal(d, 'momo', '2026-12-11'), bal(d, 'bank', '2026-12-11')]).toEqual([11 * M, 5 * M]);
  });
  it('nối với khoản Thu đã ghi: ví cộng một lần, thu nhập không tính, bỏ nối thì như cũ', () => {
    let d = start();
    d = put(d, repay(d.transactions[0], M, '2026-12-11', 77));
    d = add(d, tx('thu', '2026-12-11', M, { kind: 'income', categoryId: 'other-in' }));
    expect(bal(d, 'momo', '2026-12-11')).toBe(12 * M);
    const x = linkReceipt(d, { person: 'p1', ts: 77, incomeId: 'thu' });
    expect(bal(x, 'momo', '2026-12-11')).toBe(11 * M);
    expect(incomeIn(x, '2026-12')).toBe(0);
    expect(x.transactions).toHaveLength(2);
    expect(unlinkReceipt(x, 'thu')).toEqual(d);
  });
  it('nối khoản Thu đã phản ánh: lần trả ghi muộn cũng không cộng; số tiền khác nhau thì không nối', () => {
    let d = mark(base([lent('vay', '2026-12-01', 3 * M), tx('thu', D, M, { kind: 'income', categoryId: 'other-in' })]), 10 * M);
    d = put(d, repay(d.transactions[0], M, '2026-12-11', 77));
    expect(bal(linkReceipt(d, { person: 'p1', ts: 77, incomeId: 'thu' }), 'momo', '2026-12-12')).toBe(10 * M);
    const k = put(d, tx('thu', D, 2 * M, { kind: 'income' }));
    expect(linkReceipt(k, { person: 'p1', ts: 77, incomeId: 'thu' })).toBe(k);
  });
  it('xoá lần nhận đã nối: khoản Thu trở lại, tiền không mất', () => {
    let d = start();
    d = add(put(d, repay(d.transactions[0], M, '2026-12-11', 77)), tx('thu', '2026-12-11', M, { kind: 'income' }));
    d = linkReceipt(d, { person: 'p1', ts: 77, incomeId: 'thu' });
    for (const t of undoReceipt(d.transactions, 'p1', 77)) d = put(d, t);
    expect(bal(unlinkReceipt(d, 'thu'), 'momo', '2026-12-11')).toBe(11 * M);
  });
});

describe('chuyển tiền, mục tiêu, thẻ', () => {
  const two = () => mark(mark(base(), 10 * M), 5 * M, D, at(9), 'bank');
  it('8: chuyển 2tr, tổng tiền không đổi, kể cả cùng ngày chưa trả lời', () => {
    for (const date of [D, '2026-12-11']) {
      const d = add(two(), tx('ck', date, 2 * M, { kind: 'transfer', toAccountId: 'bank' }));
      expect(netWorth(d, '2026-12-11').total).toBe(15 * M);
      expect(bal(d, 'momo', '2026-12-11')).toBe(8 * M);
    }
  });
  it('9, 10: để 2tr trong ví cho mục tiêu: số dư giữ nguyên, tháng sau vẫn giữ 2tr', () => {
    const d: AppData = { ...two(), goals: [{ id: 'g', name: 'G', target: 9 * M, deposits: [{ date: D, amount: 2 * M, at: 'momo' }] }] };
    expect(bal(d)).toBe(10 * M);
    expect(heldForGoals(d, D).est).toBe(2 * M);
    expect(heldForGoals(d, '2027-02-01').est).toBe(2 * M);
  });
  it('11: hoàn tiền về thẻ không phải tiền mặt', () => {
    const d = add(two(), tx('hoan', '2026-12-11', -M, { accountId: 'card' }));
    expect(netWorth(d, '2026-12-11').total).toBe(15 * M);
  });
});

describe('nhập, sao lưu, đồng bộ', () => {
  it('5: nhập cùng sao kê hai lần không cộng / trừ thêm', () => {
    let d = mark(base(), 10 * M);
    const rows = (k: string) => [tx(`${k}1`, '2026-12-11', 500_000, { merchant: 'Quán A', source: `ai:file:${k}` }), tx(`${k}2`, '2026-12-11', M, { kind: 'income', merchant: 'Lê B', source: `ai:file:${k}` })];
    const load = (k: string) => {
      const r = rows(k);
      const m = matchRows(d, r);
      d = withImport(d, planImport(d, r.map((t, i) => ({ tx: t, checked: !m[i].match })), 1));
    };
    load('x');
    const once = bal(d, 'momo', '2026-12-11');
    expect(once).toBe(10_500_000);
    load('y');
    expect(bal(d, 'momo', '2026-12-11')).toBe(once);
  });
  it('16, 17: lưu rồi mở lại giữ mốc, chênh, phạm vi; không nhân đôi', () => {
    let d = add(mark(mark(base(), 10 * M, '2026-12-01'), 9 * M), tx('c', D, M));
    d = answerScope(d, 'momo', openAsks(d, D)[0].key, 'in');
    const back: AppData = JSON.parse(JSON.stringify(JSON.parse(JSON.stringify(d))));
    expect(marksOf(back, 'momo')).toEqual(marksOf(d, 'momo'));
    expect(new Set(marksOf(back, 'momo').map((m) => m.id)).size).toBe(2);
    expect(gapOf(back, 'momo')).toEqual(gapOf(d, 'momo'));
    expect(bal(back)).toBe(9 * M);
  });
  it('18: tắt mở nhóm tính năng không đổi số', () => {
    const d = mark(base([lent('vay', '2026-12-01', M)]), 10 * M);
    const off = { ...d, settings: { ...d.settings, modules: { card: false, split: false, goals: false, installment: false } } };
    expect(bal(off)).toBe(bal(d));
  });
  it('20: thiếu lịch sử vẫn dùng số đã xác nhận; ví chưa nhập thì báo thiếu dữ liệu', () => {
    const d = mark(base(), 10 * M);
    expect(bal(d)).toBe(10 * M);
    expect(accountState(d, 'momo', D).state).toBe('confirmed');
    expect(accountState(d, 'bank', D).state).toBe('missing');
  });
  it('mốc bản cũ: số giữ nguyên khi mở, xác nhận lại rồi hoàn tác về đúng mốc cũ', () => {
    const d0 = base([tx('a', D, M)]);
    d0.accounts[1] = { ...d0.accounts[1], balanceAdjust: 10 * M, balanceAt: balanceAnchor(base(), 'momo', 10 * M, D, at(9)) };
    expect(bal(d0)).toBe(9 * M);
    const d = mark(d0, 8 * M, '2026-12-11');
    expect(gapOf(d, 'momo')?.gap).toBe(-M);
    expect(undoMark(d, 'momo', marksOf(d, 'momo').at(-1)!.id!).accounts).toEqual(d0.accounts);
  });
});

describe('trạng thái và nguyên nhân chênh', () => {
  it('từng ví một trạng thái', () => {
    let d = mark(base(), 10 * M);
    expect(accountState(d, 'momo', D).state).toBe('confirmed');
    d = add(d, tx('a', '2026-12-11', M));
    expect(accountState(d, 'momo', '2026-12-11').state).toBe('estimate');
    d = add(d, tx('b', D, M));
    expect(accountState(d, 'momo', '2026-12-11').state).toBe('open');
  });
  it('gợi ý khoản đúng bằng phần chênh lên đầu; đánh dấu / bỏ đánh dấu, dữ liệu gốc giữ nguyên', () => {
    let d = mark(base([lent('vay', '2026-12-01', M)]), 10 * M, '2026-12-02');
    d = put(d, repay(d.transactions[0], M, '2026-12-05', at(9, '2026-12-05')));
    d = add(d, tx('khac', '2026-12-06', 200_000));
    d = mark(d, 9_800_000, D);
    expect(gapOf(d, 'momo')?.gap).toBe(-M);
    const causes = gapCauses(d, 'momo');
    expect(causes[0]).toMatchObject({ kind: 'receipt', amount: M, exact: true });
    const id = marksOf(d, 'momo').at(-1)!.id!;
    const txs = d.transactions;
    const x = patchMark(d, 'momo', id, { causes: [{ key: causes[0].key, amount: causes[0].amount }] });
    expect(gapOf(x, 'momo')).toMatchObject({ gap: -M, left: 0, state: 'done' });
    expect(x.transactions).toBe(txs);
    expect(bal(x)).toBe(9_800_000);
    expect(gapOf(patchMark(x, 'momo', id, { causes: undefined }), 'momo')?.left).toBe(-M);
  });
});

describe('cập nhật nhanh', () => {
  const withCard = () => mark(base([tx('quet', '2026-11-20', 3 * M, { accountId: 'card' })]), 10 * M, '2026-12-05');
  it('chỉ ô đã nhập mới đổi; ô bỏ trống giữ nguyên cả mốc; hoàn tác cả lượt', () => {
    const d = mark(withCard(), 5 * M, '2026-12-05', at(9, '2026-12-05'), 'bank');
    const bank = d.accounts[2];
    const x = quickUpdate(d, { date: D, ts: at(10), balances: [{ accountId: 'momo', balance: 9 * M }], cards: [], checks: [] });
    expect(bal(x)).toBe(9 * M);
    expect(x.accounts[2]).toBe(bank);
    expect(undoReview(x, x.reviews![0].id).accounts).toEqual(d.accounts);
  });
  it('thẻ còn phải trả: ít hơn app → đã trả ngoài app; nhiều hơn → theo số ngân hàng; không đụng ví, giao dịch', async () => {
    const { periodLeft } = await import('./calc');
    const d = withCard();
    const p = '2026-12';
    expect(periodLeft(d, 'card', p)).toBe(3 * M);
    for (const left of [M, 0, 4 * M]) {
      const x = quickUpdate(d, { date: D, ts: at(10), balances: [], cards: [{ accountId: 'card', period: p, left }], checks: [] });
      expect(periodLeft(x, 'card', p)).toBe(left);
      expect(x.transactions).toBe(d.transactions);
      expect(bal(x)).toBe(10 * M);
      expect(undoReview(x, x.reviews![0].id).accounts).toEqual(d.accounts);
    }
  });
  it('tiền mục tiêu, công nợ: chỉ lưu số thực tế và phần lệch, không sửa mục tiêu / nợ', () => {
    const d: AppData = { ...withCard(), goals: [{ id: 'g', name: 'G', target: 9 * M, deposits: [{ date: D, amount: 2 * M, at: 'momo' }] }] };
    const x = quickUpdate(d, { date: D, ts: at(10), balances: [], cards: [], checks: [{ kind: 'goal', ref: 'g', amount: 3 * M, app: 2 * M }] });
    expect(x.goals).toBe(d.goals);
    expect(x.reviews![0].checks).toEqual([{ kind: 'goal', ref: 'g', amount: 3 * M, app: 2 * M }]);
  });
});
