/** TASK-0021 Đợt 3d — bật / tắt nhóm tính năng: có thẻ / không thẻ, tắt không đổi dữ liệu và cách tính tiền. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { cardScreenReachable, lastTab, MODULE_IDS, modulesOf, pickableAccounts, setupSteps, showCards, showInstallments } from './modules';
import { buyAccounts } from './canbuy';
import { cashflow } from './cashflow';
import { forecast } from './forecast';
import type { AppData } from './types';

const TODAY = '2026-12-14';
function base(card: boolean): AppData {
  const d = { ...starterData(), setupPending: undefined } as AppData;
  d.accounts = [{ id: 'bank', name: 'NH', kind: 'bank', balanceAdjust: 5_000_000 }, ...(card ? [{ id: 'cc', name: 'Thẻ A', kind: 'credit' as const, cutoffDay: 1, dueDay: 16 }] : [])];
  d.transactions = card ? [{ id: 'q', date: '2026-12-05', merchant: 'q', amount: 700_000, myShare: 700_000, categoryId: 'shopping', accountId: 'cc', reimbursed: 0 }] : [];
  d.installments = [];
  return d;
}

describe('3d — Cá nhân hoá', () => {
  it('người có thẻ, chưa chọn gì → thẻ + trả góp bật, tab cuối là Thẻ', () => {
    const d = base(true);
    expect(modulesOf(d)).toMatchObject({ card: true, installment: true, split: true, goals: true });
    expect(lastTab(d)).toBe('card');
    expect(showInstallments(d)).toBe(true);
  });

  it('người không có thẻ → không thẻ, không trả góp, tab cuối là Chia tiền; bật Thẻ khi chưa có thẻ vẫn không hiện thẻ', () => {
    const d = base(false);
    expect(modulesOf(d)).toMatchObject({ card: false, installment: false });
    expect(lastTab(d)).toBe('split');
    d.settings = { ...d.settings, modules: { card: true } };
    expect(showCards(d)).toBe(false);
  });

  it('tắt Thẻ và Chia tiền → tab cuối là Báo cáo; tắt Trả góp riêng → vẫn còn thẻ', () => {
    const d = base(true);
    d.settings = { ...d.settings, modules: { installment: false } };
    expect(showCards(d)).toBe(true);
    expect(showInstallments(d)).toBe(false);
    d.settings = { ...d.settings, modules: { card: false, split: false } };
    expect(lastTab(d)).toBe('report');
    expect(showInstallments(d)).toBe(false);
  });

  it('tắt nhóm không đổi dữ liệu và không đổi số tiền (dư nợ thẻ vẫn tính)', () => {
    const on = base(true);
    const off = { ...on, settings: { ...on.settings, modules: { card: false, installment: false, split: false, goals: false, shared: false } } };
    expect(off.accounts).toBe(on.accounts);
    expect(off.transactions).toBe(on.transactions);
    expect(cashflow(off, TODAY).amount).toBe(cashflow(on, TODAY).amount);
    expect(forecast(off, TODAY, '2027-02').worstShort).toEqual(forecast(on, TODAY, '2027-02').worstShort);
    expect(forecast(off, TODAY, '2027-02').months).toEqual(forecast(on, TODAY, '2027-02').months);
  });
});

describe('3d.1 — người mới: thiết lập số dư và ngân sách', () => {
  it('chưa nhập gì → hiện 2 bước; nhập số dư + ngân sách → ẩn', () => {
    const d = { ...starterData(), setupPending: undefined } as AppData;
    d.accounts = d.accounts.map((a) => ({ ...a, balanceAdjust: undefined, balanceAt: undefined }));
    d.settings = { ...d.settings, cashOnHand: 0 };
    d.budgets = [];
    d.transactions = [];
    expect(setupSteps(d)).toEqual({ balance: false, budget: false, show: true });
    d.accounts[0] = { ...d.accounts[0], balanceAdjust: 1_000_000 };
    expect(setupSteps(d)).toMatchObject({ balance: true, show: true });
    d.budgets = [{ period: '2026-12', income: 10_000_000, lines: [] }];
    expect(setupSteps(d).show).toBe(false);
  });
});

describe('3d.1 — sửa trước release (P0) và mọi tổ hợp bật / tắt', () => {
  it('P0-1: tắt Thẻ nhưng còn thẻ → màn Thẻ vẫn mở được để xử lý nghĩa vụ cũ (không màn trống)', () => {
    const d = base(true);
    d.settings = { ...d.settings, modules: { card: false } };
    expect(lastTab(d)).not.toBe('card');
    expect(cardScreenReachable(d)).toBe(true);
    expect(cardScreenReachable(base(false))).toBe(false);
  });

  it('P0-2: tắt Thẻ → khoản chi / thu mới không có thẻ; hoàn tiền, trả thẻ, khoản cũ ở thẻ vẫn giữ', () => {
    const d = base(true);
    d.settings = { ...d.settings, modules: { card: false } };
    const ids = (k: Parameters<typeof pickableAccounts>[1], keep?: string) => pickableAccounts(d, k, keep).map((a) => a.id);
    expect(ids('expense')).toEqual(['bank']);
    expect(ids('income')).toEqual(['bank']);
    expect(ids('refund')).toContain('cc');
    expect(ids('transfer')).toContain('cc');
    expect(ids('expense', 'cc')).toContain('cc');
    expect(buyAccounts(d).map((a) => a.id)).toEqual(['bank']);
    expect(pickableAccounts(base(true), 'expense').map((a) => a.id)).toContain('cc');
  });

  it('đủ 32 tổ hợp bật / tắt: tab cuối hợp lệ, thẻ / trả góp chỉ hiện khi bật, số tiền không đổi', () => {
    for (const card of [true, false]) {
      const on = base(card);
      const money = cashflow(on, TODAY).amount;
      const months = forecast(on, TODAY, '2027-02').months;
      for (let m = 0; m < 32; m++) {
        const mods = Object.fromEntries(MODULE_IDS.map((id, i) => [id, !!(m & (1 << i))]));
        const d = { ...on, settings: { ...on.settings, modules: mods } };
        const last = lastTab(d);
        expect(['card', 'split', 'report']).toContain(last);
        if (last === 'card') expect(card && mods.card).toBe(true);
        if (last === 'split') expect(mods.split).toBe(true);
        expect(showCards(d)).toBe(card && mods.card);
        expect(showInstallments(d)).toBe(card && mods.card && mods.installment);
        if (!showCards(d)) expect(pickableAccounts(d, 'expense').some((a) => a.kind === 'credit')).toBe(false);
        expect(cashflow(d, TODAY).amount).toBe(money);
        expect(forecast(d, TODAY, '2027-02').months).toEqual(months);
      }
    }
  });
});
