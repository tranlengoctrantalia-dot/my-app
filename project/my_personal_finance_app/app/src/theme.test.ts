/** TASK-0021 Đợt 3d — nền Sáng · Tối · Theo hệ thống, avatar chữ cái đầu. */
import { describe, expect, it } from 'vitest';
import { initialOf, resolveTheme } from './theme';

describe('3d — giao diện', () => {
  it('Theo hệ thống lấy theo máy; Sáng / Tối giữ nguyên', () => {
    expect(resolveTheme('system', true)).toBe('light');
    expect(resolveTheme('system', false)).toBe('dark');
    expect(resolveTheme('light', false)).toBe('light');
    expect(resolveTheme('dark', true)).toBe('dark');
  });
  it('chữ cái đầu lấy chữ cuối của tên gọi, chưa có tên thì "?"', () => {
    expect(initialOf('ngọc trân')).toBe('T');
    expect(initialOf('  an ')).toBe('A');
    expect(initialOf('')).toBe('?');
  });
});
