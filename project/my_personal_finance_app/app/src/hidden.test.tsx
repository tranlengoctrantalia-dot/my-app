// @vitest-environment jsdom
/** Ẩn số tiền: bấm qua mọi màn, mọi bảng; không chỗ nào (chữ, ô nhập, chữ mờ, aria-label, title, hộp hỏi lại) được lộ số. Số giả. */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { MoneyInput } from './components/ui';
import { maskText } from './domain/format';
import { starterData } from './data/starter';
import type { AppData } from './domain/types';
import { isHidden, toggleHidden } from './privacy';
import { StoreProvider, useStore } from './store';
import { setUi2 } from './ui2';

vi.mock('./sync/DriveSync', () => ({ DriveSync: () => null, useDriveSync: () => ({}), DriveSyncProvider: ({ children }: { children: unknown }) => children }));

let send: ReturnType<typeof useStore>['dispatch'];
const Spy = () => {
  send = useStore().dispatch;
  return null;
};
/** Mọi số tiền đều có đuôi lẻ để không lẫn với số khác trên màn hình. */
const tx = (id: string, date: string, amount: number, accountId: string, x = {}) => ({ id, date, merchant: `Khoản ${id}`, amount, myShare: amount, categoryId: 'food', accountId, reimbursed: 0, ...x });
const seed = (): AppData =>
  ({
    ...starterData(),
    setupPending: undefined,
    updatedAt: 1,
    settings: { ...starterData().settings, people: [{ id: 'p', name: 'Bạn An' }], cashOnHand: 1_234_567 },
    accounts: [
      { id: 'A', name: 'Ví A', kind: 'ewallet', balanceAdjust: 0, balanceAt: { id: 'm', date: '2027-01-02', amount: 21_345_678, seen: [], paid: {}, v: 4, ts: Date.parse('2027-01-02T08:00:00'), source: 'user' } },
      { id: 'B', name: 'Ví B', kind: 'bank', balanceAdjust: 9_876_543 },
      { id: 'T', name: 'Thẻ T', kind: 'credit', cutoffDay: 1, dueDay: 25, creditLimit: 31_234_567, spendCap: 8_765_432, confirmed: { '2027-01': 6_123_456 } },
    ],
    transactions: [
      tx('c1', '2026-12-10', 6_543_211, 'T'),
      tx('c2', '2027-01-03', 2_345_671, 'T', { refund: { amount: 1_111_111, date: '2027-01-04', status: 'pending' } }),
      tx('a1', '2027-01-04', 543_219, 'A'),
      tx('a2', '2027-01-04', 765_431, 'A', { myShare: 382_716, splits: [{ person: 'p', amount: 382_715, paid: 0 }] }),
      tx('in', '2027-01-04', 19_191_919, 'A', { kind: 'income', categoryId: 'salary' }),
      tx('ln', '2027-01-04', 717_171, 'A', { kind: 'lend', counterparty: 'p' }),
      tx('mv', '2027-01-04', 818_181, 'A', { kind: 'transfer', toAccountId: 'B' }),
      tx('py', '2027-01-04', 919_191, 'A', { kind: 'transfer', toAccountId: 'T', source: 'cardpay:2027-01' }),
    ],
    installments: [{ id: 'i', name: 'Góp máy', accountId: 'T', categoryId: 'shopping', monthly: 654_321, firstPeriod: '2026-12', months: 6, principal: 3_925_926 }],
    recurring: [{ id: 'r', merchant: 'Tiền nhà', amount: 3_456_789, categoryId: 'food', accountId: 'A', day: 20, startDate: '2027-01-20' }],
    budgets: [{ period: '2027-01', income: 20_202_021, lines: [{ categoryId: 'food', limit: 3_131_313 }, { categoryId: 'saving', limit: 2_121_212 }, { categoryId: 'shopping', limit: 1_515_151 }] }],
    goals: [{ id: 'g', name: 'Quỹ', target: 50_505_051, flexible: true, pinned: true, link: 'separate', plan: { amount: 1_717_171, day: 7, from: '2027-01-01' }, deposits: [{ date: '2026-12-20', amount: 4_141_414, at: 'B' }] }],
  }) as unknown as AppData;

/** Số tiền viết đủ ("1.234.567") hoặc gọn ("1,2tr", "543k"). Bỏ giá đang thử và nút giá nhanh ở Mua được không: số vừa gõ, không phải dữ liệu của người dùng. */
const MONEY = /\d{1,3}(\.\d{3})+|\d+(,\d+)?\s?(tr|k)(?!\p{L})/u;
const leaks = () => {
  const out = new Set<string>();
  const see = (s: string | null | undefined, at: Element) => {
    if (s && MONEY.test(s) && !at.closest('.mb__amount') && !/^\d+(k| triệu)$/.test(s)) out.add(`${at.tagName}.${at.getAttribute('class') ?? ''}: ${s.trim().slice(0, 90)}`);
  };
  for (const el of Array.from(document.querySelectorAll('body *'))) {
    for (const n of Array.from(el.childNodes)) if (n.nodeType === 3) see(n.textContent, el);
    for (const a of ['aria-label', 'title', 'placeholder', 'alt']) see(el.getAttribute(a), el);
    if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) see(el.value, el);
  }
  return [...out];
};
const said: string[] = [];
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-01-05T09:00:00'));
  localStorage.clear();
  said.length = 0;
  vi.stubGlobal('confirm', (s: string) => (said.push(s), false));
  vi.stubGlobal('alert', (s: string) => void said.push(s));
  if (!isHidden()) toggleHidden();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  if (isHidden()) toggleHidden();
});

const reset = () => {
  cleanup();
  render(<StoreProvider><Spy /><App /></StoreProvider>);
  act(() => send({ type: 'replace', data: seed() }));
};
const SKIP = /Hiện số|Sao lưu|Tải|Xuất|Excel|Đăng nhập|Quét|Trợ lý/;
const buttons = () => [...document.querySelectorAll<HTMLElement>('button, summary')].filter((b) => !(b as HTMLButtonElement).disabled && !b.closest('.nav') && !SKIP.test(`${b.textContent} ${b.getAttribute('aria-label')}`));
const goTab = (i: number) => act(() => void fireEvent.click(document.querySelectorAll('.nav__item')[i]));

it.each([[true, 0], [true, 1], [true, 2], [true, 3], [false, 0], [false, 1], [false, 2], [false, 3]])('không lộ số: Giao diện 2.0 %s, thẻ số %i', (ui2, tab) => {
  setUi2(ui2);
  const found = new Map<string, string>();
  const look = (at: string) => leaks().forEach((x) => found.has(x) || found.set(x, at));
  reset();
  goTab(tab);
  look('màn chính');
  const n = Math.min(buttons().length, 60);
  for (let i = 0; i < n; i++) {
    reset();
    goTab(tab);
    const b = buttons()[i];
    if (!b) continue;
    const name = `${b.getAttribute('aria-label') ?? b.textContent}`.slice(0, 40);
    act(() => void fireEvent.click(b));
    look(name);
    // Một lớp nữa: nút nằm trong bảng vừa mở.
    for (const c of [...document.querySelectorAll<HTMLElement>('.sheet button, .mb button')].slice(0, 25)) {
      if (!c.isConnected || SKIP.test(c.textContent ?? '') || c.closest('.keypad') || /Đóng|Lưu|Ghi/.test(`${c.textContent}${c.getAttribute('aria-label')}`)) continue;
      act(() => void fireEvent.click(c));
      look(`${name} > ${c.textContent?.slice(0, 40)}`);
    }
  }
  expect([...found].map(([x, at]) => `${at} | ${x}`)).toEqual([]);
  expect(said.filter((s) => MONEY.test(s))).toEqual([]);
}, 60_000);

it('ô nhập điền sẵn: che tới khi chạm; số đang gõ thì thấy; giá trị lưu không đổi', () => {
  setUi2(true);
  let v = 654_321;
  const View = () => <MoneyInput value={v} onChange={(n) => (v = n)} aria-label="Số tiền" />;
  const { rerender } = render(<View />);
  const box = () => document.querySelector('input')!;
  expect(box().value).not.toMatch(MONEY);
  expect(v).toBe(654_321);
  fireEvent.pointerDown(box());
  expect(box().value).toBe('654.321');
  fireEvent.change(box(), { target: { value: '7000' } });
  rerender(<View />);
  expect([box().value, v]).toEqual(['7.000', 7_000]);
});

it('câu nhắc soạn sẵn cho lúc app đóng: bật ẩn số thì ghi lại không còn số tiền', async () => {
  toggleHidden();
  const put: string[] = [];
  vi.stubGlobal('caches', { open: async () => ({ put: async (_: string, r: { text: () => Promise<string> }) => void put.push(await r.text()) }) });
  const d = seed();
  d.settings = { ...d.settings, reminders: { cardDays: 30 } };
  render(<StoreProvider><Spy /><App /></StoreProvider>);
  await act(async () => send({ type: 'replace', data: d }));
  await vi.waitFor(() => expect(put.at(-1)).toMatch(MONEY));
  const before = put.length;
  await act(async () => toggleHidden());
  await vi.waitFor(() => expect(put.length).toBeGreaterThan(before));
  expect(put.at(-1)).not.toMatch(MONEY);
});

it('câu trả lời của trợ lý: che số tiền, giữ ngày và phần trăm', () => {
  expect(maskText('Ngày 25/01 trả **5.204.265đ**, còn 1,2 triệu (35%) trong 3 kỳ')).toBe('Ngày 25/01 trả **•••••đ**, còn •••••đ (35%) trong 3 kỳ');
});
