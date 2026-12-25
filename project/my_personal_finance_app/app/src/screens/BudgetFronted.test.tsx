// @vitest-environment jsdom
/** Danh sách trong mục ngân sách: số to là phần mình; khoản ứng giùm gom riêng, vẫn cộng đủ vào nợ thẻ. Số giả. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { starterData } from '../data/starter';
import { budgetReport, periodLeft, statement } from '../domain/calc';
import type { AppData, Transaction } from '../domain/types';
import { StoreProvider, useStore } from '../store';
import { Budget } from './Budget';

vi.mock('../sync/DriveSync', () => ({ DriveSync: () => null, useDriveSync: () => ({}), DriveSyncProvider: ({ children }: { children: unknown }) => children }));

const tx = (id: string, merchant: string, amount: number, myShare: number): Transaction =>
  ({ id, date: '2026-12-19', merchant, amount, myShare, categoryId: 'shopping', accountId: 'T', reimbursed: 0, splits: myShare === amount ? undefined : [{ person: 'p1', amount: amount - myShare, paid: 0 }] }) as Transaction;
const s = starterData();
const data = {
  ...s, setupPending: undefined, updatedAt: 1, installments: [], recurring: [], goals: [],
  settings: { ...s.settings, people: [{ id: 'p1', name: 'Lan' }] },
  budgets: [{ period: '2026-12', income: 0, lines: [{ categoryId: 'shopping', limit: 1_000_000 }] }],
  accounts: [{ id: 'T', name: 'Thẻ T', kind: 'credit', cutoffDay: 6, dueDay: 25 }],
  transactions: [tx('a', 'Áo', 300_000, 300_000), tx('b', 'Vé chung', 200_000, 50_000), tx('c', 'Nồi cho Lan', 900_000, 0)],
} as unknown as AppData;

let send: ReturnType<typeof useStore>['dispatch'];
const Spy = () => {
  send = useStore().dispatch;
  return null;
};
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-25T10:00:00+07:00'));
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('ứng giùm: không vào ngân sách, vẫn cộng đủ vào thẻ', () => {
  expect(budgetReport(data, '2026-12').rows[0].spent).toBe(350_000);
  expect(statement(data, '2027-01', 'T').total).toBe(1_400_000);
  expect(periodLeft(data, 'T', '2027-01')).toBe(1_400_000);
});

it('danh sách: phần mình là số to, cộng lại khớp đã chi; khoản ứng giùm nằm trong dòng gom đang đóng', () => {
  render(<StoreProvider><Spy /><Budget period="2026-12" setPeriod={() => {}} onEdit={() => {}} /></StoreProvider>);
  act(() => send({ type: 'replace', data }));
  fireEvent.click(document.querySelector('.budget-item')!);
  expect(screen.getByText('Đã chi gì · 2')).toBeTruthy();
  const main = document.querySelector('.sheet .tx-list, [role="dialog"] .tx-list')!;
  expect([...main.querySelectorAll('.tx__amt')].map((x) => x.textContent)).toEqual(expect.arrayContaining(['300.000đ', '50.000đgiá 200.000đ']));
  expect(main.textContent).not.toContain('Nồi cho Lan');
  const fold = document.querySelector<HTMLDetailsElement>('[data-fronted]')!;
  expect(fold.open).toBe(false);
  expect(fold.querySelector('summary')!.textContent).toContain('Ứng giùm · 1 khoản · 900.000đ');
  expect(fold.querySelector('.tx-list')!.textContent).toContain('Nồi cho Lan');
});
