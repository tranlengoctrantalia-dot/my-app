import { useEffect, useState } from 'react';
import { L } from './labels';

const KEY = 'vi-cua-nang/theme';
const ACCENT_KEY = 'vi-cua-nang/accent';
const AVATAR_KEY = 'vi-cua-nang/avatar';
/** Tên gọi cho avatar chữ cái đầu: chỉ lưu trên máy, không vào dữ liệu / sao lưu. */
const NAME_KEY = 'vi-cua-nang/nickname';
export type Theme = 'dark' | 'light';

/** Màu chủ đạo — mỗi người tự chọn, lưu trên máy. Giá trị màu nằm trong styles.css. */
export const accents = [
  { id: 'rose', name: L.look.accents.rose, color: '#be3a5a' },
  { id: 'ocean', name: L.look.accents.ocean, color: '#1f6fd1' },
  { id: 'forest', name: L.look.accents.forest, color: '#2e8b57' },
  { id: 'violet', name: L.look.accents.violet, color: '#7b4fd6' },
  { id: 'amber', name: L.look.accents.amber, color: '#d0711f' },
  { id: 'slate', name: L.look.accents.slate, color: '#55707f' },
] as const;
export type Accent = (typeof accents)[number]['id'];

export const avatars = [
  { id: 'girl', name: L.look.avatars.girl },
  { id: 'boy', name: L.look.avatars.boy },
  { id: 'person', name: L.look.avatars.person },
  { id: 'initial', name: L.look.avatars.initial },
] as const;
export type AvatarKind = (typeof avatars)[number]['id'];

function read(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* bỏ qua */
  }
}

const themeColor = () => (document.documentElement.dataset.theme === 'light' ? '#fafafa' : '#212121');

/** Sáng · Tối · Theo hệ thống (mặc định: tối như trước, để người dùng cũ không bị đổi nền). */
export type ThemeMode = Theme | 'system';
export const themeModes: ThemeMode[] = ['light', 'dark', 'system'];

const systemLight = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches;

export const getThemeMode = (): ThemeMode => {
  const v = read(KEY);
  return v === 'light' || v === 'system' ? v : 'dark';
};

/** Nền thực tế đang dùng ('system' → theo máy). */
export const resolveTheme = (mode: ThemeMode, light = systemLight()): Theme => (mode === 'system' ? (light ? 'light' : 'dark') : mode);

function paint(mode: ThemeMode) {
  if (resolveTheme(mode) === 'light') document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', themeColor());
}

let watching = false;
/** Theo hệ thống: máy đổi sáng / tối thì app đổi theo ngay. */
function watchSystem() {
  if (watching || typeof matchMedia !== 'function') return;
  watching = true;
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => {
    if (getThemeMode() === 'system') paint('system');
  });
}

export function applyStoredTheme() {
  paint(getThemeMode());
  watchSystem();
  const accent = read(ACCENT_KEY);
  if (accent && accent !== 'rose') document.documentElement.dataset.accent = accent;
}

export function useTheme(): [ThemeMode, (m: ThemeMode) => void] {
  const [mode, setMode] = useState<ThemeMode>(getThemeMode);
  function set(next: ThemeMode) {
    setMode(next);
    write(KEY, next);
    paint(next);
    watchSystem();
  }
  return [mode, set];
}

export const getAccent = (): Accent => (document.documentElement.dataset.accent as Accent) ?? 'rose';

export function setAccent(a: Accent) {
  if (a === 'rose') delete document.documentElement.dataset.accent;
  else document.documentElement.dataset.accent = a;
  write(ACCENT_KEY, a);
}

const listeners = new Set<() => void>();

export const getAvatar = (): AvatarKind => {
  const v = read(AVATAR_KEY);
  return avatars.some((a) => a.id === v) ? (v as AvatarKind) : 'girl';
};

export function setAvatar(a: AvatarKind) {
  write(AVATAR_KEY, a);
  listeners.forEach((f) => f());
}

export const getNickname = () => read(NAME_KEY) ?? '';
export function setNickname(v: string) {
  write(NAME_KEY, v.slice(0, 30));
  listeners.forEach((f) => f());
}
/** Chữ cái đầu của tên gọi (chữ cuối cùng trong tên, kiểu "Ngọc Trân" → "T"); chưa có tên → "?". */
export function initialOf(name: string) {
  const w = name.trim().split(/\s+/).filter(Boolean);
  return (w[w.length - 1]?.[0] ?? '?').toLocaleUpperCase('vi');
}

/** Màu + hình đại diện hiện tại; tự cập nhật khi đổi ở chỗ khác. */
export function useLook() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    listeners.add(f);
    return () => void listeners.delete(f);
  }, []);
  return {
    accent: getAccent(),
    avatar: getAvatar(),
    nickname: getNickname(),
    setNickname,
    setAccent: (a: Accent) => {
      setAccent(a);
      listeners.forEach((f) => f());
    },
    setAvatar,
  };
}
