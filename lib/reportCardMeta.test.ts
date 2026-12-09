import { describe, expect, it } from 'vitest';
import { RC_SMALL_N, fmtRcRange, isSmallN, rcMetaText, sourcesSpan } from './reportCardMeta';

describe('reportCardMeta', () => {
  it('n < 30 = ตัวอย่างน้อย · 30 ขึ้นไปไม่ติด · 0 / null ไม่ติด (ไม่มีข้อมูลคนละเรื่อง)', () => {
    expect(RC_SMALL_N).toBe(30);
    expect(isSmallN(29)).toBe(true);
    expect(isSmallN(1)).toBe(true);
    expect(isSmallN(30)).toBe(false);
    expect(isSmallN(252)).toBe(false);
    expect(isSmallN(0)).toBe(false);
    expect(isSmallN(null)).toBe(false);
  });
  it('ช่วงวันที่ปีเดียวกัน (พ.ศ. 2 หลัก)', () => {
    expect(fmtRcRange('2026-06-24', '2026-12-08')).toBe('24 มิ.ย.–8 ธ.ค. 69');
  });
  it('ช่วงข้ามปี: ใส่ปีทั้งสองข้าง · RS-7 ต.ค. 2567 – ธ.ค. 2569', () => {
    expect(fmtRcRange('2024-10-01', '2026-12-08')).toBe('1 ต.ค. 67 – 8 ธ.ค. 69');
  });
  it('ข้อมูลไม่ครบ / ผิดรูป → null', () => {
    expect(fmtRcRange(null, '2026-12-08')).toBeNull();
    expect(fmtRcRange('2026-06-24', undefined)).toBeNull();
    expect(fmtRcRange('x', 'y')).toBeNull();
    expect(fmtRcRange('2026-13-01', '2026-12-08')).toBeNull();
  });
  it('ข้อความกำกับ: ช่วง + n มีคอมมา · ไม่มีช่วง → เหลือแค่ horizon + n', () => {
    expect(rcMetaText({ horizon: 'D+10', from: '2026-06-24', to: '2026-12-08', n: 1077 })).toBe('D+10 · 24 มิ.ย.–8 ธ.ค. 69 · n=1,077');
    expect(rcMetaText({ horizon: 'D+10', n: 12 })).toBe('D+10 · n=12');
  });
  it('sourcesSpan: backfill.from → live.to · ไม่มี live ใช้ backfill.to · ไม่ครบ → null', () => {
    expect(sourcesSpan({ backfill: { from: '2024-10-01', to: '2026-11-27' }, live: { from: '2026-11-30', to: '2026-12-08' } })).toEqual({ from: '2024-10-01', to: '2026-12-08' });
    expect(sourcesSpan({ backfill: { from: '2024-10-01', to: '2026-11-27' }, live: null })).toEqual({ from: '2024-10-01', to: '2026-11-27' });
    expect(sourcesSpan({ backfill: null, live: null })).toBeNull();
    expect(sourcesSpan(undefined)).toBeNull();
  });
});
