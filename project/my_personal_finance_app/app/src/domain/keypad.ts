/** Bàn phím số Ghi nhanh: bấm một phím → số mới. 50.000đ = 5 · 0 · 000. */
const MAX = 999_999_999_999;

export function pressKey(value: number, key: string): number {
  if (key === 'back') return Math.floor(value / 10);
  if (key === '000') return value ? Math.min(MAX, value * 1000) : 0;
  return Math.min(MAX, value * 10 + Number(key));
}
