import { describe, expect, it } from 'vitest';
import { pressKey } from './keypad';

describe('Bàn phím số Ghi nhanh', () => {
  it('50.000đ trong 3 lần bấm: 5 · 0 · 000', () => {
    expect(['5', '0', '000'].reduce(pressKey, 0)).toBe(50_000);
  });
  it('000 khi chưa có số → vẫn 0; xoá lùi bỏ chữ số cuối', () => {
    expect(pressKey(0, '000')).toBe(0);
    expect(pressKey(45_000, 'back')).toBe(4_500);
  });
});
