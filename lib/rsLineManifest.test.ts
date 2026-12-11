import { describe, expect, it } from 'vitest';
import { parseRsLineTickers } from './rsLineManifest';

describe('parseRsLineTickers (รายชื่อหุ้นที่มีไฟล์ RS line)', () => {
  it('รายชื่อ → Set ตัวพิมพ์ใหญ่ · ข้ามค่าที่ไม่ใช่ข้อความ', () => {
    const s = parseRsLineTickers({ tickers: ['aav', 'PTT', 5, null] });
    expect(s && [...s].sort()).toEqual(['AAV', 'PTT']);
  });
  it('ว่างได้ (ไม่มีไฟล์ RS line เลย) · รูปผิด → null (ไม่รู้ → กราฟขอไฟล์เหมือนเดิม)', () => {
    expect(parseRsLineTickers({ tickers: [] })?.size).toBe(0);
    expect(parseRsLineTickers(null)).toBeNull();
    expect(parseRsLineTickers({})).toBeNull();
    expect(parseRsLineTickers({ tickers: 'PTT' })).toBeNull();
  });
});
