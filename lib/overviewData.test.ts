import { describe, expect, it } from 'vitest';
import { readOverview } from './overviewData';

describe('readOverview scanner_delta', () => {
  it('จำนวนวันนี้ = [0] · Δ = [1] (stage2 นับจาก Stage ยืนยันใน build_overview)', () => {
    const ov = readOverview({ scanner_delta: { sepa: [91, 5], stage2: [180, -19], dual: [56, null] } });
    expect(ov.scannerCount.stage2).toBe(180);
    expect(ov.scannerDelta.stage2).toBe(-19);
    expect(ov.scannerCount.dual).toBe(56);
    expect(ov.scannerDelta.dual).toBeNull();
    expect(ov.scannerCount.kell).toBeNull();
  });
  it('ไม่มีไฟล์ / ไม่มีฟิลด์ → null ทุกตัว (หน้าแสดง "—")', () => {
    expect(readOverview(null).scannerCount.stage2).toBeNull();
    expect(readOverview({}).scannerCount.stage2).toBeNull();
  });
});
