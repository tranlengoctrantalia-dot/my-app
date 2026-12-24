// @vitest-environment jsdom
/**
 * TASK-0021 Đợt 3d.6.1 — bấm thử form Hoàn tiền thật (React + kho dữ liệu thật, lưu localStorage).
 * Số giả. Hôm nay 27/12/2026. Thẻ A chốt 6 hạn 25; thẻ B chốt 15 hạn 5 tháng sau.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { starterData } from '../data/starter';
import { periodLeft, statement, stmtPeriodOf } from '../domain/calc';
import { assignPeriod, confirmLine } from '../domain/reconcile';
import { resolveDup, undoDup } from '../domain/dedupe';
import { refundChecks } from '../domain/refund';
import type { AppData, Transaction } from '../domain/types';
import { StoreProvider, useStore } from '../store';
import { CardStatement } from '../screens/CardStatement';
import { Overview } from '../screens/Overview';
import { PeriodCheckSheet } from './PeriodCheck';
import { RefundSheet } from './Refund';
import { TxForm } from './TxForm';

// Không đăng nhập Google trong test.
vi.mock('../sync/DriveSync', () => ({ useDriveSync: () => ({ enabled: false, session: null, status: 'idle' }) }));

const KEY = 'vi-cua-nang/v1';
const P12 = '2026-12';
const tx = (id: string, date: string, amount: number, accountId: string, extra: Partial<Transaction> = {}): Transaction => ({
  id, date, merchant: id, amount, myShare: amount, categoryId: 'shopping', accountId, reimbursed: 0, ...extra,
});
function base(confA: Record<string, number>, confB: Record<string, number>, ...txs: Transaction[]): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.settings = { ...d.settings, cutoffDay: 6, dueDay: 25, cashOnHand: 0 };
  d.accounts = [
    { id: 'bank', name: 'Ngân hàng', kind: 'bank', balanceAdjust: 20_000_000 },
    { id: 'a', name: 'Thẻ A', kind: 'credit', cutoffDay: 6, dueDay: 25, confirmed: confA },
    { id: 'b', name: 'Thẻ B', kind: 'credit', cutoffDay: 15, dueDay: 5, confirmed: confB },
  ];
  return { ...d, budgets: [], goals: [], installments: [], transactions: txs };
}
const now = () => JSON.parse(localStorage.getItem(KEY)!) as AppData;
const back = () => now().transactions.find((x) => x.refundOf === 'mon')!;
const seed = (d: AppData) => localStorage.setItem(KEY, JSON.stringify(d));

/** Mở form cho giao dịch `id` lấy từ sổ hiện tại. */
function open(id: string) {
  cleanup();
  const Host = () => {
    const { data } = useStore();
    const cur = data.transactions.find((x) => x.id === id);
    return cur ? <RefundSheet tx={cur} onClose={() => {}} /> : null;
  };
  render(<StoreProvider><Host /></StoreProvider>);
}
/** Mở form Sổ chi cho giao dịch `id`. */
function openTx(id: string) {
  cleanup();
  const Host = () => {
    const { data } = useStore();
    const cur = data.transactions.find((x) => x.id === id);
    return cur ? <TxForm tx={cur} onClose={() => {}} /> : null;
  };
  render(<StoreProvider><Host /></StoreProvider>);
}
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const pressed = (name: string | RegExp) => screen.getByRole('button', { name }).getAttribute('aria-pressed') === 'true';
const setDate = (v: string) => fireEvent.change(document.querySelector('input[type=date]')!, { target: { value: v } });
const setAmount = (v: string) => fireEvent.change(document.querySelector('.field--big input, .money-input input')!, { target: { value: v } });
const setAccount = (v: string) => fireEvent.change(document.querySelector('select')!, { target: { value: v } });
const saveBtn = () => screen.getByRole('button', { name: /^Lưu/ }) as HTMLButtonElement;

const noop = () => {};
const card = () => {
  cleanup();
  render(<StoreProvider><CardStatement period={P12} setPeriod={noop} onEdit={noop} onPay={noop} onAddInstallment={noop} /></StoreProvider>);
  document.querySelectorAll('details').forEach((x) => (x.open = true));
  const pick = screen.queryAllByRole('button', { name: /^(Thẻ )?A$/ })[0];
  if (pick) fireEvent.click(pick);
  fireEvent.click(document.querySelector('.card-more')!);
};
const home = () => {
  cleanup();
  render(<StoreProvider><Overview go={noop} onEdit={noop} onHelp={noop} onTransfer={noop} onAdd={noop} onIncome={noop} onPay={noop} onCanBuy={noop} remindToday={false} /></StoreProvider>);
  fireEvent.click(screen.getAllByRole('button', { name: /Dự kiến cuối tháng/ })[0]);
};

/** Bốn nơi có cùng báo khoản "hoan" với số tiền `amount` không. */
function seenAt(amount: string, form: RegExp) {
  card();
  const list = [...document.querySelectorAll('.reserve-card .row-btn')].find((x) => x.textContent!.includes('hoan'));
  const row = [...document.querySelectorAll('.ledger--on-accent > div')].find((x) => /Hoàn (chưa rõ|cần kiểm tra)/.test(x.textContent!));
  const theoDoi = list?.textContent?.includes(amount) ?? false;
  const saoKe = row?.textContent?.includes(amount) ?? false;
  home();
  const tongQuan = [...document.querySelectorAll('.eom__row--back')].some((x) => x.textContent!.includes('hoan') && x.textContent!.includes(amount));
  open('hoan');
  return { theoDoi, saoKe, tongQuan, form: !!screen.queryByText(form) };
}
const ALL = { theoDoi: true, saoKe: true, tongQuan: true, form: true };
const NONE = { theoDoi: false, saoKe: false, tongQuan: false };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-27T10:00:00+07:00') });
  localStorage.clear();
  window.scrollTo = () => {};
  Element.prototype.scrollIntoView = () => {};
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const wait = (extra: Partial<Transaction> = {}) => tx('mon', '2026-11-20', 1_000_000, 'a', { refund: { amount: 1_000_000, status: 'pending', date: '2026-12-10', approved: '2026-12-11' }, ...extra });
const came = (date: string, extra: Partial<Transaction> = {}) => tx('hoan', date, -1_000_000, 'a', { refundOf: 'mon', ...extra });

describe('P0-01 đổi tài khoản nhận hoàn', () => {
  const two = () => base({ [P12]: 4_000_000 }, { [P12]: 2_000_000 }, tx('a1', '2026-11-20', 3_000_000, 'a'), tx('mon', '2026-11-20', 1_000_000, 'a'), tx('b1', '2026-12-01', 2_000_000, 'b'));

  it('thẻ A đã chọn kỳ + "Chưa trừ", đổi sang thẻ B: không mang câu trả lời sang, thẻ B không bị giảm', () => {
    const d = two();
    d.transactions.push(came('2026-12-20', { refundPeriod: P12, refundStated: { period: P12, total: 4_000_000, included: false } }));
    seed(d);
    open('hoan');
    setAccount('b');
    const auto = pressed('Tự động');
    fireEvent.click(saveBtn());
    expect(back().accountId).toBe('b');
    expect(periodLeft(now(), 'b', P12)).toBe(2_000_000);
    expect(back().refundPeriod).toBeUndefined();
    expect(back().refundStated).toBeUndefined();
    expect(auto).toBe(true);
    expect(periodLeft(now(), 'a', P12)).toBe(4_000_000);
  });

  it('đổi A → B → A cũng phải trả lời lại', () => {
    const d = two();
    d.transactions.push(came('2026-12-20', { refundPeriod: P12, refundStated: { period: P12, total: 4_000_000, included: false } }));
    seed(d);
    open('hoan');
    setAccount('b');
    setAccount('a');
    fireEvent.click(saveBtn());
    expect(periodLeft(now(), 'a', P12)).toBe(4_000_000);
    expect(back().refundStated).toBeUndefined();
  });

  it('đổi sang ví: không còn kỳ, tiền vào ví, nợ thẻ giữ nguyên', () => {
    const d = two();
    d.transactions.push(came('2026-12-20', { refundPeriod: P12, refundStated: { period: P12, total: 4_000_000, included: false } }));
    seed(d);
    open('hoan');
    setAccount('bank');
    fireEvent.click(saveBtn());
    expect(back()).toMatchObject({ accountId: 'bank' });
    expect(back().refundPeriod).toBeUndefined();
    expect(periodLeft(now(), 'a', P12)).toBe(4_000_000);
  });

  it('đổi thẻ ở form Sổ chi: cũng bỏ kỳ và câu trả lời của thẻ cũ', () => {
    const d = two();
    // Hai thẻ cùng số sao kê: trường hợp xấu nhất, số khớp nên câu trả lời cũ vẫn "hợp lệ".
    d.accounts[2].confirmed = { [P12]: 4_000_000 };
    d.transactions.push(came('2026-12-20', { refundPeriod: P12, refundStated: { period: P12, total: 4_000_000, included: false } }));
    seed(d);
    openTx('hoan');
    fireEvent.change([...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === 'b'))!, { target: { value: 'b' } });
    fireEvent.click(screen.getAllByRole('button', { name: /^Lưu/ }).pop()!);
    expect(back().accountId).toBe('b');
    expect(periodLeft(now(), 'b', P12)).toBe(4_000_000);
    expect(back().refundPeriod).toBeUndefined();
  });
});

it('gộp thẻ A vào thẻ B: bỏ kỳ và câu trả lời của thẻ cũ', () => {
  seed(base({}, { [P12]: 4_000_000 }, came('2026-12-20', { refundPeriod: P12, refundStated: { period: P12, total: 4_000_000, included: false } })));
  const Merge = () => {
    const { dispatch } = useStore();
    return <button onClick={() => dispatch({ type: 'mergeAccount', from: 'a', to: 'b' })}>gộp</button>;
  };
  render(<StoreProvider><Merge /></StoreProvider>);
  press('gộp');
  expect(back()).toMatchObject({ accountId: 'b' });
  expect(back().refundPeriod).toBeUndefined();
  expect(back().refundStated).toBeUndefined();
});

describe('P0-02 đổi ngày hoàn sang sau hạn của kỳ đã chọn', () => {
  /** Nợ 4tr, hạn 25/12, chưa trả; hôm nay 27/12 đã quá hạn. */
  const debt = (extra: Partial<Transaction>[] = [], conf: Record<string, number> = {}) => base(conf, {}, tx('a1', '2026-11-20', 3_000_000, 'a'), wait(), ...(extra as Transaction[]));

  it('chọn kỳ hạn 25/12 khi ngày hoàn 20/12, rồi đổi ngày thành 27/12: không âm thầm giảm nợ quá hạn', () => {
    seed(debt());
    open('mon');
    press('Đã về');
    setDate('2026-12-20');
    press(/Kỳ hạn 25\/12/);
    setDate('2026-12-27');
    const b = saveBtn();
    if (!b.disabled) fireEvent.click(b);
    expect(periodLeft(now(), 'a', P12)).toBe(4_000_000);
  });

  it('sửa khoản đã về từ 20/12 thành 27/12: cũng không giữ mức giảm cũ', () => {
    const d = debt();
    d.transactions = [tx('a1', '2026-11-20', 3_000_000, 'a'), tx('mon', '2026-11-20', 1_000_000, 'a'), came('2026-12-20', { refundPeriod: P12 })];
    seed(d);
    expect(periodLeft(d, 'a', P12)).toBe(3_000_000);
    open('hoan');
    setDate('2026-12-27');
    const b = saveBtn();
    if (!b.disabled) fireEvent.click(b);
    // Chưa lưu được thì sổ giữ nguyên khoản hoàn 20/12; lưu được thì không được giảm nợ.
    expect(back().date === '2026-12-20' || periodLeft(now(), 'a', P12) === 4_000_000).toBe(true);
    // Dữ liệu cũ / đường khác (Sổ chi) đã ghi ngày 27/12 vào kỳ hạn 25/12.
    const old = { ...d, transactions: d.transactions.map((x) => (x.id === 'hoan' ? { ...x, date: '2026-12-27' } : x)) };
    expect(periodLeft(old, 'a', P12)).toBe(4_000_000);
  });

  const box = () => document.querySelector<HTMLInputElement>('[data-refund-pastdue] input');
  const lateSaved = () => {
    seed(debt());
    open('mon');
    press('Đã về');
    setDate('2026-12-27');
    press(/Kỳ hạn 25\/12/);
  };

  it('ngoại lệ: phải bật xác nhận mới lưu và mới giảm nợ; mở lại vẫn thấy đang bật', () => {
    lateSaved();
    expect(saveBtn().disabled).toBe(true);
    fireEvent.click(box()!);
    expect(saveBtn().disabled).toBe(false);
    fireEvent.click(saveBtn());
    expect(back().refundPastDue).toEqual({ period: P12, date: '2026-12-27' });
    expect(periodLeft(now(), 'a', P12)).toBe(3_000_000);
    open(back().id);
    expect(box()!.checked).toBe(true);
    // Đổi ngày: phải xác nhận lại.
    setDate('2026-12-26');
    expect(box()!.checked).toBe(false);
    expect(saveBtn().disabled).toBe(true);
    // Đổi về trước hạn: không cần ngoại lệ, bỏ luôn xác nhận cũ.
    setDate('2026-12-20');
    expect(box()).toBeNull();
    fireEvent.click(saveBtn());
    expect(back().refundPastDue).toBeUndefined();
    expect(periodLeft(now(), 'a', P12)).toBe(3_000_000);
  });

  it('không xác nhận mà chọn Tự động: nợ quá hạn giữ nguyên, trừ vào kỳ chứa ngày hoàn', () => {
    lateSaved();
    press('Tự động');
    fireEvent.click(saveBtn());
    expect(periodLeft(now(), 'a', P12)).toBe(4_000_000);
    expect(statement(now(), '2027-01', 'a').total).toBe(-1_000_000);
  });

  it('đúng ngày đến hạn vẫn được trừ, sau hạn một ngày thì không', () => {
    const d = debt();
    const at = (date: string) => periodLeft({ ...d, transactions: [tx('a1', '2026-11-20', 3_000_000, 'a'), tx('mon', '2026-11-20', 1_000_000, 'a'), came(date, { refundPeriod: P12 })] }, 'a', P12);
    expect(at('2026-12-25')).toBe(3_000_000);
    expect(at('2026-12-26')).toBe(4_000_000);
  });

  it('kỳ đã xác nhận số: "Đã trừ" không cần ngoại lệ, "Chưa trừ" thì cần', () => {
    seed(debt([], { [P12]: 4_000_000 }));
    open('mon');
    press('Đã về');
    setDate('2026-12-27');
    press(/Kỳ hạn 25\/12/);
    press('Đã trừ');
    expect(saveBtn().disabled).toBe(false);
    press('Chưa trừ');
    expect(saveBtn().disabled).toBe(true);
    fireEvent.click(box()!);
    fireEvent.click(saveBtn());
    expect(periodLeft(now(), 'a', P12)).toBe(3_000_000);
  });

  it('đổi ngày ở form Sổ chi: xác nhận cũ hết hiệu lực, bốn nơi cùng báo 1.000.000đ cần kiểm tra', () => {
    const d = debt();
    d.transactions = [tx('a1', '2026-11-20', 3_000_000, 'a'), tx('mon', '2026-11-20', 1_000_000, 'a'), came('2026-12-26', { refundPeriod: P12, refundPastDue: { period: P12, date: '2026-12-26' } })];
    seed(d);
    expect(periodLeft(now(), 'a', P12)).toBe(3_000_000);
    openTx('hoan');
    setDate('2026-12-27');
    fireEvent.click(screen.getAllByRole('button', { name: /^Lưu/ }).pop()!);
    expect(back().date).toBe('2026-12-27');
    expect(periodLeft(now(), 'a', P12)).toBe(4_000_000);
    expect(seenAt('1.000.000đ', /sau hạn 25\/12/)).toEqual(ALL);
  });

  it('ngày hoàn ở tương lai hoặc để trống: không lưu được', () => {
    seed(debt());
    open('mon');
    press('Đã về');
    for (const v of ['2026-12-30', '']) {
      setDate(v);
      expect(saveBtn().disabled).toBe(true);
    }
  });
});

describe('P1-03 khoản hoàn ở đúng kỳ phát sinh, sao kê đã xác nhận, chưa rõ đã trừ', () => {
  const same = (period?: string, total = 4_000_000) =>
    base({ [P12]: total }, {}, tx('a1', '2026-11-20', 3_000_000, 'a'), tx('mon', '2026-11-20', 1_000_000, 'a'), came('2026-12-05', { amount: -500_000, myShare: -500_000, ...(period ? { refundPeriod: period } : {}) }));
  for (const [name, period] of [['chọn tay đúng kỳ', P12], ['để Tự động', undefined]] as const)
    it(`${name}: Thẻ, danh sách theo dõi, Tổng quan và form cùng báo 500.000đ cần kiểm tra`, () => {
      seed(same(period));
      expect(periodLeft(now(), 'a', P12)).toBe(4_000_000);
      expect(seenAt('500.000đ', /đã trừ khoản hoàn này chưa/)).toEqual(ALL);
    });

  it('trả lời "Đã trừ" / "Chưa trừ" trong form: bốn nơi cùng hết cảnh báo, chỉ trừ một lần', () => {
    for (const [answer, left] of [['Đã trừ', 4_000_000], ['Chưa trừ', 3_500_000]] as const) {
      seed(same());
      open('hoan');
      press(answer);
      fireEvent.click(saveBtn());
      expect(periodLeft(now(), 'a', P12)).toBe(left);
      expect(statement(now(), '2027-01', 'a').total).toBe(0);
      expect(seenAt('500.000đ', /đã trừ khoản hoàn này chưa/)).toMatchObject(NONE);
    }
  });

  it('Tự động và số sao kê khớp số app tính: không báo thừa', () => {
    seed(same(undefined, 3_500_000));
    expect(seenAt('500.000đ', /đã trừ khoản hoàn này chưa/)).toMatchObject(NONE);
  });
});

describe('đổi số tiền · đổi kỳ · mở lại form', () => {
  it('đổi số sao kê sau khi trả lời: mở lại form phải là "Chưa rõ", lưu lại không tự nhận câu trả lời cũ', () => {
    seed(base({ [P12]: 3_000_000 }, {}, tx('a1', '2026-11-20', 3_000_000, 'a'), tx('mon', '2026-11-20', 1_000_000, 'a'), came('2026-12-20', { refundPeriod: P12, refundStated: { period: P12, total: 4_000_000, included: false } })));
    open('hoan');
    const unsure = pressed('Chưa rõ');
    fireEvent.click(saveBtn());
    expect(periodLeft(now(), 'a', P12)).toBe(3_000_000);
    expect(unsure).toBe(true);
  });

  it('trả lời rồi mở lại: giữ nguyên; đổi kỳ thì hỏi lại; đổi số tiền thì trừ đúng số mới, không tạo thêm khoản', () => {
    seed(base({ [P12]: 4_000_000 }, {}, tx('a1', '2026-11-20', 3_000_000, 'a'), tx('mon', '2026-11-20', 1_000_000, 'a'), came('2026-12-20', { refundPeriod: P12 })));
    open('hoan');
    press('Chưa trừ');
    fireEvent.click(saveBtn());
    expect(periodLeft(now(), 'a', P12)).toBe(3_000_000);
    open('hoan');
    expect(pressed('Chưa trừ')).toBe(true);
    setAmount('400000');
    fireEvent.click(saveBtn());
    expect(periodLeft(now(), 'a', P12)).toBe(3_600_000);
    expect(now().transactions).toHaveLength(3);
    open('hoan');
    press(/Kỳ hạn 25\/01/);
    fireEvent.click(saveBtn());
    expect(back().refundStated).toBeUndefined();
    expect(periodLeft(now(), 'a', P12)).toBe(4_000_000);
    expect(statement(now(), '2027-01', 'a').total).toBe(-400_000);
  });

  it('đưa về Đang chờ rồi ghi lại: chỉ một khoản hoàn', () => {
    seed(base({}, {}, tx('a1', '2026-11-20', 3_000_000, 'a'), tx('mon', '2026-11-20', 1_000_000, 'a'), came('2026-12-20', { refundPeriod: P12 })));
    open('hoan');
    press(/Chưa về/);
    expect(now().transactions.filter((x) => x.refundOf)).toHaveLength(0);
    open('mon');
    expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Đã về' })).toBeTruthy();
  });
});

/** Khớp khoản hoàn với một dòng của sao kê kỳ 01/2027 (như bấm Xác nhận ở Đối soát). */
function matchJanuary(d: AppData) {
  const i = d.transactions.findIndex((t) => t.id === 'hoan');
  const t = d.transactions[i];
  d.transactions[i] = confirmLine(d, t, '2027-01', { date: t.date, merchant: t.merchant, amount: t.amount });
}

describe('Đợt 3d.6.2 (test của Tèo trên 9125596)', () => {
  it('P0-04 đổi thẻ phải bỏ kỳ đã khớp của thẻ cũ', () => {
    const d = base({}, {}, tx('mon', '2026-11-20', 1_000_000, 'a'), came('2026-12-06'));
    matchJanuary(d);
    seed(d);
    open('hoan');
    setAccount('b');
    fireEvent.click(saveBtn());
    expect(stmtPeriodOf(now(), back())).toBe(P12);
    expect(back().reconciled).toBeUndefined();
  });

  it('P0-05 khoản hoàn đã khớp sao kê kỳ 01 không được trả cho kỳ 12', () => {
    const d = base({ [P12]: 4_000_000, '2027-01': 1_000_000 }, {}, tx('mon', '2026-11-20', 4_000_000, 'a'), tx('jan', '2026-12-12', 2_000_000, 'a'), came('2026-12-15'), tx('pay', '2026-12-19', 3_000_000, 'bank', { kind: 'transfer', toAccountId: 'a', source: 'cardpay:2026-12' }));
    matchJanuary(d);
    expect(periodLeft(d, 'a', P12)).toBe(1_000_000);
    expect(statement(d, P12, 'a').refundsAfter).toBe(0);
    expect(refundChecks(d, '2027-01-07')).toHaveLength(0);
  });

  /** Khoản hoàn 15/12 đã khớp sao kê kỳ 01 (thẻ A), chưa xác nhận số kỳ nào. */
  const matched = (date = '2026-12-15', extra: Partial<Transaction> = {}) => {
    const d = base({}, {}, tx('mon', '2026-11-20', 1_000_000, 'a'), came(date, extra));
    matchJanuary(d);
    seed(d);
    return d;
  };
  const saveTx = () => fireEvent.click(screen.getAllByRole('button', { name: /^Lưu/ }).pop()!);
  const pickB = () => fireEvent.change([...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === 'b'))!, { target: { value: 'b' } });
  const clean = (t: Transaction) => {
    for (const k of ['statementPeriod', 'reconciled', 'refundPeriod', 'refundStated', 'refundPastDue', 'hold', 'postedDate'] as const) expect(t[k], k).toBeUndefined();
  };

  for (const [name, edit, save] of [
    ['form Hoàn tiền', () => (open('hoan'), setAccount('b')), () => fireEvent.click(saveBtn())],
    ['form Sổ chi', () => (openTx('hoan'), pickB()), saveTx],
  ] as const)
    it(`P0-04 đổi thẻ ở ${name}: bỏ mọi thông tin đối soát của thẻ cũ, giữ mã giao dịch`, () => {
      matched('2026-12-06', { hold: true, postedDate: '2026-12-08', ref: 'FT01' });
      expect(stmtPeriodOf(now(), back())).toBe('2027-01');
      edit();
      save();
      expect(back()).toMatchObject({ accountId: 'b', ref: 'FT01' });
      clean(back());
      expect(stmtPeriodOf(now(), back())).toBe(P12);
    });

  it('P0-04 gộp thẻ A vào B: bỏ mọi thông tin đối soát của thẻ A, khoản của thẻ B giữ nguyên', () => {
    const d = matched('2026-12-06', { hold: true, postedDate: '2026-12-08' });
    d.transactions.push(tx('cuaB', '2026-12-01', 5, 'b', { statementPeriod: '2027-01', reconciled: '2027-01|2026-12-01|5|cuaB' }));
    seed(d);
    const Merge = () => {
      const { dispatch } = useStore();
      return <button onClick={() => dispatch({ type: 'mergeAccount', from: 'a', to: 'b' })}>gộp</button>;
    };
    render(<StoreProvider><Merge /></StoreProvider>);
    press('gộp');
    clean(back());
    expect(now().transactions.find((x) => x.id === 'cuaB')).toMatchObject({ statementPeriod: '2027-01', reconciled: '2027-01|2026-12-01|5|cuaB' });
  });

  for (const [name, edit, save] of [
    ['form Hoàn tiền', (v: string) => (open('hoan'), setDate(v)), () => fireEvent.click(saveBtn())],
    ['form Sổ chi', (v: string) => (openTx('hoan'), setDate(v)), saveTx],
  ] as const)
    it(`đổi ngày ở ${name}: lệch tới 3 ngày vẫn là dòng đó (giữ kỳ 01), xa hơn thì bỏ khớp`, () => {
      matched('2026-12-08');
      edit('2026-12-05'); // qua ngày chốt 6/12, nhưng dòng sao kê vẫn là kỳ 01
      save();
      expect(back().reconciled).toBeTruthy();
      expect(stmtPeriodOf(now(), back())).toBe('2027-01');
      edit('2026-12-04');
      save();
      expect(back().reconciled).toBeUndefined();
      expect(back().statementPeriod).toBeUndefined();
    });

  for (const [name, edit, save] of [
    ['form Hoàn tiền', () => (open('hoan'), setAmount('400000')), () => fireEvent.click(saveBtn())],
    ['form Sổ chi', () => (openTx('hoan'), setAmount('400000')), saveTx],
  ] as const)
    it(`đổi số tiền ở ${name}: không còn khớp dòng cũ`, () => {
      matched();
      edit();
      save();
      expect(back().amount).toBe(-400_000);
      expect(back().reconciled).toBeUndefined();
    });

  it('mở rồi lưu không đổi gì: vẫn khớp, số không đổi (cả hai form)', () => {
    matched();
    open('hoan');
    fireEvent.click(saveBtn());
    expect(back().reconciled).toBeTruthy();
    openTx('hoan');
    saveTx();
    expect(back().reconciled).toBeTruthy();
    expect(statement(now(), '2027-01', 'a').total).toBe(-1_000_000);
    expect(periodLeft(now(), 'a', P12)).toBe(1_000_000);
  });

  it('đã khớp kỳ 01: form hiện đúng kỳ 01; chọn tay kỳ 12 thì theo lựa chọn mới và bỏ khớp', () => {
    matched();
    open('hoan');
    expect(pressed(/Kỳ hạn 25\/01/)).toBe(true);
    press(/Kỳ hạn 25\/12/);
    fireEvent.click(saveBtn());
    expect(back().reconciled).toBeUndefined();
    expect(back().refundPeriod).toBe(P12);
    expect(periodLeft(now(), 'a', P12)).toBe(0);
    expect(statement(now(), '2027-01', 'a').total).toBe(0);
  });

  it('trước chọn tay kỳ 12, sau đó xác nhận khớp dòng sao kê kỳ 01: theo dòng sao kê, chỉ tính một lần', () => {
    matched('2026-12-15', { refundPeriod: P12 });
    expect(back().refundPeriod).toBeUndefined();
    expect(periodLeft(now(), 'a', P12)).toBe(1_000_000);
    expect(statement(now(), '2027-01', 'a').total).toBe(-1_000_000);
  });

  it('khoản mua đang chờ hoàn được khớp dòng mua: giữ kỳ hoàn đã chọn', () => {
    const d = base({}, {}, wait({ refundPeriod: '2027-01' }));
    expect(confirmLine(d, d.transactions[0], P12, { date: '2026-11-20', merchant: 'mon', amount: 1_000_000 }).refundPeriod).toBe('2027-01');
  });

  it('chưa khớp dòng nào: suy đoán tự động như cũ', () => {
    const d = base({}, {}, tx('mon', '2026-11-20', 4_000_000, 'a'), came('2026-12-15'), tx('pay', '2026-12-19', 3_000_000, 'bank', { kind: 'transfer', toAccountId: 'a', source: 'cardpay:2026-12' }));
    expect(statement(d, P12, 'a').refundsAfter).toBe(1_000_000);
    matchJanuary(d);
    expect(statement(d, P12, 'a').refundsAfter).toBe(0);
    expect(statement(d, '2027-01', 'a').total).toBe(-1_000_000);
  });

  it('kỳ gán tay chưa có dòng sao kê: đổi ngày xa thì tính lại theo ngày', () => {
    const d = base({}, {}, tx('mon', '2026-11-20', 1_000_000, 'a'), came('2026-12-05'));
    d.transactions[1] = assignPeriod(d, d.transactions[1], '2027-01');
    seed(d);
    openTx('hoan');
    setDate('2026-11-25');
    saveTx();
    expect(back().statementPeriod).toBeUndefined();
    expect(stmtPeriodOf(now(), back())).toBe(P12);
  });
});

it('review62: far edit should not silently move the refund using the discarded match',()=>{
 const d=base({}, {},tx('mon','2026-11-20',4000000,'a'),came('2026-12-08'));
 matchJanuary(d); seed(d);open('hoan');setDate('2026-12-04');fireEvent.click(saveBtn());
 expect(statement(now(),P12,'a').total).toBe(3000000);
});
it('review62: amount change cannot imply that bank already included the new amount',()=>{
 const d=base({'2027-01':2000000},{},tx('mon','2026-11-20',1000000,'a'),came('2026-12-15'));
 matchJanuary(d);seed(d);open('hoan');setAmount('400000');fireEvent.click(saveBtn());
 expect(back().refundStated?.included).toBeUndefined();
});

describe('Đợt 3d.6.3 phân biệt điều người dùng chọn và điều app suy ra từ lần khớp', () => {
  const P01 = '2027-01';
  /** Mua 4tr (kỳ 12), hoàn 1tr đã khớp sao kê kỳ 01. Có lần trả 1tr ngày 20/12 để cơ chế tự đoán có cớ chạy. */
  const make = (date = '2026-12-15', extra: Partial<Transaction> = {}, confA: Record<string, number> = {}) => {
    const d = base(confA, {}, tx('mon', '2026-11-20', 4_000_000, 'a'), came(date, extra), tx('b1', '2026-12-01', 2_000_000, 'b'), tx('pay', '2026-12-20', 1_000_000, 'bank', { kind: 'transfer', toAccountId: 'a', source: 'cardpay:2026-12' }));
    matchJanuary(d);
    seed(d);
    return d;
  };
  /** Số tiền thật: tổng sao kê app tính và số còn phải trả của thẻ A kỳ 12, kỳ 01, thẻ B kỳ 12. */
  const owe = (d = now()) => ({ a12: periodLeft(d, 'a', P12), a01: statement(d, P01, 'a').total, b12: periodLeft(d, 'b', P12) });
  const MATCHED = { a12: 3_000_000, a01: -1_000_000, b12: 2_000_000 };
  const saveTx = () => fireEvent.click(screen.getAllByRole('button', { name: /^Lưu/ }).pop()!);
  const pickB = () => fireEvent.change([...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === 'b'))!, { target: { value: 'b' } });
  const FORMS = [
    ['form Hoàn tiền', () => open('hoan'), () => fireEvent.click(saveBtn()), () => setAccount('b')],
    ['form Sổ chi', () => openTx('hoan'), saveTx, pickB],
  ] as const;
  const recheck = () => refundChecks(now(), '2026-12-27').map((c) => [c.tx.id, c.status, c.period, c.amount]);

  for (const [name, start, save, toB] of FORMS) {
    it(`${name}: mở rồi lưu không ghi điều app suy ra vào lựa chọn của người dùng`, () => {
      make('2026-12-15', {}, { [P01]: 2_000_000 });
      const before = back();
      start();
      save();
      for (const k of ['refundPeriod', 'refundStated', 'refundRecheck'] as const) expect(back()[k], k).toBeUndefined();
      expect(back()).toMatchObject({ reconciled: before.reconciled });
      expect(recheck()).toEqual([]);
    });

    it(`${name}: lệch 3 ngày giữ khớp, 4 ngày mất khớp, số từng kỳ đúng`, () => {
      for (const v of ['2026-12-12', '2026-12-18']) {
        make();
        start();
        setDate(v);
        save();
        expect(back().reconciled, v).toBeTruthy();
        expect(owe(), v).toEqual(MATCHED);
        expect(recheck()).toEqual([]);
      }
      for (const v of ['2026-12-11', '2026-12-19']) {
        make();
        start();
        setDate(v);
        save();
        expect(back().reconciled, v).toBeUndefined();
        expect(back().refundPeriod).toBeUndefined();
        // Không tự đoán sang kỳ 12 dù có lần trả ngày 20/12: tính theo ngày và nhắc xác nhận lại.
        expect(owe(), v).toEqual(MATCHED);
        expect(recheck()).toEqual([['hoan', 'recheck', P01, 1_000_000]]);
      }
    });

    it(`${name}: khoản 08/12 về 05/12 (lệch 3) vẫn kỳ 01, về 04/12 (lệch 4) thì sang kỳ 12`, () => {
      make('2026-12-08');
      start();
      setDate('2026-12-05');
      save();
      expect(owe()).toEqual(MATCHED);
      make('2026-12-08');
      start();
      setDate('2026-12-04');
      save();
      expect(owe()).toEqual({ a12: 2_000_000, a01: 0, b12: 2_000_000 });
    });

    it(`${name}: đổi số tiền: bỏ khớp, bỏ "Đã trừ" suy ra, tính đúng số mới`, () => {
      make('2026-12-15', {}, { [P01]: 2_000_000 });
      start();
      setAmount('400000');
      save();
      expect(back().reconciled).toBeUndefined();
      expect(back().refundStated).toBeUndefined();
      expect(back().refundPeriod).toBeUndefined();
      expect(owe()).toEqual({ a12: 3_000_000, a01: -400_000, b12: 2_000_000 });
      expect(recheck()).toEqual([['hoan', 'unsure', P01, 400_000]]);
    });

    it(`${name}: đổi thẻ + ngày + số tiền cùng lúc: tính theo thẻ B, nhắc xác nhận lại`, () => {
      make();
      start();
      setAmount('300000');
      setDate('2026-12-10');
      toB();
      save();
      expect(back()).toMatchObject({ accountId: 'b', amount: -300_000, date: '2026-12-10', refundRecheck: true });
      expect(back().reconciled).toBeUndefined();
      expect(owe()).toEqual({ a12: 3_000_000, a01: 0, b12: 1_700_000 });
    });

    it(`${name}: lựa chọn tay cùng kỳ còn hợp lệ thì giữ khi mất khớp; "Đã trừ" của số tiền cũ thì hỏi lại`, () => {
      make('2026-12-15', { refundPeriod: P01, refundStated: { period: P01, total: 2_000_000, included: true } }, { [P01]: 2_000_000 });
      expect(back()).toMatchObject({ refundPeriod: P01, refundStated: { included: true } });
      start();
      setDate('2026-12-20');
      save();
      expect(back()).toMatchObject({ refundPeriod: P01, refundStated: { included: true } });
      expect(back().refundRecheck).toBeUndefined();
      start();
      setAmount('400000');
      save();
      expect(back().refundPeriod).toBe(P01);
      expect(back().refundStated).toBeUndefined();
      expect(recheck()).toEqual([['hoan', 'unsure', P01, 400_000]]);
    });
  }

  it('đổi thẻ rồi tự chọn kỳ của thẻ mới: lựa chọn đó được lưu', () => {
    make();
    open('hoan');
    setAccount('b');
    press(/Kỳ hạn 05\/01/);
    fireEvent.click(saveBtn());
    expect(back()).toMatchObject({ accountId: 'b', refundPeriod: P12 });
    expect(back().refundRecheck).toBeUndefined();
    expect(owe()).toEqual({ a12: 3_000_000, a01: 0, b12: 1_000_000 });
  });

  it('mất khớp: form báo ngay, bốn nơi cùng nhắc; bấm Tự động là xác nhận xong', () => {
    make();
    open('hoan');
    expect(document.querySelector('[data-refund-lost]')).toBeNull();
    setDate('2026-12-19');
    expect(document.querySelector('[data-refund-lost]')).toBeTruthy();
    expect(pressed('Tự động')).toBe(true);
    setDate('2026-12-15'); // đổi lại như cũ: vẫn khớp
    expect(document.querySelector('[data-refund-lost]')).toBeNull();
    expect(pressed(/Kỳ hạn 25\/01/)).toBe(true);
    setDate('2026-12-19');
    fireEvent.click(saveBtn());
    expect(back().refundRecheck).toBe(true);
    home();
    expect([...document.querySelectorAll('.eom__row--back')].some((x) => /hoan.*Mất khớp sao kê.*1\.000\.000đ/.test(x.textContent!))).toBe(true);
    open('hoan');
    expect(document.querySelector('[data-refund-lost]')).toBeTruthy();
    press('Tự động');
    fireEvent.click(saveBtn());
    expect(back().refundRecheck).toBeUndefined();
    expect(recheck()).toEqual([]);
    expect(owe().a12).toBe(2_000_000); // người dùng đã chọn Tự động: cơ chế đoán cũ chạy lại
  });

  it('khớp lại dòng sao kê: hết nhắc', () => {
    make();
    open('hoan');
    setDate('2026-12-19');
    fireEvent.click(saveBtn());
    const d = now();
    matchJanuary(d);
    expect(d.transactions.find((t) => t.id === 'hoan')!.refundRecheck).toBeUndefined();
    expect(refundChecks(d, '2026-12-27')).toEqual([]);
  });

  it('khoản mua đã khớp bị đổi số tiền: bỏ khớp, không có cờ của khoản hoàn', () => {
    const d = base({}, {}, tx('mon', '2026-11-20', 1_000_000, 'a'));
    d.transactions[0] = confirmLine(d, d.transactions[0], P12, { date: '2026-11-20', merchant: 'mon', amount: 1_000_000 });
    seed(d);
    openTx('mon');
    setAmount('900000');
    saveTx();
    const t = now().transactions[0];
    expect(t.amount).toBe(900_000);
    expect([t.reconciled, t.refundRecheck]).toEqual([undefined, undefined]);
  });

  it('kỳ gán tay chưa khớp dòng nào: đổi số tiền vẫn giữ kỳ (cả hai form)', () => {
    for (const [, start, save] of FORMS) {
      const d = base({}, {}, tx('mon', '2026-11-20', 4_000_000, 'a'), came('2026-12-05'));
      d.transactions[1] = assignPeriod(d, d.transactions[1], P01);
      seed(d);
      start();
      setAmount('400000');
      save();
      expect(statement(now(), P01, 'a').total).toBe(-400_000);
      expect(statement(now(), P12, 'a').total).toBe(4_000_000);
    }
  });

  it('Đối soát: xác nhận khớp rồi Hoàn tác trả lại đúng nguyên trạng, kể cả lựa chọn tay', () => {
    const d = base({}, {}, tx('mon', '2026-11-20', 4_000_000, 'a'), came('2026-12-15', { refundPeriod: P12 }));
    d.accounts[1].stmtLines = { [P01]: [{ date: '2026-12-15', merchant: 'hoan', amount: -1_000_000 }] };
    seed(d);
    const start = back();
    const sums = owe();
    const Host = () => {
      const { data } = useStore();
      return <PeriodCheckSheet card={data.accounts.find((a) => a.id === 'a')!} period={P01} onClose={() => {}} />;
    };
    render(<StoreProvider><Host /></StoreProvider>);
    document.querySelectorAll('details').forEach((x) => (x.open = true));
    fireEvent.click([...document.querySelectorAll('button')].find((b) => /^Xác nhận( khớp)?$/.test(b.textContent!.trim()))!);
    expect(back().reconciled).toBeTruthy();
    expect(back().refundPeriod).toBeUndefined();
    fireEvent.click([...document.querySelectorAll('button')].find((b) => /Hoàn tác/.test(b.textContent!))!);
    expect(back()).toEqual(start);
    expect(owe()).toEqual(sums);
  });

  it('sao lưu → khôi phục: đủ trường đối soát, số từng kỳ giống hệt', () => {
    make();
    open('hoan');
    setDate('2026-12-19');
    fireEvent.click(saveBtn());
    for (const prep of [() => {}, () => make('2026-12-15', { refundPeriod: P01 })]) {
      prep();
      const saved = now();
      const file = JSON.stringify(saved, null, 2);
      seed(base({}, {}));
      cleanup();
      const Restore = () => {
        const { dispatch } = useStore();
        return <button onClick={() => dispatch({ type: 'replace', data: JSON.parse(file) as AppData })}>khôi phục</button>;
      };
      render(<StoreProvider><Restore /></StoreProvider>);
      press('khôi phục');
      expect(back()).toEqual(saved.transactions.find((t) => t.id === 'hoan'));
      expect(owe()).toEqual(owe(saved));
    }
  });

  it('gộp trùng: khoản giữ nhận lần khớp của khoản bỏ; hoàn tác trả lại như cũ', () => {
    const d = make();
    const twin = came('2026-12-14', { id: 'hoan2' });
    d.transactions.push(twin);
    const hoan = d.transactions.find((t) => t.id === 'hoan')!;
    const r = resolveDup(d, { a: twin, b: hoan }, 'old', '2026-12-27');
    expect(r.keep).toMatchObject({ id: 'hoan2', reconciled: hoan.reconciled });
    const after = { ...d, transactions: d.transactions.filter((t) => t.id !== 'hoan').map((t) => (t.id === 'hoan2' ? r.keep : t)) };
    expect(owe(after)).toEqual(MATCHED);
    const u = undoDup(after, r.keep)!;
    expect(u.keep).toEqual(twin);
    expect(u.restore).toEqual(hoan);
  });

  it('gộp thẻ rồi hoàn tác gộp trùng: không đưa khoản về thẻ đã xoá, không mang đối soát của thẻ cũ', () => {
    const d = make();
    const hoan = d.transactions.find((t) => t.id === 'hoan')!;
    const r = resolveDup(d, { a: hoan, b: came('2026-12-14', { id: 'hoan2' }) }, 'old', '2026-12-27');
    seed({ ...d, transactions: d.transactions.map((t) => (t.id === 'hoan' ? r.keep : t)) });
    cleanup();
    const Merge = () => {
      const { dispatch } = useStore();
      return <button onClick={() => dispatch({ type: 'mergeAccount', from: 'a', to: 'b' })}>gộp</button>;
    };
    render(<StoreProvider><Merge /></StoreProvider>);
    press('gộp');
    expect(back()).toMatchObject({ accountId: 'b', refundRecheck: true });
    const u = undoDup(now(), back())!;
    expect([u.keep.accountId, u.restore.accountId]).toEqual(['b', 'b']);
    expect(u.keep.reconciled).toBeUndefined();
  });
});

describe('Đợt 3d.6.4 P1-08 đổi nguồn tiền liên tiếp', () => {
  const start = () => {
    const d = base({}, {}, tx('mon', '2026-11-20', 4_000_000, 'a'), came('2026-12-15'));
    matchJanuary(d);
    seed(d);
  };
  const FORMS = [
    ['form Hoàn tiền', (to: string) => (open('hoan'), setAccount(to), fireEvent.click(saveBtn()))],
    [
      'form Sổ chi',
      (to: string) => {
        openTx('hoan');
        fireEvent.change([...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.value === to))!, { target: { value: to } });
        fireEvent.click(screen.getAllByRole('button', { name: /^Lưu/ }).pop()!);
      },
    ],
  ] as const;
  const warned = () => refundChecks(now(), '2026-12-27').map((c) => [c.cardId, c.status]);

  for (const [name, move] of FORMS) {
    it(`${name}: thẻ A đã khớp → B → A: cảnh báo còn nguyên`, () => {
      start();
      move('b');
      expect(back().refundRecheck).toBe(true);
      expect(warned()).toEqual([['b', 'recheck']]);
      move('a');
      expect(back().refundRecheck).toBe(true);
      expect(warned()).toEqual([['a', 'recheck']]);
    });
    it(`${name}: thẻ A đã khớp → ngân hàng → A: vẫn cảnh báo; lúc ở ngân hàng thì không báo thẻ`, () => {
      start();
      move('bank');
      expect(warned()).toEqual([]);
      move('a');
      expect(warned()).toEqual([['a', 'recheck']]);
    });
    it(`${name}: A → B → ngân hàng → B → A, và sửa số tiền giữa chừng: cảnh báo không mất`, () => {
      start();
      for (const to of ['b', 'bank', 'b', 'a']) {
        move(to);
        expect(back().refundRecheck, to).toBe(true);
        expect(warned(), to).toEqual(to === 'bank' ? [] : [[to, 'recheck']]);
      }
      openTx('hoan');
      setAmount('700000');
      fireEvent.click(screen.getAllByRole('button', { name: /^Lưu/ }).pop()!);
      expect(back().amount).toBe(-700_000);
      expect(warned()).toEqual([['a', 'recheck']]);
    });
  }

  it('xác nhận hợp lệ trên thẻ B thì hết báo; chuyển tiếp sang A thì lựa chọn đó hết hiệu lực, báo lại', () => {
    start();
    FORMS[0][1]('b');
    open('hoan');
    press(/Kỳ hạn 05\/01/);
    fireEvent.click(saveBtn());
    expect(back()).toMatchObject({ accountId: 'b', refundPeriod: P12 });
    expect(back().refundRecheck).toBeUndefined();
    open('hoan');
    setAccount('a');
    expect(document.querySelector('[data-refund-lost]')).toBeTruthy();
    fireEvent.click(saveBtn());
    expect(back().refundPeriod).toBeUndefined();
    expect(warned()).toEqual([['a', 'recheck']]);
  });

  it('A → B → A rồi khớp lại dòng sao kê, hoặc bấm Tự động: hết báo', () => {
    for (const settle of [
      () => {
        const d = now();
        matchJanuary(d);
        seed(d);
      },
      () => {
        open('hoan');
        press('Tự động');
        fireEvent.click(saveBtn());
      },
    ]) {
      start();
      FORMS[0][1]('b');
      FORMS[0][1]('a');
      settle();
      expect(back().refundRecheck).toBeUndefined();
      expect(warned()).toEqual([]);
    }
  });

  it('gộp nguồn liên tiếp (A → ngân hàng → B): cảnh báo đi theo khoản hoàn; khoản mua không bị gắn cờ', () => {
    start();
    cleanup();
    const Merge = () => {
      const { dispatch } = useStore();
      return (
        <button
          onClick={() => {
            dispatch({ type: 'mergeAccount', from: 'a', to: 'bank' });
            dispatch({ type: 'mergeAccount', from: 'bank', to: 'b' });
          }}
        >
          gộp
        </button>
      );
    };
    render(<StoreProvider><Merge /></StoreProvider>);
    press('gộp');
    expect(warned()).toEqual([['b', 'recheck']]);
    expect(now().transactions.find((t) => t.id === 'mon')!.refundRecheck).toBeUndefined();
  });
});
