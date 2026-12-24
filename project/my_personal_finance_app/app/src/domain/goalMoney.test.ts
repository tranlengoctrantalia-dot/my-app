/** TASK-0021 P0-09 — tiền mục tiêu còn trong ví không quay lại tiền có thể chi. Số giả. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { budgetReport, goalLinks } from './calc';
import { canBuy } from './canbuy';
import { cashflow } from './cashflow';
import { resolveDup, undoDup } from './dedupe';
import { forecast } from './forecast';
import { goalPlaces, goalsToVerify, heldForGoals, linkChoices } from './goalMoney';
import { moneyAside } from './home';
import type { AppData, Goal, GoalDeposit, Transaction } from './types';

const M = 1_000_000;
const goal = (id: string, ...deposits: GoalDeposit[]): Goal => ({ id, name: id, target: 5 * M, deposits });
const dep = (date: string, m: number, x: Partial<GoalDeposit> = {}): GoalDeposit => ({ date, amount: m * M, ...x });
const tx = (id: string, date: string, m: number, x: Partial<Transaction> = {}): Transaction => ({ id, date, merchant: id, amount: m * M, myShare: m * M, categoryId: 'food', accountId: 'bank', reimbursed: 0, ...x });
const saving = (id: string, date: string, m: number, x: Partial<Transaction> = {}) => tx(id, date, m, { categoryId: 'saving', ...x });
/** NH 10 triệu, MoMo 0, "Sổ" không theo dõi số dư. */
const make = (goals: Goal[], transactions: Transaction[] = [], x: Partial<AppData> = {}): AppData =>
  ({
    ...starterData(),
    setupPending: undefined,
    budgets: [],
    installments: [],
    recurring: [],
    transactions,
    goals,
    accounts: [
      { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: 10 * M },
      { id: 'momo', name: 'MoMo', kind: 'ewallet', balanceAdjust: 0 },
      { id: 'so', name: 'Sổ', kind: 'bank' },
      { id: 'cc', name: 'Thẻ', kind: 'credit', cutoffDay: 1, dueDay: 16 },
    ],
    ...x,
  }) as AppData;
const can = (d: AppData, ...days: string[]) => days.map((t) => cashflow(d, t).amount / M);
const DAYS = ['2026-12-31', '2027-01-01', '2027-02-01', '2028-01-01'];
const T = '2027-01-05';
const state = (d: AppData, g = 'g') => heldForGoals(d, T).states[g];
const range = (d: AppData, t = T) => {
  const h = heldForGoals(d, t);
  return [h.low / M, h.est / M, h.high / M];
};
const OUT = { at: 'out', txId: 't' };

describe('P0-09 giữ tiền mục tiêu qua thời gian', () => {
  for (const [name, x] of [
    ['chưa rõ nơi giữ (bản cũ)', { opening: false }],
    ['còn trong ví', { at: 'bank' }],
  ] as const) {
    it(`${name}: qua tháng, qua năm vẫn 7 triệu`, () => expect(can(make([goal('g', dep('2026-12-20', 3, x))]), ...DAYS)).toEqual([7, 7, 7, 7]));

    it(`${name}: góp nhiều lần, rút một phần, rút hết`, () => {
      const d = make([goal('g', dep('2026-11-20', 1, x), dep('2026-12-20', 3, x), dep('2027-01-10', -1.5, x), dep('2027-02-10', -2.5, x))]);
      expect(can(d, '2026-11-30', '2026-12-31', '2027-01-01', '2027-01-10', '2027-02-10', '2027-03-01')).toEqual([9, 6, 6, 7.5, 10, 10]);
    });

    it(`${name}: hai mục tiêu: rút / xoá mục tiêu này không nhả tiền mục tiêu kia`, () => {
      const d = make([goal('a', dep('2026-12-01', 2, x)), goal('b', dep('2026-12-02', 3, x), dep('2027-01-02', -3, x))]);
      expect(can(d, '2026-12-31', T)).toEqual([5, 8]);
      expect(can({ ...d, goals: d.goals!.slice(1) }, T)).toEqual([10]);
    });

    it(`${name}: dự báo và Mua được không giống nhau hai bên mốc tháng`, () => {
      const d = make([goal('g', dep('2026-12-20', 3, x))]);
      const days = ['2026-12-31', '2027-01-01'];
      expect(days.map((t) => forecast(d, t, '2027-03').months.at(-1)!.end / M)).toEqual([7, 7]);
      const r = days.map((t) => canBuy(d, t, { amount: M, categoryId: 'food', accountId: 'bank' }));
      expect(r.map((v) => [v.verdict, v.before.spendable / M])).toEqual([
        ['ok', 7],
        ['ok', 7],
      ]);
    });
  }

  it('góp có ngày sau hôm nay thì chưa giữ', () => expect(can(make([goal('g', dep('2027-01-20', 3, { at: 'bank' }))]), T)).toEqual([10]));
});

describe('P0-09 chắc chắn, ước tính, chưa xác minh', () => {
  it('chuyển ra tài khoản không theo dõi / có giao dịch Để dành đã nối: trừ một lần, chắc chắn', () => {
    for (const t of [tx('t', '2026-12-20', 3, { kind: 'transfer', toAccountId: 'so' }), saving('t', '2026-12-20', 3)]) {
      const d = make([goal('g', dep('2026-12-20', 3, OUT))], [t]);
      expect(can(d, ...DAYS)).toEqual([7, 7, 7, 7]);
      expect(state(d)).toEqual(['linked']);
      expect(range(d)).toEqual([0, 0, 0]);
    }
  });

  it('chuyển sang ví khác đang theo dõi: tiền vẫn trong tổng, vẫn giữ', () => {
    const t = tx('t', '2026-12-20', 3, { kind: 'transfer', toAccountId: 'momo' });
    expect(can(make([goal('g', dep('2026-12-20', 3, { at: 'momo' }))], [t]), T)).toEqual([7]);
    // Nối nhầm là "đã ra ngoài": giao dịch này không làm giảm tổng tiền → vẫn giữ, báo kiểm tra.
    const wrong = make([goal('g', dep('2026-12-20', 3, OUT))], [t]);
    expect([can(wrong, T), state(wrong)]).toEqual([[7], ['broken']]);
  });

  it('cùng tháng, cùng số tiền nhưng chưa nối: chỉ là ước tính, không tự xác nhận', () => {
    const d = make([goal('g', dep('2026-12-20', 3))], [saving('t', '2026-12-21', 3)]);
    const copy = structuredClone(d);
    expect(state(d)).toEqual(['guess']);
    expect(range(d)).toEqual([0, 0, 3]);
    expect(goalsToVerify(d, heldForGoals(d, T)).map((g) => g.id)).toEqual(['g']);
    expect(d).toEqual(copy);
  });

  it('người dùng xác nhận là khoản độc lập: giữ thêm, và Để dành tháng đó cộng cả hai', () => {
    const d = make([goal('g', dep('2026-12-20', 3, { at: 'bank' }))], [saving('t', '2026-12-21', 3)]);
    expect(can(d, T)).toEqual([4]);
    expect(budgetReport(d, '2026-12').unbudgeted.find((x) => x.categoryId === 'saving')?.spent).toBe(6 * M);
    const linked = make([goal('g', dep('2026-12-20', 3, OUT))], [saving('t', '2026-12-21', 3)]);
    expect(budgetReport(linked, '2026-12').unbudgeted.find((x) => x.categoryId === 'saving')?.spent).toBe(3 * M);
    const old = make([goal('g', dep('2026-12-20', 3))], [saving('t', '2026-12-21', 3)]);
    expect(budgetReport(old, '2026-12').unbudgeted.find((x) => x.categoryId === 'saving')?.spent).toBe(3 * M);
  });

  it('khoản đã nối không bù ước tính cho lần góp khác', () => {
    const d = make([goal('g', dep('2026-12-20', 3, OUT), dep('2026-12-21', 2))], [saving('t', '2026-12-20', 3)]);
    expect(can(d, ...DAYS)).toEqual([5, 5, 5, 5]);
    expect(state(d)).toEqual(['linked', 'unsure']);
  });

  it('tiền có sẵn: chưa rõ thì chưa trừ và ghi chưa xác minh; đã ghi thì theo nơi giữ', () => {
    const d = make([goal('g', dep('2026-12-20', 3, { opening: true }))]);
    expect([can(d, T), state(d), range(d)]).toEqual([[10], ['opening'], [0, 0, 3]]);
    expect(can(make([goal('g', dep('2026-12-20', 3, { opening: true, at: 'bank' }))]), T)).toEqual([7]);
    expect(range(make([goal('g', dep('2026-12-20', 3, { opening: true, at: 'out' }))]))).toEqual([0, 0, 0]);
  });
});

describe('P0-09 giao dịch đã nối', () => {
  it('một giao dịch không giải thích quá số tiền của nó, dù nối nhiều lần góp ở nhiều mục tiêu', () => {
    const d = make([goal('a', dep('2026-12-20', 3, OUT)), goal('b', dep('2026-12-21', 2, OUT))], [saving('t', '2026-12-20', 4)]);
    expect([...goalLinks(d).values()].map((x) => x.explained / M)).toEqual([3, 1]);
    expect([state(d, 'a'), state(d, 'b'), range(d)]).toEqual([['linked'], ['broken'], [0, 1, 1]]);
    expect(can(d, T)).toEqual([5]);
  });

  it('sửa nhỏ đi, huỷ, xoá giao dịch: giữ lại phần không còn giải thích; hoàn tác thì trở lại như cũ', () => {
    const d = make([goal('g', dep('2026-12-20', 3, OUT))], [saving('t', '2026-12-20', 3)]);
    const edit = (x: Partial<Transaction>) => ({ ...d, transactions: [{ ...d.transactions[0], ...x }] });
    expect(range(edit({ amount: M, myShare: M }))).toEqual([0, 2, 2]);
    for (const gone of [edit({ cancelled: true }), { ...d, transactions: [] }]) {
      expect([can(gone, T), state(gone)]).toEqual([[7], ['broken']]);
      expect({ ...gone, transactions: d.transactions }).toEqual(d);
    }
    expect(can(d, T)).toEqual([7]);
  });

  it('gộp trùng giao dịch đã nối: theo khoản được giữ; hoàn tác gộp vẫn nối đúng', () => {
    const a = saving('t', '2026-12-20', 3);
    const b = saving('t2', '2026-12-20', 3);
    const d = make([goal('g', dep('2026-12-20', 3, OUT))], [a, b]);
    const r = resolveDup(d, { a: b, b: a }, 'old', T);
    const both = [r.keep, { ...r.keep, mergeLog: undefined }];
    expect(r.keep.mergeLog?.[0].dropped.id).toBe('t');
    const after = { ...d, transactions: [both[0]] };
    expect(state(after)).toEqual(['linked']);
    const u = undoDup(after, r.keep)!;
    expect(state({ ...d, transactions: [u.keep, u.restore] })).toEqual(['linked']);
  });

  it('danh sách để nối: chỉ khoản Để dành / chuyển ra ngoài còn phần chưa dùng', () => {
    const d = make(
      [goal('a', dep('2026-12-20', 3, OUT)), goal('b', dep('2026-12-21', 2))],
      [saving('t', '2026-12-20', 4), saving('x', '2026-10-01', 4), tx('an', '2026-12-20', 1), tx('noi', '2026-12-20', 1, { kind: 'transfer', toAccountId: 'momo' }), tx('ra', '2026-12-22', 1, { kind: 'transfer', toAccountId: 'so' }), tx('the', '2026-12-22', 1, { kind: 'transfer', toAccountId: 'cc' })],
    );
    expect(linkChoices(d, d.goals![1].deposits[0]).map((x) => [x.tx.id, x.left / M])).toEqual([
      ['ra', 1],
      ['t', 1],
    ]);
  });
});

describe('P0-09 ví thay đổi', () => {
  it('chuyển giữa hai ví: tổng giữ không đổi; ví cũ thiếu thì báo lệch, không tự nhả', () => {
    const g = [goal('g', dep('2026-12-20', 3, { at: 'bank' }))];
    const ok = make(g, [tx('t', '2027-01-02', 5, { kind: 'transfer', toAccountId: 'momo' })]);
    expect([can(ok, T), heldForGoals(ok, T).over]).toEqual([[7], []]);
    const short = make(g, [tx('t', '2027-01-02', 8, { kind: 'transfer', toAccountId: 'momo' })]);
    expect(can(short, T)).toEqual([7]);
    expect(heldForGoals(short, T).over).toEqual([{ accountId: 'bank', held: 3 * M, balance: 2 * M, missing: M }]);
  });

  it('chuyển ra ngoài lấn vào tiền mục tiêu: có thể chi âm, báo lệch đúng số', () => {
    const d = make([goal('g', dep('2026-12-20', 3, { at: 'bank' }))], [tx('t', '2027-01-02', 9, { kind: 'transfer', toAccountId: 'so' })]);
    expect(can(d, T)).toEqual([-2]);
    expect(heldForGoals(d, T).over).toEqual([{ accountId: 'bank', held: 3 * M, balance: M, missing: 2 * M }]);
  });

  it('chưa rõ ví nào mà nhiều hơn tổng tiền: cũng báo', () => {
    const d = make([goal('g', dep('2026-12-20', 12))]);
    expect(heldForGoals(d, T).over).toEqual([{ held: 12 * M, balance: 10 * M, missing: 2 * M }]);
  });

  it('ví đã ghi bị xoá: vẫn giữ, báo kiểm tra', () => {
    const d = make([goal('g', dep('2026-12-20', 3, { at: 'mat' }))]);
    expect([can(d, T), state(d), range(d)]).toEqual([[7], ['gone'], [0, 3, 3]]);
  });

  it('nhập lại số dư ví: phần giữ không đổi', () => {
    const d = make([goal('g', dep('2026-12-20', 3, { at: 'bank' }))]);
    d.accounts[0] = { ...d.accounts[0], balanceAt: { date: '2026-12-28', amount: 8 * M, seen: [], v: 3 } };
    expect(can(d, T)).toEqual([5]);
  });

  it('rút mà chưa ghi rút từ đâu: không giữ quá số mục tiêu đang có', () => {
    const d = make([goal('g', dep('2026-12-20', 3, { at: 'bank' }), dep('2027-01-02', -2))]);
    expect(range(d)).toEqual([1, 1, 1]);
  });

  it('rút đúng nơi: phần ở ngoài không làm nhả phần trong ví', () => {
    const d = make([goal('g', dep('2026-12-20', 3, { at: 'bank' }), dep('2026-12-20', 2, { at: 'out' }), dep('2027-01-02', -2, { at: 'out' }))]);
    expect(can(d, T)).toEqual([7]);
    expect(goalPlaces(d.goals![0])).toEqual([{ at: 'bank', amount: 3 * M }]);
  });

  it('chưa nhập số dư ví nào: tính trên tiền ở Cài đặt', () => {
    const d = make([goal('g', dep('2026-12-20', 3, { at: 'so' }))], [], { accounts: [{ id: 'so', name: 'Sổ', kind: 'bank' }] });
    d.settings = { ...d.settings, cashOnHand: 10 * M };
    expect(can(d, T)).toEqual([7]);
  });

  it('Tiền để riêng ở trang chủ không hiện lại phần đã trừ', () => {
    const d = make([goal('g', dep('2026-12-20', 3, { at: 'bank' }), dep('2026-12-20', 2, { at: 'out' }))]);
    expect(moneyAside(d, T).fund).toBe(2 * M);
  });
});

describe('P0-09 Mua được không khi chưa xác minh', () => {
  /** Tiền 10, nợ thẻ 5 hạn 16/01, có sẵn 3 chưa rõ ở đâu. */
  const d = (x: Partial<GoalDeposit> = { opening: true }) => make([goal('Quỹ', dep('2026-12-20', 3, x))], [tx('the', '2026-12-10', 5, { accountId: 'cc' })]);
  const buy = (data: AppData, m: number) => canBuy(data, T, { amount: m * M, categoryId: 'food', accountId: 'bank' });

  it('đổi kết luận: không chốt, hiện đủ hai kịch bản và tên mục tiêu', () => {
    const r = buy(d(), 4);
    expect(r).toMatchObject({ verdict: 'consider', reason: 'verify', verify: [{ id: 'Quỹ' }] });
    expect(r.scenarios!.map((s) => [s.where, s.held / M, s.verdict])).toEqual([
      ['out', 0, 'ok'],
      ['held', 3, 'no'],
    ]);
  });

  it('không đổi kết luận, hoặc đã xác minh: chốt bình thường', () => {
    expect(buy(d(), 1)).toMatchObject({ verdict: 'ok' });
    expect(buy(d(), 1).scenarios).toBeUndefined();
    expect(buy(d(), 6)).toMatchObject({ verdict: 'no', reason: 'short' });
    expect(buy(d({ opening: true, at: 'out' }), 4)).toMatchObject({ verdict: 'ok' });
    expect(buy(d({ opening: true, at: 'bank' }), 4)).toMatchObject({ verdict: 'no', reason: 'short' });
  });
});
