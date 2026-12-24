/**
 * TASK-0021 Đợt 3d.3 — trùng giao dịch, đối soát từng dòng, ngày chốt / kỳ, trả góp theo hợp đồng, một công thức.
 * Dữ liệu giả lập (không dùng số liệu thật). Ngày mô phỏng cố định để tái lập.
 */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import {
  accountBalance,
  installmentAmount,
  installmentParts,
  installmentPrincipal,
  installmentProgress,
  periodLeft,
  periodOf,
  pinOnCutoff,
  setInstallmentActual,
  statement,
} from './calc';
import { cashflow } from './cashflow';
import { existingDup, findDuplicates, keepBoth, normMerchant, resolveDup, undoDup } from './dedupe';
import { endOfMonthParts, moneyAside, shortGap, shortKind } from './home';
import { matchRows } from './match';
import { assignPeriod, checkPeriod, confirmLine, missingTx } from './reconcile';
import { approveRefund, refundPending, requestRefund, setRefundExpect } from './refund';
import { cardReserve, confirmHistory, markPaidOutside, undoHistory } from './reserve';
import type { AppData, Installment, Transaction } from './types';

const TODAY = '2026-12-14';

function base(cash = 20_000_000): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 8, dueDay: 25, salaryDay: 25, cashOnHand: 0 };
  d.accounts = [
    { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: cash },
    { id: 'c', name: 'Thẻ A', kind: 'credit', cutoffDay: 6, dueDay: 25 },
    { id: 'd', name: 'Thẻ B', kind: 'credit', cutoffDay: 20, dueDay: 10 },
  ];
  d.budgets = [];
  d.goals = [];
  d.installments = [];
  d.transactions = [];
  return d;
}
function swipe(id: string, date: string, amount: number, extra: Partial<Transaction> = {}): Transaction {
  return { id, date, merchant: id, amount, myShare: amount, categoryId: 'shopping', accountId: 'c', reimbursed: 0, ...extra };
}
function pay(id: string, date: string, amount: number, to = 'c'): Transaction {
  return { id, date, merchant: 'Trả thẻ', amount, myShare: 0, categoryId: 'other', accountId: 'bank', toAccountId: to, reimbursed: 0, kind: 'transfer' };
}
const acc = (d: AppData, id = 'c') => d.accounts.find((a) => a.id === id)!;
const setAcc = (d: AppData, next: AppData['accounts'][number]) => ({ ...d, accounts: d.accounts.map((a) => (a.id === next.id ? next : a)) });
const withTx = (d: AppData, ...txs: Transaction[]) => ({ ...d, transactions: [...d.transactions, ...txs] });
const apply = (d: AppData, keep: Transaction[], remove: string[] = []) => {
  const m = new Map(keep.map((x) => [x.id, x]));
  const rest = d.transactions.filter((x) => !remove.includes(x.id)).map((x) => m.get(x.id) ?? x);
  const added = keep.filter((x) => !d.transactions.some((y) => y.id === x.id));
  return { ...d, transactions: [...rest, ...added] };
};

/* ---------------- P0-3 Trùng giao dịch ---------------- */
describe('P0-3 phát hiện trùng mọi nguồn', () => {
  it('Shopee 120.000 ngày 30/10 và 31/10 → nghi trùng', () => {
    const d = withTx(base(), swipe('a', '2026-10-30', 120_000, { merchant: 'SHOPEE' }), swipe('b', '2026-10-31', 120_000, { merchant: 'Shopee VN', source: 'gmail' }));
    const p = findDuplicates(d);
    expect(p).toHaveLength(1);
    expect([p[0].a.id, p[0].b.id]).toEqual(['a', 'b']);
  });

  it('TikTok Shop Seller và TikTok Shop 45.678 cùng ngày → rất giống', () => {
    expect(normMerchant('TikTok Shop Seller')).toBe(normMerchant('TikTok Shop'));
    const d = withTx(base(), swipe('a', '2026-11-06', 45_678, { merchant: 'TikTok Shop Seller' }), swipe('b', '2026-11-06', 45_678, { merchant: 'TikTok Shop' }));
    expect(findDuplicates(d)[0]?.level).toBe('strong');
  });

  it('ba khoản Shopee 99.000 thật (mã giao dịch khác nhau) không bị báo trùng, không khoản nào bị xoá', () => {
    const d = withTx(
      base(),
      swipe('a', '2026-11-01', 99_000, { merchant: 'Shopee', ref: 'R1' }),
      swipe('b', '2026-11-02', 99_000, { merchant: 'Shopee', ref: 'R2' }),
      swipe('c3', '2026-11-03', 99_000, { merchant: 'Shoppe', ref: 'R3' }),
    );
    expect(findDuplicates(d)).toHaveLength(0);
    expect(d.transactions).toHaveLength(3);
  });

  it('hai khoản hoàn −99.000 giữ nguyên; hoàn không bị coi là trùng khoản mua cùng số', () => {
    const d = withTx(
      base(),
      swipe('buy', '2026-11-01', 99_000, { merchant: 'Shopee' }),
      swipe('r1', '2026-11-02', -99_000, { merchant: 'Shopee', myShare: -99_000, ref: 'H1' }),
      swipe('r2', '2026-11-03', -99_000, { merchant: 'Shopee', myShare: -99_000, ref: 'H2' }),
    );
    expect(findDuplicates(d)).toHaveLength(0);
  });

  it('hai dòng cùng một lần nhập sao kê (cùng ngày, cùng số) là hai giao dịch thật; email + sao kê thì nghi trùng', () => {
    // Đợt 3d.4: nguồn file mang mã lần nhập (`ai:file:<mã>`); khác lần nhập thì vẫn xét trùng (dot3d4).
    const d = withTx(
      base(),
      swipe('f1', '2026-11-16', 99_000, { merchant: 'Shopee', source: 'ai:file:m1' }),
      swipe('f2', '2026-11-16', 99_000, { merchant: 'Shopee', source: 'ai:file:m1' }),
      swipe('r1', '2026-11-18', -99_000, { merchant: 'Shopee', myShare: -99_000, source: 'ai:file:m1' }),
      swipe('r2', '2026-11-18', -99_000, { merchant: 'Shopee', myShare: -99_000, source: 'ai:file:m1' }),
      swipe('g', '2026-11-06', 45_678, { merchant: 'TikTok Shop Seller', source: 'gmail:x' }),
      swipe('f3', '2026-11-06', 45_678, { merchant: 'TikTok Shop', source: 'ai:file' }),
    );
    expect(findDuplicates(d).map((p) => [p.a.id, p.b.id].sort())).toEqual([['f3', 'g']]);
  });

  it('trả thẻ và khoản mua cùng số tiền không phải trùng', () => {
    const d = withTx(base(), swipe('buy', '2026-11-01', 500_000, { accountId: 'bank', merchant: 'Thẻ A' }), pay('p', '2026-11-01', 500_000));
    expect(findDuplicates(d)).toHaveLength(0);
  });

  it('ngày hạch toán: giao dịch 01/11 hạch toán 05/11 vẫn ghép với bản ghi 05/11', () => {
    const d = withTx(base(), swipe('a', '2026-10-28', 90_000, { merchant: 'Grab', postedDate: '2026-11-01' }), swipe('b', '2026-11-03', 90_000, { merchant: 'Grab' }));
    expect(findDuplicates(d)).toHaveLength(1);
  });

  it('nhập lại cùng một sao kê không thêm khoản nào', () => {
    const d = withTx(base(), swipe('a', '2026-11-01', 100_000, { merchant: 'Circle K' }), swipe('b', '2026-11-02', 200_000, { merchant: 'Highlands' }));
    const again = d.transactions.map((x) => ({ ...x, id: `n-${x.id}` }));
    expect(matchRows(d, again).every((r) => r.match?.kind === 'same')).toBe(true);
  });

  it('trùng ngay trong cùng lần nhập → gợi ý bỏ dòng sau (không tự bỏ)', () => {
    const d = base();
    const rows = [swipe('x', '2026-11-01', 75_000, { merchant: 'Shopee' }), swipe('y', '2026-11-01', 75_000, { merchant: 'Shopee VN' })];
    const r = matchRows(d, rows);
    expect(r[0].suggest).toBeUndefined();
    expect(r[1].suggest).toMatchObject({ kind: 'skip', reason: 'batch' });
  });

  it('nhập tay: cảnh báo khi đã có khoản giống', () => {
    const d = withTx(base(), swipe('a', '2026-11-01', 120_000, { merchant: 'Shopee' }));
    expect(existingDup(d, swipe('new', '2026-11-02', 120_000, { merchant: 'shopee' }))?.id).toBe('a');
    expect(existingDup(d, swipe('new', '2026-11-09', 120_000, { merchant: 'shopee' }))).toBeUndefined();
  });

  it('gộp giữ chia tiền / lịch sử nhận tiền và trỏ lại khoản hoàn; hoàn tác trả đúng như trước', () => {
    const a = swipe('a', '2026-11-01', 300_000, { merchant: 'Lẩu', myShare: 100_000, splits: [{ person: 'p1', amount: 200_000, paid: 50_000, log: [{ ts: 1, amount: 50_000, date: '2026-11-05' }] }] });
    const b = swipe('b', '2026-11-02', 300_000, { merchant: 'Lẩu', note: 'gmail' });
    const r = swipe('r', '2026-11-10', -300_000, { merchant: 'Lẩu', myShare: -300_000, refundOf: 'b' });
    const d0 = withTx(base(), a, b, r);
    const res = resolveDup(d0, { a, b }, 'new', TODAY);
    expect(res.keep.id).toBe('b');
    expect(res.keep.splits?.[0]).toMatchObject({ person: 'p1', paid: 50_000 });
    expect(res.relink).toHaveLength(0);
    // Gộp vào khoản cũ: khoản hoàn đang trỏ khoản bỏ → trỏ sang khoản giữ.
    const m = resolveDup(d0, { a, b }, 'merge', TODAY);
    expect(m.keep.id).toBe('a');
    expect(m.keep.note).toBe('gmail');
    expect(m.relink.map((x) => x.refundOf)).toEqual(['a']);
    const d1 = apply(d0, [m.keep, ...m.relink], [m.removeId]);
    expect(d1.transactions).toHaveLength(2);
    const u = undoDup(d1, d1.transactions.find((x) => x.id === 'a')!)!;
    const d2 = apply(d1, [u.keep, u.restore, ...u.relink]);
    const sort = (x: AppData) => [...x.transactions].sort((p, q) => p.id.localeCompare(q.id));
    expect(sort(d2)).toEqual(sort(d0));
  });

  it('Giữ cả hai: không hỏi lại cặp đó', () => {
    const a = swipe('a', '2026-11-01', 50_000, { merchant: 'Shopee' });
    const b = swipe('b', '2026-11-01', 50_000, { merchant: 'Shopee' });
    const d = apply(withTx(base(), a, b), keepBoth(a, b));
    expect(findDuplicates(d)).toHaveLength(0);
  });

  it('gộp / giữ không đổi số dư ví', () => {
    const a = swipe('a', '2026-11-01', 80_000, { accountId: 'bank', merchant: 'Circle K' });
    const b = swipe('b', '2026-11-01', 80_000, { accountId: 'bank', merchant: 'CircleK' });
    const d0 = withTx(base(), a, b);
    const m = resolveDup(d0, { a, b }, 'merge', TODAY);
    const d1 = apply(d0, [m.keep], [m.removeId]);
    // Bỏ bản ghi trùng thì ví được cộng lại đúng một lần trừ thừa.
    expect(accountBalance(d1, 'bank')).toBe(accountBalance(d0, 'bank') + 80_000);
  });
});

/* ---------------- P0-4 Đối soát từng dòng ---------------- */
describe('P0-4 kiểm tra chênh lệch từng dòng', () => {
  // Thẻ A chốt 6: kỳ 2026-12 = 07/11 → 06/12.
  const setup = () =>
    withTx(
      base(),
      swipe('ok', '2026-11-10', 100_000, { merchant: 'Circle K' }),
      swipe('dup1', '2026-11-12', 120_000, { merchant: 'Shopee' }),
      swipe('dup2', '2026-11-13', 120_000, { merchant: 'Shopee VN' }),
      swipe('late', '2026-12-05', 400_000, { merchant: 'Khách sạn' }),
    );
  const lines = [
    { date: '2026-11-10', merchant: 'CIRCLE K', amount: 100_000 },
    { date: '2026-11-12', merchant: 'SHOPEE', amount: 120_000 },
    { date: '2026-12-05', merchant: 'GRAB', amount: 48_000 },
  ];

  it('phân loại: khớp, nghi trùng, dư trong app, thiếu trong app', () => {
    const r = checkPeriod(setup(), 'c', '2026-12', lines);
    const by = (s: string) => r.rows.filter((x) => x.status === s);
    expect(by('ok')).toHaveLength(2);
    expect(by('dup').map((x) => x.tx?.id)).toEqual(['dup2']);
    expect(by('extra').map((x) => x.tx?.id)).toEqual(['late']);
    expect(by('missing').map((x) => x.line?.merchant)).toEqual(['GRAB']);
    expect(r.bank).toBe(268_000);
    expect(r.app).toBe(740_000);
    expect(r.diff).toBe(472_000);
  });

  it('xử lý từng dòng → chênh lệch 0; không xoá khoản nào ngoài khoản trùng người dùng chọn', () => {
    let d = setup();
    const a = d.transactions.find((x) => x.id === 'dup1')!;
    const b = d.transactions.find((x) => x.id === 'dup2')!;
    const m = resolveDup(d, { a, b }, 'merge', TODAY);
    d = apply(d, [m.keep], [m.removeId]);
    d = apply(d, [assignPeriod(d, d.transactions.find((x) => x.id === 'late')!, '2027-01')]);
    d = apply(d, [missingTx(d, 'c', '2026-12', lines[2], 'grab', 'transport')]);
    const r = checkPeriod(d, 'c', '2026-12', lines);
    expect(r.diff).toBe(0);
    expect(r.rows.every((x) => x.status === 'ok')).toBe(true);
    // Khách sạn vẫn còn, chỉ tính sang kỳ sau.
    expect(statement(d, '2027-01', 'c').total).toBe(400_000);
  });

  it('xác nhận dòng lệch kỳ: tính vào kỳ của dòng sao kê, không tính hai lần', () => {
    let d = withTx(base(), swipe('x', '2026-12-08', 70_000, { merchant: 'Grab' }));
    const before = statement(d, '2026-12', 'c').total + statement(d, '2027-01', 'c').total;
    const r = checkPeriod(d, 'c', '2026-12', [{ date: '2026-12-06', merchant: 'GRAB', amount: 70_000 }]);
    const row = r.rows.find((x) => x.status === 'shifted')!;
    d = apply(d, [confirmLine(d, row.tx!, '2026-12', row.line!)]);
    expect(statement(d, '2026-12', 'c').total).toBe(70_000);
    expect(statement(d, '2027-01', 'c').total).toBe(0);
    expect(statement(d, '2026-12', 'c').total + statement(d, '2027-01', 'c').total).toBe(before);
    expect(checkPeriod(d, 'c', '2026-12', [{ date: '2026-12-06', merchant: 'GRAB', amount: 70_000 }]).diff).toBe(0);
  });

  it('dòng trả góp so với lịch trả góp, số lệch làm tròn → cần kiểm tra; nhập số thực → khớp', () => {
    let d = base();
    d.installments = [{ id: 'i', name: 'Máy', monthly: 333_333, principal: 1_000_000, months: 3, parts: [1_000_000], firstPeriod: '2026-11', accountId: 'c', categoryId: 'other' }];
    const line = { date: '2026-12-06', merchant: 'Tra gop ky 2/3', amount: 333_334 };
    const r = checkPeriod(d, 'c', '2026-12', [line]);
    expect(r.rows[0]).toMatchObject({ status: 'check' });
    d = { ...d, installments: [setInstallmentActual(d.installments[0], '2026-12', 333_334, TODAY)] };
    expect(checkPeriod(d, 'c', '2026-12', [line]).rows[0].status).toBe('ok');
  });
});

/* ---------------- P0-5 Ngày chốt / kỳ ---------------- */
describe('P0-5 ngày chốt riêng từng thẻ', () => {
  it('mỗi thẻ theo ngày chốt của thẻ, không lấy ngày chốt thẻ khác', () => {
    const d = withTx(base(), swipe('a', '2026-11-15', 100_000), swipe('b', '2026-11-15', 200_000, { accountId: 'd' }));
    expect(statement(d, '2026-12', 'c').total).toBe(100_000);
    expect(statement(d, '2026-11', 'd').total).toBe(200_000);
    expect(statement(d, '2026-12', 'd').total).toBe(0);
  });

  it('đổi ngày chốt không dời các kỳ đã xác nhận; kỳ chưa xác nhận theo ngày chốt mới', () => {
    let d0 = withTx(base(), swipe('a', '2026-11-05', 100_000), swipe('b', '2026-12-05', 50_000));
    d0 = setAcc(d0, { ...acc(d0), confirmed: { '2026-11': 100_000 } });
    expect(periodOf('2026-11-05', 6)).toBe('2026-11');
    const d1 = pinOnCutoff(d0, setAcc(d0, { ...acc(d0), cutoffDay: 3 }));
    expect(d1.transactions.find((x) => x.id === 'a')!.statementPeriod).toBe('2026-11');
    expect(d1.transactions.find((x) => x.id === 'b')!.statementPeriod).toBeUndefined();
    expect(statement(d1, '2026-11', 'c').total).toBe(100_000);
    // Không đếm hai lần: tổng mọi kỳ không đổi.
    const all = (x: AppData) => ['2026-11', '2026-12', '2027-01'].reduce((s, p) => s + statement(x, p, 'c').total, 0);
    expect(all(d1)).toBe(all(d0));
  });

  it('đổi ngày chốt thẻ này không đụng thẻ khác', () => {
    let d0 = withTx(base(), swipe('b', '2026-11-05', 50_000, { accountId: 'd' }));
    d0 = setAcc(d0, { ...acc(d0, 'd'), confirmed: { '2026-11': 50_000 } });
    const d1 = pinOnCutoff(d0, setAcc(d0, { ...acc(d0), cutoffDay: 3 }));
    expect(d1.transactions.find((x) => x.id === 'b')!.statementPeriod).toBeUndefined();
  });
});

/* ---------------- P0-6 Trả góp theo hợp đồng ---------------- */
describe('P0-6 trả góp từng hợp đồng', () => {
  const inst = (extra: Partial<Installment> = {}): Installment => ({
    id: 'i',
    name: 'Gộp',
    monthly: 0,
    months: 3,
    firstPeriod: '2026-11',
    accountId: 'c',
    categoryId: 'other',
    ...extra,
  });

  it('mỗi hợp đồng làm tròn riêng: kỳ đầu gánh phần lẻ, tổng gốc đúng hợp đồng', () => {
    const i = inst({ parts: [1_000_000, 500_000], principal: 1_500_000, monthly: 500_000 });
    const ks = ['2026-11', '2026-12', '2027-01'].map((p) => installmentPrincipal(i, p));
    expect(ks).toEqual([333_334 + 166_668, 333_333 + 166_666, 333_333 + 166_666]);
    expect(ks.reduce((a, b) => a + b, 0)).toBe(1_500_000);
  });

  it('phí chuyển đổi chỉ ở kỳ ngân hàng thu', () => {
    const i = inst({ parts: [900_000], principal: 900_000, monthly: 300_000, fee: 20_000 });
    expect(installmentAmount(i, '2026-11')).toBe(320_000);
    expect(installmentAmount(i, '2026-12')).toBe(300_000);
  });

  it('nhập số thực một kỳ, có lịch sử, bỏ được; kỳ khác giữ nguyên', () => {
    const i0 = inst({ parts: [900_000], principal: 900_000, monthly: 300_000 });
    const i1 = setInstallmentActual(i0, '2026-12', 300_001, TODAY);
    expect(installmentAmount(i1, '2026-12')).toBe(300_001);
    expect(installmentAmount(i1, '2027-01')).toBe(300_000);
    const i2 = setInstallmentActual(i1, '2026-12', undefined, TODAY);
    expect(installmentAmount(i2, '2026-12')).toBe(300_000);
    expect(i2.actualLog).toHaveLength(2);
    expect(i2.actualLog![1]).toMatchObject({ from: 300_001, to: undefined });
  });

  it('dữ liệu cũ: suy ra hợp đồng từ các khoản đã gộp, chỉ khi tổng khớp', () => {
    const d = withTx(base(), swipe('t1', '2026-10-10', 1_000_000, { installmentId: 'i' }), swipe('t2', '2026-10-11', 500_000, { installmentId: 'i' }));
    expect(installmentParts(d, inst({ principal: 1_500_000, monthly: 500_000 }))).toEqual([1_000_000, 500_000]);
    expect(installmentParts(d, inst({ principal: 1_400_000, monthly: 466_667 }))).toBeUndefined();
  });

  it('kỳ sao kê dùng đúng số trả góp; còn lại = tổng các kỳ sau', () => {
    let d = base();
    d.installments = [inst({ parts: [1_000_000], principal: 1_000_000, monthly: 333_333 })];
    expect(statement(d, '2026-11', 'c').total).toBe(333_334);
    expect(statement(d, '2026-12', 'c').total).toBe(333_333);
    // Sau kỳ 11 còn 2 kỳ đều.
    expect(installmentProgress(d.installments[0], '2026-11')!.amountLeft).toBe(666_666);
  });
});

/* ---------------- P0-2 Lịch sử thanh toán ---------------- */
describe('P0-2 các kiểu thanh toán', () => {
  const d0 = () =>
    withTx(base(), swipe('s11', '2026-10-15', 1_000_000), swipe('s12', '2026-11-15', 2_000_000), swipe('x', '2026-11-15', 700_000, { accountId: 'd' }));

  it('trả đủ', () => {
    expect(periodLeft(withTx(d0(), pay('p', '2026-11-20', 1_000_000)), 'c', '2026-11')).toBe(0);
  });
  it('trả một phần', () => {
    expect(periodLeft(withTx(d0(), pay('p', '2026-11-20', 400_000)), 'c', '2026-11')).toBe(600_000);
  });
  it('một lần trả cho nhiều kỳ (cũ nhất trước)', () => {
    const d = withTx(d0(), pay('p', '2026-12-20', 3_000_000));
    expect(periodLeft(d, 'c', '2026-11')).toBe(0);
    expect(periodLeft(d, 'c', '2026-12')).toBe(0);
  });
  it('trả trước nhiều hơn dư nợ → còn dư, không âm', () => {
    const d = withTx(d0(), pay('p', '2026-12-10', 3_500_000));
    expect(periodLeft(d, 'c', '2026-12')).toBe(0);
    expect(cardReserve(d, acc(d), TODAY).credit).toBe(500_000);
  });
  it('trả thẻ này không ảnh hưởng thẻ khác', () => {
    const d = withTx(d0(), pay('p', '2026-12-20', 3_000_000));
    expect(periodLeft(d, 'd', '2026-11')).toBe(700_000);
  });
  it('trả ngoài app: kỳ hết nợ, ví không đổi', () => {
    const d = d0();
    const d1 = setAcc(d, markPaidOutside(acc(d), '2026-11', 1_000_000));
    expect(periodLeft(d1, 'c', '2026-11')).toBe(0);
    expect(accountBalance(d1, 'bank')).toBe(accountBalance(d, 'bank'));
  });
  it('xác nhận lịch sử rồi hoàn tác: về đúng như trước', () => {
    const d = withTx(d0(), pay('p', '2026-11-20', 1_000_000));
    const c1 = confirmHistory(acc(d), '2026-11', ['p'], TODAY);
    const c2 = undoHistory(c1);
    expect(c2).toEqual(acc(d));
  });
});

/* ---------------- P0-7 Hoàn tiền ---------------- */
describe('P0-7 hoàn tiền chờ về', () => {
  it('đang chờ: không cộng tiền hiện có, không trừ nợ thẻ; lưu ngày dự kiến', () => {
    const t = swipe('a', '2026-12-01', 500_000);
    const d0 = withTx(base(), t);
    const d1 = apply(d0, [requestRefund(t, 500_000, TODAY, '2026-12-20')]);
    expect(d1.transactions[0].refund?.expect).toBe('2026-12-20');
    expect(refundPending(d1)).toBe(500_000);
    expect(cashflow(d1, TODAY).cash).toBe(cashflow(d0, TODAY).cash);
    expect(statement(d1, '2026-12', 'c').total).toBe(statement(d0, '2026-12', 'c').total);
  });
});

/* ---------------- P0-8 / P1-9 Một công thức, giải thích thiếu ---------------- */
describe('P0-8 một công thức, P1-9 giải thích', () => {
  it('cuối tháng màn chính = tổng các phần', () => {
    const d = withTx(base(5_000_000), swipe('a', '2026-11-15', 2_000_000));
    const sp = cashflow(d, TODAY);
    expect(endOfMonthParts(sp).total).toBe(sp.endOfMonth);
  });

  it('số thiếu (chỉ khoản bắt buộc) + để dành + khoản sau ngày thiếu = số âm cuối tháng', () => {
    const d = withTx(base(1_000_000), swipe('a', '2026-11-15', 2_000_000));
    d.budgets = [{ period: '2026-12', income: 0, lines: [{ categoryId: 'saving', limit: 500_000 }] }];
    const sp = cashflow(d, TODAY);
    const s = shortKind(sp, moneyAside(d, TODAY), d)!;
    expect(s).toBeDefined();
    const g = shortGap(sp, s);
    // Phần ra sau ngày thiếu + số thiếu = số âm cuối tháng (không tính trùng, không bỏ sót).
    const after = g.after.reduce((a, f) => a + (f.out ? f.amount : -f.amount), 0);
    expect(g.after.some((f) => f.kind === 'saving')).toBe(true);
    expect(s.amount + after + g.flex).toBe(-endOfMonthParts(sp).total);
  });

  it('thiếu tạm chỉ khi có ngày thu về trước ngày thiếu', () => {
    // Ngân hàng trừ khoản hoàn vào kỳ 12 (hạn 25/12, trước / đúng ngày thiếu). Hoàn vào kỳ sau: xem dot3d4.
    const t = swipe('a', '2026-11-15', 3_000_000, { refundPeriod: '2026-12' });
    let d = withTx(base(1_000_000), t);
    // 3d.5: Chờ hoàn không bù; Đã duyệt chưa rõ ngày → chưa rõ; Đã duyệt có ngày → đã tính vào dòng tiền (hết thiếu).
    d = apply(d, [requestRefund(t, 3_000_000, TODAY)]);
    expect(shortKind(cashflow(d, TODAY), moneyAside(d, TODAY), d)?.cover).toBe('none');
    d = apply(d, [approveRefund(d.transactions.find((x) => x.id === 'a')!, true, TODAY)]);
    expect(shortKind(cashflow(d, TODAY), moneyAside(d, TODAY), d)?.cover).toBe('undated');
    d = apply(d, [setRefundExpect(d.transactions.find((x) => x.id === 'a')!, '2026-12-15')]);
    expect(shortKind(cashflow(d, TODAY), moneyAside(d, TODAY), d)).toBeUndefined();
  });
});

/* ---------------- 12 Nâng cấp dữ liệu cũ / khôi phục sao lưu ---------------- */
describe('12 nâng cấp dữ liệu cũ', () => {
  it('sao lưu cũ (chưa có hợp đồng) mở ra: tự suy hợp đồng, số đều giữ nguyên, giao dịch không đổi', async () => {
    const { migrate } = await import('../store');
    const d = withTx(base(), swipe('t1', '2026-10-10', 1_000_000, { installmentId: 'i' }), swipe('t2', '2026-10-11', 500_000, { installmentId: 'i' }));
    d.installments = [{ id: 'i', name: 'Gộp', monthly: 500_000, principal: 1_500_000, months: 3, firstPeriod: '2026-11', accountId: 'c', categoryId: 'other' }];
    const m = migrate(JSON.parse(JSON.stringify(d)));
    expect(m.installments[0].parts).toEqual([1_000_000, 500_000]);
    expect(m.transactions).toEqual(d.transactions);
    expect(migrate(m)).toEqual(m);
  });
});
