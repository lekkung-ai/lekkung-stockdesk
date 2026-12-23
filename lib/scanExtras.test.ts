import { describe, expect, it } from 'vitest';
import { chartUrl } from './chartUrl';
import { bkkToday, dated, dayLabel } from './dataDay';
import { formulaRoom, priceTime, selFirst, stageWarning } from './scanNotes';
import { BADGE_FLAG, BADGE_SMALL, RC_NO_LIGHT, RC_NONE, rcView } from './scanRc';
import { readLightTable } from './reportCardLight';
import { livePassed, planLine, type PlanChip } from './strategyPage';

const rc = { n: 100, winPct: 37, avgPct: -0.82, from: null, to: null, kind: 'scan' as const };
const cell = (n: number, n_days: number, n_flagged = 0) => ({ d10: { avg: -2, win_pct: 31, n, n_days, n_flagged } });
const table = readLightTable({ '0': cell(542, 44), '1': cell(283, 22, 270), '2': cell(11, 9), '3': cell(198, 9) });

describe('ผลตามไฟ', () => {
  it('ปกติ', () => expect(rcView(rc, table, '0')).toEqual({ main: 'ตลาดแบบนี้ (ไฟ 0/3): ชนะ 31% · −2.00% · 542 ครั้ง', sub: 'ทุกสภาวะ: ชนะ 37% · −0.82%', badges: [] }));
  it('ตัวอย่างน้อย (n < 30 หรือ < 10 วัน)', () => {
    expect(rcView(rc, table, '2').badges).toEqual([BADGE_SMALL]);
    expect(rcView(rc, table, '3').badges).toEqual([BADGE_SMALL]);
  });
  it('คลาดได้ (ติดธงเกินครึ่ง)', () => expect(rcView(rc, table, '1').badges).toEqual([BADGE_FLAG]));
  it('ไม่มีข้อมูล / ไม่รู้ไฟ', () => {
    expect(rcView(rc, null, '0')).toEqual({ main: RC_NO_LIGHT, sub: 'ทุกสภาวะ: ชนะ 37% · −0.82%', badges: [] });
    expect(rcView(null, table, '0')).toEqual({ main: RC_NONE, sub: null, badges: [] });
    expect(rcView(rc, table, null)).toEqual({ main: '10 วัน ชนะ 37% · −0.82%', sub: null, badges: [] });
  });
});

const chip = (o: Partial<PlanChip>): PlanChip => ({ key: 'vcp', color: 'yellow', status: '', short: '', entry: 10, toEntryPct: 2, stop: 9.3, cutNote: null, next: '', note: null, ...o });

describe('บรรทัดแผน', () => {
  it('เสี่ยง % = (เข้า − คัท) ÷ เข้า', () => expect(planLine([chip({})], 'any')).toBe('VCP เข้า 10.00 · คัท 9.30 · เสี่ยง 7.0%'));
  it('ไม่มีคัท', () => expect(planLine([chip({ key: 'rs7', stop: null })], 'any')).toBe('RS-7 เข้า 10.00 · ยังไม่มีจุดคัท'));
  it('ชิปเทา = ไม่เขียนว่าเข้า', () => expect(planLine([chip({ color: 'gray' })], 'any')).toBeNull());
  it('เลือกกลยุทธ์ = กลยุทธ์นั้น', () => expect(planLine([chip({ key: 'rs7', toEntryPct: 0.1, stop: null }), chip({})], 'vcp')).toContain('VCP'));
});

describe('ราคาสดผ่านจุดเข้า', () => {
  it('เหลือง = มีป้าย', () => expect(livePassed([chip({})], 'any', 9.8, 10)).toBe('VCP 10.00'));
  it('เทา (แบบ CBG) = ไม่มี', () => expect(livePassed([chip({ color: 'gray' })], 'any', 9.8, 11)).toBeNull());
  it('ดึงราคาสดไม่ได้ / ยังไม่ถึง / ราคาปิดผ่านแล้ว = ไม่มี', () => {
    expect([livePassed([chip({})], 'any', 9.8, null), livePassed([chip({})], 'any', 9.8, 9.9), livePassed([chip({})], 'any', 10.2, 10.3)]).toEqual([null, null, null]);
  });
  it('เวลาของราคาเป็นเวลาไทย', () => expect(priceTime('2026-12-23T03:45:00Z')).toBe('10:45 น.'));
});

describe('คำว่า "วันนี้"', () => {
  it('วันตรง = คงเดิม · ไม่ตรง = วันที่จริง', () => {
    expect(bkkToday(Date.parse('2026-12-22T18:00:00Z'))).toBe('2026-12-23');
    expect(dayLabel('2026-12-22', '2026-12-22')).toBeNull();
    const day = dayLabel('2026-12-22', '2026-12-23');
    expect(day).toBe('22 ธ.ค.');
    expect(['เข้าได้วันนี้', 'ใหม่วันนี้', 'วันนี้ไม่มีหุ้น “เข้าได้วันนี้”', 'สัญญาณวันนี้ · คุณภาพผ่าน'].map(t => dated(t, day))).toEqual(
      ['เข้าได้ (22 ธ.ค.)', 'ใหม่ 22 ธ.ค.', '22 ธ.ค. ไม่มีหุ้น “เข้าได้ (22 ธ.ค.)”', 'สัญญาณ 22 ธ.ค. · คุณภาพผ่าน']);
    expect(dated('ใหม่วันนี้', null)).toBe('ใหม่วันนี้');
  });
});

describe('ลำดับป้าย + Stage + URL กราฟ', () => {
  it('ที่เลือกขึ้นก่อน และ room คิดจากลำดับใหม่', () => {
    const labels = { a: 'Lekkung Daytrade', b: 'eFin', c: 'PPBP' };
    expect(selFirst(['a', 'b', 'c'], k => k, 'c')).toEqual(['c', 'a', 'b']);
    expect([formulaRoom(['a', 'b'], labels), formulaRoom(['b', 'c'], labels)]).toEqual([1, 2]);
  });
  it('เตือน Stage เฉพาะกลุ่มเข้าได้ / ใกล้', () => {
    expect(stageWarning('near', 'Recovery', { stage: 'Bull', days: 1 })).toBe('Stage ยังไม่ใช่ขาขึ้น · รอยืนยัน Bull 1/3');
    expect([stageWarning('watch', 'Bear', null), stageWarning('near', 'Bull', null), stageWarning('today', null, null), stageWarning('today', 'IPO', null)]).toEqual([null, null, null, null]);
  });
  it('URL กราฟ', () => expect(chartUrl('A&B', true)).toBe('/api/chart/A%26B?market=SET&soft=1'));
});
