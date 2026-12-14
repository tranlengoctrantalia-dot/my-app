/** TASK-0021 Đợt 3d — bật / tắt nhóm tính năng: có thẻ / không thẻ, tắt không đổi dữ liệu và cách tính tiền. */
import { describe, expect, it } from 'vitest';
import { starterData } from '../data/starter';
import { lastTab, modulesOf, showCards, showInstallments } from './modules';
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
