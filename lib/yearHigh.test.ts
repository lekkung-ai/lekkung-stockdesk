import { describe, expect, it } from 'vitest';
import { yearHigh } from './yearHigh';

const bar = (time: string, high: number) => ({ time, high });

describe('yearHigh', () => {
  it('สูงสุดของ 1 ปีล่าสุดเท่านั้น (แท่งเก่ากว่าปีไม่นับ)', () => {
    expect(yearHigh([bar('2025-01-02', 999), bar('2025-12-24', 200), bar('2025-12-25', 120), bar('2026-06-01', 133), bar('2026-12-24', 125)])).toBe(133);
  });
  it('ข้อมูลไม่ครบ 1 ปี / ไม่มีแท่ง → null', () => {
    expect(yearHigh([bar('2026-06-01', 10), bar('2026-12-24', 11)])).toBeNull();
    expect(yearHigh([])).toBeNull();
  });
});
