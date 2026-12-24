/** TASK-0021 Đợt 3d.6 — sửa lỗi hoàn tiền R-1, R-1b, R-2, R-3. Số giả, ngày 20/12/2026, thẻ A chốt 6 hạn 25. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { accountBalance, cardCredit, periodLeft, periodOf, statement } from './calc';
import { cashflow } from './cashflow';
import { balanceLevers, cardDueIn, forecast, leverPeriod, simulate } from './forecast';
import { homeAnswers, moneyAside, moneyBack, shortKind } from './home';
import { approveRefund, editArrived, refundArrived, refundBacks, refundChecks, requestRefund, setRefundExpect, setRefundPeriod, setRefundStated, stateOn, undoArrived } from './refund';
import { keptFields } from './txkeep';
import type { AppData, Transaction } from './types';

const TODAY = '2026-12-20';
const P12 = '2026-12'; // hạn 25/12
const P01 = '2027-01'; // hạn 25/01

function base(cash: number, ...txs: Transaction[]): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 6, dueDay: 25, salaryDay: 25, cashOnHand: 0 };
  d.accounts = [
    { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: cash },
    { id: 'a', name: 'Thẻ A', kind: 'credit', cutoffDay: 6, dueDay: 25 },
    { id: 'b', name: 'Thẻ B', kind: 'credit', cutoffDay: 6, dueDay: 25 },
  ];
  return { ...d, budgets: [], goals: [], installments: [], transactions: txs };
}
const tx = (id: string, date: string, amount: number, accountId = 'a', extra: Partial<Transaction> = {}): Transaction => ({
  id, date, merchant: id, amount, myShare: amount, categoryId: 'shopping', accountId, reimbursed: 0, ...extra,
});
const put = (d: AppData, ...txs: Transaction[]): AppData => {
  const m = new Map(txs.map((x) => [x.id, x]));
  return { ...d, transactions: [...d.transactions.map((x) => m.get(x.id) ?? x), ...txs.filter((x) => !d.transactions.some((y) => y.id === x.id))] };
};
const get = (d: AppData, id: string) => d.transactions.find((x) => x.id === id)!;
const ask = (d: AppData, id: string, amount: number, expect?: string, period?: string) =>
  put(d, setRefundPeriod(approveRefund(requestRefund(get(d, id), amount, '2026-12-10', expect), true, '2026-12-11'), period));
const bank = (d: AppData, period: string, total: number): AppData => ({
  ...d,
  accounts: d.accounts.map((a) => (a.id === 'a' ? { ...a, confirmed: { ...a.confirmed, [period]: total } } : a)),
});
const state = (d: AppData, id: string, period: string, v: boolean | undefined) => put(d, setRefundStated(d, get(d, id), period, v));
const refundFlow = (d: AppData, today = TODAY) => cashflow(d, today).flows.filter((f) => f.kind === 'refund');
const due = (d: AppData, period: string, card = 'a') => cardDueIn(forecast(d, TODAY, '2027-02'), card, period).amount;
/** Mua 3tr + món trả lại 1tr, đều ở kỳ hạn 25/12. */
const bought = (cash = 10_000_000) => base(cash, tx('mua', '2026-11-20', 3_000_000), tx('tra', '2026-11-22', 1_000_000));

describe('R-1 chỉ ghi "Sao kê đã gồm" khi người dùng xác nhận', () => {
  const pending = (total: number) => bank(ask(bought(), 'tra', 1_000_000, '2026-12-22', P12), P12, total);

  it('chưa trả lời: sao kê 4tr hay 3tr đều là chưa rõ, giữ nguyên số ngân hàng, còn trong thử cân đối', () => {
    for (const total of [4_000_000, 3_000_000]) {
      const d = pending(total);
      expect(refundBacks(d, TODAY)[0].status).toBe('unsure');
      expect(due(d, P12)).toBe(total);
      expect(balanceLevers(d, TODAY).some((l) => l.id === 'refund:tra')).toBe(true);
    }
  });
  it('4tr chưa trừ → giảm còn 3tr đúng một lần; 3tr đã trừ → giữ 3tr', () => {
    const no = state(pending(4_000_000), 'tra', P12, false);
    expect(refundBacks(no, TODAY)[0].status).toBe('counted');
    expect(due(no, P12)).toBe(3_000_000);
    const yes = state(pending(3_000_000), 'tra', P12, true);
    expect(refundBacks(yes, TODAY)[0].status).toBe('inBank');
    expect(due(yes, P12)).toBe(3_000_000);
    expect(balanceLevers(yes, TODAY).some((l) => l.id === 'refund:tra')).toBe(false);
  });
  it('đang thiếu mà có khoản hoàn chưa rõ: báo cần kiểm tra, không nói "vẫn thiếu dù thu hồi đủ"', () => {
    const d = bank(ask(bought(2_500_000), 'tra', 1_000_000, '2026-12-22', P12), P12, 3_000_000);
    expect(shortKind(cashflow(d, TODAY), moneyAside(d, TODAY), d)).toMatchObject({ amount: 500_000, cover: 'review', reviewRefund: 1_000_000 });
    const no = state(d, 'tra', P12, false);
    expect(cashflow(no, TODAY).shortage).toBeUndefined();
    const yes = state(d, 'tra', P12, true);
    expect(shortKind(cashflow(yes, TODAY), moneyAside(yes, TODAY), yes)).toMatchObject({ amount: 500_000, cover: 'none' });
  });
  it('hoàn tác về chưa rõ; đổi số sao kê hoặc đổi kỳ thì hỏi lại; sao kê không bị sửa', () => {
    const d = pending(4_000_000);
    const no = state(d, 'tra', P12, false);
    expect(refundBacks(state(no, 'tra', P12, undefined), TODAY)[0].status).toBe('unsure');
    expect(refundBacks(bank(no, P12, 3_000_000), TODAY)[0].status).toBe('unsure');
    expect(get(put(no, setRefundPeriod(get(no, 'tra'), P01)), 'tra').refundStated).toBeUndefined();
    expect(no.accounts).toEqual(d.accounts);
  });
});

describe('R-1b khoản hoàn đã về không trừ hai lần vào số sao kê', () => {
  const arrive = (total: number | undefined, v: boolean | undefined, period: string | undefined = P12) => {
    let d = ask(bought(), 'tra', 1_000_000, '2026-12-20');
    if (total !== undefined) d = bank(d, P12, total);
    const stated = period ? stateOn(d, 'a', period, v) : undefined;
    return put(d, ...refundArrived(get(d, 'tra'), { date: TODAY, accountId: 'a', period, stated }));
  };
  it('sao kê 3tr đã trừ: vẫn 3tr, không trừ sang kỳ sau', () => {
    const d = arrive(3_000_000, true);
    expect(periodLeft(d, 'a', P12)).toBe(3_000_000);
    expect(statement(d, P01, 'a').total).toBe(0);
    expect(refundChecks(d, TODAY)).toHaveLength(0);
  });
  it('sao kê 4tr chưa trừ: còn 3tr', () => {
    expect(periodLeft(arrive(4_000_000, false), 'a', P12)).toBe(3_000_000);
  });
  it('chưa rõ: giữ số ngân hàng, đưa vào danh sách cần kiểm tra, không trừ kỳ nào', () => {
    const d = arrive(3_000_000, undefined);
    expect(periodLeft(d, 'a', P12)).toBe(3_000_000);
    expect(statement(d, P12, 'a')).toMatchObject({ refundsAfter: 0 });
    expect(refundChecks(d, TODAY)).toMatchObject([{ cardId: 'a', period: P12, amount: 1_000_000, status: 'unsure', arrived: true }]);
    expect(statement(d, P01, 'a').total).toBe(0);
    expect(refundChecks(d, TODAY)).toHaveLength(1);
  });
  it('kỳ chưa xác nhận số: trừ một lần như cũ; xác nhận sau đó 3tr thì không trừ lần nữa', () => {
    const d = arrive(undefined, undefined);
    expect(periodLeft(d, 'a', P12)).toBe(3_000_000);
    expect(periodLeft(bank(d, P12, 3_000_000), 'a', P12)).toBe(3_000_000);
  });
  it('trả đủ 3tr: hết nợ, không sinh dư có ảo', () => {
    const d = put(arrive(3_000_000, true), tx('pay', TODAY, 3_000_000, 'bank', { kind: 'transfer', toAccountId: 'a', source: `cardpay:${P12}` }));
    expect(periodLeft(d, 'a', P12)).toBe(0);
    expect(cardCredit(d, 'a', P01)).toBe(0);
  });
  it('sửa / đưa về Đang chờ / sửa trong form: không mất, không nhân đôi', () => {
    const d = arrive(3_000_000, true);
    const back = d.transactions.find((x) => x.refundOf === 'tra')!;
    expect(keptFields(back, false, back.amount, 'a').refundStated).toEqual(back.refundStated);
    const e = put(d, editArrived(back, get(d, 'tra'), { date: TODAY, accountId: 'a', amount: 1_000_000, period: P12, stated: stateOn(d, 'a', P12, undefined) }));
    expect(e.transactions).toHaveLength(d.transactions.length);
    expect(refundChecks(e, TODAY)).toHaveLength(1);
    const [orig, id] = undoArrived(back, get(d, 'tra'));
    expect(id).toBe(back.id);
    expect(orig.refund).toMatchObject({ amount: 1_000_000, status: 'pending' });
  });
});

describe('R-2 hoàn về sau hạn trả không che khoản thiếu', () => {
  const setup = (period?: string) => ask(base(2_500_000, tx('mua', '2026-11-20', 3_000_000), tx('tra', '2026-11-10', 1_000_000, 'b')), 'mua', 1_000_000, '2026-12-30', period);

  it('chọn kỳ hạn 25/12 cho khoản hoàn 30/12: cần kiểm tra, vẫn báo thiếu 500k như Tự động', () => {
    const d = { ...setup(P12), transactions: setup(P12).transactions.filter((x) => x.id === 'mua') };
    expect(refundBacks(d, TODAY)[0]).toMatchObject({ status: 'check', date: undefined });
    expect(refundFlow(d)).toHaveLength(0);
    expect(cashflow(d, TODAY).shortage).toMatchObject({ date: '2026-12-25', amount: 500_000 });
    const auto = put(d, setRefundPeriod(get(d, 'mua'), undefined));
    expect(cashflow(auto, TODAY).shortage).toMatchObject({ date: '2026-12-25', amount: 500_000 });
  });
  it('xem ngày 27/12: không kéo khoản hoàn về hôm nay', () => {
    expect(refundFlow(setup(P12), '2026-12-27')).toHaveLength(0);
  });
  it('dời ngày dự kiến về đúng hạn hoặc trước hạn thì tính lại', () => {
    for (const e of ['2026-12-24', '2026-12-25']) {
      const d = put(setup(P12), setRefundExpect(get(setup(P12), 'mua'), e));
      expect(refundFlow(d)).toMatchObject([{ date: '2026-12-25', amount: 1_000_000 }]);
    }
  });
  it('thử cân đối: kỳ đã chọn không kịp ngày hoàn thì dùng kỳ chứa ngày hoàn', () => {
    const d = setup(P12);
    const l = balanceLevers(d, TODAY).find((x) => x.id === 'refund:mua')!;
    expect(leverPeriod(d, l)).toBe(P01);
    expect(simulate(d, TODAY, '2027-01', [l]).firstShort).toEqual(forecast(d, TODAY, '2027-01').firstShort);
  });
});

describe('R-3 hoàn vượt số phải trả', () => {
  it('nợ 500k, hoàn 800k: tính 500k, 300k chưa phân bổ; ví và kỳ sau không đổi', () => {
    const d0 = base(5_000_000, tx('mua', '2026-11-20', 500_000), tx('sau', '2026-12-10', 700_000), tx('cu', '2026-10-01', 800_000, 'bank'));
    const d = ask(put(d0, { ...get(d0, 'cu'), accountId: 'a', cancelled: false, date: '2026-12-15' }), 'cu', 800_000, '2026-12-22', P12);
    expect(due(d, P12)).toBe(0);
    expect(due(d, P01)).toBe(1_500_000);
    expect(accountBalance(d, 'bank', TODAY)).toBe(5_000_000);
    expect(moneyBack(d, TODAY).card[0]).toMatchObject({ amount: 800_000, used: 500_000, unallocated: 300_000 });
  });
  it('hoàn nhiều lần cùng kỳ: tổng không vượt số phải trả; thẻ khác không ảnh hưởng', () => {
    let d = base(5_000_000, tx('m1', '2026-11-20', 400_000), tx('m2', '2026-11-21', 100_000), tx('m3', '2026-11-21', 900_000, 'b'));
    d = ask(ask(d, 'm1', 400_000, '2026-12-21', P12), 'm2', 700_000, '2026-12-22', P12);
    const b = moneyBack(d, TODAY).card;
    expect(b.map((x) => x.unallocated ?? 0)).toEqual([0, 600_000]);
    expect(due(d, P12)).toBe(0);
    expect(due(d, P12, 'b')).toBe(900_000);
  });
  it('vừa đủ: không có phần chưa phân bổ', () => {
    const d = ask(base(5_000_000, tx('m', '2026-11-20', 500_000)), 'm', 500_000, '2026-12-22', P12);
    expect(moneyBack(d, TODAY).card[0].unallocated).toBeUndefined();
  });
});

describe('hoàn một phần · nhiều lần · khác kỳ sao kê', () => {
  it('về 300k rồi 300k rồi 400k: mỗi lần trừ đúng phần đó, tổng 1tr', () => {
    let d = ask(bought(), 'tra', 1_000_000, '2026-12-22', P12);
    for (const [amount, left] of [[300_000, 700_000], [300_000, 400_000], [400_000, 0]]) {
      d = put(d, ...refundArrived(get(d, 'tra'), { date: TODAY, accountId: 'a', amount, period: P12 }));
      expect(get(d, 'tra').refund?.amount ?? 0).toBe(left);
      expect(due(d, P12)).toBe(3_000_000); // phần đã về + phần còn chờ luôn đúng 1tr
    }
    expect(periodLeft(d, 'a', P12)).toBe(3_000_000);
  });
  it('về một phần: câu trả lời sao kê không áp sang phần còn chờ', () => {
    let d = state(bank(ask(bought(), 'tra', 1_000_000, '2026-12-22', P12), P12, 4_000_000), 'tra', P12, false);
    d = put(d, ...refundArrived(get(d, 'tra'), { date: TODAY, accountId: 'a', amount: 400_000, period: P12, stated: get(d, 'tra').refundStated }));
    expect(periodLeft(d, 'a', P12)).toBe(3_600_000);
    expect(refundBacks(d, TODAY)[0]).toMatchObject({ status: 'unsure', amount: 600_000 });
    expect(due(d, P12)).toBe(3_600_000);
  });
  it('đã về nhưng ngân hàng trừ kỳ sau nữa: theo đúng kỳ đã chọn, không trừ sớm', () => {
    const P02 = '2027-02';
    const d0 = base(10_000_000, tx('m', '2026-12-10', 2_000_000), tx('n', '2027-01-10', 1_500_000));
    const d = put(d0, ...refundArrived(requestRefund(get(d0, 'm'), 500_000, TODAY), { date: TODAY, accountId: 'a', period: P02 }));
    expect(periodOf(TODAY, 6)).toBe(P01);
    expect(periodLeft(d, 'a', P01)).toBe(2_000_000);
    expect(periodLeft(d, 'a', P02)).toBe(1_000_000);
  });
  it('hoàn về ví cho món mua bằng thẻ: nợ thẻ giữ nguyên, ví tăng', () => {
    const d0 = ask(bought(), 'tra', 1_000_000, '2026-12-22');
    const d = put(d0, ...refundArrived(get(d0, 'tra'), { date: TODAY, accountId: 'bank' }));
    expect(periodLeft(d, 'a', P12)).toBe(4_000_000);
    expect(accountBalance(d, 'bank', TODAY)).toBe(11_000_000);
  });
  it('R-4 dư ngân sách nhưng ví không đủ trả thẻ: tiêu thêm 0', () => {
    const d0 = base(1_000_000, tx('m', '2026-11-20', 2_000_000));
    const d = { ...d0, budgets: [{ period: '2026-12', income: 0, lines: [{ categoryId: d0.categories.find((c) => c.kind === 'spend')!.id, limit: 4_000_000 }] }] };
    expect(homeAnswers(cashflow(d, TODAY))).toMatchObject({ budget: 4_000_000, room: 0 });
  });
  it('sao lưu và mở lại giữ câu trả lời', async () => {
    const { migrate } = await import('../store');
    const d = state(bank(ask(bought(), 'tra', 1_000_000, '2026-12-22', P12), P12, 4_000_000), 'tra', P12, false);
    const m = migrate(JSON.parse(JSON.stringify(d)));
    expect(get(m, 'tra').refundStated).toEqual({ period: P12, total: 4_000_000, included: false });
  });
});
