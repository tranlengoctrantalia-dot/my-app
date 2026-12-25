import { createContext, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from 'react';
import { starterCategories, starterData } from './data/starter';
import { mergeSamePeople, migratePeople, migratePresets } from './domain/split';
import { dropCardMatch } from './domain/reconcile';
import type { Account, AppData, BalanceMark, Budget, Category, Goal, Installment, Recurring, Settings, Transaction, SalaryPlan, PeriodKey } from './domain/types';
import { installmentParts, pinOnCutoff, recurringDue, todayISO } from './domain/calc';
import { dropSalaryPlan, saveSalaryPlan } from './domain/payday';
import { answerCardLeft, answerOutside, answerScope, confirmBalance, dropCardLeft, healLinks, setCardLeft, type OutsideGuess, linkReceipt, patchMark, quickUpdate, receiveInto, stopTracking, undoMark, undoReview, unlinkReceipt, type QuickUpdate } from './domain/marks';
import { withImport } from './domain/match';
import { findPreset, splitByRatio } from './domain/split';
import { uid } from './domain/format';

const KEY = 'vi-cua-nang/v1';

type Action =
  | { type: 'upsertTx'; tx: Transaction }
  | { type: 'deleteTx'; id: string }
  | { type: 'addTxs'; txs: Transaction[] }
  | { type: 'upsertAccount'; account: Account }
  | { type: 'deleteAccount'; id: string }
  /** Xoá nguồn tiền đang có giao dịch: chuyển hết giao dịch sang nguồn `to` rồi xoá. */
  | { type: 'mergeAccount'; from: string; to: string }
  | { type: 'upsertCategory'; category: Category }
  | { type: 'deleteCategory'; id: string }
  | { type: 'upsertInstallment'; item: Installment; category?: Category }
  | { type: 'deleteInstallment'; id: string }
  | { type: 'upsertBudget'; budget: Budget }
  | { type: 'settings'; patch: Partial<Settings> }
  | { type: 'finishSetup'; patch: Partial<Settings>; accounts: Account[] }
  | { type: 'upsertRecurring'; item: Recurring }
  | { type: 'deleteRecurring'; id: string }
  | { type: 'upsertGoal'; goal: Goal }
  | { type: 'orderGoals'; goals: Goal[] }
  /** Nhập lịch sử từ app khác: thêm danh mục, nguồn tiền mới và các khoản. */
  | { type: 'importPlan'; categories: Category[]; accounts: Account[]; txs: Transaction[] }
  | { type: 'deleteGoal'; id: string }
  /** Tự ghi các khoản định kỳ đã tới ngày (gọi khi mở app). */
  | { type: 'postRecurring'; today: string }
  /** Nhập số dư hiện tại của một nguồn (undefined = thôi theo dõi số dư). */
  /** `date`: số dư lấy từ sao kê, đúng vào cuối ngày đó (bỏ trống = hôm nay). */
  | { type: 'setBalance'; accountId: string; balance: number | undefined; date?: string }
  /** Đối soát số dư (TASK-0023, `domain/marks`). */
  | { type: 'undoMark'; accountId: string; id: string }
  | { type: 'patchMark'; accountId: string; id: string; patch: Partial<Pick<BalanceMark, 'later' | 'closed' | 'causes'>> }
  | { type: 'answerScope'; accountId: string; key: string; scope: 'in' | 'after' }
  | { type: 'linkReceipt'; person: string; ts: number; incomeId: string }
  | { type: 'unlinkReceipt'; incomeId: string }
  | { type: 'receiveInto'; person: string; ts: number; to: string }
  | ({ type: 'quickUpdate' } & QuickUpdate)
  | { type: 'undoReview'; id: string }
  | { type: 'cardLeft'; accountId: string; period: PeriodKey; left: number; date: string; ts: number }
  | { type: 'dropCardLeft'; accountId: string; period: PeriodKey; id: string }
  | { type: 'answerCardLeft'; accountId: string; period: PeriodKey; txId: string; scope: 'in' | 'after' }
  | { type: 'answerOutside'; guess: OutsideGuess; paid: boolean }
  /** Lưu / bỏ cách chia lương của một kỳ (TASK-0026). */
  | { type: 'salaryPlan'; plan: SalaryPlan }
  | { type: 'dropSalaryPlan'; period: string }
  /** Lưu kết quả nhập sao kê một lượt: ví mới, khoản mới, khoản sửa (ghi tiền trả lại). */
  | { type: 'applyImport'; accounts: Account[]; add: Transaction[]; update: Transaction[]; seen?: Record<string, string[]> }
  | { type: 'replace'; data: AppData };

function upsert<T extends { id: string }>(list: T[], item: T): T[] {
  return list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item];
}

function reducer(s: AppData, a: Action): AppData {
  // Khôi phục / đồng bộ bản sao lưu: nâng cấp dữ liệu cũ như lúc mở app.
  if (a.type === 'replace') return migrate(a.data);
  // Đổi ngày chốt: giữ giao dịch của kỳ đã xác nhận ở đúng kỳ cũ (Đợt 3d.3).
  const next = a.type === 'upsertAccount' || a.type === 'settings' ? pinOnCutoff(s, apply(s, a)) : apply(s, a);
  // Không có gì thay đổi (vd. chưa tới ngày ghi định kỳ) → giữ nguyên, khỏi sao lưu lại.
  if (next === s) return s;
  // Đóng dấu thời gian sửa để biết bản trên máy hay bản trên Drive mới hơn.
  return { ...next, updatedAt: Date.now() };
}

/** Ghi các khoản định kỳ đã tới ngày mà chưa ghi. Không có gì để ghi thì trả lại đúng state cũ. */
function postRecurring(s: AppData, today: string): AppData {
  const list = s.recurring ?? [];
  const sources = new Set(s.transactions.map((t) => t.source));
  const added: Transaction[] = [];
  let changed = false;
  const recurring = list.map((r) => {
    const due = recurringDue(r, today);
    if (!due.length) return r;
    changed = true;
    const preset = r.kind === 'income' ? undefined : findPreset(s.settings, r.splitId ?? 'me');
    for (const date of due) {
      const source = `recurring:${r.id}:${date}`;
      if (sources.has(source)) continue;
      const who = r.people ?? (r.counterparty ? [r.counterparty] : []);
      const share = preset && preset.other > 0 && who.length ? splitByRatio(r.amount, preset.mine, preset.other, who) : { myShare: r.amount, splits: [] };
      added.push({
        id: uid(),
        date,
        merchant: r.merchant,
        amount: r.amount,
        myShare: r.kind === 'income' ? r.amount : share.myShare,
        splits: share.splits.length ? share.splits : undefined,
        categoryId: r.categoryId,
        accountId: r.accountId,
        reimbursed: 0,
        kind: r.kind,
        source,
      });
    }
    return { ...r, lastDate: due[due.length - 1] };
  });
  return changed ? { ...s, recurring, transactions: [...s.transactions, ...added] } : s;
}

function apply(s: AppData, a: Exclude<Action, { type: 'replace' }>): AppData {
  switch (a.type) {
    case 'upsertTx': {
      // Mở lại khoản Thu đã nối với một lần trả lại = bỏ nối (TASK-0023).
      const base = s.transactions.some((t) => t.id === a.tx.id && t.linked) && !a.tx.linked ? unlinkReceipt(s, a.tx.id) : s;
      return healLinks({ ...base, transactions: upsert(base.transactions, a.tx) });
    }
    case 'deleteTx':
      return healLinks({ ...s, transactions: s.transactions.filter((t) => t.id !== a.id) });
    case 'addTxs':
      return { ...s, transactions: [...s.transactions, ...a.txs] };
    case 'applyImport':
      return withImport(s, { add: a.add, update: a.update, seen: a.seen }, a.accounts);
    case 'upsertAccount':
      return { ...s, accounts: upsert(s.accounts, a.account) };
    case 'deleteAccount':
      return { ...s, accounts: s.accounts.filter((x) => x.id !== a.id) };
    case 'mergeAccount': {
      const to = (id?: string) => (id === a.from ? a.to : id);
      // Gồm cả bản lưu để hoàn tác gộp trùng: hoàn tác sau này không đưa khoản về thẻ đã xoá (Đợt 3d.6.3).
      const move = (t: Transaction): Transaction => ({
        ...(t.accountId === a.from ? dropCardMatch(t) : t),
        accountId: to(t.accountId)!,
        ...(t.toAccountId ? { toAccountId: to(t.toAccountId) } : {}),
        // Ví nhận tiền trả lại (TASK-0023).
        ...(t.splits ? { splits: t.splits.map((x) => (x.log?.some((e) => e.to === a.from) ? { ...x, log: x.log.map((e) => (e.to === a.from ? { ...e, to: a.to } : e)) } : x)) } : {}),
        ...(t.linked ? { linked: { ...t.linked, was: t.linked.was.map((w) => (w.to === a.from ? { ...w, to: a.to } : w)) } } : {}),
        ...(t.mergeLog ? { mergeLog: t.mergeLog.map((m) => ({ ...m, dropped: move(m.dropped), prev: move(m.prev) })) } : {}),
      });
      return {
        ...s,
        accounts: s.accounts.filter((x) => x.id !== a.from),
        transactions: s.transactions
          .map((t) => (t.accountId === a.from || t.toAccountId === a.from || t.mergeLog || t.splits || t.linked ? move(t) : t))
          // Chuyển giữa 2 nguồn giờ thành cùng 1 nguồn → bỏ.
          .filter((t) => !(t.kind === 'transfer' && t.accountId === t.toAccountId)),
        recurring: s.recurring?.map((r) => (r.accountId === a.from ? { ...r, accountId: a.to } : r)),
        installments: s.installments.map((i) => (i.accountId === a.from ? { ...i, accountId: a.to } : i)),
        // Tiền mục tiêu giữ ở ví bị gộp đi theo ví mới (P0-09).
        ...(s.goals ? { goals: s.goals.map((g) => ({ ...g, deposits: g.deposits.map((d) => (d.at === a.from ? { ...d, at: a.to } : d)) })) } : {}),
      };
    }
    case 'upsertCategory':
      return { ...s, categories: upsert(s.categories, a.category) };
    case 'deleteCategory':
      return {
        ...s,
        categories: s.categories.filter((c) => c.id !== a.id),
        budgets: s.budgets.map((b) => ({ ...b, lines: b.lines.filter((l) => l.categoryId !== a.id) })),
      };
    case 'upsertInstallment':
      return {
        ...s,
        installments: upsert(s.installments, a.item),
        categories: a.category ? upsert(s.categories, a.category) : s.categories,
      };
    case 'deleteInstallment':
      // Khoản mua gốc (giữ lại vì có chia tiền) trở về thành khoản chi thường.
      return {
        ...s,
        installments: s.installments.filter((i) => i.id !== a.id),
        transactions: s.transactions.map((t) => (t.installmentId === a.id ? { ...t, installmentId: undefined } : t)),
      };
    case 'upsertBudget':
      return {
        ...s,
        budgets: [...s.budgets.filter((b) => b.period !== a.budget.period), a.budget].sort((x, y) =>
          x.period.localeCompare(y.period),
        ),
      };
    case 'upsertRecurring':
      return { ...s, recurring: upsert(s.recurring ?? [], a.item) };
    case 'deleteRecurring':
      return { ...s, recurring: (s.recurring ?? []).filter((r) => r.id !== a.id) };
    case 'importPlan':
      return {
        ...s,
        categories: [...s.categories, ...a.categories],
        accounts: [...s.accounts, ...a.accounts],
        transactions: [...s.transactions, ...a.txs],
      };
    case 'upsertGoal':
      return { ...s, goals: upsert(s.goals ?? [], a.goal) };
    case 'orderGoals':
      return a.goals === s.goals ? s : { ...s, goals: a.goals };
    case 'deleteGoal':
      return { ...s, goals: (s.goals ?? []).filter((g) => g.id !== a.id) };
    case 'postRecurring':
      return postRecurring(s, a.today);
    case 'setBalance':
      return a.balance === undefined
        ? stopTracking(s, a.accountId)
        : confirmBalance(s, { accountId: a.accountId, balance: a.balance, date: a.date ?? todayISO(), ts: Date.now(), endOfDay: !!a.date });
    case 'undoMark':
      return undoMark(s, a.accountId, a.id);
    case 'patchMark':
      return patchMark(s, a.accountId, a.id, a.patch);
    case 'answerScope':
      return answerScope(s, a.accountId, a.key, a.scope);
    case 'linkReceipt':
      return linkReceipt(s, a);
    case 'unlinkReceipt':
      return unlinkReceipt(s, a.incomeId);
    case 'receiveInto':
      return receiveInto(s, a, a.to);
    case 'quickUpdate':
      return quickUpdate(s, a);
    case 'salaryPlan':
      return saveSalaryPlan(s, a.plan);
    case 'dropSalaryPlan':
      return dropSalaryPlan(s, a.period);
    case 'cardLeft':
      return setCardLeft(s, a.accountId, a.period, a.left, a.date, a.ts);
    case 'dropCardLeft':
      return dropCardLeft(s, a.accountId, a.period, a.id);
    case 'answerCardLeft':
      return answerCardLeft(s, a.accountId, a.period, a.txId, a.scope);
    case 'answerOutside':
      return answerOutside(s, a.guess, a.paid, Date.now());
    case 'undoReview':
      return undoReview(s, a.id);
    case 'settings':
      // Thêm / đổi tên người trùng tên người đã có → gộp luôn.
      return mergeSamePeople({ ...s, settings: { ...s.settings, ...a.patch } });
    case 'finishSetup':
      return { ...s, setupPending: undefined, accounts: a.accounts, settings: { ...s.settings, ...a.patch } };
  }
}

// Tên danh mục cũ (dài) → tên ngắn; chỉ đổi khi người dùng chưa tự đặt tên khác.
const renamed: Record<string, [string, string]> = {
  food: ['Ăn vặt / cà phê', 'Ăn uống'],
  gift: ['Quà & sự kiện', 'Quà tặng'],
  'inst-new': ['Trả góp điện thoại mới', 'Góp ĐT mới'],
  'inst-old': ['Trả góp Cellphones cũ', 'Góp ĐT cũ'],
};

export function migrate(d: AppData): AppData {
  const categories = d.categories.map((c) => (renamed[c.id]?.[0] === c.name ? { ...c, name: renamed[c.id][1] } : c));
  // Thêm các danh mục mặc định mới (khoản thu, hóa đơn…) nếu bản cũ chưa có.
  for (const c of starterCategories) if (!categories.some((x) => x.id === c.id)) categories.push(c);
  // Đợt 3d.3: trả góp gộp nhiều khoản → lưu gốc từng hợp đồng (ngân hàng làm tròn từng hợp đồng).
  const installments = (d.installments ?? []).map((i) => {
    const parts = i.parts ?? installmentParts(d, i);
    return parts && !i.parts ? { ...i, parts } : i;
  });
  return mergeSamePeople({ ...d, categories, installments, settings: {
      ...d.settings,
      splitPresets: migratePresets(d.settings, d.transactions),
      splitV2: true,
      people: migratePeople(d.settings, d.transactions),
    },
  });
}

function load(): AppData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppData;
      // Bản cũ nạp sẵn dữ liệu Excel của chủ app cho mọi người. Máy nào chưa từng sửa gì
      // (không có updatedAt, chỉ toàn giao dịch mẫu) là máy người khác → xoá, bắt đầu mới.
      const untouchedSeed = !parsed.updatedAt && parsed.transactions?.length > 0 && parsed.transactions.every((t) => t.id.startsWith('seed-'));
      if (parsed?.version === 1 && !untouchedSeed) return migrate(parsed);
    }
  } catch {
    /* dữ liệu hỏng hoặc bị chặn storage → bắt đầu mới */
  }
  return starterData();
}

export function isAppData(x: unknown): x is AppData {
  const d = x as AppData;
  return !!d && d.version === 1 && Array.isArray(d.transactions) && Array.isArray(d.accounts) && !!d.settings;
}

const Ctx = createContext<{ data: AppData; dispatch: (a: Action) => void; saveError: boolean; savedAt?: number } | null>(null);

const SAVED_AT = 'vi-cua-nang/saved-at';

/** Tải bản sao lưu (file .json) về máy. */
export function downloadBackup(data: AppData, today: string) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `vi-gon-${today}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, dispatch] = useReducer(reducer, undefined, load);
  // Lưu thất bại (máy hết chỗ, chế độ riêng tư…): KHÔNG im lặng — hiện thanh đỏ để người dùng tải bản sao lưu (TASK-0021).
  const [saveError, setSaveError] = useState(false);
  const [savedAt, setSavedAt] = useState<number | undefined>(() => {
    try {
      return Number(localStorage.getItem(SAVED_AT)) || undefined;
    } catch {
      return undefined;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
      const now = Date.now();
      localStorage.setItem(SAVED_AT, String(now));
      setSavedAt(now);
      setSaveError(false);
    } catch {
      setSaveError(true);
    }
  }, [data]);
  const value = useMemo(() => ({ data, dispatch, saveError, savedAt }), [data, saveError, savedAt]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore phải nằm trong StoreProvider');
  return v;
}

export function useLookups() {
  const { data } = useStore();
  return useMemo(
    () => ({
      category: (id: string) => data.categories.find((c) => c.id === id),
      account: (id: string) => data.accounts.find((a) => a.id === id),
    }),
    [data.categories, data.accounts],
  );
}
