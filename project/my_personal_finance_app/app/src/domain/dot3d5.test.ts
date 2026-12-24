/**
 * TASK-0021 Đợt 3d.5 — tiền có thể về ví / giảm tiền trả thẻ, hoàn tiền Đã duyệt, thử cân đối từng khoản,
 * không giả định "hôm nay", chuyển trả góp không tính 2 lần, trang chủ 3 câu hỏi. Dữ liệu tổng hợp, không dùng dữ liệu thật.
 */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { accountBalance, cardSettings, mergeInstallment, periodInfo, periodOf } from './calc';
import { cashflow } from './cashflow';
import { balanceLevers, cardDueIn, forecast, leverDate, leverPeriod, simulate, type Lever } from './forecast';
import { endOfMonthParts, homeAnswers, moneyAside, moneyBack, shortKind } from './home';
import {
  approveRefund,
  refundArrived,
  refundBacks,
  refundCame,
  refundFailed,
  refundState,
  requestRefund,
  setRefundExpect,
  setRefundPeriod,
  undoArrived,
} from './refund';
import type { AppData, Transaction } from './types';

const TODAY = '2026-12-14';

/** Ví (tài khoản) + thẻ A (chốt 6, hạn 25) + thẻ B (chốt 15, hạn 5 tháng sau). */
function base(cash = 20_000_000): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 8, dueDay: 25, salaryDay: 25, cashOnHand: 0 };
  d.accounts = [
    { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: cash },
    { id: 'a', name: 'Thẻ A', kind: 'credit', cutoffDay: 6, dueDay: 25 },
    { id: 'b', name: 'Thẻ B', kind: 'credit', cutoffDay: 15, dueDay: 5 },
  ];
  d.budgets = [];
  d.goals = [];
  d.installments = [];
  d.transactions = [];
  return d;
}
const tx = (id: string, date: string, amount: number, accountId: string, extra: Partial<Transaction> = {}): Transaction => ({
  id,
  date,
  merchant: id,
  amount,
  myShare: amount,
  categoryId: 'shopping',
  accountId,
  reimbursed: 0,
  ...extra,
});
const put = (d: AppData, ...txs: Transaction[]): AppData => {
  const m = new Map(txs.map((x) => [x.id, x]));
  const rest = d.transactions.map((x) => m.get(x.id) ?? x);
  return { ...d, transactions: [...rest, ...txs.filter((x) => !d.transactions.some((y) => y.id === x.id))] };
};
const get = (d: AppData, id: string) => d.transactions.find((x) => x.id === id)!;
/** Đặt hoàn tiền (Chờ hoàn), tuỳ chọn duyệt luôn. */
const ask = (d: AppData, id: string, amount: number, expect?: string, approved = false) => {
  const r = requestRefund(get(d, id), amount, '2026-12-10', expect);
  return put(d, approved ? approveRefund(r, true, '2026-12-11') : r);
};
const snap = (d: AppData) => JSON.stringify(d);

/* ---------------- P0-2 ba khoản hoàn: ví 300k, thẻ A 1,3tr, thẻ B 500k ---------------- */
describe('P0-2 từng khoản hoàn: chỉ ví tăng 300k, thẻ A / B giảm đúng kỳ', () => {
  const setup = () => {
    let d = put(
      base(5_000_000),
      tx('w', '2026-12-01', 300_000, 'bank', { merchant: 'Shop ví' }),
      tx('ka', '2026-11-20', 1_300_000, 'a', { merchant: 'Khách sạn' }),
      tx('kb', '2026-12-01', 500_000, 'b', { merchant: 'Điện máy' }),
      // Khoản quẹt ở kỳ bị trừ để thấy số phải trả giảm.
      tx('a2', '2026-12-10', 2_000_000, 'a'),
      tx('b2', '2026-12-12', 1_000_000, 'b'),
    );
    d = ask(d, 'w', 300_000, '2026-12-18');
    d = ask(d, 'ka', 1_300_000, '2026-12-16');
    d = ask(d, 'kb', 500_000, '2026-12-15');
    return d;
  };

  it('Chờ hoàn: không vào dự báo, mỗi khoản là một phương án riêng có ngày dự kiến, đúng nơi nhận', () => {
    const d = setup();
    const lv = balanceLevers(d, TODAY).filter((l) => l.key === 'refund');
    expect(lv.map((l) => l.id).sort()).toEqual(['refund:ka', 'refund:kb', 'refund:w']);
    const by = (id: string) => lv.find((l) => l.id === id)!;
    expect(by('refund:w')).toMatchObject({ to: 'wallet', amount: 300_000, date: '2026-12-18' });
    expect(by('refund:ka')).toMatchObject({ to: 'card', cardId: 'a', amount: 1_300_000, date: '2026-12-16' });
    expect(by('refund:kb')).toMatchObject({ to: 'card', cardId: 'b', amount: 500_000, date: '2026-12-15' });
    // Kỳ thẻ bị trừ theo ngày chốt riêng từng thẻ.
    expect(leverPeriod(d, by('refund:ka'))).toBe(periodOf('2026-12-16', 6));
    expect(leverPeriod(d, by('refund:kb'))).toBe(periodOf('2026-12-15', 15));
    expect(cashflow(d, TODAY).flows.some((f) => f.kind === 'refund')).toBe(false);
  });

  it('bật cả ba: cuối tháng 12 chỉ tăng 300k (ví); thẻ A, B giảm đúng số ở đúng kỳ', () => {
    const d = setup();
    const lv = balanceLevers(d, TODAY).filter((l) => l.key === 'refund');
    const until = '2027-02';
    const off = forecast(d, TODAY, until);
    const on = simulate(d, TODAY, until, lv);
    const dec = (fc: typeof off) => fc.months.find((m) => m.month === '2026-12')!.end;
    expect(dec(on) - dec(off)).toBe(300_000);
    const pa = leverPeriod(d, lv.find((l) => l.id === 'refund:ka')!)!;
    const pb = leverPeriod(d, lv.find((l) => l.id === 'refund:kb')!)!;
    expect(cardDueIn(off, 'a', pa).amount - cardDueIn(on, 'a', pa).amount).toBe(1_300_000);
    expect(cardDueIn(off, 'b', pb).amount - cardDueIn(on, 'b', pb).amount).toBe(500_000);
    // Hoàn về thẻ không thành tiền vào ví: không có dòng tiền vào nào không gắn thẻ ngoài 300k.
    const extraIn = on.flows.filter((f) => f.kind === 'refund' && !f.cardId);
    expect(extraIn.map((f) => f.amount)).toEqual([300_000]);
    // Hoàn về thẻ tính ở hạn của kỳ bị trừ.
    expect(on.flows.find((f) => f.kind === 'refund' && f.cardId === 'a')!.date).toBe(periodInfo(pa, cardSettings(d, 'a')).due);
  });

  it('Đã duyệt + có ngày: vào dự báo đúng như phương án; không còn là phương án (không tính 2 lần)', () => {
    let d = setup();
    const lv = balanceLevers(d, TODAY).filter((l) => l.key === 'refund');
    const sim = simulate(d, TODAY, '2027-02', lv);
    for (const id of ['w', 'ka', 'kb']) d = put(d, approveRefund(get(d, id), true, TODAY));
    expect(balanceLevers(d, TODAY).filter((l) => l.key === 'refund')).toHaveLength(0);
    const fc = forecast(d, TODAY, '2027-02');
    expect(fc.months.map((m) => m.end)).toEqual(sim.months.map((m) => m.end));
    const eom = endOfMonthParts(cashflow(d, TODAY));
    expect(eom.refundWallet).toBe(300_000);
    expect(eom.total).toBe(cashflow(d, TODAY).endOfMonth);
  });

  it('tiền có thể về ví / dự kiến giảm tiền trả thẻ: tách hai danh sách, mỗi khoản có kỳ · hạn · trạng thái', () => {
    let d = setup();
    d = put(d, approveRefund(get(d, 'ka'), true, TODAY));
    const b = moneyBack(d, TODAY);
    expect(b.wallet.map((x) => [x.txId, x.status])).toEqual([['w', 'requested']]);
    const ka = b.card.find((x) => x.txId === 'ka')!;
    expect(ka).toMatchObject({ cardId: 'a', status: 'counted', period: periodOf('2026-12-16', 6), estimated: true });
    expect(b.card.find((x) => x.txId === 'kb')).toMatchObject({ cardId: 'b', status: 'requested' });
  });
});

describe('P0-2 hoàn về thẻ không bao giờ thành tiền vào ví', () => {
  it('hoàn lớn hơn số phải trả của kỳ: chỉ giảm tới 0, phần dư không cộng vào dòng tiền', () => {
    let d = put(base(5_000_000), tx('k', '2026-11-20', 1_300_000, 'a'), tx('n', '2026-12-10', 400_000, 'a'));
    const off = forecast(d, TODAY, '2027-01').months.at(-1)!.end;
    const asked = ask(d, 'k', 1_300_000, '2026-12-16');
    const lever = balanceLevers(asked, TODAY).find((l) => l.id === 'refund:k')!;
    expect(simulate(asked, TODAY, '2027-01', [lever]).months.at(-1)!.end - off).toBe(400_000);
    d = ask(d, 'k', 1_300_000, '2026-12-16', true);
    expect(forecast(d, TODAY, '2027-01').months.at(-1)!.end - off).toBe(400_000);
    expect(moneyBack(d, TODAY).card[0]).toMatchObject({ amount: 1_300_000, used: 400_000 });
  });

  it('kỳ bị trừ không có gì phải trả → không có dòng tiền nào', () => {
    const d = ask(put(base(), tx('k', '2026-11-20', 1_000_000, 'a')), 'k', 1_000_000, '2027-01-10', true);
    expect(cashflow(d, TODAY).flows.filter((f) => f.kind === 'refund')).toHaveLength(0);
  });
});

/* ---------------- B-1 trạng thái hoàn tiền ---------------- */
describe('B-1 Chờ hoàn → Đã duyệt → Hoàn một phần / Đã về / Không về', () => {
  const setup = () => ask(put(base(1_000_000), tx('w', '2026-12-01', 1_000_000, 'bank')), 'w', 1_000_000, '2026-12-20');

  it('Chờ hoàn: không tính; Đã duyệt: tính ngày dự kiến; bỏ duyệt: về Chờ hoàn, không mất ngày dự kiến', () => {
    let d = setup();
    expect(refundState(d, get(d, 'w'))).toBe('pending');
    expect(refundBacks(d, TODAY)[0].status).toBe('requested');
    expect(cashflow(d, TODAY).flows.filter((f) => f.kind === 'refund')).toHaveLength(0);
    d = put(d, approveRefund(get(d, 'w'), true, TODAY));
    expect(refundState(d, get(d, 'w'))).toBe('approved');
    expect(cashflow(d, TODAY).flows.filter((f) => f.kind === 'refund')).toMatchObject([{ date: '2026-12-20', amount: 1_000_000, txId: 'w' }]);
    d = put(d, approveRefund(get(d, 'w'), false, TODAY));
    expect(get(d, 'w').refund).toEqual({ amount: 1_000_000, status: 'pending', date: '2026-12-10', expect: '2026-12-20' });
  });

  it('hoàn một phần: chỉ ghi phần đã về; phần còn lại giữ Đã duyệt + ngày dự kiến; tổng không vượt số chờ', () => {
    let d = put(setup(), approveRefund(get(setup(), 'w'), true, TODAY));
    const cash0 = accountBalance(d, 'bank', TODAY);
    const [orig, back] = refundArrived(get(d, 'w'), { date: TODAY, accountId: 'bank', amount: 400_000 });
    d = put(d, orig, back);
    expect(refundState(d, get(d, 'w'))).toBe('partial');
    expect(get(d, 'w').refund).toMatchObject({ amount: 600_000, approved: TODAY, expect: '2026-12-20' });
    expect(accountBalance(d, 'bank', TODAY) - cash0).toBe(400_000);
    expect(refundCame(d, get(d, 'w')) + get(d, 'w').refund!.amount).toBe(1_000_000);
    // Phần còn lại vẫn tính theo ngày dự kiến, chỉ 600k.
    expect(cashflow(d, TODAY).flows.filter((f) => f.kind === 'refund').map((f) => f.amount)).toEqual([600_000]);
    // Hoàn tác: quay lại 1tr Đã duyệt, đúng ngày dự kiến.
    const [restored, drop] = undoArrived(back, get(d, 'w'));
    d = { ...put(d, restored), transactions: put(d, restored).transactions.filter((x) => x.id !== drop) };
    expect(get(d, 'w').refund).toMatchObject({ amount: 1_000_000, approved: TODAY, expect: '2026-12-20', status: 'pending' });
    expect(accountBalance(d, 'bank', TODAY)).toBe(cash0);
  });

  it('Đã về hết: không còn dòng dự kiến; tiền vào đúng ví', () => {
    let d = put(setup(), approveRefund(get(setup(), 'w'), true, TODAY));
    const [orig, back] = refundArrived(get(d, 'w'), { date: TODAY, accountId: 'bank' });
    d = put(d, orig, back);
    expect(get(d, 'w').refund).toBeUndefined();
    expect(refundState(d, get(d, 'w'))).toBe('done');
    expect(cashflow(d, TODAY).flows.filter((f) => f.kind === 'refund')).toHaveLength(0);
  });

  it('Không được hoàn: giữ nguyên khoản chi, không tính', () => {
    let d = put(setup(), approveRefund(get(setup(), 'w'), true, TODAY));
    d = put(d, refundFailed(get(d, 'w')));
    expect(get(d, 'w').amount).toBe(1_000_000);
    expect(refundBacks(d, TODAY)).toHaveLength(0);
    expect(balanceLevers(d, TODAY).filter((l) => l.key === 'refund')).toHaveLength(0);
  });

  it('khoản chi đã huỷ: hoàn tiền không tính, không là phương án', () => {
    let d = put(setup(), approveRefund(get(setup(), 'w'), true, TODAY));
    d = put(d, { ...get(d, 'w'), cancelled: true });
    expect(refundBacks(d, TODAY)).toHaveLength(0);
    expect(cashflow(d, TODAY).flows.filter((f) => f.kind === 'refund')).toHaveLength(0);
  });

  it('Chờ hoàn / tranh chấp không bù kỳ nào, kể cả có ngày dự kiến trước ngày thiếu', () => {
    // Tiền 1tr; thẻ A kỳ 12 (hạn 25/12) phải trả 3tr → thiếu 2tr.
    let d = put(base(1_000_000), tx('k', '2026-11-20', 3_000_000, 'a'), tx('w', '2026-12-01', 3_000_000, 'bank'));
    d = { ...d, accounts: d.accounts.map((a) => (a.id === 'bank' ? { ...a, balanceAdjust: 4_000_000 } : a)) };
    d = ask(d, 'w', 3_000_000, '2026-12-20');
    const s = shortKind(cashflow(d, TODAY), moneyAside(d, TODAY), d)!;
    expect(s).toMatchObject({ amount: 2_000_000, cover: 'none', requestedRefund: 3_000_000, temporary: false });
  });
});

/* ---------------- P0-3 / P0-4 ngày và kỳ ---------------- */
describe('P0-3 không giả định hôm nay · P0-4 kỳ thẻ ước tính', () => {
  const setup = (expect?: string) => ask(put(base(), tx('k', '2026-11-20', 1_000_000, 'a')), 'k', 1_000_000, expect, true);

  it('Đã duyệt, chưa có ngày → "Chưa rõ ngày về": không vào dự báo; phương án không có ngày, bấm Hôm nay mới tính', () => {
    const d = put(setup(), tx('n', '2026-12-10', 2_000_000, 'a'));
    expect(refundBacks(d, TODAY)[0].status).toBe('undated');
    expect(cashflow(d, TODAY).flows.filter((f) => f.kind === 'refund')).toHaveLength(0);
    const l = balanceLevers(d, TODAY).find((x) => x.id === 'refund:k')!;
    expect(l.date).toBeUndefined();
    expect(l.status).toBe('undated');
    expect(leverDate(d, l)).toBeUndefined();
    const off = forecast(d, TODAY, '2027-02');
    expect(simulate(d, TODAY, '2027-02', [l]).months).toEqual(off.months);
    const today = simulate(d, TODAY, '2027-02', [{ ...l, date: TODAY }]);
    expect(today.flows.find((f) => f.kind === 'refund')!.date).toBe(periodInfo(periodOf(TODAY, 6), cardSettings(d, 'a')).due);
    // Danh sách: không tự đoán kỳ.
    expect(moneyBack(d, TODAY).card[0]).toMatchObject({ status: 'undated', date: undefined });
    expect(moneyBack(d, TODAY).card[0].period).toBeUndefined();
  });

  it('quá ngày dự kiến → "Đã quá hẹn": không tính, phương án không có ngày', () => {
    const d = setup('2026-12-10');
    expect(refundBacks(d, TODAY)[0].status).toBe('late');
    expect(cashflow(d, TODAY).flows.filter((f) => f.kind === 'refund')).toHaveLength(0);
    expect(balanceLevers(d, TODAY).find((x) => x.id === 'refund:k')).toMatchObject({ status: 'late', date: undefined });
  });

  it('không suy ra tiền đã về từ ngày dự kiến: qua ngày dự kiến vẫn là đang chờ, không ghi giao dịch', () => {
    const d = setup('2026-12-16');
    const later = '2026-12-20';
    expect(refundState(d, get(d, 'k'))).toBe('approved');
    expect(refundBacks(d, later)[0].status).toBe('late');
    expect(d.transactions).toHaveLength(1);
  });

  it('gần ngày chốt: thẻ B chốt 15 — dự kiến 15/12 trừ kỳ 12, 16/12 trừ kỳ 01', () => {
    const on = (e: string) => {
      const d = ask(put(base(), tx('k', '2026-12-01', 500_000, 'b')), 'k', 500_000, e, true);
      return refundBacks(d, TODAY)[0].land;
    };
    expect(on('2026-12-15')).toMatchObject({ to: 'card', period: periodOf('2026-12-15', 15) });
    expect(on('2026-12-16')).toMatchObject({ to: 'card', period: periodOf('2026-12-16', 15) });
    expect(periodOf('2026-12-15', 15)).not.toBe(periodOf('2026-12-16', 15));
  });

  it('qua năm: dự kiến 10/01/2027 trên thẻ A → kỳ 2027, hạn năm 2027', () => {
    const d = setup('2027-01-10');
    const b = refundBacks(d, TODAY)[0];
    expect(b.land).toMatchObject({ to: 'card', period: periodOf('2027-01-10', 6) });
    expect(b.date!.startsWith('2027-')).toBe(true);
    expect(b.status).toBe('counted');
  });

  it('kỳ ước tính → chọn kỳ khác → hoàn tác về Tự động; không ghi giao dịch, không mất dữ liệu đối soát', () => {
    let d = setup('2026-12-16');
    d = put(d, { ...get(d, 'k'), statementPeriod: '2026-12', reconciled: '2026-12|x', ref: 'FT9' });
    expect(moneyBack(d, TODAY).card[0]).toMatchObject({ estimated: true, period: periodOf('2026-12-16', 6) });
    const n = d.transactions.length;
    d = put(d, setRefundPeriod(get(d, 'k'), '2026-12'));
    expect(moneyBack(d, TODAY).card[0]).toMatchObject({ estimated: false, period: '2026-12', date: '2026-12-25' });
    expect(cashflow(d, TODAY).flows.find((f) => f.kind === 'refund')).toMatchObject({ date: '2026-12-25', period: '2026-12' });
    d = put(d, setRefundPeriod(get(d, 'k'), undefined));
    expect(get(d, 'k').refundPeriod).toBeUndefined();
    expect(get(d, 'k')).toMatchObject({ statementPeriod: '2026-12', reconciled: '2026-12|x', ref: 'FT9', refund: { approved: '2026-12-11', expect: '2026-12-16' } });
    expect(d.transactions).toHaveLength(n);
  });

  it('sao kê kỳ bị trừ đã xác nhận số ngân hàng nhưng chưa trả lời → chưa rõ, không trừ, vẫn thử cân đối được (3d.6)', () => {
    let d = setup('2026-12-16');
    const p = periodOf('2026-12-16', 6);
    d = { ...d, accounts: d.accounts.map((a) => (a.id === 'a' ? { ...a, confirmed: { [p]: 0 } } : a)) };
    expect(refundBacks(d, TODAY)[0].status).toBe('unsure');
    expect(cashflow(d, TODAY).flows.filter((f) => f.kind === 'refund')).toHaveLength(0);
    expect(balanceLevers(d, TODAY).filter((l) => l.key === 'refund')).toHaveLength(1);
  });

  it('đổi ngày dự kiến giữ trạng thái duyệt', () => {
    let d = setup('2026-12-16');
    d = put(d, setRefundExpect(get(d, 'k'), '2026-12-20'));
    expect(get(d, 'k').refund).toMatchObject({ approved: '2026-12-11', expect: '2026-12-20' });
  });
});

/* ---------------- P1-1 / P1-2 thử cân đối ---------------- */
describe('P1 thử cân đối: trước / sau, tắt hết = số gốc, không ghi giao dịch', () => {
  const setup = () => {
    // Tiền 1tr; thẻ A kỳ 12 hạn 25/12 phải trả 3tr; kỳ 01 hạn 25/01 thêm 2tr.
    let d = put(base(1_000_000), tx('k1', '2026-11-20', 3_000_000, 'a', { splits: [{ person: 'p1', amount: 1_000_000, paid: 0 }], myShare: 2_000_000 }), tx('k2', '2026-12-10', 2_000_000, 'a'));
    d = { ...d, settings: { ...d.settings, promises: { p1: '2027-01-11' } } };
    return ask(d, 'k2', 500_000);
  };

  it('thiếu nhiều nhất tách theo tháng; tiền ứng hộ giữ ngày hẹn riêng', () => {
    const d = setup();
    const fc = forecast(d, TODAY, '2027-01');
    expect(fc.worstByMonth['2026-12']).toMatchObject({ date: '2026-12-25', amount: 2_000_000 });
    expect(fc.worstByMonth['2027-01']?.date).toBe('2027-01-25');
    const owed = balanceLevers(d, TODAY).find((l) => l.id === 'owed:p1')!;
    expect(owed).toMatchObject({ date: '2027-01-11', amount: 1_000_000 });
    // Hẹn 11/01: không đổi hai điểm tháng 12.
    const sim = simulate(d, TODAY, '2027-01', [owed]);
    expect(sim.worstByMonth['2026-12']).toEqual(fc.worstByMonth['2026-12']);
    expect(sim.firstShort).toEqual(fc.firstShort);
  });

  it('bật / tắt / đổi ngày / đổi nơi nhận không ghi giao dịch; tắt hết = đúng số gốc', () => {
    const d = setup();
    const before = snap(d);
    const lv = balanceLevers(d, TODAY);
    const tries: Lever[][] = [
      lv,
      lv.map((l) => ({ ...l, date: l.date ?? TODAY })),
      lv.map((l) => (l.key === 'refund' ? { ...l, date: '2026-12-20', to: 'wallet' as const } : l)),
    ];
    for (const t of tries) simulate(d, TODAY, '2027-01', t);
    expect(snap(d)).toBe(before);
    const base0 = forecast(d, TODAY, '2027-01');
    const off = simulate(d, TODAY, '2027-01', []);
    expect(off.months).toEqual(base0.months);
    expect(off.firstShort).toEqual(base0.firstShort);
    expect(off.worstByMonth).toEqual(base0.worstByMonth);
  });

  it('hoàn về thẻ trong phương án: giảm số phải trả kỳ đó, không hơn số phải trả', () => {
    const d = setup();
    const l: Lever = { key: 'refund', id: 'refund:k2', amount: 9_000_000, max: 500_000, date: '2026-12-20', to: 'card', cardId: 'a' };
    const p = leverPeriod(d, l)!;
    const off = cardDueIn(forecast(d, TODAY, '2027-01'), 'a', p).amount;
    const on = cardDueIn(simulate(d, TODAY, '2027-01', [l]), 'a', p).amount;
    expect(off - on).toBe(500_000);
  });
});

/* ---------------- B-2 chuyển trả góp ---------------- */
describe('B-2 khoản quẹt đã chuyển trả góp: không tính 2 lần; hoàn tiền không tự sửa hợp đồng', () => {
  const setup = () => {
    const d = put(base(5_000_000), tx('hotel', '2026-11-20', 1_300_000, 'a', { merchant: 'Khách sạn' }));
    const m = mergeInstallment(d, [get(d, 'hotel')], { id: 'i1', categoryId: 'shopping', name: 'Khách sạn', months: 3 });
    return { ...put(d, ...m.txs), installments: [m.item] };
  };

  it('kỳ đầu chỉ tính kỳ trả góp, không cộng thêm khoản quẹt gốc', () => {
    const d = setup();
    const fc = forecast(d, TODAY, '2027-02');
    const p = d.installments[0].firstPeriod;
    const due = cardDueIn(fc, 'a', p).amount;
    expect(due).toBeLessThan(1_300_000);
    const all = fc.flows.filter((f) => f.out && f.cardId === 'a' && (f.kind === 'card' || f.kind === 'installment'));
    expect(all.reduce((s, f) => s + f.amount, 0)).toBeLessThanOrEqual(1_300_000 + 1);
  });

  it('hoàn tiền về sau: thành khoản giảm thẻ riêng, hợp đồng trả góp giữ nguyên', () => {
    let d = setup();
    const inst = JSON.stringify(d.installments);
    d = ask(d, 'hotel', 1_300_000, '2026-12-20', true);
    expect(get(d, 'hotel').installmentId).toBe('i1');
    const [orig, back] = refundArrived(get(d, 'hotel'), { date: TODAY, accountId: 'a' });
    d = put(d, orig, back);
    expect(JSON.stringify(d.installments)).toBe(inst);
    expect(get(d, 'hotel').installmentId).toBe('i1');
    expect(back.installmentId).toBeUndefined();
    expect(back.amount).toBe(-1_300_000);
  });
});

/* ---------------- B-3 trang chủ 3 câu hỏi ---------------- */
describe('B-3 tiền đang có · ngân sách còn · tiêu thêm được', () => {
  it('ba số riêng; ngân sách không phải tiền có thật; thiếu khoản bắt buộc thì tiêu thêm = 0', () => {
    let d = put(base(5_000_000), tx('k', '2026-11-20', 2_000_000, 'a'));
    const food = d.categories.find((c) => c.kind === 'spend')!.id;
    d = { ...d, budgets: [{ period: '2026-12', income: 0, lines: [{ categoryId: food, limit: 4_000_000 }] }] };
    const a = homeAnswers(cashflow(d, TODAY));
    expect(a.cash).toBe(5_000_000);
    expect(a.budget).toBe(4_000_000);
    expect(a.room).toBe(cashflow(d, TODAY).free);
    expect(a.room).toBe(3_000_000);
    const short = put(base(1_000_000), tx('k', '2026-11-20', 2_000_000, 'a'));
    expect(homeAnswers(cashflow(short, TODAY))).toMatchObject({ cash: 1_000_000, room: 0, budget: undefined });
  });

  it('hoàn tiền đã duyệt không làm tăng số tiêu thêm được (chưa phải tiền thực nhận)', () => {
    let d = put(base(5_000_000), tx('k', '2026-11-20', 2_000_000, 'a'), tx('w', '2026-12-01', 1_000_000, 'bank'));
    const r0 = homeAnswers(cashflow(d, TODAY)).room;
    d = ask(d, 'w', 1_000_000, '2026-12-20', true);
    expect(homeAnswers(cashflow(d, TODAY)).room).toBe(r0);
  });
});

/* ---------------- Sao lưu cũ / khôi phục ---------------- */
describe('sao lưu: giữ trạng thái duyệt, kỳ đã chọn; bản cũ mở ra là Chờ hoàn', () => {
  it('khôi phục giữ refund.approved, expect, refundPeriod', async () => {
    const { migrate } = await import('../store');
    let d = ask(put(base(), tx('k', '2026-11-20', 1_000_000, 'a')), 'k', 1_000_000, '2026-12-16', true);
    d = put(d, setRefundPeriod(get(d, 'k'), '2026-12'));
    const m = migrate(JSON.parse(JSON.stringify(d)));
    expect(get(m, 'k')).toMatchObject({ refundPeriod: '2026-12', refund: { approved: '2026-12-11', expect: '2026-12-16', status: 'pending' } });
    expect(migrate(m)).toEqual(m);
  });

  it('bản sao lưu cũ (chưa có trạng thái duyệt) → Chờ hoàn, không tính, giao dịch không đổi', async () => {
    const { migrate } = await import('../store');
    const old = put(base(), tx('k', '2026-11-20', 1_000_000, 'a', { refund: { amount: 1_000_000, status: 'pending', date: '2026-12-01', expect: '2026-12-16' } }));
    const m = migrate(JSON.parse(JSON.stringify(old)));
    expect(m.transactions).toEqual(old.transactions);
    expect(refundState(m, get(m, 'k'))).toBe('pending');
    expect(refundBacks(m, TODAY)[0].status).toBe('requested');
    expect(cashflow(m, TODAY).flows.filter((f) => f.kind === 'refund')).toHaveLength(0);
  });
});
