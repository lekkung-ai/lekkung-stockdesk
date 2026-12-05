import { describe, it, expect } from 'vitest';
import { expectedScanDate, isScanStale, scanDateOf } from './staleScan';

// เวลา ICT → UTC ms
const ict = (iso: string, hhmm: string) => new Date(`${iso}T${hhmm}:00+07:00`).getTime();

describe('expectedScanDate', () => {
  it('weekday before 18:45 expects the previous trading day', () => {
    expect(expectedScanDate(ict('2026-12-03', '10:00'))).toBe('2026-12-02'); // พฤ.
    expect(expectedScanDate(ict('2026-12-03', '18:44'))).toBe('2026-12-02');
  });
  it('weekday from 18:45 expects today', () => {
    expect(expectedScanDate(ict('2026-12-03', '18:45'))).toBe('2026-12-03');
    expect(expectedScanDate(ict('2026-12-03', '23:59'))).toBe('2026-12-03');
  });
  it('Monday: before 18:45 → Friday, after → Monday', () => {
    expect(expectedScanDate(ict('2026-11-30', '09:00'))).toBe('2026-11-27');
    expect(expectedScanDate(ict('2026-11-30', '18:50'))).toBe('2026-11-30');
  });
  it('Saturday and Sunday → Friday', () => {
    expect(expectedScanDate(ict('2026-11-28', '20:00'))).toBe('2026-11-27');
    expect(expectedScanDate(ict('2026-11-29', '12:00'))).toBe('2026-11-27');
  });
  it('long holiday run: skips holiday + weekend', () => {
    // 7 ธ.ค. ชดเชย (จันทร์) → จันทร์ 7 ธ.ค. ทุกเวลา คาดหวังศุกร์ 4 ธ.ค.
    expect(expectedScanDate(ict('2026-12-07', '20:00'))).toBe('2026-12-04');
    // อังคาร 8 ธ.ค. ก่อน 18:45 → ศุกร์ 4 ธ.ค. (7 ธ.ค. หยุด)
    expect(expectedScanDate(ict('2026-12-08', '09:00'))).toBe('2026-12-04');
    // สงกรานต์ 13–15 เม.ย. → พฤหัส 16 ก่อน 18:45 คาด 10 เม.ย. (ศุกร์ก่อนหยุด)
    expect(expectedScanDate(ict('2026-04-16', '09:00'))).toBe('2026-04-10');
  });
  it('mid-week holiday: Thursday 10 Dec → Wednesday', () => {
    expect(expectedScanDate(ict('2026-12-10', '20:00'))).toBe('2026-12-09');
    expect(expectedScanDate(ict('2026-12-11', '09:00'))).toBe('2026-12-09');
    expect(expectedScanDate(ict('2026-12-11', '19:00'))).toBe('2026-12-11');
  });
  it('year without a holiday calendar steps back one extra trading day', () => {
    expect(expectedScanDate(ict('2028-01-05', '19:00'))).toBe('2028-01-04');
  });
  it('2027 has a calendar: same-day scan after 18:45, holidays skipped', () => {
    expect(expectedScanDate(ict('2027-01-05', '19:00'))).toBe('2027-01-05');
    expect(expectedScanDate(ict('2027-01-04', '10:00'))).toBe('2026-12-30'); // 1 Jan + 31 Dec holidays
  });
  it('does not depend on the viewer timezone (UTC ms input)', () => {
    // 18:45 ICT = 11:45 UTC
    expect(expectedScanDate(Date.UTC(2026, 11, 3, 11, 44))).toBe('2026-12-02');
    expect(expectedScanDate(Date.UTC(2026, 11, 3, 11, 45))).toBe('2026-12-03');
  });
});

describe('isScanStale', () => {
  const g = '2026-12-02T18:08:58+07:00';
  it('fresh scan → false, behind → true', () => {
    expect(isScanStale(g, ict('2026-12-03', '10:00'))).toBe(false);
    expect(isScanStale(g, ict('2026-12-03', '19:00'))).toBe(true);
    expect(isScanStale(g, ict('2026-12-04', '10:00'))).toBe(true);
  });
  it('weekend after Friday scan is fresh until Monday 18:45', () => {
    const fri = '2026-11-27T18:10:00+07:00';
    expect(isScanStale(fri, ict('2026-11-29', '12:00'))).toBe(false);
    expect(isScanStale(fri, ict('2026-11-30', '18:00'))).toBe(false);
    expect(isScanStale(fri, ict('2026-11-30', '19:00'))).toBe(true);
  });
  it('unreadable generated_at → not stale', () => {
    expect(isScanStale(null, ict('2026-12-03', '19:00'))).toBe(false);
    expect(isScanStale('garbage', ict('2026-12-03', '19:00'))).toBe(false);
  });
  it('scanDateOf uses the Bangkok date', () => {
    expect(scanDateOf('2026-12-02T18:08:58+07:00')).toBe('2026-12-02');
    expect(scanDateOf('2026-12-02T20:00:00Z')).toBe('2026-12-03'); // 03:00 ICT
  });
});
