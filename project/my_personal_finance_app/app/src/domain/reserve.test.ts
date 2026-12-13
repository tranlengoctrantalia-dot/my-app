/** TASK-0019: Còn tiêu được, Tiền thẻ cần chừa, Mục tiêu để dành. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { spentByCategory } from './calc';
import { cardReserve, saveGoal } from './reserve';
import { cashflow as spendable } from './cashflow';
import { payOldestFirst } from './split';
import type { AppData, Transaction } from './types';

const TODAY = '2026-12-11';

function base(txs: Transaction[] = []): AppData {
  const d = { ...starterData(), setupPending: undefined };
  d.accounts = [
    { id: 'momo', name: 'Momo', kind: 'ewallet', balanceAdjust: 0, balanceAt: { date: '2026-12-01', amount: 1_000_000, seen: [], v: 3, ts: 0 } },
    // Chốt 6, trả 25: hôm nay 11/12 đang quẹt kỳ 01/2027, kỳ 12/2026 đã chốt 06/12.
    { id: 'shb', name: 'Shinhan', kind: 'credit', cutoffDay: 6, dueDay: 25 },
  ];
  d.settings = { ...d.settings, people: [{ id: 'p1', name: 'Bạn' }] };
  d.budgets = [{ period: '2026-12', income: 0, lines: [{ categoryId: 'food', limit: 1_000_000 }] }];
  d.installments = [];
  d.transactions = txs;
  return d;
}

// Quẹt 600k ăn chung, phần mình 200k, bạn chịu 400k.
const meal: Transaction = {
  id: 'meal',
  date: '2026-12-08',
  merchant: 'Ăn chung',
  amount: 600_000,
  myShare: 200_000,
  categoryId: 'food',
  accountId: 'shb',
  reimbursed: 0,
  splits: [{ person: 'p1', amount: 400_000, paid: 0 }],
};

/** Bạn chuyển lại 400k; `forCard` = bấm "Để riêng trả thẻ". */
function repay(d: AppData, forCard?: string): AppData {
  const { txs } = payOldestFirst(d.transactions, 'p1', 400_000, '2026-12-10', 1);
  const marked = txs.map((t) => ({ ...t, splits: t.splits!.map((x) => ({ ...x, log: x.log!.map((e) => ({ ...e, forCard })) })) }));
  return { ...d, transactions: d.transactions.map((t) => marked.find((m) => m.id === t.id) ?? t) };
}

describe('ví dụ quẹt 600k, phần mình 200k', () => {
  it('Ăn uống ghi 200k, Thẻ cần đủ 600k', () => {
    const d = base([meal]);
    expect(spentByCategory(d, '2026-12').get('food')).toBe(200_000);
    const r = cardReserve(d, d.accounts[1], TODAY);
    expect(r.left).toBe(600_000);
    expect(r.need).toBe(600_000);
  });

  it('bạn chuyển lại 400k, để riêng trả thẻ → chỉ cần lấy thêm 200k', () => {
    const d = repay(base([meal]), 'shb');
    const r = cardReserve(d, d.accounts[1], TODAY);
    expect(r).toMatchObject({ left: 600_000, setAside: 400_000, need: 200_000 });
  });

  it('bấm "Đã nhận" (không để riêng) → vẫn cần lấy 600k từ tiền mình', () => {
    const d = repay(base([meal]));
    expect(cardReserve(d, d.accounts[1], TODAY)).toMatchObject({ setAside: 0, need: 600_000 });
  });
});

describe('Còn tiêu được', () => {
  it('lấy số nhỏ hơn: tiền rảnh (1tr − thẻ 600k = 400k) < ngân sách còn 800k', () => {
    const s = spendable(base([meal]), TODAY);
    expect(s).toMatchObject({ cash: 1_000_000, cards: 600_000, free: 400_000, budgetLeft: 800_000, amount: 400_000, limitedBy: 'cash' });
  });

  it('không cộng tiền người khác còn nợ', () => {
    expect(spendable(base([meal]), TODAY).cash).toBe(1_000_000);
  });

  it('kỳ đã chốt chưa xác nhận số sao kê → Chưa chốt; xác nhận rồi thì dùng số đã xác nhận', () => {
    const old = { ...meal, id: 'old', date: '2026-12-02', splits: undefined, myShare: 600_000 };
    const d = base([old]);
    const s = spendable(d, TODAY);
    expect(s.pending.map((a) => a.id)).toEqual(['shb']);
    d.accounts[1] = { ...d.accounts[1], confirmed: { '2026-12': 650_000 } };
    const s2 = spendable(d, TODAY);
    expect(s2.pending).toEqual([]);
    expect(s2.cards).toBe(650_000);
  });
});

describe('Mục tiêu để dành', () => {
  const goalData = (txs: Transaction[]) => {
    const d = base(txs);
    d.categories = [...d.categories, { id: 'fund', name: 'Góp quỹ', icon: '', kind: 'fixed' }];
    d.budgets[0].lines.push({ categoryId: 'fund', limit: 1_000_000 }, { categoryId: 'saving', limit: 1_000_000 });
    return d;
  };
  const out = (id: string, categoryId: string): Transaction => ({ id, date: '2026-12-05', merchant: id, amount: 1_000_000, myShare: 1_000_000, categoryId, accountId: 'momo', reimbursed: 0 });

  it('đặt ngân sách chưa phải là đạt; còn thiếu thì trừ khỏi Còn tiêu được', () => {
    const d = goalData([]);
    expect(saveGoal(d, '2026-12')).toMatchObject({ target: 2_000_000, done: 0, reached: false });
    expect(spendable(d, TODAY)).toMatchObject({ saving: 2_000_000, free: -1_000_000 });
  });

  it('chuyển đủ cả 2 dòng mới "Đã đạt"; tiền đã chuyển ra khỏi ví', () => {
    const half = goalData([out('quy', 'fund')]);
    expect(saveGoal(half, '2026-12').reached).toBe(false);
    const d = goalData([out('quy', 'fund'), out('tk', 'saving')]);
    expect(saveGoal(d, '2026-12')).toMatchObject({ done: 2_000_000, reached: true });
    expect(spendable(d, TODAY)).toMatchObject({ cash: -1_000_000, saving: 0 });
  });
});
