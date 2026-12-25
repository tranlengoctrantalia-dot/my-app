// @vitest-environment jsdom
/** Đồng bộ Drive và khôi phục backup không được nhân đôi mốc (số dư, còn phải trả, lượt cập nhật, kế hoạch lương). Google giả lập, số giả. */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { starterData } from '../data/starter';
import type { AppData } from '../domain/types';
import { StoreProvider, useStore } from '../store';
import { DriveSyncProvider, useDriveSync } from './DriveSync';

const drive = vi.hoisted(() => ({ file: undefined as string | undefined, uploads: 0 }));
vi.mock('./googleDrive', () => ({
  CLIENT_ID: 'test',
  AuthExpired: class extends Error {},
  signIn: async () => ({ value: 't', expiresAt: Date.now() + 3_600_000 }),
  signOut: () => {},
  getEmail: async () => 'a@example.com',
  findBackup: async () => (drive.file ? { id: 'f' } : null),
  download: async () => JSON.parse(drive.file!),
  upload: async (_: unknown, data: AppData) => {
    drive.file = JSON.stringify(data);
    drive.uploads++;
    return 'f';
  },
}));

const M = 1_000_000;
let data: AppData;
let send: ReturnType<typeof useStore>['dispatch'];
let sync: ReturnType<typeof useDriveSync>;
const Spy = () => {
  const s = useStore();
  data = s.data;
  send = s.dispatch;
  sync = useDriveSync();
  return null;
};
/** Mở app trên một máy trống. */
const device = () => {
  cleanup();
  localStorage.clear();
  render(<StoreProvider><DriveSyncProvider><Spy /></DriveSyncProvider></StoreProvider>);
};
const seed = (): AppData =>
  ({
    ...starterData(),
    setupPending: undefined,
    updatedAt: 1,
    accounts: [{ id: 'A', name: 'Ví A', kind: 'ewallet', balanceAdjust: 9 * M }, { id: 'T', name: 'Thẻ T', kind: 'credit', cutoffDay: 6, dueDay: 25 }],
    transactions: [{ id: 'mua', date: '2026-11-20', merchant: 'Mua', amount: 3 * M, myShare: 3 * M, categoryId: 'shopping', accountId: 'T', reimbursed: 0 }],
  }) as unknown as AppData;
const update = (left: number, ts: number) => act(() => send({ type: 'quickUpdate', date: '2026-12-10', ts, checks: [], balances: [{ accountId: 'A', balance: 8 * M }], cards: [{ accountId: 'T', period: '2026-12', left }] }));
const marks = () => ({
  balance: data.accounts.map((a) => (a.marks?.length ?? 0) + (a.balanceAt ? 1 : 0)),
  left: data.accounts[1].leftAt?.['2026-12']?.length ?? 0,
  reviews: data.reviews?.length ?? 0,
  plans: data.salaryPlans?.length ?? 0,
  tx: data.transactions.length,
});
const ONE = { balance: [1, 0], left: 1, reviews: 1, plans: 1, tx: 1 };
const setup = () => {
  device();
  act(() => send({ type: 'replace', data: seed() }));
  update(2 * M, 1_000);
  act(() => send({ type: 'salaryPlan', plan: { period: '2026-12', date: '2026-12-05', to: '2027-01-05', pay: 20 * M, must: M, want: M, ts: 1 } }));
};

const body = (d: AppData) => ({ ...d, updatedAt: 0 });

beforeEach(() => {
  drive.file = undefined;
  drive.uploads = 0;
  vi.stubGlobal('confirm', () => true);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('khôi phục cùng một file nhiều lần, mở lại app: vẫn đúng một mốc mỗi loại, dữ liệu y nguyên', () => {
  setup();
  expect(marks()).toEqual(ONE);
  const file = JSON.stringify(data);
  for (let i = 0; i < 3; i++) act(() => send({ type: 'replace', data: JSON.parse(file) }));
  expect(marks()).toEqual(ONE);
  expect(body(data)).toEqual(body(JSON.parse(file)));
});

it('máy 1 tải lên, máy 2 lấy về, nối lại nhiều lần: không thêm mốc; máy 2 cập nhật thì máy 1 nhận đúng một mốc mới', async () => {
  setup();
  await act(() => sync.connect());
  expect(drive.uploads).toBe(1);
  await act(() => sync.reconnect());
  await act(() => sync.syncNow());
  expect(marks()).toEqual(ONE);
  const first = drive.file!;

  device();
  await act(() => sync.connect());
  expect(marks()).toEqual(ONE);
  await act(() => sync.reconnect());
  expect(marks()).toEqual(ONE);
  update(M, 2_000);
  await act(() => sync.syncNow());
  const TWO = { ...ONE, balance: [2, 0], left: 2, reviews: 2 };
  expect(marks()).toEqual(TWO);

  // Máy 1 vẫn giữ bản cũ, mở lại và nối Drive.
  device();
  act(() => send({ type: 'replace', data: JSON.parse(first) }));
  await act(() => sync.connect());
  expect(marks()).toEqual(TWO);
  const ids = [...data.accounts[0].marks!.map((m) => m.id), data.accounts[0].balanceAt!.id, ...data.accounts[1].leftAt!['2026-12'].map((m) => m.id)];
  expect(new Set(ids).size).toBe(ids.length);
});
