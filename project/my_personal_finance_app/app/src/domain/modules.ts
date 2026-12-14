/**
 * Cá nhân hoá (TASK-0021 Đợt 3d): nhóm tính năng nào hiện trên giao diện.
 * - Có lựa chọn trong `settings.modules` thì theo lựa chọn; chưa chọn thì suy từ dữ liệu đang có
 *   (người dùng cũ không thấy mất gì, người mới không có thẻ thì không thấy thẻ).
 * - Tắt chỉ ẩn giao diện: dữ liệu giữ nguyên, tiền thẻ / trả góp / công nợ vẫn được tính vào dòng tiền và cảnh báo.
 */
import type { AppData, ModuleId } from './types';

export const MODULE_IDS: ModuleId[] = ['card', 'installment', 'split', 'goals', 'shared'];

/** Dữ liệu đang có cho từng nhóm (dùng để suy mặc định và để nhắc "đang có dữ liệu" khi tắt). */
export function moduleHasData(data: AppData): Record<ModuleId, boolean> {
  const card = data.accounts.some((a) => a.kind === 'credit');
  return {
    card,
    installment: data.installments.length > 0,
    split:
      (data.settings.people?.length ?? 0) > 0 ||
      data.transactions.some((t) => t.kind === 'lend' || t.kind === 'borrow' || (t.splits?.length ?? 0) > 0 || !!t.counterparty),
    goals: (data.goals?.length ?? 0) > 0,
    shared: false,
  };
}

/** Mặc định khi chưa chọn: thẻ / trả góp theo có thẻ; chia tiền, mục tiêu, sổ chung bật sẵn (không gây nhiễu). */
export function modulesOf(data: AppData): Record<ModuleId, boolean> {
  const has = moduleHasData(data);
  const card = data.accounts.some((a) => a.kind === 'credit');
  const auto: Record<ModuleId, boolean> = {
    card,
    installment: card || has.installment,
    split: true,
    goals: true,
    shared: true,
  };
  const set = data.settings.modules ?? {};
  return Object.fromEntries(MODULE_IDS.map((id) => [id, set[id] ?? auto[id]])) as Record<ModuleId, boolean>;
}

/** Thẻ hiện trên giao diện: nhóm Thẻ bật và có ít nhất một thẻ tín dụng. */
export const showCards = (data: AppData) => modulesOf(data).card && data.accounts.some((a) => a.kind === 'credit');
/** Trả góp hiện: nhóm Trả góp bật và có thẻ hiện (trả góp đi qua thẻ). */
export const showInstallments = (data: AppData) => modulesOf(data).installment && showCards(data);

/** Ô cuối thanh dưới: Thẻ (có thẻ, bật) → Chia tiền (bật) → Báo cáo. */
export function lastTab(data: AppData): 'card' | 'split' | 'report' {
  if (showCards(data)) return 'card';
  if (modulesOf(data).split) return 'split';
  return 'report';
}

/**
 * Người mới (chưa có dữ liệu): 2 bước thiết lập để "Có thể chi hôm nay" có nghĩa.
 * - balance: đã nhập số dư ít nhất một ví / tài khoản (hoặc tiền đang có ở màn chào).
 * - budget: đã đặt ngân sách (thu nhập hoặc ít nhất một mục).
 * Hiện khi còn ít giao dịch và chưa xong cả hai bước.
 */
export function setupSteps(data: AppData) {
  const balance = data.settings.cashOnHand > 0 || data.accounts.some((a) => a.balanceAdjust !== undefined || !!a.balanceAt);
  const budget = data.budgets.some((b) => b.income > 0 || b.lines.some((l) => l.limit > 0));
  return { balance, budget, show: data.transactions.length < 5 && !(balance && budget) };
}

/**
 * Nguồn tiền chọn được cho khoản mới. Tắt Thẻ → khoản chi / thu mới không chọn được thẻ tín dụng.
 * Hoàn tiền (tiền về thẻ) và chuyển tiền / trả thẻ vẫn chọn được thẻ; khoản cũ đang ở thẻ giữ nguyên.
 */
export function pickableAccounts(data: AppData, kind: 'expense' | 'income' | 'refund' | 'transfer', keepId?: string) {
  const cards = showCards(data);
  return data.accounts.filter((a) => cards || a.kind !== 'credit' || kind === 'refund' || kind === 'transfer' || a.id === keepId);
}

/** Màn Thẻ mở được khi còn thẻ (kể cả đã tắt Thẻ): để xử lý sao kê / quá hạn / dư nợ cũ, không bao giờ là màn trống. */
export const cardScreenReachable = (data: AppData) => data.accounts.some((a) => a.kind === 'credit');
