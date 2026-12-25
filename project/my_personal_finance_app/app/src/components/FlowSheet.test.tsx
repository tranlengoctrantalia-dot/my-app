// @vitest-environment jsdom
/** Dòng tiền dạng sổ, câu hỏi sau khi trả thẻ, khoản cố định chưa ghi. Số giả. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../App';
import { starterData } from '../data/starter';
import { accountBalance, periodLeft } from '../domain/calc';
import type { AppData } from '../domain/types';
import { StoreProvider, useStore } from '../store';
import { setUi2 } from '../ui2';

vi.mock('../sync/DriveSync', () => ({ DriveSync: () => null, useDriveSync: () => ({}), DriveSyncProvider: ({ children }: { children: unknown }) => children }));
const M = 1_000_000;
let data: AppData;
let send: ReturnType<typeof useStore>['dispatch'];
const Spy = () => {
  const s = useStore();
  data = s.data;
  send = s.dispatch;
  return null;
};
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const nav = (name: string) => fireEvent.click([...document.querySelectorAll('.nav__item')].find((x) => x.textContent!.includes(name))!);
const buy = { id: 'm', date: '2026-11-20', merchant: 'Áo', amount: 9 * M, myShare: 9 * M, categoryId: 'shopping', accountId: 'T', reimbursed: 0 };
const paid = { id: 'p', date: '2026-12-25', merchant: 'Trả thẻ', amount: 7.5 * M, myShare: 0, categoryId: '', accountId: 'A', toAccountId: 'T', kind: 'transfer', source: 'cardpay:2026-12', reimbursed: 0 };
const open = (transactions: object[], cash = 9 * M) => {
  render(<StoreProvider><Spy /><App /></StoreProvider>);
  const s = starterData();
  act(() => send({ type: 'replace', data: { ...s, setupPending: undefined, updatedAt: 1, installments: [], recurring: [], goals: [], budgets: [{ period: '2026-12', income: 0, lines: [{ categoryId: 'gym', limit: 500_000 }] }], accounts: [{ id: 'A', name: 'Ví A', kind: 'ewallet', balanceAdjust: cash }, { id: 'T', name: 'Thẻ T', kind: 'credit', cutoffDay: 6, dueDay: 25 }], transactions } as unknown as AppData }));
};
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-25T10:00:00+07:00'));
  localStorage.clear();
  setUi2(true);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const flow = () => {
  nav('Tiền');
  press(/^Dòng tiền/);
};

it('thiếu tiền: dòng gây thiếu có sẵn nút; "Đã trả rồi" → "Hết rồi" thì đủ tiền, ví giữ nguyên', () => {
  open([buy, paid]);
  flow();
  expect(screen.getByText('Thiếu 500.000đ')).toBeTruthy();
  const acts = document.querySelector('[data-flow-acts]')!;
  expect(acts.previousElementSibling!.textContent).toContain('Trả thẻ');
  fireEvent.click(acts.querySelector('button')!);
  press('Hết rồi');
  expect(periodLeft(data, 'T', '2026-12')).toBe(0);
  expect(accountBalance(data, 'A', '2026-12-25')).toBe(1.5 * M);
  expect(screen.getByText(/^Đủ tiền tới/)).toBeTruthy();
});

it('trang Hôm nay hỏi hết nợ chưa trước; "Còn nợ" thì thôi hỏi, số giữ nguyên', () => {
  open([buy, paid]);
  expect(document.querySelector('[data-focus="settled"]')!.textContent).toContain('hết nợ chưa?');
  fireEvent.click(document.querySelector('[data-focus="settled"] .btn')!);
  press('Còn nợ');
  expect(document.querySelector('[data-focus="settled"]')).toBeNull();
  expect(periodLeft(data, 'T', '2026-12')).toBe(1.5 * M);
});

it('ghi trả thẻ ít hơn số app tính: lưu xong hỏi ngay; bỏ ngang thì không hỏi', () => {
  open([buy], 20 * M);
  nav('Tiền');
  const pay = () => fireEvent.click([...document.querySelectorAll('.due-list .btn')][0]);
  pay();
  fireEvent.click([...document.querySelectorAll('.sheet [aria-label="Đóng"]')].at(-1)!);
  expect(document.querySelector('[data-settled]')).toBeNull();
  act(() => send({ type: 'upsertTx', tx: { ...paid, id: 'cu', source: undefined } as never }));
  expect(document.querySelector('[data-settled]')).toBeTruthy();
});

it('Gym chưa ghi: "Đã đóng" ghi đúng một khoản chi; đóng ít hơn thì thôi chừa phần còn lại', () => {
  open([buy, { ...paid, amount: 9 * M }], 20 * M);
  fireEvent.click([...document.querySelectorAll('button')].find((b) => b.textContent!.includes('Gym tháng 12: đã đóng chưa?'))!);
  const box = document.querySelector('[data-fixed-ask] input')!;
  fireEvent.focus(box);
  fireEvent.change(box, { target: { value: '400000' } });
  press('Đã đóng');
  expect(data.transactions.filter((t) => t.categoryId === 'gym')).toMatchObject([{ amount: 400_000, accountId: 'A', date: '2026-12-25' }]);
  expect(data.settings.fixedSkip).toEqual({ '2026-12': ['gym'] });
  expect(screen.queryByText(/Gym tháng 12/)).toBeNull();
});

it('"Tháng này không đóng": không ghi chi, có Hoàn tác trong Dòng tiền', () => {
  open([buy, { ...paid, amount: 9 * M }], 20 * M);
  fireEvent.click([...document.querySelectorAll('button')].find((b) => b.textContent!.includes('Gym tháng 12: đã đóng chưa?'))!);
  press('Tháng này không đóng');
  expect(data.transactions.some((t) => t.categoryId === 'gym')).toBe(false);
  flow();
  // Tháng 12 thôi chừa; tháng 1 vẫn theo ngân sách.
  expect(screen.getAllByText('Gym').length).toBe(1);
  press('Hoàn tác');
  expect(screen.getAllByText('Gym').length).toBe(2);
});
