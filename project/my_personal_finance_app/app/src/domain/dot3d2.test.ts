/**
 * TASK-0021 Đợt 3d.2 — đối soát: kỳ cũ đã tất toán, sao kê đã xác nhận, hoàn tiền một phần, tiền để riêng.
 * Dữ liệu giả lập (không dùng số liệu thật).
 */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { accountBalance, periodLeft } from './calc';
import { cashflow } from './cashflow';
import { forecast } from './forecast';
import { moneyAside, shortKind } from './home';
import { refundArrived, refundPending, refundState, requestRefund, undoArrived } from './refund';
import { cardReserve, confirmHistory, historyPayments, undoHistory } from './reserve';
import type { AppData, Transaction } from './types';

const TODAY = '2026-12-14';

/** Thẻ chốt 8, hạn 25. Trả góp bắt đầu kỳ 08 (trước khi dùng app); giao dịch trong app từ kỳ 10. */
function base(cash = 20_000_000): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 8, dueDay: 25, salaryDay: 25, cashOnHand: 0 };
  d.accounts = [
    { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: cash },
    { id: 'c', name: 'Thẻ', kind: 'credit' },
  ];
  d.budgets = [];
  d.goals = [];
  d.installments = [{ id: 'i', name: 'Máy cũ', monthly: 500_000, firstPeriod: '2026-08', months: 6, accountId: 'c', categoryId: 'other' }];
  d.transactions = [
    swipe('s10', '2026-09-15', 1_000_000),
    swipe('s11', '2026-10-15', 2_000_000),
    swipe('s12', '2026-11-15', 3_000_000),
    pay('p10', '2026-10-27', 1_500_000),
    pay('p11', '2026-11-22', 2_500_000),
  ];
  return d;
}
function swipe(id: string, date: string, amount: number, extra: Partial<Transaction> = {}): Transaction {
  return { id, date, merchant: id, amount, myShare: amount, categoryId: 'shopping', accountId: 'c', reimbursed: 0, ...extra };
}
function pay(id: string, date: string, amount: number): Transaction {
  return { id, date, merchant: 'Trả thẻ', amount, myShare: 0, categoryId: 'other', accountId: 'bank', toAccountId: 'c', reimbursed: 0, kind: 'transfer' };
}
const card = (d: AppData) => d.accounts.find((a) => a.id === 'c')!;
const setCard = (d: AppData, next: AppData['accounts'][number]) => ({ ...d, accounts: d.accounts.map((a) => (a.id === 'c' ? next : a)) });
/** Người dùng báo kỳ góp trước khi ghi thẻ vẫn còn nợ (từ 25/12 mặc định coi như đã trả, xem oldInstall.test.ts). */
const owes = (d: AppData) => setCard(d, { ...card(d), oldDue: true });
const left = (d: AppData, p: string) => periodLeft(d, 'c', p);

describe('P0 Kỳ cũ đã tất toán ở ngân hàng', () => {
  it('trả góp trước khi dùng app ăn tiền trả → báo quá hạn ảo (khi bấm "Vẫn còn nợ")', () => {
    const d = owes(base());
    expect(cardReserve(d, card(d), TODAY).overdueLeft).toBeGreaterThan(0);
  });

  it('xác nhận tới kỳ 11 + các lần trả lịch sử: quá hạn 0, kỳ 12 giữ nguyên số phải trả', () => {
    const d0 = base();
    const pays = historyPayments(d0, card(d0), '2026-11');
    expect(pays.map((x) => x.id)).toEqual(['p10', 'p11']);
    const d = setCard(d0, confirmHistory(card(d0), '2026-11', pays.map((x) => x.id), TODAY));
    const r = cardReserve(d, card(d), TODAY);
    expect(r.overdueLeft).toBe(0);
    // Kỳ 12 = quẹt 3.000.000 + trả góp 500.000, không nhận tiền trả lịch sử nào.
    expect(left(d, '2026-12')).toBe(3_500_000);
    expect(cashflow(d, TODAY).overdue).toBe(0);
  });

  it('tiền trả lịch sử không bao giờ thành tiền trả trước cho kỳ mới', () => {
    const d0 = base();
    const d = setCard(d0, confirmHistory(card(d0), '2026-11', ['p10', 'p11'], TODAY));
    expect(cardReserve(d, card(d), TODAY).credit).toBe(0);
    expect(left(d, '2026-12')).toBe(3_500_000);
  });

  it('cách cũ (đánh dấu 08–11 đã trả): lần trả trong hạn kỳ đó không dồn sang kỳ 12', () => {
    const d = base();
    d.settings = { ...d.settings, cardSettled: ['2026-08', '2026-09', '2026-10', '2026-11'].map((p) => `c:${p}`) };
    expect(left(d, '2026-12')).toBe(3_500_000);
    expect(cardReserve(d, card(d), TODAY).overdueLeft).toBe(0);
  });

  it('xác nhận / hoàn tác giữ nguyên số dư ví, giao dịch, trả góp; hoàn tác về đúng như trước', () => {
    const d0 = base();
    const before = cardReserve(d0, card(d0), TODAY);
    const bal = accountBalance(d0, 'bank', TODAY);
    const d = setCard(d0, confirmHistory(card(d0), '2026-11', ['p10', 'p11'], TODAY));
    expect(accountBalance(d, 'bank', TODAY)).toBe(bal);
    expect(d.transactions).toBe(d0.transactions);
    expect(d.installments).toBe(d0.installments);
    const back = setCard(d, undoHistory(card(d)));
    expect(card(back).history).toBeUndefined();
    const after = cardReserve(back, card(back), TODAY);
    expect(after.overdueLeft).toBe(before.overdueLeft);
    expect(after.left).toBe(before.left);
  });

  it('lần trả bỏ chọn vẫn được chia như bình thường (cho kỳ sau)', () => {
    const d0 = base();
    const d = setCard(d0, confirmHistory(card(d0), '2026-11', ['p10'], TODAY));
    // p11 không thuộc lịch sử → trả cho kỳ 12 (kỳ cũ hơn đã xong).
    expect(left(d, '2026-12')).toBe(1_000_000);
  });

  it('không tự xoá nợ cũ khi chưa xác nhận', () => {
    const d = owes(base());
    expect(card(d).history).toBeUndefined();
    expect(cardReserve(d, card(d), TODAY).overdueLeft).toBeGreaterThan(0);
  });
});

describe('P0 Sao kê đã xác nhận dùng nhất quán', () => {
  it('Thẻ, Hôm nay, dòng tiền các tháng cùng dùng số ngân hàng', () => {
    const d0 = base();
    const h = confirmHistory(card(d0), '2026-11', ['p10', 'p11'], TODAY);
    const d = setCard(d0, { ...h, confirmed: { '2026-12': 3_300_000 } });
    const r = cardReserve(d, card(d), TODAY);
    const p12 = r.periods.find((x) => x.period === '2026-12')!;
    expect(p12.total).toBe(3_300_000);
    expect(p12.appTotal).toBe(3_500_000);
    const cf = cashflow(d, TODAY);
    expect(cf.flows.filter((f) => f.kind === 'card' && f.period === '2026-12').map((f) => f.amount)).toEqual([3_300_000]);
    const fc = forecast(d, TODAY, '2026-12');
    expect(fc.flows.filter((f) => f.kind === 'card' && f.period === '2026-12').map((f) => f.amount)).toEqual([3_300_000]);
  });
});

describe('P1 Hoàn tiền: Chờ hoàn · Hoàn một phần · Đã hoàn', () => {
  it('hoàn một phần giữ phần còn chờ; hoàn tác cộng lại', () => {
    const d = base();
    const tx = requestRefund(swipe('r', '2026-12-10', 1_000_000), 1_000_000, '2026-12-10');
    d.transactions = [...d.transactions, tx];
    expect(refundState(d, tx)).toBe('pending');
    expect(refundPending(d)).toBe(1_000_000);
    const [orig, back] = refundArrived(tx, { date: '2026-12-10', accountId: 'c', amount: 400_000 });
    const d2 = { ...d, transactions: [...d.transactions.filter((x) => x.id !== 'r'), orig, back] };
    expect(refundState(d2, orig)).toBe('partial');
    expect(refundPending(d2)).toBe(600_000);
    const [undone] = undoArrived(back, orig);
    expect(undone.refund?.amount).toBe(1_000_000);
    const [done, all] = refundArrived(orig, { date: '2026-12-12', accountId: 'c' });
    const d3 = { ...d2, transactions: [...d2.transactions.filter((x) => x.id !== 'r'), done, all] };
    expect(refundState(d3, done)).toBe('done');
    expect(refundPending(d3)).toBe(0);
  });

  it('chờ hoàn không cộng vào tiền hiện có, không nằm trong công nợ', () => {
    const d = base();
    const cash = cashflow(d, TODAY).cash;
    d.transactions = [...d.transactions, requestRefund(swipe('r', '2026-12-10', 1_000_000), 1_000_000, '2026-12-10')];
    expect(cashflow(d, TODAY).cash).toBe(cash);
    const a = moneyAside(d, TODAY);
    expect(a.refund).toBe(1_000_000);
    expect(a.owed).toBe(0);
  });
});

describe('P1 Tiền để riêng và loại thiếu tiền', () => {
  it('quỹ dự phòng, tiền ứng hộ, chờ hoàn hiện riêng, không đổi Dự kiến cuối tháng', () => {
    const d = base(2_000_000);
    const eom = cashflow(d, TODAY).endOfMonth;
    d.goals = [{ id: 'g', name: 'Dự phòng', target: 5_000_000, deposits: [{ date: '2026-11-01', amount: 3_000_000, opening: true }] }];
    d.transactions = [
      ...d.transactions,
      swipe('ung', '2026-12-10', 900_000, { myShare: 300_000, splits: [{ person: 'p-x', amount: 600_000, paid: 0 }] }),
      requestRefund(swipe('r', '2026-12-10', 1_000_000), 1_000_000, '2026-12-10'),
    ];
    const a = moneyAside(d, TODAY);
    expect(a).toEqual({ fund: 3_000_000, owed: 600_000, refund: 1_000_000 });
    // Khoản quẹt mới nằm ở kỳ đang chạy (hạn tháng sau): cuối tháng này không đổi.
    expect(cashflow(d, TODAY).endOfMonth).toBe(eom);
  });

  it('dự kiến thiếu vào hạn thẻ, đủ bù bằng thu hồi → thiếu tạm', () => {
    // Số dư ngân hàng sau 2 lần trả thẻ (4.000.000) còn 3.000.000; kỳ hạn 25/12 phải trả 3.500.000.
    // Khoản chờ hoàn trả bằng tài khoản (hoàn về tài khoản). Hoàn về thẻ trừ vào kỳ sau → không bù được (Đợt 3d.4, xem dot3d4).
    const d0 = base(8_000_000);
    const d = setCard(d0, confirmHistory(card(d0), '2026-11', ['p10', 'p11'], TODAY));
    const pending = requestRefund(swipe('r', '2026-12-10', 1_000_000, { accountId: 'bank' }), 1_000_000, '2026-12-10');
    d.transactions = [...d.transactions, pending];
    // Chờ hoàn (chưa duyệt) → không bù, kể cả khi có ngày dự kiến (Đợt 3d.5).
    d.transactions = d.transactions.map((t) => (t.id === 'r' ? { ...t, refund: { ...t.refund!, expect: '2026-12-20' } } : t));
    const k = shortKind(cashflow(d, TODAY), moneyAside(d, TODAY), d)!;
    expect(k.kind).toBe('later');
    expect(k.date).toBe('2026-12-25');
    expect(k.amount).toBe(500_000);
    expect(k.temporary).toBe(false);
    expect(k.requestedRefund).toBe(1_000_000);
    // Đã duyệt, dự kiến 20/12 → tính vào dòng tiền: hết thiếu ngày 25/12.
    d.transactions = d.transactions.map((t) => (t.id === 'r' ? { ...t, refund: { ...t.refund!, approved: TODAY } } : t));
    expect(cashflow(d, TODAY).shortage).toBeUndefined();
    const now = shortKind(cashflow(owes(base(0)), TODAY), moneyAside(owes(base(0)), TODAY))!;
    expect(now.kind).toBe('now');
  });
});
