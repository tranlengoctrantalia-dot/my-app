/** TASK-0017: nhập sao kê không cộng trùng tiền trả lại, dò lệch số dư, ngân sách xem đã chi gì. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { accountBalance, spentTxs } from './calc';
import { balanceCheck, endOfDay, matchRows, planImport, repaidTwice, withImport } from './match';
import type { AppData, Transaction } from './types';

const tx = (p: Partial<Transaction>): Transaction => ({
  id: 'x',
  date: '2026-11-10',
  merchant: 'Grab',
  amount: 100_000,
  myShare: 100_000,
  categoryId: 'food',
  accountId: 'momo',
  reimbursed: 0,
  ...p,
});

const income = (id: string, date: string, amount: number, merchant = 'NGUYEN VAN A'): Transaction =>
  tx({ id, date, amount, myShare: amount, merchant, kind: 'income', categoryId: 'other-in' });

function base(txs: Transaction[]): AppData {
  const d = { ...starterData(), setupPending: undefined };
  d.accounts = [{ id: 'momo', name: 'Momo', kind: 'ewallet', balanceAdjust: 0, balanceAt: { date: '2026-11-01', amount: 1_000_000, seen: [], v: 3, ts: 0 } }];
  d.settings = { ...d.settings, people: [{ id: 'p1', name: 'Bạn bè' }] };
  d.transactions = txs;
  return d;
}

// Bill 312k, bạn chịu 234k, đã bấm "Đã trả" ngày 19/11.
const bill = tx({
  id: 'bill',
  date: '2026-11-19',
  amount: 312_000,
  myShare: 78_000,
  splits: [{ person: 'p1', amount: 234_000, paid: 234_000, log: [{ date: '2026-11-19', amount: 234_000, ts: 1 }] }],
});

describe('khớp sao kê', () => {
  it('tiền vào đúng bằng lần "Đã trả" → đã có, không thêm', () => {
    const [r] = matchRows(base([bill]), [income('a', '2026-11-20', 234_000)]);
    expect(r.match).toEqual({ kind: 'paid', txId: 'bill', person: 'p1' });
  });

  it('3 người chuyển gộp lại đúng bằng 1 lần "Đã trả"', () => {
    const res = matchRows(base([bill]), [income('a', '2026-11-19', 78_000), income('b', '2026-11-19', 78_000), income('c', '2026-11-19', 78_000)]);
    expect(res.every((r) => r.match?.kind === 'paid')).toBe(true);
  });

  it('chưa bấm "Đã trả": gợi ý ghi là bạn trả lại, lưu thì thành tiền trả lại chứ không phải Thu khác', () => {
    const open = { ...bill, splits: [{ person: 'p1', amount: 234_000, paid: 0 }] };
    const d = base([open]);
    const row = income('a', '2026-11-20', 234_000);
    const [r] = matchRows(d, [row]);
    expect(r.suggest).toMatchObject({ kind: 'repay', person: 'p1', txId: 'bill' });
    const plan = planImport(d, [{ tx: row, checked: true, suggest: r.suggest, useSuggest: true }], 5);
    expect(plan.add).toHaveLength(0);
    expect(plan.update[0].splits![0]).toMatchObject({ paid: 234_000, log: [{ date: '2026-11-20', amount: 234_000, ts: 5 }] });
    // Ví chỉ cộng 1 lần.
    expect(accountBalance(withImport(d, plan), 'momo', '2026-11-30')).toBe(1_000_000 - 312_000 + 234_000);
  });

  it('khoản chi trùng: cùng ngày → bỏ; khác ngày khác tên → chỉ gợi ý', () => {
    const d = base([tx({ id: 'old', date: '2026-11-16', merchant: 'Góp quỹ', amount: 500_000 })]);
    expect(matchRows(d, [tx({ id: 'n1', date: '2026-11-16', merchant: 'Chuyển tiền', amount: 500_000 })])[0].match?.kind).toBe('same');
    const [r] = matchRows(d, [tx({ id: 'n2', date: '2026-11-18', merchant: 'LE VAN B', amount: 500_000 })]);
    expect(r.match).toBeUndefined();
    expect(r.suggest).toMatchObject({ kind: 'skip', txId: 'old' });
  });

  it('mỗi khoản cũ chỉ khớp 1 dòng: 3 đơn giống nhau, sao kê có 4 → dòng thứ 4 là mới', () => {
    const olds = [1, 2, 3].map((k) => tx({ id: `o${k}`, merchant: 'Shopee', amount: 156_000, date: '2026-11-16' }));
    const res = matchRows(base(olds), [1, 2, 3, 4].map((k) => tx({ id: `n${k}`, merchant: 'Shopee', amount: 156_000, date: '2026-11-16' })));
    expect(res.filter((r) => r.match).length).toBe(3);
  });

  it('dò khoản thu đã lưu bị cộng trùng với "Đã trả"', () => {
    const dup = income('dup', '2026-11-19', 234_000);
    expect(repaidTwice(base([bill, dup])).map((r) => r.tx.id)).toEqual(['dup']);
  });
});

describe('dòng đúng ngày nhập số dư (TASK-0018)', () => {
  // Nhập số dư 1.000.000 ngày 16/11 lúc ts = 100.
  const anchored = (txs: Transaction[]) => {
    const d = base(txs);
    d.accounts[0].balanceAt = { date: '2026-11-16', amount: 1_000_000, seen: [], v: 3, ts: 100 };
    return d;
  };

  it('chọn "Có trong số dư" → không trừ lần nữa; không chọn → trừ như cũ', () => {
    const d = anchored([]);
    const row = tx({ id: 'n', date: '2026-11-16', amount: 50_000 });
    const yes = planImport(d, [{ tx: row, checked: true, inAnchor: true, anchorOf: 'momo' }]);
    expect(accountBalance(withImport(d, yes), 'momo', '2026-11-30')).toBe(1_000_000);
    const no = planImport(d, [{ tx: row, checked: true, anchorOf: 'momo' }]);
    expect(accountBalance(withImport(d, no), 'momo', '2026-11-30')).toBe(950_000);
  });

  it('tiền trả lại đúng ngày mốc, đã có trong số dư → không cộng thêm', () => {
    const open = { ...bill, date: '2026-11-15', splits: [{ person: 'p1', amount: 234_000, paid: 0 }] };
    const d = anchored([open]);
    const row = income('a', '2026-11-16', 234_000);
    const plan = planImport(d, [{ tx: row, checked: true, suggest: { kind: 'repay', person: 'p1', txId: 'bill' }, useSuggest: true, inAnchor: true, anchorOf: 'momo' }], 500);
    expect(plan.update[0].splits![0].log![0].ts).toBe(99);
    expect(accountBalance(withImport(d, plan), 'momo', '2026-11-30')).toBe(1_000_000);
  });
});

describe('dò lệch số dư theo sao kê', () => {
  it('số dư cuối ngày: dòng không phải "số dư trước" của dòng khác', () => {
    const m = endOfDay([
      { date: '2026-11-20', effect: -100, balance: 900 },
      { date: '2026-11-20', effect: -50, balance: 850 },
    ]);
    expect(m.get('2026-11-20')).toBe(850);
  });

  it('chỉ ra ngày bắt đầu lệch và khoản đúng bằng phần lệch', () => {
    const d = base([tx({ id: 'a', date: '2026-11-05', amount: 100_000 }), income('dup', '2026-11-10', 234_000), tx({ id: 'b', date: '2026-11-12', amount: 50_000 })]);
    const r = balanceCheck(d, 'momo', [
      { date: '2026-11-05', effect: -100_000, balance: 900_000 },
      { date: '2026-11-12', effect: -50_000, balance: 850_000 },
    ]);
    expect(r.days.map((x) => x.diff)).toEqual([0, 234_000]);
    expect(r.from).toBe('2026-11-12');
    expect(r.suspects[0]).toMatchObject({ txId: 'dup', amount: 234_000, exact: true });
  });
});

describe('ngân sách: xem đã chi gì', () => {
  it('liệt kê khoản của mục trong tháng, mới nhất trước', () => {
    const d = base([tx({ id: 'a', date: '2026-11-02' }), tx({ id: 'b', date: '2026-11-20', myShare: 40_000 }), tx({ id: 'c', date: '2026-12-01' }), tx({ id: 'd', categoryId: 'shopping' })]);
    expect(spentTxs(d, '2026-11', 'food').map((x) => [x.tx.id, x.share])).toEqual([
      ['b', 40_000],
      ['a', 100_000],
    ]);
  });
});
