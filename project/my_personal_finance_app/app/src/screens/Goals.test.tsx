// @vitest-environment jsdom
/** TASK-0021 P0-09 — form góp / rút ghi nơi giữ tiền, không tạo giao dịch. */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { starterData } from '../data/starter';
import { heldForGoals } from '../domain/goalMoney';
import { migrate, StoreProvider, useStore } from '../store';
import type { AppData, GoalDeposit } from '../domain/types';
import { AccountForm } from '../components/Manage';
import { Goals } from './Goals';

vi.mock('../sync/DriveSync', () => ({ DriveSync: () => null }));
const M = 1_000_000;
const TODAY = '2027-01-05';
let data: AppData;
let send: ReturnType<typeof useStore>['dispatch'];
const Spy = () => {
  const s = useStore();
  data = s.data;
  send = s.dispatch;
  return null;
};
const open = (deposits: GoalDeposit[], el = <Goals />) => {
  const d = {
    ...starterData(),
    setupPending: undefined,
    updatedAt: 1,
    budgets: [],
    installments: [],
    recurring: [],
    accounts: [
      { id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: 10 * M },
      { id: 'momo', name: 'MoMo', kind: 'ewallet', balanceAdjust: 0 },
    ],
    transactions: [{ id: 't', date: '2026-12-20', merchant: 'Gửi quỹ', amount: 3 * M, myShare: 3 * M, categoryId: 'saving', accountId: 'bank', reimbursed: 0 }],
    goals: [{ id: 'g', name: 'Quỹ', target: 9 * M, deposits }],
  } as unknown as AppData;
  render(
    <StoreProvider>
      <Spy />
      {el}
    </StoreProvider>,
  );
  fireEvent.click(document.body);
  act(() => send({ type: 'replace', data: d }));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T09:00:00`));
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const pick = (label: string, value: string, i = 0) => fireEvent.change(screen.getAllByLabelText(label)[i], { target: { value } });
const typeMoney = (v: string) => fireEvent.change(document.querySelector('.sheet .money-input input, .sheet input[inputmode="numeric"]')!, { target: { value: v } });
const submit = () => fireEvent.submit(document.querySelector('.sheet form')!);
const deps = () => data.goals![0].deposits;

it('góp: chọn ví giữ tiền, không tạo giao dịch', () => {
  open([]);
  const before = data.transactions;
  fireEvent.click(screen.getByText('Bỏ thêm'));
  typeMoney('2000000');
  pick('Tiền đang ở đâu', 'momo');
  submit();
  expect(deps()).toEqual([{ date: TODAY, amount: 2 * M, at: 'momo' }]);
  expect(data.transactions).toEqual(before);
});

it('góp để Chưa rõ: không tự ghi nơi giữ, thẻ mục tiêu ghi Ước tính', () => {
  open([]);
  fireEvent.click(screen.getByText('Bỏ thêm'));
  typeMoney('2000000');
  submit();
  expect(deps()).toEqual([{ date: TODAY, amount: 2 * M }]);
  expect(document.querySelector('[data-goal-verify]')!.textContent).toContain('Ước tính');
});

it('xác nhận lại lần góp cũ: chuyển ra ngoài + nối giao dịch → hết nhãn; đổi lại Trong NH thì bỏ nối', () => {
  open([{ date: '2026-12-20', amount: 3 * M }]);
  fireEvent.click(document.querySelector('[data-goal-verify]')!);
  pick('Tiền đang ở đâu', 'out');
  pick('Giao dịch đã trừ ví', 't');
  submit();
  expect(deps()).toEqual([{ date: '2026-12-20', amount: 3 * M, at: 'out', txId: 't' }]);
  expect(document.querySelector('[data-goal-verify]')).toBeNull();
  expect(heldForGoals(data, TODAY).states.g).toEqual(['linked']);
  fireEvent.click(document.querySelector('.goal__head')!);
  pick('Tiền đang ở đâu', 'bank');
  submit();
  expect(deps()).toEqual([{ date: '2026-12-20', amount: 3 * M, at: 'bank' }]);
  expect(data.transactions).toHaveLength(1);
});

it('rút: chỉ tới số đang có ở nơi đó', () => {
  open([
    { date: '2026-12-20', amount: 3 * M, at: 'bank' },
    { date: '2026-12-20', amount: M, at: 'out' },
  ]);
  fireEvent.click(screen.getByText('Rút ra'));
  pick('Rút từ đâu', 'out');
  typeMoney('2000000');
  submit();
  expect(deps().at(-1)).toEqual({ date: TODAY, amount: -M, at: 'out' });
  expect(heldForGoals(data, TODAY).est).toBe(3 * M);
});

it('tiền mục tiêu nhiều hơn số dư ví: màn Mục tiêu báo lệch', () => {
  open([{ date: '2026-12-20', amount: 8 * M, at: 'bank' }]);
  expect(document.querySelector('[data-goal-over]')!.textContent).toMatch(/8\.000\.000.*NH.*7\.000\.000.*1\.000\.000/);
});

it('xoá mục tiêu: hộp hỏi ghi số tiền quay lại; không tạo giao dịch', () => {
  open([{ date: '2026-12-20', amount: 3 * M, at: 'bank' }]);
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(true);
  fireEvent.click(document.querySelector('.goal__head')!);
  fireEvent.click(screen.getByText('Xóa mục tiêu'));
  expect(ask.mock.calls[0][0]).toContain('3.000.000');
  expect(data.goals).toEqual([]);
  expect(data.transactions).toHaveLength(1);
});

it('gộp ví, xoá ví chỉ giữ tiền mục tiêu: nơi giữ chuyển sang ví mới', () => {
  open([{ date: '2026-12-20', amount: 3 * M, at: 'bank' }]);
  act(() => send({ type: 'mergeAccount', from: 'bank', to: 'momo' }));
  expect(deps()[0].at).toBe('momo');
  cleanup();
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(true);
  localStorage.clear();
  // Mở form sau khi dữ liệu đã nạp, như người dùng thật.
  const Host = () => (useStore().data.goals?.length ? <AccountForm account={{ id: 'momo', name: 'MoMo', kind: 'ewallet', balanceAdjust: 0 }} onClose={() => {}} /> : null);
  open([{ date: '2026-12-20', amount: 3 * M, at: 'momo' }], <Host />);
  fireEvent.click(document.querySelector('.btn--danger-ghost')!);
  expect(ask.mock.calls[0][0]).toContain('Tiền mục tiêu');
  expect(deps()[0].at).toBe('bank');
});

it('backup cũ và mới: khôi phục giữ nguyên các lần góp', () => {
  const list: GoalDeposit[] = [{ date: '2026-12-20', amount: M }, { date: '2026-12-20', amount: M, opening: true }, { date: '2026-12-20', amount: 3 * M, at: 'out', txId: 't' }];
  open(list);
  expect(migrate(JSON.parse(JSON.stringify(data))).goals![0].deposits).toEqual(list);
});
