/** TASK-0022 22A — tác động của khoản mua lên mục tiêu, theo bảng ca nghiệp vụ. Số giả. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { goalImpact, tryDelay, type PlannedGoal } from './goalImpact';
import type { AppData, Goal } from './types';

const K = 1_000;
const M = 1_000_000;
const TODAY = '2026-12-24';
const saved: Goal = { id: 'quy', name: 'Quỹ', target: 10 * M, deposits: [{ date: '2026-12-01', amount: 8 * M, at: 'vi' }] };
const quy = (x: Partial<PlannedGoal> = {}): PlannedGoal => ({ id: 'quy', state: { target: 10 * M, saved: 8 * M, plan: { amount: M, day: 5, from: '2027-01-01' } }, link: 'separate', ...x });
const trip: PlannedGoal = { id: 'dulich', state: { target: 5 * M, saved: M, plan: { amount: 400 * K, day: 5, from: '2027-01-01' } }, link: 'separate' };
/** Ví = 8 triệu quỹ + `free`; thẻ chốt 1 hạn 25. */
const make = (free: number, x: Partial<AppData> = {}): AppData =>
  ({
    ...starterData(),
    setupPending: undefined,
    budgets: [],
    installments: [],
    recurring: [],
    transactions: [],
    goals: [saved],
    accounts: [
      { id: 'vi', name: 'Ví', kind: 'ewallet', balanceAdjust: 8 * M + free },
      { id: 'the', name: 'Thẻ', kind: 'credit', cutoffDay: 1, dueDay: 25, creditLimit: 20 * M },
    ],
    ...x,
  }) as AppData;
const go = (d: AppData, amount: number, goals: PlannedGoal[], accountId = 'vi') => goalImpact(d, TODAY, { amount, categoryId: 'food', accountId }, goals);
/** Để dành `limit` mỗi tháng, từ tháng 1. */
const budget = (limit: number) => [{ period: '2027-01', income: 0, lines: [{ categoryId: 'saving', limit }] }];

describe('22A mua bằng ví', () => {
  it('ca 1: dư 300k sau khi góp, mua 200k: giữ lịch góp, còn 100k, đạt 05/02', () => {
    expect(go(make(1.3 * M), 200 * K, [quy()])).toMatchObject({ status: 'ok', left: 100 * K, goals: [{ id: 'quy', reach: '2027-02-05' }] });
  });
  it('ca 2, 3: mua 900k thiếu 600k: bớt chi 600k, hoặc dời quỹ thì góp 400k, đạt 05/03', () => {
    const r = go(make(1.3 * M), 900 * K, [quy()]);
    expect(r).toMatchObject({ status: 'tradeoff', left: -600 * K, gap: { had: 0, added: 600 * K }, shortOn: '2027-01-05' });
    expect(r.goals[0].delay).toEqual({ ok: true, date: '2027-01-05', before: M, after: 400 * K, reachBefore: '2027-02-05', reachAfter: '2027-03-05' });
  });
  it('ca 4: quỹ du lịch chỉ góp 400k thì không bù nổi 600k; mỗi mục tiêu xét riêng, không tự chọn', () => {
    const r = go(make(1.7 * M), 900 * K, [quy(), trip]);
    expect(r).toMatchObject({ status: 'tradeoff', gap: { added: 600 * K } });
    expect(r.goals.map((g) => g.delay?.ok)).toEqual([true, false]);
    expect(r.goals[1]).toMatchObject({ reach: '2027-10-05', delay: { reason: 'tooSmall', max: 400 * K } });
  });
  it('biên ±1đ', () => {
    expect([300 * K, 300 * K + 1].map((v) => go(make(1.3 * M), v, [quy()]).status)).toEqual(['ok', 'tradeoff']);
  });
  it('ca 9: đã thiếu sẵn trước khi mua thì tách riêng', () => {
    expect(go(make(900 * K), 200 * K, [quy()]).gap).toEqual({ had: 100 * K, added: 200 * K });
  });
  it('ca 6, 8: nguồn trả không đủ: Chưa nên mua, không đem mục tiêu ra bù', () => {
    const r = go(make(1.3 * M), 10 * M, [quy()]);
    expect(r).toMatchObject({ status: 'blocked', buy: { reason: 'source' } });
    expect(r.goals[0].delay).toBeUndefined();
  });
  it('ca 10: chưa có lịch góp', () => {
    expect(go(make(M), 100 * K, [quy({ state: { target: 10 * M, saved: 8 * M } })])).toMatchObject({ status: 'noPlan', goals: [{ reach: undefined }] });
    expect(go(make(M), 100 * K, []).status).toBe('noPlan');
  });
  it('ca 11: đã góp một phần tháng này thì chỉ chừa phần còn lại', () => {
    const g = quy({ state: { target: 10 * M, saved: 8 * M, doneThisMonth: 700 * K, plan: { amount: M, day: 28, from: '2026-01-01' } } });
    // Tháng 12 còn 300k, tháng 1 góp đủ 1 triệu.
    expect(go(make(1.3 * M), 1, [g])).toMatchObject({ status: 'tradeoff', left: -1, shortOn: '2027-01-28' });
  });
});

describe('22A mua bằng thẻ', () => {
  it('ca 5: tiền ra ngày hạn thẻ, kỳ góp 05/01 trước đó không đổi', () => {
    const r = go(make(3 * M), 2 * M, [quy()], 'the');
    expect(r).toMatchObject({ status: 'ok', left: 0, buy: { due: '2027-01-25' } });
  });
  it('thẻ làm thiếu ngày 25/01: lấy từ kỳ góp gần nhất trước đó', () => {
    const r = go(make(2.5 * M), 2 * M, [quy()], 'the');
    expect(r).toMatchObject({ status: 'tradeoff', shortOn: '2027-01-25', gap: { added: 500 * K } });
    expect(r.goals[0].delay).toMatchObject({ ok: true, date: '2027-01-05', after: 500 * K });
  });
  it('sao kê không đủ tiền trả: Chưa nên mua', () => {
    expect(go(make(M), 2 * M, [quy()], 'the')).toMatchObject({ status: 'blocked', buy: { reason: 'short' } });
  });
});

describe('22A quan hệ với ngân sách Để dành (ca 13)', () => {
  const d = (free: number) => make(free, { budgets: budget(M) });
  it('trong ngân sách: chừa một lần; khoản riêng: chừa cả hai', () => {
    expect(go(d(1.3 * M), 300 * K, [quy({ link: 'inBudget' })])).toMatchObject({ status: 'ok', left: 0 });
    expect(go(d(1.3 * M), 300 * K, [quy()])).toMatchObject({ status: 'tradeoff', left: -M });
  });
  it('ngân sách lớn hơn lịch góp: phần dư của ngân sách vẫn phải chừa', () => {
    expect(go(make(2 * M, { budgets: budget(1.5 * M) }), 500 * K, [quy({ link: 'inBudget' })])).toMatchObject({ status: 'ok', left: 0 });
  });
  it('chưa chọn quan hệ: làm đổi kết quả thì hỏi, không đổi thì vẫn kết luận', () => {
    expect(go(d(1.3 * M), 300 * K, [quy({ link: undefined })])).toMatchObject({ status: 'verify', ask: ['quy'] });
    expect(go(d(5 * M), 300 * K, [quy({ link: undefined })]).status).toBe('ok');
  });
});

it('ca 16: không đổi dữ liệu đầu vào', () => {
  const d = make(1.3 * M, { budgets: budget(M) });
  const g = [quy(), trip];
  const copy = structuredClone([d, g]);
  go(d, 900 * K, g);
  go(d, 900 * K, g, 'the');
  expect([d, g]).toEqual(copy);
});

describe('thử dời một kỳ góp rồi tính lại cả kế hoạch', () => {
  const x = { amount: 900 * K, categoryId: 'food', accountId: 'vi' };
  it('khoản riêng: góp 400k kỳ 05/01 thì hết thiếu, đạt 05/03', () => {
    const r = tryDelay(make(1.3 * M), TODAY, x, [quy()], 'quy')!;
    expect(r).toMatchObject({ solved: true, less: { '2027-01-05': 600 * K }, impact: { status: 'ok', left: 0, goals: [{ reach: '2027-03-05' }] } });
  });
  it('thuộc ngân sách Để dành: ngân sách tháng đó cũng giảm theo, không chừa lại phần đã đồng ý góp ít', () => {
    const d = make(1.3 * M, { budgets: budget(M) as AppData['budgets'] });
    const r = tryDelay(d, TODAY, x, [quy({ link: 'inBudget' })], 'quy')!;
    expect(r).toMatchObject({ solved: true, impact: { status: 'ok', left: 0 } });
  });
  it('mục tiêu khoá, hoặc kỳ góp không đủ bù: không có phương án', () => {
    expect(tryDelay(make(1.3 * M), TODAY, x, [quy({ flexible: false })], 'quy')).toBeUndefined();
    expect(tryDelay(make(1.7 * M), TODAY, x, [quy(), trip], 'dulich')).toBeUndefined();
  });
});

it('chưa nhập số dư ví nào (tiền lấy từ Cài đặt): khoản mua vẫn bị trừ khi xét mục tiêu', () => {
  const d = make(0, { goals: [{ ...saved, deposits: [] }] });
  const e = { ...d, accounts: d.accounts.map((a) => ({ ...a, balanceAdjust: undefined })), settings: { ...d.settings, cashOnHand: 1.3 * M } } as AppData;
  expect(go(e, 200 * K, [quy()])).toMatchObject({ status: 'ok', left: 100 * K });
  expect(go(e, 900 * K, [quy()])).toMatchObject({ status: 'tradeoff', left: -600 * K });
});
