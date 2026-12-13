/**
 * TASK-0021 Đợt 2 — hoàn tiền có trạng thái, đối chiếu 3 màu, sửa số tiền giữ phần chia, trả góp, kỳ trả thẻ.
 * Dữ liệu giả lập.
 */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { installmentProgress, isSettled, statement } from './calc';
import { cardReserve } from './reserve';
import { reconcile } from './reconcile';
import { dropRefund, refundArrived, refundFailed, refundsOpen, requestRefund } from './refund';
import { withAmount } from './split';
import type { AppData, Transaction } from './types';

function base(): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 8, dueDay: 25, salaryDay: 25, cashOnHand: 0 };
  d.accounts = [
    { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: 10_000_000 },
    { id: 'vp', name: 'VPBank', kind: 'credit', cutoffDay: 1, dueDay: 16 },
  ];
  d.budgets = [];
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
const TODAY = '2026-12-13';

describe('Hoàn tiền: Đang chờ / Đã về / Không về', () => {
  it('đang chờ: chưa trừ nợ thẻ, nằm trong danh sách chờ', () => {
    const d = base();
    d.transactions = [requestRefund(swipe('a', '2026-11-20', 2_000_000), 2_000_000, '2026-11-25')];
    expect(refundsOpen(d).map((t) => t.id)).toEqual(['a']);
    expect(cardReserve(d, d.accounts[1], TODAY).left).toBe(2_000_000);
  });
  it('đã về, chọn trừ vào kỳ hạn 16/12 → kỳ đó còn 1.5tr, hết chờ', () => {
    const d = base();
    const a = requestRefund(swipe('a', '2026-11-20', 2_000_000), 500_000, '2026-11-25');
    const [orig, back] = refundArrived(a, { date: '2026-12-05', accountId: 'vp', period: '2026-12' });
    d.transactions = [orig, back];
    expect(back.amount).toBe(-500_000);
    expect(back.refundOf).toBe('a');
    expect(refundsOpen(d)).toEqual([]);
    expect(cardReserve(d, d.accounts[1], TODAY).periods.find((p) => p.period === '2026-12')!.left).toBe(1_500_000);
  });
  it('đã về, để tự động → trừ vào kỳ đang quẹt (hạn 16/01), kỳ 16/12 giữ nguyên', () => {
    const d = base();
    const a = requestRefund(swipe('a', '2026-11-20', 2_000_000), 500_000, '2026-11-25');
    const [orig, back] = refundArrived(a, { date: '2026-12-05', accountId: 'vp', period: '2027-01' });
    d.transactions = [orig, back, swipe('b', '2026-12-03', 1_000_000)];
    const r = cardReserve(d, d.accounts[1], TODAY);
    expect(r.periods.find((p) => p.period === '2026-12')!.left).toBe(2_000_000);
    expect(statement(d, '2027-01', 'vp').refunds).toBe(-500_000);
    expect(r.periods.find((p) => p.period === '2027-01')!.left).toBe(500_000);
  });
  it('hoàn về ví khác thẻ: phần mình hoàn theo tỉ lệ', () => {
    const a = requestRefund(swipe('a', '2026-11-20', 1_000_000, { myShare: 400_000 }), 500_000, '2026-11-25');
    const [, back] = refundArrived(a, { date: '2026-12-05', accountId: 'bank' });
    expect(back.myShare).toBe(-200_000);
    expect(back.accountId).toBe('bank');
  });
  it('không về → vẫn theo dõi; bỏ theo dõi → hết', () => {
    const d = base();
    const failed = refundFailed(requestRefund(swipe('a', '2026-11-20', 1_000_000), 1_000_000, '2026-11-25'));
    d.transactions = [failed];
    expect(refundsOpen(d)[0].refund!.status).toBe('failed');
    d.transactions = [dropRefund(failed)];
    expect(refundsOpen(d)).toEqual([]);
  });
});

describe('Đối chiếu 3 màu', () => {
  const lines = [
    { date: '2026-11-20', merchant: 'GRAB*FOOD', amount: 120_000 },
    { date: '2026-11-21', merchant: 'HIGHLANDS COFFEE', amount: 55_000 },
    { date: '2026-11-22', merchant: 'SHOPEE', amount: 300_000 },
    { date: '2026-11-23', merchant: 'HOTEL ABC', amount: 900_000 },
  ];
  it('🟢 cùng tiền + cùng tên, 🟡 cùng tiền khác tên, 🔴 cùng tên khác tiền, thiếu', () => {
    const d = base();
    d.transactions = [
      swipe('g', '2026-11-20', 120_000, { merchant: 'Grab Food' }),
      swipe('c', '2026-11-21', 55_000, { merchant: 'Cà phê' }),
      swipe('h', '2026-11-23', 850_000, { merchant: 'Hotel ABC' }),
    ];
    const r = reconcile(d, 'vp', lines);
    expect(r.matched.map((m) => m.tx.id)).toEqual(['g']);
    expect(r.review.map((m) => m.tx.id)).toEqual(['c']);
    expect(r.mismatched.map((m) => m.tx.id)).toEqual(['h']);
    expect(r.missing.map((l) => l.merchant)).toEqual(['SHOPEE']);
  });
});

describe('Sửa số tiền theo sao kê giữ phần chia', () => {
  it('ứng hộ 2 người, tăng số → chia theo tỉ lệ, phần lẻ về mình, đã trả không vượt', () => {
    const tx = swipe('a', '2026-11-20', 300_000, {
      myShare: 100_000,
      splits: [
        { person: 'An', amount: 100_000, paid: 100_000 },
        { person: 'Bình', amount: 100_000, paid: 0 },
      ],
    } as Partial<Transaction>);
    const n = withAmount(tx, 301_000);
    expect(n.splits!.map((s) => s.amount)).toEqual([100_333, 100_333]);
    expect(n.myShare).toBe(301_000 - 200_666);
    const down = withAmount(tx, 150_000);
    expect(down.splits![0].paid).toBe(50_000);
  });
});

describe('Trả góp: còn bao nhiêu kỳ, hết khi nào', () => {
  it('12 kỳ từ 10/2026 → hết 09/2027', () => {
    const i = { id: 'x', name: 'Laptop', accountId: 'vp', categoryId: 'inst-x', monthly: 1_000_000, firstPeriod: '2026-10', months: 12 };
    expect(installmentProgress(i, '2026-12')).toMatchObject({ left: 9, end: '2027-09' });
  });
});

describe('Trả thẻ ngoài app', () => {
  it('xác nhận số = đã trả → kỳ xong, tiền không dồn sang kỳ sau', () => {
    const d = base();
    d.transactions = [
      swipe('a', '2026-10-20', 3_000_000),
      { id: 'p', date: '2026-11-15', merchant: 'Trả thẻ', amount: 2_000_000, myShare: 0, categoryId: 'other', accountId: 'bank', toAccountId: 'vp', reimbursed: 0, kind: 'transfer' },
      swipe('b', '2026-11-20', 1_000_000),
    ];
    d.accounts[1] = { ...d.accounts[1], confirmed: { '2026-11': 2_000_000 } };
    expect(isSettled(d, 'vp', '2026-11')).toBe(true);
    expect(cardReserve(d, d.accounts[1], TODAY).left).toBe(1_000_000);
  });
});

/* ---------- Tèo: kiểm tra thêm trước deploy ---------- */
import { cashflow } from './cashflow';
import { cardReserves } from './reserve';
import { editArrived, undoArrived } from './refund';

const payTx = (id: string, date: string, amount: number, period?: string): Transaction => ({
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

describe('Kiểm tra trước deploy', () => {
  it('xác nhận sao kê: sửa số, huỷ xác nhận → về số app tính', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-11-20', 3_000_000)];
    const card = () => d.accounts[1];
    const period = () => cardReserve(d, card(), TODAY).periods[0];
    expect(period().total).toBe(3_000_000);
    d.accounts[1] = { ...card(), confirmed: { '2026-12': 3_200_000 } };
    expect(period()).toMatchObject({ total: 3_200_000, status: 'confirmed' });
    d.accounts[1] = { ...card(), confirmed: { '2026-12': 2_900_000 } };
    expect(period().total).toBe(2_900_000);
    d.accounts[1] = { ...card(), confirmed: {} };
    expect(period()).toMatchObject({ total: 3_000_000, status: 'unconfirmed' });
  });

  it('hoàn tiền: chờ → về → sửa → đưa lại chờ, không bao giờ trừ 2 lần', () => {
    const d = base();
    const owed = () => cardReserve(d, d.accounts[1], TODAY).periods.find((p) => p.period === '2026-12')?.left ?? 0;
    const a = requestRefund(swipe('a', '2026-11-20', 2_000_000), 500_000, '2026-11-25');
    d.transactions = [a];
    expect(owed()).toBe(2_000_000);
    const [orig, back] = refundArrived(a, { date: '2026-12-05', accountId: 'vp', period: '2026-12' });
    d.transactions = [orig, back];
    expect(owed()).toBe(1_500_000);
    // Sửa số 500k → 600k: vẫn 1 khoản hoàn.
    const edited = editArrived(back, orig, { date: '2026-12-05', accountId: 'vp', amount: 600_000, period: '2026-12' });
    d.transactions = [orig, edited];
    expect(d.transactions.filter((t) => t.refundOf === 'a')).toHaveLength(1);
    expect(owed()).toBe(1_400_000);
    // Đổi kỳ trừ: kỳ 16/12 về lại 2tr.
    d.transactions = [orig, editArrived(edited, orig, { date: '2026-12-05', accountId: 'vp', amount: 600_000, period: '2027-01' })];
    expect(owed()).toBe(2_000_000);
    // Bấm nhầm Đã về → đưa lại Đang chờ.
    const [pending, delId] = undoArrived(edited, orig);
    d.transactions = [pending];
    expect(delId).toBe(edited.id);
    expect(pending.refund).toMatchObject({ status: 'pending', amount: 600_000 });
    expect(owed()).toBe(2_000_000);
  });

  it('hoàn tiền đang chờ không cộng vào tiền khả dụng', () => {
    const d = base();
    const before = cashflow(d, TODAY).cash;
    d.transactions = [requestRefund(swipe('a', '2026-11-20', 2_000_000), 2_000_000, '2026-11-25')];
    expect(cashflow(d, TODAY).cash).toBe(before);
  });

  it('trả ngoài app: ví không đổi, kỳ xong', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-10-20', 3_000_000), payTx('p', '2026-11-15', 2_000_000)];
    const cash = cashflow(d, TODAY).cash;
    d.accounts[1] = { ...d.accounts[1], confirmed: { '2026-11': 2_000_000 } };
    expect(cashflow(d, TODAY).cash).toBe(cash);
    expect(cardReserve(d, d.accounts[1], TODAY).left).toBe(0);
  });

  it('trả một phần: còn thiếu đúng số', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-11-20', 3_000_000), payTx('p', '2026-12-10', 1_200_000, '2026-12')];
    const r = cardReserve(d, d.accounts[1], TODAY);
    expect(r.periods[0]).toMatchObject({ period: '2026-12', paid: 1_200_000, left: 1_800_000 });
    expect(r.dueNow).toBe(1_800_000);
  });

  it('trả dư: thành số dư có, tháng sau trừ vào sao kê mới', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-11-20', 3_000_000), payTx('p', '2026-12-10', 3_500_000, '2026-12')];
    const r = cardReserve(d, d.accounts[1], TODAY);
    expect(r.left).toBe(0);
    expect(r.credit).toBe(500_000);
    // Tháng sau quẹt 1tr → sao kê 16/01 chỉ còn 500k.
    d.transactions.push(swipe('b', '2026-12-20', 1_000_000));
    const next = cardReserve(d, d.accounts[1], '2027-01-05');
    expect(next.left).toBe(500_000);
    expect(next.credit).toBe(0);
  });

  it('ứng hộ người khác: vẫn phải trả ngân hàng đủ', () => {
    const d = base();
    d.transactions = [
      swipe('a', '2026-11-20', 1_000_000, { myShare: 400_000, splits: [{ person: 'An', amount: 600_000, paid: 0 }] } as Partial<Transaction>),
    ];
    expect(cardReserve(d, d.accounts[1], TODAY).left).toBe(1_000_000);
  });

  it('kỳ đang quẹt tách khỏi số cần trả; trả góp các kỳ sau không cộng', () => {
    const d = base();
    d.transactions = [swipe('a', '2026-11-20', 3_000_000), swipe('b', '2026-12-05', 700_000)];
    d.installments = [{ id: 'i', name: 'Laptop', accountId: 'vp', categoryId: 'inst-i', monthly: 1_000_000, firstPeriod: '2026-12', months: 6 }];
    const r = cardReserve(d, d.accounts[1], TODAY);
    expect(r.periods.map((p) => [p.period, p.left])).toEqual([
      ['2026-12', 4_000_000],
      ['2027-01', 1_700_000],
    ]);
    expect(r.dueNow).toBe(4_000_000);
    expect(r.left).toBe(5_700_000);
    expect(r.instLater).toBe(4_000_000);
  });

  it('người không dùng thẻ: không có gì về thẻ', () => {
    const d = base();
    d.accounts = [d.accounts[0]];
    expect(cardReserves(d, TODAY)).toEqual([]);
    expect(cashflow(d, TODAY).cards).toBe(0);
  });

  it('dữ liệu cũ (không có trường mới): nâng cấp không mất / nhân đôi giao dịch', async () => {
    const { migrate } = await import('../store');
    const d = base();
    d.transactions = [swipe('a', '2026-11-20', 1_000_000), swipe('b', '2026-11-21', 2_000_000), payTx('p', '2026-12-10', 500_000)];
    const m = migrate(JSON.parse(JSON.stringify(d)));
    expect(m.transactions.map((t) => t.id).sort()).toEqual(['a', 'b', 'p']);
    expect(cardReserve(m, m.accounts.find((a) => a.id === 'vp')!, TODAY).left).toBe(2_500_000);
  });
});
