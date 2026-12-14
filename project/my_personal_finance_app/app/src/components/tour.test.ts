/** TASK-0021 Đợt 3d.1 — spotlight xếp hàng: mỗi lúc chỉ một cái. */
import { describe, expect, it } from 'vitest';
import { tourQueue } from './Tour';

describe('3d.1 — hàng đợi spotlight', () => {
  it('cái thứ hai phải chờ cái đầu đóng', () => {
    expect(tourQueue.claim('a')).toBe(true);
    expect(tourQueue.claim('b')).toBe(false);
    expect(tourQueue.owner()).toBe('a');
    tourQueue.release('b');
    expect(tourQueue.owner()).toBe('a');
    tourQueue.release('a');
    expect(tourQueue.claim('b')).toBe(true);
    tourQueue.release('b');
    expect(tourQueue.owner()).toBeNull();
  });
});
