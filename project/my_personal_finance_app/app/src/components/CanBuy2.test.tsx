// @vitest-environment jsdom
/** TASK-0022 22A — màn Mua được không 2.0 trong cả app: mô phỏng không đổi dữ liệu, dời kỳ góp phải xác nhận riêng, hoàn tác đủ. Số giả. */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../App';
import { starterData } from '../data/starter';
import type { AppData, Goal } from '../domain/types';
import { toggleHidden } from '../privacy';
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
const fund = (x: Partial<Goal> = {}): Goal => ({ id: 'q', name: 'Quỹ', target: 10 * M, deposits: [{ date: '2026-12-01', amount: 8 * M, at: 'A' }], plan: { amount: M, day: 5, from: '2027-01-01' }, link: 'separate', flexible: true, ...x });
const open = (goals: Goal[], free = 1.3, extra: Partial<AppData> = {}) => {
  render(<StoreProvider><Spy /><App /></StoreProvider>);
  const accounts = [{ id: 'A', name: 'Ví A', kind: 'ewallet', balanceAdjust: (8 + free) * M }, { id: 'B', name: 'Ví B', kind: 'bank', balanceAdjust: 0 }, { id: 'T', name: 'Thẻ T', kind: 'credit', cutoffDay: 1, dueDay: 25, creditLimit: 5 * M }];
  act(() => send({ type: 'replace', data: { ...starterData(), setupPending: undefined, updatedAt: 1, budgets: [], installments: [], recurring: [], transactions: [], accounts, goals, ...extra } as unknown as AppData }));
  fireEvent.click(document.querySelector('[data-tour="canbuy"]')!);
};
const type = (digits: string) => {
  for (const c of digits) fireEvent.click([...document.querySelectorAll('.mb__pad button')].find((b) => b.textContent === c)!);
};
const answer = () => document.querySelector('.mb__answer')!.textContent!;
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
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

it('vừa đủ thì Mua được; quá thì Cần đánh đổi, ghi rõ giảm bao nhiêu trước ngày nào', () => {
  open([fund()]);
  type('300000');
  expect(answer()).toMatch(/Mua được.*Mục tiêu vẫn đúng hẹn/);
  document.querySelectorAll('.mb__pad button').forEach(() => fireEvent.keyDown(window, { key: 'Backspace' }));
  type('900000');
  expect(answer()).toMatch(/Cần đánh đổi.*giảm chi 600\.000.*05\/01/);
});

it('thử dời, ghi khoản, xác nhận riêng, hoàn tác: từng bước chỉ đổi đúng phần đã đồng ý', () => {
  open([fund()]);
  const before = JSON.stringify(data);
  type('900000');
  press('Thử dời mục tiêu');
  press(/Quỹ.*1\.000\.000đ → 400\.000đ.*05\/03\/2027/);
  expect(answer()).toMatch(/Lùi mục tiêu.*05\/02\/2027 → 05\/03\/2027/);
  expect(JSON.stringify(data)).toBe(before);
  press('Ghi khoản này');
  expect(JSON.stringify(data)).toBe(before);
  fireEvent.click([...document.querySelectorAll('.sheet button')].filter((b) => /^Lưu/.test(b.textContent!)).at(-1)!);
  expect(data.transactions).toHaveLength(1);
  expect(data.goals![0].less).toBeUndefined();
  press('Dời kỳ góp');
  expect(data.goals![0].less).toEqual({ '2027-01-05': 600_000 });
  press('Hoàn tác');
  expect(data.transactions).toHaveLength(0);
  expect(data.goals![0].less).toBeUndefined();
});

it('từ chối dời: khoản mua vẫn ghi, lịch góp giữ nguyên', () => {
  open([fund()]);
  type('900000');
  press('Thử dời mục tiêu');
  press(/Quỹ.*→/);
  press('Ghi khoản này');
  fireEvent.click([...document.querySelectorAll('.sheet button')].filter((b) => /^Lưu/.test(b.textContent!)).at(-1)!);
  press('Giữ lịch góp');
  expect(data.transactions).toHaveLength(1);
  expect(data.goals![0].less).toBeUndefined();
});

it('mục tiêu khoá không có trong danh sách dời góp; đổi giá thì phải chọn lại', () => {
  open([fund(), { ...fund({ id: 'k', name: 'Khẩn cấp', flexible: undefined, deposits: [] }), target: 10 * M }], 2.3);
  type('900000');
  press('Thử dời mục tiêu');
  expect(screen.queryByRole('button', { name: /Khẩn cấp/ })).toBeNull();
  press(/Quỹ.*→/);
  expect(answer()).toMatch(/Lùi mục tiêu/);
  fireEvent.keyDown(window, { key: 'Backspace' });
  expect(answer()).not.toMatch(/Lùi mục tiêu/);
});

it('chưa rõ tiền góp lấy từ đâu: hỏi, trả lời chỉ dùng cho lần thử, không lưu', () => {
  open([fund({ link: undefined })], 1.3, { budgets: [{ period: '2027-01', income: 0, lines: [{ categoryId: 'saving', limit: M }] }] as AppData['budgets'] });
  const before = JSON.stringify(data);
  type('200000');
  expect(answer()).toMatch(/Chưa kết luận được.*Quỹ/);
  press('Ngân sách Để dành');
  expect(answer()).toMatch(/Mua được/);
  expect(JSON.stringify(data)).toBe(before);
});

it('thẻ: tên thẻ trên nút, có ngày trả, vượt hạn mức; ví không đủ thì ghi tên ví', () => {
  open([]);
  type('6000000');
  press('Thẻ T');
  expect(answer()).toMatch(/Trả thẻ 25\/01.*Vượt hạn mức thẻ/);
  press('Ví A');
  type('000');
  expect(answer()).toMatch(/Chưa nên mua.*Ví A thiếu/);
});

it('đang ẩn số tiền: kết luận, chọn mục tiêu và cách tính đều che số', () => {
  open([fund()]);
  type('900000');
  act(() => toggleHidden());
  const digits = /\d{3}\.\d{3}/;
  expect(answer()).toMatch(/•/);
  expect(answer()).not.toMatch(digits);
  press('Xem cách tính');
  expect(document.querySelector('.sheet')!.textContent).not.toMatch(digits);
  fireEvent.keyDown(window, { key: 'Escape' });
  press('Thử dời mục tiêu');
  expect(document.querySelector('.sheet')!.textContent).not.toMatch(digits);
  act(() => toggleHidden());
});

it('tắt Giao diện 2.0: về màn cũ, dữ liệu không đổi', () => {
  act(() => setUi2(false));
  open([fund()]);
  const before = JSON.stringify(data);
  expect(document.querySelector('.mb')).toBeNull();
  expect(document.querySelector('.buy')).not.toBeNull();
  act(() => setUi2(true));
  expect(document.querySelector('.mb')).not.toBeNull();
  expect(JSON.stringify(data)).toBe(before);
});

it('lấn quỹ khoá: Chưa nên mua, ghi số lấn và mức mua tối đa; mua đúng mức đó thì Mua được', async () => {
  open([fund({ flexible: undefined, plan: undefined })]);
  const before = JSON.stringify(data);
  type('1500000');
  expect(answer()).toMatch(/Chưa nên mua.*Lấn 200\.000.*Quỹ.*khoá/);
  await waitFor(() => expect(answer()).toMatch(/Mua tối đa 1\.300\.000/));
  expect(screen.queryByRole('button', { name: 'Thử dời mục tiêu' })).toBeNull();
  for (let i = 0; i < 7; i++) fireEvent.keyDown(window, { key: 'Backspace' });
  type('1300000');
  expect(answer()).toMatch(/Mua được/);
  expect(JSON.stringify(data)).toBe(before);
});
