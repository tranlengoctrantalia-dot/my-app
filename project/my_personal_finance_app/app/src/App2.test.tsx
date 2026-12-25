// @vitest-environment jsdom
/** TASK-0025 — điều hướng 2.0: 5 ô cố định, không mất đường vào chức năng cũ, tắt cờ về bản cũ mà dữ liệu không đổi. Số giả. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { starterData } from './data/starter';
import type { AppData } from './domain/types';
import { StoreProvider, useStore } from './store';
import { setUi2 } from './ui2';

vi.mock('./sync/DriveSync', () => ({ DriveSync: () => null, useDriveSync: () => ({}), DriveSyncProvider: ({ children }: { children: unknown }) => children }));
const M = 1_000_000;
let data: AppData;
let send: ReturnType<typeof useStore>['dispatch'];
const Spy = () => {
  const s = useStore();
  data = s.data;
  send = s.dispatch;
  return null;
};
const open = (x: Partial<AppData> = {}) => {
  render(<StoreProvider><Spy /><App /></StoreProvider>);
  const accounts = [{ id: 'A', name: 'Ví A', kind: 'ewallet', balanceAdjust: 10 * M }, { id: 'T', name: 'Thẻ T', kind: 'credit', cutoffDay: 1, dueDay: 25 }];
  const transactions = [
    { id: 't1', date: '2026-11-20', merchant: 'Áo', amount: 3 * M, myShare: 3 * M, categoryId: 'shopping', accountId: 'T', reimbursed: 0 },
    { id: 'p1', date: '2026-12-10', merchant: 'Trả thẻ', amount: M, myShare: 0, categoryId: 'other', accountId: 'A', toAccountId: 'T', kind: 'transfer', source: 'cardpay:2026-12', reimbursed: 0 },
    { id: 't2', date: '2026-12-22', merchant: 'Giày', amount: M, myShare: M, categoryId: 'shopping', accountId: 'A', reimbursed: 0, refund: { amount: M, date: '2026-12-23', status: 'pending' } },
  ];
  act(() => send({ type: 'replace', data: { ...starterData(), setupPending: undefined, updatedAt: 1, budgets: [], installments: [], recurring: [], accounts, transactions, goals: [], ...x } as unknown as AppData }));
};
const nav = () => [...document.querySelectorAll('.nav__item')].map((b) => b.textContent);
const tab = (name: string) => fireEvent.click([...document.querySelectorAll('.nav__item')].find((b) => b.textContent === name)!);
const row = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-24T09:00:00'));
  localStorage.clear();
  setUi2(true);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('5 ô cố định, kể cả khi tắt Thẻ và Chia tiền', () => {
  open();
  expect(nav()).toEqual(['Hôm nay', 'Tiền', 'Kế hoạch', 'Khám phá']);
  act(() => send({ type: 'settings', patch: { modules: { card: false, split: false } } }));
  expect(nav()).toEqual(['Hôm nay', 'Tiền', 'Kế hoạch', 'Khám phá']);
  tab('Tiền');
  // Tắt Thẻ mà còn nợ thẻ: vẫn thấy hạn trả và đường vào.
  expect(document.querySelector('.due-list')!.textContent).toMatch(/Thẻ T.*Hạn 25\/12.*Đã trả 1\.000\.000.*2\.000\.000/);
  expect(screen.getByRole('button', { name: /Thẻ & Trả góp/ })).toBeTruthy();
});

it('từ Tiền vào Sổ chi, thẻ, công nợ, hoàn tiền; quay lại đúng chỗ', () => {
  open();
  tab('Tiền');
  for (const [name, title] of [['Sổ chi', 'Sổ chi'], [/Thẻ & Trả góp/, 'Thẻ'], [/Chia tiền & Công nợ/, 'Chia tiền & vay nợ']] as const) {
    row(name);
    expect(document.querySelector('.back')!.textContent).toBe(title);
    expect(document.querySelector('.nav__item[aria-current="page"]')!.textContent).toBe('Tiền');
    fireEvent.click(document.querySelector('.back')!);
    expect(document.querySelector('.topbar h1')!.textContent).toBe('Tiền');
  }
  row(/Hoàn tiền/);
  expect(document.querySelector('.sheet')!.textContent).toMatch(/Giày.*1\.000\.000/);
});

it('Khám phá: mục vượt ngân sách mở đúng các giao dịch', () => {
  open({ budgets: [{ period: '2026-12', income: 0, lines: [{ categoryId: 'shopping', limit: 500_000 }] }] as AppData['budgets'] });
  tab('Khám phá');
  row(/Mua sắm.*500\.000/);
  expect(document.querySelector('.sheet')!.textContent).toMatch(/Giày/);
});

it('tắt cờ khi đang ở tab Tiền: về Hôm nay bản cũ, dữ liệu không đổi', () => {
  open();
  tab('Tiền');
  const before = JSON.stringify(data);
  act(() => setUi2(false));
  expect(nav()).toEqual(['Hôm nay', 'Sổ chi', 'Kế hoạch', 'Thẻ']);
  expect(document.querySelector('.today-hero')).not.toBeNull();
  expect(JSON.stringify(data)).toBe(before);
});
