// @vitest-environment jsdom
/** TASK-0023 — Cập nhật nhanh, phần chênh, hoàn tác, ví nhận tiền trả lại (giao diện). Dữ liệu giả. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { starterData } from '../data/starter';
import { accountBalance } from '../domain/calc';
import { marksOf } from '../domain/marks';
import { Split } from '../screens/Split';
import { StoreProvider, useStore } from '../store';
import type { AppData } from '../domain/types';
import { WalletSheet } from './Wallets';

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
const Host = ({ children }: { children: JSX.Element }) => (useStore().data.accounts.length === 3 ? children : null);
const open = (el: JSX.Element, txs: AppData['transactions'] = []) => {
  render(
    <StoreProvider>
      <Spy />
      <Host>{el}</Host>
    </StoreProvider>,
  );
  const mark = (id: string, amount: number) => ({ id: `m-${id}`, date: '2026-12-01', amount, seen: [], paid: {}, v: 4, ts: Date.parse('2026-12-01T09:00:00+07:00') });
  act(() =>
    send({
      type: 'replace',
      data: {
        ...starterData(),
        setupPending: undefined,
        updatedAt: 1,
        accounts: [
          { id: 'momo', name: 'MoMo', kind: 'ewallet', balanceAdjust: 0, balanceAt: mark('momo', 10 * M) },
          { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: 0, balanceAt: mark('bank', 5 * M) },
          { id: 'card', name: 'Thẻ', kind: 'credit' },
        ],
        transactions: txs,
      } as AppData,
    }),
  );
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const wallet = <WalletSheet onClose={() => {}} onTransfer={() => {}} />;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-10T09:00:00'));
  localStorage.clear();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('cập nhật nhanh: ô trống giữ mốc cũ, nhập được số 0, hoàn tác cả lượt', () => {
  open(wallet);
  const before = data.accounts;
  fireEvent.click(button('Cập nhật nhanh'));
  expect((screen.getByRole('button', { name: 'Lưu' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('MoMo'), { target: { value: '0' } });
  fireEvent.click(button('Lưu 1 số'));
  expect(accountBalance(data, 'momo')).toBe(0);
  expect(data.accounts[1]).toBe(before[1]);
  fireEvent.click(button('Hoàn tác'));
  expect(data.accounts).toEqual(before);
});

it('chạm ✓ là xác nhận số app đang đúng', () => {
  open(wallet);
  fireEvent.click(button('Cập nhật nhanh'));
  fireEvent.click(button('NH: số app đang đúng'));
  fireEvent.click(button('Lưu 1 số'));
  expect(marksOf(data, 'bank').at(-1)).toMatchObject({ amount: 5 * M, date: '2026-12-10', source: 'quick' });
  expect(marksOf(data, 'momo')).toHaveLength(1);
});

it('phần chênh: chọn nguyên nhân, để sau; giao dịch và số dư giữ nguyên', () => {
  const tx = { id: 'a', date: '2026-12-05', merchant: 'Quán A', amount: M, myShare: M, categoryId: 'food', accountId: 'momo', reimbursed: 0 };
  open(wallet, [tx]);
  act(() => send({ type: 'setBalance', accountId: 'momo', balance: 10 * M }));
  fireEvent.click(button(/^MoMo/));
  fireEvent.click(document.querySelector('.gap-row')!);
  fireEvent.click(button(/Quán A/));
  expect(data.accounts[0].balanceAt!.causes).toEqual([{ key: 'a', amount: -M }]);
  expect(data.transactions).toEqual([tx]);
  expect(accountBalance(data, 'momo')).toBe(10 * M);
});

it('nhận tiền trả lại: chọn ngày và ví nhận, chỉ ví đó tăng', () => {
  open(<Split />, [{ id: 'v', date: '2026-12-02', merchant: 'Vé', amount: 2 * M, myShare: M, categoryId: 'food', accountId: 'card', reimbursed: 0, splits: [{ person: 'p1', amount: M, paid: 0 }] }]);
  fireEvent.click(button('Nhận tiền'));
  fireEvent.change(document.querySelector('.sheet input[inputmode="numeric"]')!, { target: { value: '1000000' } });
  fireEvent.change(screen.getByLabelText('Về ví'), { target: { value: 'momo' } });
  fireEvent.change(screen.getByLabelText('Ngày nhận'), { target: { value: '2026-12-08' } });
  fireEvent.submit(document.querySelector('.sheet form')!);
  expect([accountBalance(data, 'momo'), accountBalance(data, 'bank')]).toEqual([11 * M, 5 * M]);
});
