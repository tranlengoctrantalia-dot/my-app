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
