import { describe, expect, it } from 'vitest';
import {
  buildLightStats, lightSentence, lightWarnings, readByLight, readDaysByLight, readLightTable, readRegimeExtras, segsText,
  type LightCell, type LightTable,
} from './reportCardLight';
import { isSmallCell } from './reportCardMeta';

const cell = (o: Partial<Record<string, number>> = {}) => ({ avg: -4.22, win_pct: 27.07, n: 1873, n_days: 27, se: 0.41, n_flagged: 0, ...o });
const rawTable = (o: Partial<Record<string, number>> = {}) => ({
  '0': { d10: cell(o), d20: cell(o) }, '1': { d10: cell(), d20: cell() }, '2': { d10: cell(), d20: cell() }, '3': { d10: cell({ n: 844, n_days: 9 }), d20: cell({ n: 844, n_days: 9 }) },
});
const lc = (o: Partial<LightCell> = {}): LightCell => ({ avg: -4.22, winPct: 27.07, n: 1873, nDays: 27, se: 0.41, nFlagged: 0, ...o });

describe('isSmallCell (เกณฑ์ตัวอย่างน้อยชุดเดียว)', () => {
  it('n 31 แต่ 3 วัน = น้อย', () => expect(isSmallCell(31, 3)).toBe(true));
  it('n 29 = น้อย แม้หลายวัน', () => expect(isSmallCell(29, 30)).toBe(true));
  it('n 30 · 10 วัน = พอ', () => expect(isSmallCell(30, 10)).toBe(false));
  it('9 วัน = น้อย', () => expect(isSmallCell(500, 9)).toBe(true));
  it('n 0 ไม่ติดป้าย · ไม่มีจำนวนวันใช้ n อย่างเดียว', () => {
    expect(isSmallCell(0, 0)).toBe(false);
    expect(isSmallCell(100, null)).toBe(false);
  });
});

describe('อ่าน by_light ทีละฟิลด์', () => {
  it('ไฟล์เก่าไม่มี by_light = null', () => {
    expect(readByLight({ scans: { sepa: { horizons: {} } } })).toBeNull();
    expect(readByLight(null)).toBeNull();
    expect(readByLight({ by_light: 'x', scans: 5 })).toBeNull();
  });
  it('อ่านรวม + รายสแกน + days_by_light', () => {
    const b = readByLight({
      by_light: { all: rawTable(), all_scans: ['sepa', 'kell', 7] },
      scans: { sepa: { by_light: rawTable({ n: 31, n_days: 3 }) }, oneil: {} },
      days_by_light: { '0': 47, '1': 23, '2': 34, '3': 10, n_flagged: 54, first_date: '2026-06-24', last_date: '2026-12-09' },
    })!;
    expect(b.all!['0'].d20).toEqual(lc());
    expect(Object.keys(b.scans)).toEqual(['sepa']);
    expect(b.allScans).toEqual(['sepa', 'kell']);
    expect(b.days).toMatchObject({ total: 114, nFlagged: 54, first: '2026-06-24', last: '2026-12-09' });
  });
  it('ช่องที่ขาด = null · ไม่ throw', () => {
    const t = readLightTable({ '0': { d10: { n: 5 } }, '1': 'x' })!;
    expect(t['0'].d10).toEqual({ avg: null, winPct: null, n: 5, nDays: null, se: null, nFlagged: 0 });
    expect(t['0'].d20).toBeNull();
    expect(t['2']).toEqual({ d10: null, d20: null });
    expect(readLightTable({})).toBeNull();
    expect(readDaysByLight({ '0': 1 })).toBeNull();
  });
});

describe('ประโยคหลัก', () => {
  it('ทุกกลยุทธ์รวม · ไฟ 0 · ตัวเลขมาจากช่อง', () => {
    expect(segsText(lightSentence(0, lc(), null))).toBe(
      'ไฟวันนี้ 0 (แดง · ผ่าน 0/3) → ในอดีตวันที่ไฟ 0 ทุกกลยุทธ์รวม ถือ 20 วัน เฉลี่ย −4.22% ชนะ 27.1% (n 1,873 · 27 วัน)');
  });
  it('รายสแกน + ตัวอย่างน้อยต่อท้าย', () => {
    expect(segsText(lightSentence(3, lc({ avg: 7.32, winPct: 60, n: 198, nDays: 9 }), 'SEPA'))).toBe(
      'ไฟวันนี้ 3 → ในอดีตวันที่ไฟ 3 หุ้นที่ติด SEPA ถือ 20 วัน เฉลี่ย +7.32% ชนะ 60.0% (n 198 · 9 วัน) · ตัวอย่างน้อย');
  });
  it('ไม่มีไฟวันนี้ / ไม่มีช่อง / n 0 / ไฟนอกช่วง = null', () => {
    expect(lightSentence(null, lc(), null)).toBeNull();
    expect(lightSentence(0, null, null)).toBeNull();
    expect(lightSentence(0, lc({ n: 0 }), null)).toBeNull();
    expect(lightSentence(4, lc(), null)).toBeNull();
  });
});

describe('คำเตือน', () => {
  const days = { counts: { '0': 47, '1': 23, '2': 34, '3': 10 }, total: 114, nFlagged: 54, first: '2026-06-24', last: '2026-12-09' } as const;
  it('คิดจากไฟล์ทั้งหมด', () => {
    const regime = { days: [
      { date: '2026-06-24', n_pass: 3 }, { date: '2026-06-25', n_pass: 3 }, { date: '2026-06-26', n_pass: 1 },
      { date: '2026-07-10', n_pass: 2, flag: 'breadth_volume_zero' }, { date: '2026-09-28', n_pass: 0, flag: 'breadth_volume_zero' },
      { date: '2026-12-09', n_pass: 0 }, { date: '2025-01-02', n_pass: 3, flag: 'x' },
    ] };
    const ex = readRegimeExtras(regime, '2026-06-24', '2026-12-09')!;
    expect(ex).toEqual({ flagFirst: '2026-07-10', flagLast: '2026-09-28', upRuns: 1 });
    const w = lightWarnings({ ...days, counts: { ...days.counts } }, ex).map(s => segsText(s));
    expect(w).toEqual([
      'ขาขึ้น (ไฟ 3) มี 10 วัน ในข้อมูล 114 วัน (24 มิ.ย.–9 ธ.ค. 69) · มาจากตลาดขาขึ้นรอบเดียว',
      '10 ก.ค.–28 ก.ย. 69 ข้อมูลวอลุ่มตลาดไม่ครบ 54 วัน → ไฟช่วงนั้นคลาดได้',
      'แสดงเพื่อดูประกอบ ยังไม่ใช้คัดหุ้น',
    ]);
  });
  it('ไม่มีไฟล์ regime = ไม่เดาช่วงวันที่/จำนวนรอบ · ไม่มี days = ข้อความคงที่ข้อเดียว', () => {
    const w = lightWarnings({ ...days, counts: { ...days.counts } }, null).map(s => segsText(s));
    expect(w[0]).toBe('ขาขึ้น (ไฟ 3) มี 10 วัน ในข้อมูล 114 วัน (24 มิ.ย.–9 ธ.ค. 69)');
    expect(w[1]).toBe('ข้อมูลวอลุ่มตลาดไม่ครบ 54 วัน → ไฟช่วงนั้นคลาดได้');
    expect(lightWarnings(null, null).map(s => segsText(s))).toEqual(['แสดงเพื่อดูประกอบ ยังไม่ใช้คัดหุ้น']);
  });
  it('ไม่มีวันติดธง = ไม่มีข้อธง · หลายรอบ', () => {
    const ex = readRegimeExtras({ days: [{ date: '2026-01-02', n_pass: 3 }, { date: '2026-01-05', n_pass: 0 }, { date: '2026-01-06', n_pass: 3 }] }, '2026-01-02', '2026-01-06')!;
    expect(ex.upRuns).toBe(2);
    const w = lightWarnings({ ...days, counts: { ...days.counts }, nFlagged: 0 }, ex).map(s => segsText(s));
    expect(w).toHaveLength(2);
    expect(w[0]).toContain('2 รอบ');
    expect(readRegimeExtras(null, 'a', 'b')).toBeNull();
  });
});

describe('buildLightStats (/stock)', () => {
  const t = readLightTable(rawTable())! as LightTable;
  const scans = [{ scan: 'sepa', label: 'SEPA' }, { scan: 'kell', label: 'Kell' }];
  it('ใช้ช่อง D+10 ของไฟวันนี้', () => {
    const ls = buildLightStats(0, { sepa: t, kell: null }, scans)!;
    expect(ls.nPass).toBe(0);
    expect(ls.rows[0].cell).toEqual(lc());
    expect(ls.rows[1].cell).toBeNull();
  });
  it('ไม่มีไฟวันนี้ / ไม่มี by_light / ทุกสแกนไม่มีช่อง = null (ใช้ตารางเดิม)', () => {
    expect(buildLightStats(null, { sepa: t }, scans)).toBeNull();
    expect(buildLightStats(0, null, scans)).toBeNull();
    expect(buildLightStats(0, { sepa: null, kell: null }, scans)).toBeNull();
    expect(buildLightStats(0, { sepa: t }, [])).toBeNull();
  });
});
