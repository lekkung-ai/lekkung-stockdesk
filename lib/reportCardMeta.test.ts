import { describe, expect, it } from 'vitest';
import { RC_SMALL_N, fmtRcRange, isSmallN, measuredSpan, rcMetaText, sourcesSpan } from './reportCardMeta';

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
  describe('measuredSpan — ช่วง = วันจุดซื้อจริงที่นับใน n', () => {
    // วันจริงของ RS-7 (report_card_events.json 8 ธ.ค.): จุดแรก 14 ก.พ. 68 · ผล D+10 ล่าสุด 23 พ.ย. · ผล D+20 ล่าสุด 5 พ.ย. · จุดล่าสุด 2 ธ.ค. ยังไม่ครบ D+10
    const ev = [
      { date: '2026-12-02', r10: null, r20: null },
      { date: '2025-02-14', r10: 1.2, r20: 3.1 },
      { date: '2026-11-23', r10: -0.4, r20: null },
      { date: '2026-11-05', r10: 2.2, r20: 0.5 },
    ];
    it('D+10: ข้ามจุดที่ยังไม่มีผล → 14 ก.พ. 68 – 23 พ.ย. 69 (ไม่ใช่ 2 ธ.ค.)', () => {
      const sp = measuredSpan(ev, e => e.r10 != null, 3);
      expect(sp).toEqual({ from: '2025-02-14', to: '2026-11-23', n: 3 });
      expect(fmtRcRange(sp?.from, sp?.to)).toBe('14 ก.พ. 68 – 23 พ.ย. 69');
    });
    it('D+20: 14 ก.พ. 68 – 5 พ.ย. 69', () => {
      expect(measuredSpan(ev, e => e.r20 != null, 2)).toEqual({ from: '2025-02-14', to: '2026-11-05', n: 2 });
    });
    it('จำนวนที่นับจาก events ไม่เท่า n ของไฟล์สถิติ → null (แสดง "—" ไม่แสดงช่วงผิด)', () => {
      expect(measuredSpan(ev, e => e.r10 != null, 203)).toBeNull();
    });
    it('ไม่มี events / ไม่มี n / วันผิดรูป → null', () => {
      expect(measuredSpan(null, () => true, 1)).toBeNull();
      expect(measuredSpan([], () => true, 0)).toBeNull();
      expect(measuredSpan(ev, () => true, null)).toBeNull();
      expect(measuredSpan([{ date: 'x' }], () => true, 1)).toBeNull();
    });
  });
});
