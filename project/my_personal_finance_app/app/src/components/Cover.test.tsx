// @vitest-environment jsdom
/** Được cho tiền để trả một khoản: hỏi một câu, đúng thì thôi tính vào ngân sách, ví và giao dịch giữ nguyên. Số giả. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { starterData } from '../data/starter';
import { accountBalance, budgetReport, incomeIn, spentTxs } from '../domain/calc';
import { answerCover, coverAsks } from '../domain/monthly';
import type { AppData, Transaction } from '../domain/types';
import { StoreProvider, useStore } from '../store';
import { setUi2 } from '../ui2';

vi.mock('../sync/DriveSync', () => ({ DriveSync: () => null, useDriveSync: () => ({}), DriveSyncProvider: ({ children }: { children: unknown }) => children }));
const M = 1_000_000;
const D = '2026-12-25';
const tx = (id: string, date: string, amount: number, x: Partial<Transaction> = {}) => ({ id, date, merchant: id, amount, myShare: amount, categoryId: 'shopping', accountId: 'A', reimbursed: 0, ...x }) as Transaction;
const gave = tx('Mẹ gửi', '2026-12-23', 8 * M, { kind: 'income', categoryId: 'other-in' });
const fee = tx('Khóa học', '2026-12-24', 8 * M);
const own = tx('Áo', '2026-12-20', 300_000);
const make = (transactions: Transaction[]): AppData => {
  const s = starterData();
  return { ...s, setupPending: undefined, updatedAt: 1, installments: [], recurring: [], goals: [], budgets: [{ period: '2026-12', income: 0, lines: [{ categoryId: 'shopping', limit: M }] }], accounts: [{ id: 'A', name: 'Ví A', kind: 'ewallet', balanceAdjust: 5 * M }], transactions } as unknown as AppData;
};
const yes = (d: AppData): AppData => ({ ...d, settings: { ...d.settings, ...answerCover(d.settings, fee.id, gave.id) } });
const spent = (d: AppData) => budgetReport(d, '2026-12').rows[0].spent;

describe('tính toán', () => {
  it('hỏi đúng cặp; bấm Đúng: bỏ khỏi ngân sách và thu nhập, ví không đổi, giao dịch giữ nguyên', () => {
    const d = make([gave, fee, own]);
    expect(coverAsks(d, D).map((a) => [a.tx.id, a.income.id])).toEqual([['Khóa học', 'Mẹ gửi']]);
    expect(spent(d)).toBe(8_300_000);
    const y = yes(d);
    expect(spent(y)).toBe(300_000);
    expect(incomeIn(y, '2026-12')).toBe(0);
    expect(accountBalance(y, 'A', D)).toBe(accountBalance(d, 'A', D));
    expect(y.transactions).toBe(d.transactions);
    expect(spentTxs(y, '2026-12', 'shopping').find((x) => x.covered)?.tx.id).toBe('Khóa học');
    expect(coverAsks(y, D)).toEqual([]);
  });

  it('bấm Không: tính như cũ, không hỏi lại', () => {
    const d = make([gave, fee, own]);
    const n = { ...d, settings: { ...d.settings, ...answerCover(d.settings, fee.id) } };
    expect(spent(n)).toBe(8_300_000);
    expect(coverAsks(n, D)).toEqual([]);
  });

  it('xoá, huỷ hay đổi số tiền vào thì khoản chi tự tính lại', () => {
    for (const ts of [[fee], [{ ...gave, cancelled: true }, fee], [{ ...gave, amount: 7 * M }, fee]]) expect(spent(yes(make(ts)))).toBe(8 * M);
  });

  it('không hỏi: lương, lệch số, xa ngày, khoản nhỏ, khoản chia tiền, khoản cố định', () => {
    const none = (...ts: Transaction[]) => expect(coverAsks(make(ts), D)).toEqual([]);
    none({ ...gave, categoryId: 'salary' }, fee);
    none({ ...gave, amount: 8 * M + 1 }, fee);
    none({ ...gave, date: '2026-12-10' }, fee);
    none({ ...gave, amount: 100_000 }, { ...fee, amount: 100_000, myShare: 100_000 });
    none(gave, { ...fee, myShare: 0, splits: [{ person: 'p', amount: 8 * M, paid: 0 }] });
    none(gave, { ...fee, categoryId: 'gym' });
  });

  it('một khoản thu chỉ ghép với một khoản chi', () => {
    expect(coverAsks(make([gave, fee, tx('Khác', '2026-12-22', 8 * M)]), D)).toHaveLength(1);
  });
});

describe('màn hình', () => {
  let data: AppData;
  let send: ReturnType<typeof useStore>['dispatch'];
  const Spy = () => {
    const s = useStore();
    data = s.data;
    send = s.dispatch;
    return null;
  };
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(D + 'T10:00:00+07:00'));
    localStorage.clear();
    setUi2(true);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });
  it('hỏi ở Hôm nay → Đúng → hết hỏi; đổi lại được trong Ngân sách', () => {
    render(<StoreProvider><Spy /><App /></StoreProvider>);
    act(() => send({ type: 'replace', data: make([gave, fee, own]) }));
    fireEvent.click(screen.getByText('8.000.000đ này được cho để trả hả?'));
    fireEvent.click(screen.getByRole('button', { name: 'Đúng' }));
    expect(spent(data)).toBe(300_000);
    expect(screen.queryByText('8.000.000đ này được cho để trả hả?')).toBeNull();
    fireEvent.click([...document.querySelectorAll('.nav__item')].find((x) => x.textContent!.includes('Kế hoạch'))!);
    fireEvent.click([...document.querySelectorAll('.budget-item')].find((x) => x.textContent!.includes('Mua sắm'))!);
    expect(document.querySelector('[data-covered] summary')!.textContent).toBe('Được cho tiền · 8.000.000đ');
    fireEvent.click(screen.getByRole('button', { name: 'Tính lại vào ngân sách' }));
    expect(spent(data)).toBe(8_300_000);
  });
});
