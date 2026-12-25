// @vitest-environment jsdom
/** TASK-0024 — đặt lịch góp trên giao diện: xem trước, lưu, không tạo giao dịch. Số giả. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { starterData } from '../data/starter';
import { Goals } from '../screens/Goals';
import { StoreProvider, useStore } from '../store';
import type { AppData } from '../domain/types';

vi.mock('../sync/DriveSync', () => ({ DriveSync: () => null }));
const M = 1_000_000;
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
  vi.setSystemTime(new Date('2026-12-24T09:00:00'));
  localStorage.clear();
  render(
    <StoreProvider>
      <Spy />
      <Goals />
    </StoreProvider>,
  );
  act(() =>
    send({
      type: 'replace',
      data: {
        ...starterData(),
        setupPending: undefined,
        updatedAt: 1,
        budgets: [],
        accounts: [{ id: 'vi', name: 'Ví', kind: 'ewallet', balanceAdjust: 20 * M }],
        goals: [
          { id: 'a', name: 'Quỹ A', target: 10 * M, deposits: [{ date: '2026-12-01', amount: 8 * M, at: 'vi' }] },
          { id: 'b', name: 'Quỹ B', target: 5 * M, deposits: [] },
        ],
      } as AppData,
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('chưa có lịch: không đoán ngày; đặt lịch thì hiện ngày đạt, không tạo giao dịch', () => {
  expect(screen.getAllByText('Chưa có lịch góp')).toHaveLength(2);
  fireEvent.click(screen.getAllByText('Đặt lịch góp')[0]);
  fireEvent.change(document.querySelector('.sheet input[inputmode="numeric"]')!, { target: { value: '1000000' } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Ngày góp' }), { target: { value: '5' } });
  expect(screen.getByText('Dự kiến đạt 05/02/2027')).toBeTruthy();
  expect(data.goals![0].plan).toBeUndefined();
  fireEvent.click(screen.getByText('Khoản riêng'));
  fireEvent.submit(document.querySelector('.sheet form')!);
  expect(data.goals![0]).toMatchObject({ plan: { amount: M, day: 5, from: '2026-12-24' }, link: 'separate' });
  expect(data.goals![0].flexible).toBeUndefined();
  expect(data.goals![0].deposits).toHaveLength(1);
  expect(data.transactions).toEqual([]);
  expect(screen.getByText('Dự kiến đạt 05/02/2027')).toBeTruthy();
});

it('ghim đưa mục tiêu lên đầu, số tiền giữ nguyên', () => {
  fireEvent.click(screen.getByRole('button', { name: /^Quỹ B/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Ghim' }));
  expect([...document.querySelectorAll('.goal__name b')].map((x) => x.textContent)).toEqual(['Quỹ B', 'Quỹ A']);
  expect(data.goals!.map((g) => g.deposits.length)).toEqual([1, 0]);
});
