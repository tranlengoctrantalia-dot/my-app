/**
 * Tiền người khác trả lại (chia tiền, trả hộ, cho vay), gom theo từng lần nhận để hiện trong Sổ chi.
 * Chỉ để xem: không phải giao dịch, không tính vào thu / chi / ngân sách; ví đã cộng qua lần trả lại.
 */
import { isIncome, isTransfer, live, monthOf, receiptKey, repayAccount } from './calc';
import { splitsOf } from './split';
import type { AppData, ISODate, PeriodKey, Transaction } from './types';

export interface PaidBack {
  key: string;
  person: string;
  date: ISODate;
  amount: number;
  accountId: string;
  /** Các khoản được trả trong lần này. */
  txs: Transaction[];
}

export function paidBackIn(data: AppData, period: PeriodKey): PaidBack[] {
  const out = new Map<string, PaidBack>();
  for (const t of live(data)) {
    if (isIncome(t) || isTransfer(t) || t.kind === 'borrow') continue;
    for (const x of splitsOf(t))
      for (const e of x.log ?? []) {
        if (monthOf(e.date) !== period) continue;
        const accountId = e.to && data.accounts.some((a) => a.id === e.to) ? e.to : repayAccount(data, t);
        const key = `${receiptKey(x.person, e.ts)}:${e.date}:${accountId}`;
        const r = out.get(key) ?? { key, person: x.person, date: e.date, amount: 0, accountId, txs: [] };
        r.amount += e.amount + (e.extra ?? 0);
        if (!r.txs.includes(t)) r.txs.push(t);
        out.set(key, r);
      }
  }
  return [...out.values()].filter((r) => r.amount !== 0);
}
