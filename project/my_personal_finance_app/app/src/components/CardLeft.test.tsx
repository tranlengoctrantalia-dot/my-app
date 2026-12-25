// @vitest-environment jsdom
/** P0-11 trên màn hình: Cập nhật nhanh → mốc còn phải trả → xác nhận sao kê → hoàn tác. Số giả. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from '../App';
import { starterData } from '../data/starter';
import { periodLeft } from '../domain/calc';
import type { AppData } from '../domain/types';
import { StoreProvider, useStore } from '../store';
import { setUi2 } from '../ui2';

vi.mock('../sync/DriveSync', () => ({ DriveSync: () => null, useDriveSync: () => ({}), DriveSyncProvider: ({ children }: { children: unknown }) => children }));
const M = 1_000_000;
const P = '2026-12';
let data: AppData;
let send: ReturnType<typeof useStore>['dispatch'];
const Spy = () => {
  const s = useStore();
  data = s.data;
  send = s.dispatch;
  return null;
};
const buy = { id: 'c', date: '2026-11-20', merchant: 'Áo', amount: 21 * M, myShare: 21 * M, categoryId: 'shopping', accountId: 'T', reimbursed: 0 };
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const nav = (name: string) => fireEvent.click([...document.querySelectorAll('.nav__item')].find((x) => x.textContent!.includes(name))!);
const left = () => periodLeft(data, 'T', P);
const open = (x: Partial<AppData> = {}, card: object = {}) => {
  render(<StoreProvider><Spy /><App /></StoreProvider>);
  const s = starterData();
  act(() => send({ type: 'replace', data: { ...s, setupPending: undefined, updatedAt: 1, installments: [], recurring: [], budgets: [], goals: [], accounts: [{ id: 'A', name: 'Ví A', kind: 'ewallet', balanceAdjust: 50 * M }, { id: 'T', name: 'Thẻ T', kind: 'credit', cutoffDay: 6, dueDay: 25, ...card }], transactions: [buy], ...x } as unknown as AppData }));
};
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-10T10:00:00+07:00'));
  localStorage.clear();
  setUi2(true);
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('nhập 19tr ở Cập nhật nhanh: hiện mốc và phần chưa rõ, không có khoản trả; bỏ mốc thì về số app', () => {
  open();
  nav('Tiền');
  fireEvent.click(document.querySelector('[data-quick-update]')!);
  fireEvent.change(screen.getByLabelText('Thẻ T'), { target: { value: '19000000' } });
  press('Lưu 1 số');
  expect(left()).toBe(19 * M);
  expect(data.accounts[1].paidOutside).toBeUndefined();
  fireEvent.click(document.querySelector(`[data-card-left="${P}"]`)!);
  expect(document.querySelector('[data-left-ledger]')!.textContent).toMatch(/21\.000\.000.*Đã trả trong app0.*Chưa rõ− 2\.000\.000.*Còn phải trả19\.000\.000/);
  act(() => send({ type: 'upsertAccount', account: { ...data.accounts[1], confirmed: { [P]: 19 * M } } }));
  expect(left()).toBe(19 * M);
  press('Bỏ');
  expect(data.accounts[1].leftAt).toBeUndefined();
  expect(left()).toBe(19 * M);
  expect(data.transactions).toHaveLength(1);
});

it('sao kê mới mâu thuẫn: trang Hôm nay nhắc, xác nhận lại là hết', () => {
  open();
  act(() => send({ type: 'cardLeft', accountId: 'T', period: P, left: 19 * M, date: '2026-12-10', ts: Date.now() }));
  act(() => send({ type: 'upsertAccount', account: { ...data.accounts[1], confirmed: { [P]: 15 * M } } }));
  const row = screen.getAllByRole('button', { name: /Xem lại số còn phải trả/ })[0];
  fireEvent.click(row);
  expect(document.querySelector('[data-left-why]')!.textContent).toMatch(/không khớp/);
  press(/Vẫn còn 15\.000\.000/);
  expect(document.querySelector('[data-left-why]')).toBeNull();
  expect(left()).toBe(15 * M);
});

it('khoản trả ngoài app do bản cũ tự ghi: hỏi, "Không" mới bỏ', () => {
  open({ reviews: [{ id: 'r', date: '2026-12-09', ts: 1, marks: [], checks: [], cards: [{ accountId: 'T', period: P, was: {}, now: { outside: 2 * M } }] }] }, { paidOutside: { [P]: 2 * M }, confirmed: { [P]: 19 * M } });
  expect(left()).toBe(17 * M);
  fireEvent.click(screen.getAllByRole('button', { name: /Xem lại số còn phải trả/ })[0]);
  press('Không, bỏ đi');
  expect(left()).toBe(19 * M);
  expect(document.body.textContent).not.toMatch(/Xem lại số còn phải trả/);
});

it('nhập 0đ khác với để trống', () => {
  open();
  act(() => send({ type: 'cardLeft', accountId: 'T', period: P, left: 5 * M, date: '2026-12-10', ts: Date.now() }));
  nav('Tiền');
  fireEvent.click(document.querySelector(`[data-card-left="${P}"]`)!);
  expect((screen.getByRole('button', { name: 'Lưu số còn phải trả' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Ngân hàng báo còn phải trả'), { target: { value: '0' } });
  press('Lưu số còn phải trả');
  expect(left()).toBe(0);
  expect(data.accounts[1].leftAt![P]).toHaveLength(2);
});

it('kỳ góp có trước khi ghi thẻ: coi như đã trả; "Vẫn còn nợ" rồi Hoàn tác, giao dịch và ví không đổi', () => {
  open({ installments: [{ id: 'i', name: 'Máy cũ', monthly: M, firstPeriod: '2026-10', months: 6, accountId: 'T', categoryId: 'other' }] as AppData['installments'] });
  nav('Tiền');
  const before = data.transactions;
  fireEvent.click(screen.getByText('Thẻ & Trả góp'));
  // Kỳ 10 và 11 (hạn 25/10, 25/11): app ghi thẻ từ 20/11, chỉ kỳ 10 đã qua hạn khi có ghi chép.
  expect(periodLeft(data, 'T', '2026-10')).toBe(0);
  expect(screen.getByText('Coi như đã trả tới kỳ hạn 25/10')).toBeTruthy();
  press('Vẫn còn nợ');
  expect(periodLeft(data, 'T', '2026-10')).toBe(M);
  fireEvent.click(document.querySelector('[data-old-due]')!);
  expect(periodLeft(data, 'T', '2026-10')).toBe(0);
  expect(data.accounts.find((a) => a.id === 'T')).not.toHaveProperty('oldDue');
  expect(data.transactions).toEqual(before);
});
