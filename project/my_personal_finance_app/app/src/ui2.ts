/** Cờ "Giao diện 2.0" (TASK-0025): chỉ đổi cách hiển thị, lưu trên máy này. Tắt là quay về màn cũ, dữ liệu không đổi. */
import { useSyncExternalStore } from 'react';

const KEY = 'vi-cua-nang/ui2';
const listeners = new Set<() => void>();
const read = () => {
  try {
    return localStorage.getItem(KEY) !== '0';
  } catch {
    return true;
  }
};
let on = read();

function paint() {
  if (typeof document === 'undefined') return;
  if (on) document.documentElement.dataset.ui = '2';
  else delete document.documentElement.dataset.ui;
}

export function applyUi2() {
  on = read();
  paint();
}

export function setUi2(next: boolean) {
  on = next;
  try {
    localStorage.setItem(KEY, next ? '1' : '0');
  } catch {
    /* bỏ qua */
  }
  paint();
  listeners.forEach((f) => f());
}

export const useUi2 = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => on,
  );
