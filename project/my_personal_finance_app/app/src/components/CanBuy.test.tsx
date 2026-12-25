// @vitest-environment jsdom
/** TASK-0021 P0-10 — màn Mua được không: nguồn thiếu, gợi ý đổi nguồn, kịch bản chưa xác minh. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { starterData } from '../data/starter';
import { StoreProvider, useStore } from '../store';
import type { AppData, Goal } from '../domain/types';
import { CanBuySheet } from './CanBuy';

vi.mock('../sync/DriveSync', () => ({ DriveSync: () => null }));
const M = 1_000_000;
let data: AppData;
let send: ReturnType<typeof useStore>['dispatch'];
const Host = () => {
  const s = useStore();
  data = s.data;
  send = s.dispatch;
  return s.data.updatedAt && s.data.accounts.some((a) => a.id === 'A') ? <CanBuySheet onClose={() => {}} onRecord={() => {}} /> : null;
};
const open = (a: number, b: number, goals: Goal[] = []) => {
  render(<StoreProvider><Host /></StoreProvider>);
  const accounts = [{ id: 'A', name: 'Ví A', kind: 'ewallet', balanceAdjust: a * M }, { id: 'B', name: 'Ví B', kind: 'bank', balanceAdjust: b * M }];
  act(() => send({ type: 'replace', data: { ...starterData(), setupPending: undefined, updatedAt: 1, budgets: [], installments: [], recurring: [], transactions: [], accounts, goals } as unknown as AppData }));
};
const type = (digits: string) => {
  for (const c of digits) fireEvent.click([...document.querySelectorAll('.keypad button')].find((b) => b.textContent === c)!);
};
const result = () => document.querySelector('.buy-res')!.textContent!;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-05T09:00:00'));
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('ví A thiếu: ghi rõ thiếu bao nhiêu; bấm gợi ý mới đổi sang ví B; dữ liệu không đổi', () => {
  open(2, 10);
  const before = JSON.stringify(data);
  type('5000000');
  expect(result()).toMatch(/Chưa nên mua.*Ví A thiếu 3\.000\.000.*đang có 2\.000\.000/);
  expect(screen.getByRole('button', { name: 'Ví A' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByText('Trả bằng Ví B'));
  expect(result()).toMatch(/^Mua được/);
  expect(JSON.stringify(data)).toBe(before);
});

it('lấn tiền mục tiêu: Cân nhắc, ghi số cần đánh đổi', () => {
  open(10, 0, [{ id: 'q', name: 'Quỹ', target: 9 * M, flexible: true, deposits: [{ date: '2026-12-20', amount: 3 * M, at: 'A' }] }]);
  type('9000000');
  expect(result()).toMatch(/Cân nhắc.*đánh đổi 2\.000\.000/);
});

it('chưa rõ tiền mục tiêu ở đâu mà đổi kết luận: hiện hai kịch bản, tên mục tiêu', () => {
  open(10, 0, [{ id: 'q', name: 'Quỹ', target: 9 * M, flexible: true, deposits: [{ date: '2026-12-20', amount: 3 * M, opening: true }] }]);
  type('9000000');
  expect(result()).toMatch(/Chưa kết luận được.*Quỹ/);
  expect([...document.querySelectorAll('[data-buy-scenarios] dd')].map((x) => x.textContent)).toEqual(['Mua được', 'Cân nhắc']);
});

it('lấn quỹ khoá: Chưa nên mua, ghi số lấn', () => {
  open(10, 0, [{ id: 'q', name: 'Quỹ', target: 9 * M, deposits: [{ date: '2026-12-20', amount: 3 * M, at: 'A' }] }]);
  type('9000000');
  expect(result()).toMatch(/Chưa nên mua.*2\.000\.000/);
});
