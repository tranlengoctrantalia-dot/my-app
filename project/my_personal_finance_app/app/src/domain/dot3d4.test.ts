/**
 * TASK-0021 Đợt 3d.4 — regression sau review code f326366. Dữ liệu giả lập, ngày mô phỏng cố định.
 */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { cashflow } from './cashflow';
import { findDuplicates, keepBoth, resolveDup, sameImport, undoDup } from './dedupe';
import { balanceLevers, leverDate, simulate } from './forecast';
import { moneyAside, shortKind } from './home';
import { canConfirm, checkPeriod, holdTx, matchInstLines, instAmounts, voidTx, type StatementLine } from './reconcile';
import { approveRefund, refundCover, refundLanding, refundLate, requestRefund, setRefundPeriod } from './refund';
import { cardReserve } from './reserve';
import { keptFields } from './txkeep';
import type { AppData, Installment, Transaction } from './types';

const TODAY = '2026-12-14';

function base(cash = 20_000_000): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 8, dueDay: 25, salaryDay: 25, cashOnHand: 0 };
  d.accounts = [
    { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: cash },
    { id: 'c', name: 'Thẻ A', kind: 'credit', cutoffDay: 6, dueDay: 25 },
  ];
  d.budgets = [];
  d.goals = [];
  d.installments = [];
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
  accountId: 'c',
  reimbursed: 0,
  ...extra,
});
const withTx = (d: AppData, ...txs: Transaction[]) => ({ ...d, transactions: [...d.transactions, ...txs] });
const apply = (d: AppData, keep: Transaction[], remove: string[] = []) => {
  const m = new Map(keep.map((x) => [x.id, x]));
  const rest = d.transactions.filter((x) => !remove.includes(x.id)).map((x) => m.get(x.id) ?? x);
  const added = keep.filter((x) => !d.transactions.some((y) => y.id === x.id));
  return { ...d, transactions: [...rest, ...added] };
};
const line = (date: string, merchant: string, amount: number): StatementLine => ({ date, merchant, amount });

/* ---------------- P0-1 Gộp đúng cặp ---------------- */
describe('P0-1 gộp trong Kiểm tra chênh lệch lấy đúng khoản đã khớp', () => {
  // Kỳ 2026-12 của thẻ c (chốt 6): 07/11 → 06/12.
  const setup = () =>
    withTx(
      base(),
      swipe('grab', '2026-11-20', 150_000, { merchant: 'Grab' }),
      swipe('shop1', '2026-11-21', 150_000, { merchant: 'Shopee', splits: [{ person: 'p1', amount: 50_000, paid: 0 }], myShare: 100_000 }),
      swipe('shop2', '2026-11-21', 150_000, { merchant: 'Shopee', note: 'nhập tay' }),
    );
  const lines = [line('2026-11-20', 'GRAB*VN', 150_000), line('2026-11-21', 'SHOPEE', 150_000)];

  it('Grab 150k · Shopee 150k · Shopee 150k nghi trùng → cặp là Shopee, không phải Grab', () => {
    const r = checkPeriod(setup(), 'c', '2026-12', lines);
    const dup = r.rows.find((x) => x.status === 'dup')!;
    expect(dup).toBeDefined();
    expect(dup.twins!.map((t) => t.merchant)).toEqual(['Shopee']);
    expect(dup.twins!.some((t) => t.id === 'grab')).toBe(false);
  });

  it('gộp với đúng cặp: Grab không đổi, công nợ không mất, hoàn tác về đúng như cũ', () => {
    const d = setup();
    const r = checkPeriod(d, 'c', '2026-12', lines);
    const dup = r.rows.find((x) => x.status === 'dup')!;
    const res = resolveDup(d, { a: dup.twins![0], b: dup.tx! }, 'merge', TODAY);
    const after = apply(d, [res.keep, ...res.relink], [res.removeId]);
    expect(after.transactions.find((t) => t.id === 'grab')).toEqual(d.transactions.find((t) => t.id === 'grab'));
    const kept = after.transactions.find((t) => t.id === res.keep.id)!;
    expect(kept.merchant).toBe('Shopee');
    expect(kept.splits?.[0]).toMatchObject({ person: 'p1', amount: 50_000 });
    const r2 = checkPeriod(after, 'c', '2026-12', lines);
    expect(r2.diff).toBe(0);
    const u = undoDup(after, kept)!;
    const back = apply(after, [u.keep, u.restore, ...u.relink]);
    const sort = (x: AppData) => [...x.transactions].sort((a, b) => a.id.localeCompare(b.id));
    expect(sort(back)).toEqual(sort(d));
  });

  it('nhiều ứng viên: liệt kê hết để người dùng chọn', () => {
    const d = withTx(
      base(),
      swipe('s1', '2026-11-21', 150_000, { merchant: 'Shopee' }),
      swipe('s2', '2026-11-22', 150_000, { merchant: 'Shopee' }),
      swipe('s3', '2026-11-22', 150_000, { merchant: 'Shoppe' }),
    );
    const r = checkPeriod(d, 'c', '2026-12', [line('2026-11-21', 'SHOPEE', 150_000), line('2026-11-22', 'SHOPEE', 150_000)]);
    const dup = r.rows.find((x) => x.status === 'dup')!;
    expect(dup.twins).toHaveLength(2);
  });

  it('giữ cả hai: không còn nghi trùng, thành dòng dư cần xử lý', () => {
    const d = setup();
    const dup = checkPeriod(d, 'c', '2026-12', lines).rows.find((x) => x.status === 'dup')!;
    const after = apply(d, keepBoth(dup.twins![0], dup.tx!));
    const r = checkPeriod(after, 'c', '2026-12', lines);
    expect(r.rows.some((x) => x.status === 'dup')).toBe(false);
    expect(r.rows.find((x) => x.tx?.id === dup.tx!.id)?.status).toBe('extra');
    expect(canConfirm(r)).toBe(false);
  });
});

/* ---------------- P0-2 Trả góp một-một ---------------- */
describe('P0-2 mỗi thành phần trả góp chỉ đối soát một lần', () => {
  const inst = (extra: Partial<Installment> = {}): Installment => ({
    id: 'i',
    name: 'Máy',
    monthly: 456_789,
    principal: 456_789 * 6,
    months: 6,
    firstPeriod: '2026-11',
    accountId: 'c',
    categoryId: 'other',
    ...extra,
  });

  it('1 hợp đồng 456.789 · 2 dòng sao kê 456.789 → 1 khớp, 1 cần kiểm tra, không cho xác nhận', () => {
    const d = base();
    d.installments = [inst()];
    const r = checkPeriod(d, 'c', '2026-12', [line('2026-12-06', 'TRA GOP KY 2/6', 456_789), line('2026-12-06', 'TRA GOP KY 2/6', 456_789)]);
    const instRows = r.rows.filter((x) => x.line && !x.tx);
    expect(instRows.map((x) => x.status).sort()).toEqual(['check', 'ok']);
    expect(r.open).toBe(1);
    expect(r.diff).toBe(-456_789);
    expect(canConfirm(r)).toBe(false);
  });

  it('dòng thứ hai trùng số app: không gợi ý "Dùng số ngân hàng" (không sửa được gì)', () => {
    const d = base();
    d.installments = [inst()];
    const hits = matchInstLines(instAmounts(d, 'c', '2026-12'), [line('2026-12-06', 'TRA GOP', 456_789), line('2026-12-06', 'TRA GOP', 456_789)]);
    expect(hits.filter(Boolean)).toHaveLength(1);
  });

  it('hợp đồng gộp: ngân hàng ghi từng hợp đồng → mỗi hợp đồng khớp 1 lần; thêm dòng cả kỳ → cần kiểm tra', () => {
    const d = base();
    // 2 hợp đồng 600.000 và 300.000, 3 kỳ → 200.000 + 100.000 = 300.000 / kỳ (kỳ 2).
    d.installments = [inst({ monthly: 300_000, principal: 900_000, months: 3, parts: [600_000, 300_000] })];
    const parts = [line('2026-12-06', 'TRA GOP HD1', 200_000), line('2026-12-06', 'TRA GOP HD2', 100_000)];
    const r1 = checkPeriod(d, 'c', '2026-12', parts);
    expect(r1.rows.filter((x) => x.line && !x.tx).every((x) => x.status === 'ok')).toBe(true);
    expect(r1.diff).toBe(0);
    const r2 = checkPeriod(d, 'c', '2026-12', [...parts, line('2026-12-06', 'TRA GOP', 300_000)]);
    expect(r2.rows.filter((x) => x.status === 'check')).toHaveLength(1);
    expect(canConfirm(r2)).toBe(false);
  });

  it('phí chuyển đổi chỉ khớp một lần ở kỳ đầu', () => {
    const d = base();
    d.installments = [inst({ firstPeriod: '2026-12', fee: 99_000 })];
    const r = checkPeriod(d, 'c', '2026-12', [line('2026-12-06', 'PHI CHUYEN DOI', 99_000), line('2026-12-06', 'PHI CHUYEN DOI', 99_000), line('2026-12-06', 'TRA GOP', 456_789)]);
    expect(r.rows.filter((x) => x.status === 'ok')).toHaveLength(2);
    expect(r.rows.filter((x) => x.status === 'check')).toHaveLength(1);
  });

  it('khớp hết, không còn dòng mở → mới cho xác nhận', () => {
    const d = base();
    d.installments = [inst()];
    const r = checkPeriod(d, 'c', '2026-12', [line('2026-12-06', 'TRA GOP', 456_789)]);
    expect(r.diff).toBe(0);
    expect(canConfirm(r)).toBe(true);
  });
});

/* ---------------- P1-3 Khoản dư trên sao kê ---------------- */
describe('P1-3 khoản dư: đã huỷ · ghi nhận nhầm · chờ xác minh', () => {
  const d0 = () => withTx(base(), swipe('a', '2026-11-20', 100_000, { merchant: 'Circle K' }), swipe('x', '2026-11-25', 1_000_000, { merchant: 'Khách sạn' }));
  const lines = [line('2026-11-20', 'CIRCLE K', 100_000)];

  it('đã huỷ / ghi nhầm: không tính vào kỳ, không xoá, hoàn tác về như cũ', () => {
    for (const reason of ['cancelled', 'wrong'] as const) {
      const d = d0();
      const x = d.transactions.find((t) => t.id === 'x')!;
      const after = apply(d, [voidTx(x, reason)]);
      expect(after.transactions).toHaveLength(2);
      const r = checkPeriod(after, 'c', '2026-12', lines);
      expect(r.diff).toBe(0);
      expect(canConfirm(r)).toBe(true);
      const v = after.transactions.find((t) => t.id === 'x')!;
      expect(v.cancelled).toBe(true);
      expect(v.cancelReason).toBe(reason === 'wrong' ? 'wrong' : undefined);
      expect(apply(after, [x])).toEqual(d);
    }
  });

  it('chờ xác minh: vẫn tính, vẫn là dòng mở, không cho xác nhận', () => {
    const d = d0();
    const x = d.transactions.find((t) => t.id === 'x')!;
    const after = apply(d, [holdTx(x, true)]);
    const r = checkPeriod(after, 'c', '2026-12', lines);
    expect(r.diff).toBe(1_000_000);
    expect(r.open).toBe(1);
    expect(canConfirm(r)).toBe(false);
    expect(holdTx(holdTx(x, true), false)).toEqual(x);
  });

  it('không mặc định dời kỳ: khoản dư giữ nguyên kỳ cho tới khi người dùng chọn', () => {
    const d = d0();
    const r = checkPeriod(d, 'c', '2026-12', lines);
    expect(r.rows.find((x) => x.tx?.id === 'x')?.status).toBe('extra');
    expect(d.transactions.find((t) => t.id === 'x')!.statementPeriod).toBeUndefined();
  });
});

/* ---------------- P1-4 Nhập trùng giữa các lần nhập ---------------- */
describe('P1-4 cùng lần nhập vs khác lần nhập', () => {
  const f = (id: string, src: string, extra: Partial<Transaction> = {}) => swipe(id, '2026-11-16', 99_000, { merchant: 'Shopee', source: src, ...extra });

  it('cùng một lần nhập (cùng mã): hai dòng giống nhau là 2 giao dịch thật', () => {
    const d = withTx(base(), f('a', 'ai:file:m1'), f('b', 'ai:file:m1'));
    expect(findDuplicates(d)).toHaveLength(0);
  });

  it('nhập lại cùng sao kê lần khác (PDF rồi ảnh): nghi trùng', () => {
    const d = withTx(base(), f('a', 'ai:file:m1'), f('b', 'ai:file:m2'));
    expect(findDuplicates(d)).toHaveLength(1);
  });

  it('đọc trên máy rồi nhập bằng AI, hoặc Gmail rồi file: nghi trùng', () => {
    expect(findDuplicates(withTx(base(), f('a', 'local:file:m1'), f('b', 'ai:file:m2')))).toHaveLength(1);
    expect(findDuplicates(withTx(base(), f('a', 'gmail:abc'), f('b', 'ai:file:m2')))).toHaveLength(1);
  });

  it('bản cũ chưa có mã lần nhập: cùng lúc tạo → cùng lần; cách xa → khác lần', () => {
    const now = parseInt('1abc', 36);
    const tail = (n: number) => (n % 36 ** 4).toString(36).padStart(4, '0');
    const a = f(`aaaaaaaa${tail(now)}`, 'ai:file');
    const b = f(`bbbbbbbb${tail(now + 40)}`, 'ai:file');
    const c = f(`cccccccc${tail(now + 600_000)}`, 'ai:file');
    expect(sameImport(a, b)).toBe(true);
    expect(sameImport(a, c)).toBe(false);
    expect(findDuplicates(withTx(base(), a, b))).toHaveLength(0);
    expect(findDuplicates(withTx(base(), a, c))).toHaveLength(1);
  });

  it('dòng thêm khi đối soát với dòng nhập file: khác lần nhập → nghi trùng', () => {
    const d = withTx(base(), f('a', 'statement:2026-11-16|99000|SHOPEE', { statementPeriod: '2026-12' }), f('b', 'ai:file:m1'));
    expect(findDuplicates(d)).toHaveLength(1);
  });
});

/* ---------------- P1-1 Hoàn tiền quá ngày, về ví hay về thẻ ---------------- */
describe('P1-1 hoàn tiền: quá ngày dự kiến, nơi nhận', () => {
  // Tiền 4tr; mua 3tr bằng tài khoản ngày 01/12 (còn 1tr); quẹt thẻ 3tr ngày 15/11 → kỳ 12 hạn 25/12 → thiếu 2tr ngày 25/12.
  const setup = (refund?: { on: 'bank' | 'c'; expect?: string; approved?: boolean }) => {
    const wallet = swipe('w', '2026-12-01', 3_000_000, { accountId: 'bank', merchant: 'Khách sạn' });
    const card = swipe('k', '2026-11-15', 3_000_000, { merchant: 'Điện máy' });
    let d = withTx(base(4_000_000), wallet, card);
    if (refund) {
      const t = refund.on === 'bank' ? wallet : card;
      const r = requestRefund(t, 3_000_000, '2026-12-02', refund.expect);
      d = apply(d, [refund.approved === false ? r : approveRefund(r, true, '2026-12-03')]);
    }
    return d;
  };
  const kind = (d: AppData) => shortKind(cashflow(d, TODAY), moneyAside(d, TODAY), d);

  it('chưa có hoàn: thiếu 2tr ngày 25/12, vẫn thiếu', () => {
    const s = kind(setup())!;
    expect(s.amount).toBe(2_000_000);
    expect(s.date).toBe('2026-12-25');
    expect(s.cover).toBe('none');
  });

  it('3d.5: hoàn về ví đã duyệt, dự kiến 20/12 → đã tính vào dòng tiền, hết thiếu 25/12', () => {
    const d = setup({ on: 'bank', expect: '2026-12-20' });
    expect(refundLanding(d, d.transactions.find((t) => t.id === 'w')!, TODAY)).toEqual({ to: 'wallet' });
    expect(kind(d)).toBeUndefined();
  });

  it('3d.5: Chờ hoàn (chưa duyệt) có ngày 20/12 → không bù kỳ nào, vẫn thiếu 2tr', () => {
    const s = kind(setup({ on: 'bank', expect: '2026-12-20', approved: false }))!;
    expect(s).toMatchObject({ amount: 2_000_000, cover: 'none', requestedRefund: 3_000_000, timedIn: 0, possible: 0 });
  });

  it('hoàn về ví đã duyệt, chưa rõ ngày → chưa rõ ngày thu về; chưa duyệt → không tính', () => {
    expect(kind(setup({ on: 'bank' }))!.cover).toBe('undated');
    expect(kind(setup({ on: 'bank', approved: false }))!.cover).toBe('none');
  });

  it('dự kiến 10/12, hôm nay 14/12 chưa về → quá ngày dự kiến, không tính là nguồn bù chắc chắn', () => {
    const d = setup({ on: 'bank', expect: '2026-12-10' });
    const t = d.transactions.find((x) => x.id === 'w')!;
    expect(refundLate(t, TODAY)).toBe(true);
    expect(refundCover(d, t, TODAY, '2026-12-25')).toBe('late');
    const s = kind(d)!;
    expect(s.cover).toBe('late');
    expect(s.timedIn).toBe(0);
    expect(s.lateRefund).toBe(3_000_000);
  });

  it('hoàn về thẻ sau ngày chốt: trừ vào kỳ sau (hạn 25/01) → không bù được thiếu 25/12', () => {
    const d = setup({ on: 'c', expect: '2026-12-15' });
    const t = d.transactions.find((x) => x.id === 'k')!;
    const land = refundLanding(d, t, TODAY);
    expect(land).toMatchObject({ to: 'card', period: '2027-01', due: '2027-01-25', current: true });
    const s = kind(d)!;
    expect(s.cover).toBe('after');
    expect(s.timedIn).toBe(0);
    expect(s.afterRefund).toBe(3_000_000);
  });

  it('tiền ứng hộ hẹn trả sau ngày thiếu → "Thu hồi về sau ngày thiếu"; hẹn đã qua chưa trả → quá hẹn; hẹn trước → thiếu tạm', () => {
    const owe = (promise: string) => {
      let d = setup();
      d = apply(d, [{ ...d.transactions.find((x) => x.id === 'w')!, splits: [{ person: 'p1', amount: 2_500_000, paid: 0 }], myShare: 500_000 }]);
      return { ...d, settings: { ...d.settings, promises: { p1: promise } } };
    };
    expect(kind(owe('2027-01-11'))).toMatchObject({ cover: 'after', afterOwed: 2_500_000, afterDate: '2027-01-11' });
    expect(kind(owe('2026-12-10'))).toMatchObject({ cover: 'late', lateOwed: 2_500_000 });
    expect(kind(owe('2026-12-20'))).toMatchObject({ cover: 'timed', timedIn: 2_500_000 });
  });

  it('khoản hoàn đã duyệt, chọn kỳ ngân hàng trừ là kỳ 12 → giảm tiền trả thẻ hạn 25/12, hết thiếu', () => {
    let d = setup({ on: 'c', expect: '2026-12-15' });
    d = apply(d, [setRefundPeriod(d.transactions.find((x) => x.id === 'k')!, '2026-12')]);
    expect(kind(d)).toBeUndefined();
  });
});

/* ---------------- P1-2 Thử cân đối theo ngày / số tiền / nơi nhận ---------------- */
describe('P1-2 Thử cân đối', () => {
  it('mặc định không giả định về hôm nay: theo ngày hẹn / ngày dự kiến; hoàn của khoản quẹt thẻ → trừ vào thẻ', () => {
    let d = withTx(base(1_000_000), swipe('k', '2026-11-15', 3_000_000, { merchant: 'Điện máy', splits: [{ person: 'p1', amount: 1_000_000, paid: 0 }], myShare: 2_000_000 }));
    d = { ...d, settings: { ...d.settings, promises: { p1: '2026-12-20' } } };
    d = apply(d, [requestRefund(d.transactions[0], 500_000, '2026-12-02', '2026-12-18')]);
    const lv = balanceLevers(d, TODAY);
    expect(lv.find((l) => l.key === 'owed')).toMatchObject({ id: 'owed:p1', date: '2026-12-20', amount: 1_000_000, max: 1_000_000 });
    expect(lv.find((l) => l.key === 'refund')).toMatchObject({ id: 'refund:k', date: '2026-12-18', to: 'card', cardId: 'c' });
    expect(leverDate(d, lv.find((l) => l.key === 'refund')!)).toBe('2027-01-25');
  });

  it('được trả nợ ngày 26/12 không bù được thiếu 25/12; ngày 24/12 thì bù được; trả một phần thì bù một phần', () => {
    const d = withTx(base(1_000_000), swipe('k', '2026-11-15', 3_000_000));
    const fc = (l: Parameters<typeof simulate>[3]) => simulate(d, TODAY, '2026-12', l);
    const before = fc([]).firstShort!.amount;
    expect(before).toBe(2_000_000);
    expect(fc([{ key: 'owed', id: 'owed:p1', amount: 2_000_000, date: '2026-12-26' }]).firstShort?.amount).toBe(2_000_000);
    expect(fc([{ key: 'owed', id: 'owed:p1', amount: 2_000_000, date: '2026-12-24' }]).firstShort).toBeUndefined();
    expect(fc([{ key: 'owed', id: 'owed:p1', amount: 500_000, date: '2026-12-24' }]).firstShort?.amount).toBe(1_500_000);
  });

  it('hoàn về thẻ tính ở hạn kỳ thẻ chứa ngày hoàn, về ví tính đúng ngày về', () => {
    const d = withTx(base(1_000_000), swipe('k', '2026-11-15', 3_000_000));
    const card = simulate(d, TODAY, '2026-12', [{ key: 'refund', id: 'refund:k', amount: 3_000_000, date: '2026-12-15', to: 'card', cardId: 'c' }]);
    expect(card.firstShort?.amount).toBe(2_000_000);
    const wallet = simulate(d, TODAY, '2026-12', [{ key: 'refund', id: 'refund:k', amount: 3_000_000, date: '2026-12-15', to: 'wallet' }]);
    expect(wallet.firstShort).toBeUndefined();
  });
});

/* ---------------- P1-5 Sao kê chưa xác nhận ---------------- */
describe('P1-5 "Sao kê chưa xác nhận" đúng trạng thái', () => {
  it('kỳ đã chốt chưa xác nhận → nhắc; xác nhận số ngân hàng → hết nhắc', () => {
    const d = withTx(base(), swipe('a', '2026-11-20', 500_000));
    expect(cashflow(d, TODAY).pending.map((a) => a.id)).toEqual(['c']);
    expect(cardReserve(d, d.accounts[1], TODAY).periods.find((p) => p.period === '2026-12')?.status).toBe('unconfirmed');
    const ok = { ...d, accounts: d.accounts.map((a) => (a.id === 'c' ? { ...a, confirmed: { '2026-12': 500_000 } } : a)) };
    expect(cashflow(ok, TODAY).pending).toHaveLength(0);
  });
});

/* ---------------- Sửa khoản đã đối soát / khôi phục sao lưu ---------------- */
describe('dữ liệu đối soát không mất khi sửa / sao lưu', () => {
  const t = swipe('a', '2026-11-20', 500_000, {
    refund: { amount: 100_000, status: 'pending', date: '2026-12-01', expect: '2026-12-20' },
    ref: 'FT1',
    postedDate: '2026-11-21',
    distinctFrom: ['b'],
    statementPeriod: '2027-01',
    reconciled: '2027-01|2026-11-20|500000|X',
    hold: true,
  });

  it('sửa ghi chú / danh mục: giữ hoàn tiền, mã GD, giữ cả hai, kỳ sao kê, đã khớp', () => {
    const k = keptFields(t, false, 500_000, 'c');
    expect(k).toMatchObject({ refund: t.refund, ref: 'FT1', postedDate: '2026-11-21', distinctFrom: ['b'], statementPeriod: '2027-01', reconciled: t.reconciled, hold: true });
  });

  it('sửa số tiền: bỏ dấu đã khớp dòng sao kê (phải đối soát lại), vẫn giữ hoàn tiền', () => {
    const k = keptFields(t, false, 450_000, 'c');
    expect(k.reconciled).toBeUndefined();
    expect(k.statementPeriod).toBeUndefined();
    expect(k.refund).toEqual(t.refund);
  });

  it('sao lưu → khôi phục: giữ nguyên dòng sao kê, số ban đầu, đánh dấu huỷ / ghi nhầm / chờ xác minh, mã lần nhập', async () => {
    const { migrate } = await import('../store');
    const d = withTx(
      base(),
      t,
      swipe('w', '2026-11-22', 70_000, { cancelled: true, cancelReason: 'wrong' }),
      swipe('f', '2026-11-23', 80_000, { source: 'ai:file:m1' }),
    );
    d.accounts = d.accounts.map((a) => (a.id === 'c' ? { ...a, stmtLines: { '2026-12': [line('2026-11-20', 'X', 500_000)] }, stmtStart: { '2026-12': 650_000 } } : a));
    const once = migrate(JSON.parse(JSON.stringify(d)));
    expect(once.transactions).toEqual(d.transactions);
    expect(once.accounts.find((a) => a.id === 'c')).toMatchObject({ stmtLines: { '2026-12': [line('2026-11-20', 'X', 500_000)] }, stmtStart: { '2026-12': 650_000 } });
    expect(migrate(JSON.parse(JSON.stringify(once)))).toEqual(once);
  });
});
