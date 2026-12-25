// @vitest-environment jsdom
/** Sổ chi hiện tiền trả lại; cập nhật số dư xong thôi nhắc; nhập sao kê giữ lựa chọn "đã có trong số dư". Số giả. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { starterData } from '../data/starter';
import { accountBalance, budgetReport, incomeIn } from '../domain/calc';
import { cashflow } from '../domain/cashflow';
import { homeTodos } from '../domain/home';
import { confirmBalance, gapOf, needsBalance } from '../domain/marks';
import { checkedAccount, planImport, withImport } from '../domain/match';
import { paidBackIn } from '../domain/paidBack';
import type { AppData, Transaction } from '../domain/types';
import { StoreProvider, useStore } from '../store';
import { Transactions } from './Transactions';

vi.mock('../sync/DriveSync', () => ({ DriveSync: () => null, useDriveSync: () => ({}), DriveSyncProvider: ({ children }: { children: unknown }) => children }));
const T = '2026-12-25';
const at = (h: string) => Date.parse(`${T}T${h}:00+07:00`);
const lent = (id: string, amount: number, date: string, ts: number) =>
  ({ id, date: '2026-11-28', merchant: id, amount, myShare: 0, categoryId: 'shopping', accountId: 'T', reimbursed: 0, splits: [{ person: 'p1', amount, paid: amount, log: [{ date, amount, ts }] }] }) as Transaction;
const make = (transactions: Transaction[]): AppData => {
  const s = starterData();
  return { ...s, setupPending: undefined, updatedAt: 1, installments: [], recurring: [], goals: [], settings: { ...s.settings, people: [{ id: 'p1', name: 'Lan' }] }, budgets: [], accounts: [{ id: 'A', name: 'Ví A', kind: 'ewallet', balanceAdjust: 0 }, { id: 'T', name: 'Thẻ T', kind: 'credit', cutoffDay: 6, dueDay: 25 }], transactions } as unknown as AppData;
};
// Nồi, Sách trả cùng một lần 23/12; Vé trả tháng 11.
const data = make([lent('Nồi', 900_000, '2026-12-23', 5), lent('Sách', 100_000, '2026-12-23', 5), lent('Vé', 70_000, '2026-11-29', 6)]);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${T}T10:00:00+07:00`));
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('gom theo lần nhận, đúng tháng nhận; không thành thu nhập hay chi tiêu', () => {
  expect(paidBackIn(data, '2026-12').map((r) => [r.person, r.date, r.amount, r.accountId, r.txs.length])).toEqual([['p1', '2026-12-23', 1_000_000, 'A', 2]]);
  expect(paidBackIn(data, '2026-11').map((r) => r.amount)).toEqual([70_000]);
  expect([incomeIn(data, '2026-12'), budgetReport(data, '2026-12').totalSpent]).toEqual([0, 0]);
});

it('Sổ chi: một dòng tiền vào, tổng chi không đổi, chạm xem các khoản; tìm theo tên người', () => {
  let send: ReturnType<typeof useStore>['dispatch'];
  const Spy = () => ((send = useStore().dispatch), null);
  render(<StoreProvider><Spy /><Transactions period="2026-12" setPeriod={() => {}} onEdit={() => {}} onAdd={() => {}} /></StoreProvider>);
  act(() => send({ type: 'replace', data }));
  const row = document.querySelector('[data-paid-back]')!;
  expect(row.textContent).toContain('Lan trả lại');
  expect(row.textContent).toContain('2 khoản · Ví A');
  expect(row.textContent).toContain('+1.000.000đ');
  expect(document.querySelector('.search b')!.textContent).toBe('0đ');
  fireEvent.click(row);
  expect(screen.getByText('Nồi')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Tìm giao dịch'), { target: { value: 'không có' } });
  expect(document.querySelector('[data-paid-back]')).toBeNull();
});

it('cập nhật số dư còn chênh: Hôm nay thôi nhắc, phần chênh vẫn lưu; quá 14 ngày thì nhắc lại', () => {
  let d = confirmBalance(make([]), { accountId: 'A', balance: 1_000_000, date: '2026-12-01', ts: Date.parse('2026-12-01T09:00:00+07:00') });
  expect(needsBalance(d, 'A', T)).toBe(true);
  d = confirmBalance(d, { accountId: 'A', balance: 1_150_000, date: T, ts: at('09:00') });
  expect(gapOf(d, 'A')?.gap).toBe(150_000);
  expect(homeTodos(d, cashflow(d, T), T).some((t) => t.kind === 'confirm')).toBe(false);
  expect(needsBalance(d, 'A', '2027-01-08')).toBe(true);
});

it('nhập sao kê: khoản chọn "đã có trong số dư" không bị trừ lại sau khi lưu kết quả đối chiếu', () => {
  const d = confirmBalance(make([]), { accountId: 'A', balance: 2_200_000, date: T, ts: at('09:00') });
  const tx = { id: 'x', date: T, merchant: 'Trà', amount: 80_000, myShare: 80_000, categoryId: 'food', accountId: 'A', reimbursed: 0 } as Transaction;
  const plan = planImport(d, [{ tx, checked: true, inAnchor: true, anchorOf: 'A' }], at('10:00'));
  const acc = checkedAccount(d, plan, { accountId: 'A', days: [], suspects: [], noAnchor: false, last: { date: T, bank: 2_200_000, app: 2_200_000, diff: 0 } })!;
  const saved = withImport(d, plan);
  const after = { ...saved, accounts: saved.accounts.map((a) => (a.id === 'A' ? acc : a)) };
  expect(acc.checked?.bank).toBe(2_200_000);
  expect(accountBalance(after, 'A', T)).toBe(2_200_000);
});
