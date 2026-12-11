import { describe, expect, it } from 'vitest';
import { fmtRsLine, parseRsLine, RS_LINE_FORMULA, RS_LINE_URL, rsLineMinMove, rsLineShown } from './rsLine';

describe('RS line แสดง × 100', () => {
  it('ค่าดิบ × 100 ไม่มีเศษทศนิยมลอย · ตัวเลขบนแกนทศนิยม 2 ตำแหน่ง', () => {
    expect(rsLineShown(0.1727)).toBe(17.27);
    expect(rsLineShown(0.012986)).toBe(1.2986);
    expect(rsLineShown(0.1685)).toBe(16.85);
    expect(fmtRsLine(rsLineShown(0.1727))).toBe('17.27');
    expect(fmtRsLine(rsLineShown(0.1))).toBe('10.00');
  });
  it('ทศนิยมปรับตามขนาด: 17.27 → 17.27 · 1.234 → 1.234 · 0.0832 → 0.0832', () => {
    expect(fmtRsLine(17.27)).toBe('17.27');
    expect(fmtRsLine(1.234)).toBe('1.234');
    expect(fmtRsLine(0.0832)).toBe('0.0832');
    // ผ่านค่าดิบ × 100 เหมือนที่กราฟทำจริง
    expect(fmtRsLine(rsLineShown(0.01234))).toBe('1.234');
    expect(fmtRsLine(rsLineShown(0.000832))).toBe('0.0832');
    expect(fmtRsLine(rsLineShown(0.1727))).toBe('17.27');
  });
  it('ขอบ: ศูนย์ / ค่าเล็กมาก / ไม่ใช่ตัวเลข / ค่าติดลบ', () => {
    expect(fmtRsLine(0)).toBe('0.00');
    expect(fmtRsLine(0.5)).toBe('0.500');
    expect(fmtRsLine(0.0004)).toBe('0.000400');
    expect(fmtRsLine(NaN)).toBe('—');
    expect(fmtRsLine(-0.0832)).toBe('-0.0832');
  });
  it('ก้าวเล็กสุดของแกนตามค่าที่เล็กที่สุดในกราฟ', () => {
    expect(rsLineMinMove([17.2, 16.5, 18])).toBeCloseTo(0.01);
    expect(rsLineMinMove([1.5, 1.234])).toBeCloseTo(0.001);
    expect(rsLineMinMove([0.0832, 0.09, 0.0766])).toBeCloseTo(0.0001);
    expect(rsLineMinMove([])).toBeCloseTo(0.01);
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
