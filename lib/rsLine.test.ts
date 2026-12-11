import { describe, expect, it } from 'vitest';
import { fmtRsLine, parseRsLine, RS_LINE_FORMULA, RS_LINE_URL, rsLineShown } from './rsLine';

describe('RS line แสดง × 100', () => {
  it('ค่าดิบ × 100 ไม่มีเศษทศนิยมลอย · ตัวเลขบนแกนทศนิยม 2 ตำแหน่ง', () => {
    expect(rsLineShown(0.1727)).toBe(17.27);
    expect(rsLineShown(0.012986)).toBe(1.2986);
    expect(rsLineShown(0.1685)).toBe(16.85);
    expect(fmtRsLine(rsLineShown(0.1727))).toBe('17.27');
    expect(fmtRsLine(rsLineShown(0.012986))).toBe('1.30');
    expect(fmtRsLine(rsLineShown(0.1))).toBe('10.00');
  });
  it('คำอธิบายสูตรบอก × 100', () => {
    expect(RS_LINE_FORMULA).toBe('ราคาปิด ÷ SET × 100');
  });
  it('parseRsLine ยังคืนค่าดิบ (ไฟล์ข้อมูลไม่เปลี่ยน)', () => {
    expect(parseRsLine({ points: [['2026-12-11', 0.1727, 0.1685]] })?.points[0]).toEqual({ time: '2026-12-11', rs: 0.1727, ma: 0.1685 });
  });
});

describe('parseRsLine', () => {
  it('มีข้อมูล → จุดเรียงตามวัน · ma ว่างได้ · ตัดแถวเสีย', () => {
    const d = parseRsLine({ as_of: '2026-12-09', ma_window: 30, points: [
      ['2026-12-09', 0.012986, 0.011742], ['2026-12-08', 0.0128, null], ['bad', 1, 1], ['2026-12-07', null, 0.01], ['2026-12-05', -1, 0],
    ] });
    expect(d).toEqual({ asOf: '2026-12-09', maWindow: 30, points: [
      { time: '2026-12-08', rs: 0.0128, ma: null }, { time: '2026-12-09', rs: 0.012986, ma: 0.011742 },
    ] });
  });
  it('ไม่มีข้อมูล / รูปแบบผิด → null', () => {
    for (const x of [undefined, null, [], {}, { points: [] }, { points: [['2026-12-09', null, null]] }, 'x']) expect(parseRsLine(x)).toBeNull();
  });
  it('URL ไฟล์ต่อหุ้น (ตัวพิมพ์ใหญ่ · encode อักขระพิเศษ)', () => {
    expect(RS_LINE_URL('rjh')).toBe('/generated/rs-line/RJH.json');
    expect(RS_LINE_URL('L&E')).toBe('/generated/rs-line/L%26E.json');
  });
});
