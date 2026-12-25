// @vitest-environment jsdom
/** TASK-0026 — trang Hôm nay 2.0: thứ tự ưu tiên, chia lương không tạo giao dịch, cuối kỳ phải xác nhận mới góp. Số giả. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../App';
import { starterData } from '../data/starter';
import type { AppData } from '../domain/types';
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
const salary = { id: 's', date: '2026-12-05', merchant: 'Lương', amount: 20 * M, myShare: 20 * M, categoryId: 'salary', accountId: 'A', kind: 'income', reimbursed: 0 };
const month = (period: string) => ({ period, income: 20 * M, lines: [{ categoryId: 'family', limit: M }, { categoryId: 'saving', limit: 2 * M }, { categoryId: 'food', limit: 3 * M }] });
const open = (today: string, x: Partial<AppData> & { txs?: object[]; card?: boolean; cash?: number } = {}) => {
  vi.setSystemTime(new Date(`${today}T09:00:00`));
  render(<StoreProvider><Spy /><App /></StoreProvider>);
  const { txs = [salary], card, cash = 0, ...rest } = x;
  const s = starterData();
  const accounts = [{ id: 'A', name: 'Ví A', kind: 'ewallet', balanceAdjust: cash }, ...(card ? [{ id: 'T', name: 'Thẻ T', kind: 'credit', cutoffDay: 1, dueDay: 25 }] : [])];
  act(() => send({ type: 'replace', data: { ...s, settings: { ...s.settings, salaryDay: 5 }, setupPending: undefined, updatedAt: 1, installments: [], recurring: [], accounts, transactions: txs, budgets: ['2026-12', '2027-01', '2027-02'].map(month), goals: [{ id: 'g', name: 'Quỹ', target: 50 * M, deposits: [], pinned: true }], ...rest } as unknown as AppData }));
};
const focus = () => document.querySelector('[data-focus]')?.getAttribute('data-focus');
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  localStorage.clear();
  setUi2(true);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('thẻ sắp tới hạn đứng trước chia lương và việc khác; bấm Trả mở bảng trả, chưa ghi gì', () => {
  const buy = { id: 'c', date: '2026-11-20', merchant: 'Áo', amount: 3 * M, myShare: 3 * M, categoryId: 'shopping', accountId: 'T', reimbursed: 0 };
  open('2026-12-25', { card: true, txs: [salary, buy] });
  expect(focus()).toBe('due');
  expect(document.querySelector('[data-focus]')!.textContent).toMatch(/Thẻ T đến hạn hôm nay.*3\.000\.000/);
  const before = JSON.stringify(data);
  fireEvent.click(document.querySelector('[data-focus] .btn')!);
  expect(document.querySelector('.sheet')).not.toBeNull();
  expect(JSON.stringify(data)).toBe(before);
});

it('qua ngày lương mà chưa ghi: hỏi lương trước, chưa gợi ý chia; không cộng lương vào số tiêu được', () => {
  open('2026-12-06', { txs: [], cash: 6 * M });
  expect(focus()).toBe('salary');
  expect(document.body.textContent).not.toMatch(/Chia lương/);
  expect(document.querySelector('[data-until]')!.textContent).toMatch(/05\/01.*3\.000\.000đ/);
});

it('chia lương: sửa được, lưu chỉ là kế hoạch, hiện ở Hôm nay, bỏ được', () => {
  open('2026-12-05');
  expect(focus()).toBe('split');
  const { salaryPlans: _p, ...before } = data;
  press('Chia');
  expect(document.querySelector('.split-living')!.textContent).toMatch(/Còn để sinh hoạt17\.000\.000/);
  fireEvent.change(screen.getByLabelText('Để dành và mục tiêu'), { target: { value: '5000000' } });
  expect(document.querySelector('.split-living')!.textContent).toMatch(/14\.000\.000/);
  press('Lưu kế hoạch');
  const { salaryPlans, updatedAt: _u, ...after } = data;
  expect(salaryPlans).toMatchObject([{ period: '2026-12', pay: 20 * M, must: M, want: 5 * M }]);
  expect(after).toEqual({ ...before, updatedAt: undefined, ...after });
  expect(data.transactions).toHaveLength(1);
  expect(focus()).toBeUndefined();
  press(/Sinh hoạt theo kế hoạch lương.*14\.000\.000/);
  press('Bỏ kế hoạch');
  expect(data.salaryPlans).toBeUndefined();
});

it('cuối kỳ: góp phải xác nhận ở bảng góp; giữ lại thì ẩn tới kỳ sau', () => {
  open('2026-12-31');
  const card = () => document.querySelector('[data-surplus-card]');
  expect(card()!.textContent).toMatch(/Cuối kỳ có thể dư/);
  fireEvent.click(document.querySelector('[data-surplus]')!);
  // Bảng góp không được nằm trong thẻ: thẻ có hiệu ứng nên bảng sẽ bị nhốt trong khung.
  expect(document.querySelector('[data-surplus-card] .sheet')).toBeNull();
  expect(data.goals![0].deposits).toEqual([]);
  expect((document.querySelector('.sheet input') as HTMLInputElement).value).toMatch(/\d/);
  fireEvent.click(document.querySelector('.sheet [aria-label="Đóng"]')!);
  press('Giữ lại');
  expect(card()).toBeNull();
  expect(data.goals![0].deposits).toEqual([]);
});

it('cách tính cộng đúng ra số lớn; ẩn số tiền thì che hết', () => {
  open('2026-12-24');
  const n = (s: string) => Number(s.replace(/\D/g, ''));
  const big = n(document.querySelector('[data-until] > b')!.textContent!);
  fireEvent.click(document.querySelector('[data-until]')!);
  const nums = [...document.querySelectorAll('.sheet .mb-rows b.num')].map((b) => (b.textContent!.includes('−') ? -1 : 1) * n(b.textContent!));
  expect(nums.slice(0, -1).reduce((a, b) => a + b, 0)).toBe(nums.at(-1));
  expect(nums.at(-1)).toBe(big);
  act(() => toggleHidden());
  expect(document.body.textContent).not.toMatch(/\d{3}\.\d{3}|\dtr\b/);
  act(() => toggleHidden());
});

it('kế hoạch lương khác lịch góp: ghi lịch thật và phần lệch, số tiêu được vẫn theo lịch thật; về theo lịch thì hết báo', () => {
  open('2026-12-05');
  const until = () => document.querySelector('[data-until] > b')!.textContent;
  const real = until();
  press('Chia');
  expect(document.querySelector('[data-plan-off]')).toBeNull();
  fireEvent.change(screen.getByLabelText('Để dành và mục tiêu'), { target: { value: '5000000' } });
  expect(document.querySelector('[data-plan-off]')!.textContent).toMatch(/Lịch thật 2\.000\.000đ · kế hoạch nhiều hơn 3\.000\.000đ/);
  press('Lưu kế hoạch');
  expect(until()).toBe(real);
  press(/Sinh hoạt theo kế hoạch lương.*Khác lịch thật/);
  press('Theo lịch');
  expect(document.querySelector('[data-plan-off]')).toBeNull();
  press('Lưu kế hoạch');
  expect(document.querySelector('.until__plan')!.textContent).not.toMatch(/Khác lịch thật/);
});

it('đổi lịch góp sau khi lưu kế hoạch: Hôm nay báo kế hoạch đã khác lịch thật', () => {
  open('2026-12-05');
  press('Chia');
  press('Lưu kế hoạch');
  expect(document.querySelector('.until__plan')!.textContent).not.toMatch(/Khác lịch thật/);
  act(() => send({ type: 'upsertBudget', budget: { ...data.budgets.find((b) => b.period === '2026-12')!, lines: [{ categoryId: 'family', limit: M }, { categoryId: 'saving', limit: 4 * M }] } }));
  expect(document.querySelector('.until__plan')!.textContent).toMatch(/Khác lịch thật/);
});
