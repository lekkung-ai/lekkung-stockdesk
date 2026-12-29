import { describe, expect, it } from 'vitest';
import fixture from './fixtures/tomorrowPlan.2026-12-29.json';
import type { CapitalCardRow } from './capitalCalc';
import { companyNews, mergeMarks, recentNews, signedNum, xdRows } from './homeEvents';
import { investorAsOf } from './investorType';
import type { NewsFlagsFile } from './newsFlags';

const file = fixture.newsFlags as unknown as NewsFlagsFile;
const map = new Set(fixture.inMap);
const inMap = (t: string) => map.has(t);
const today = '2026-12-29';
const cap = (o: Partial<CapitalCardRow>) => ({ id: `${o.kind}-${o.ticker}`, label: o.kind, warn: false, ...o }) as CapitalCardRow;

describe('กำลังจะขึ้นเครื่องหมาย', () => {
  it('XD เฉพาะหุ้นใน sector_map (ไม่มี DR/ETF) เรียงวันใกล้สุดก่อน', () => {
    const xd = xdRows(file, inMap);
    const rows = mergeMarks([], xd, today).map(r => [r.ticker, r.xd!.kind, r.date]);
    expect(rows).toEqual([['AF', 'XD', '2026-12-29'], ['NOBLE', 'XR', '2026-12-29'], ['PROSPECT', 'XD', '2026-12-29'], ['TTT', 'XD', '2027-01-06']]);
    expect(xd.find(x => x.ticker === 'TTT')!.detail).toBe('เงินปันผล 1.8 บาท/หุ้น');
    expect(mergeMarks([], xd, '2026-12-30').map(r => r.ticker)).toEqual(['TTT']); // ผ่านไปแล้วไม่แสดง
  });

  it('XR ที่มีทั้ง 2 แหล่งเหลือแถวเดียว · เรียงวันก่อน ⚠', () => {
    const rows = mergeMarks(
      [cap({ kind: 'XR', ticker: 'FAR', date: '2027-01-19', warn: true }), cap({ kind: 'XR', ticker: 'NOBLE', date: today })],
      xdRows(file, inMap), today);
    const noble = rows.filter(r => r.ticker === 'NOBLE');
    expect(noble).toHaveLength(1);
    expect(noble[0].capital).not.toBeNull();
    expect(rows.at(-1)!.ticker).toBe('FAR');
  });
});

describe('ข่าวบริษัท', () => {
  const rows = companyNews(file, { today, inMap, adtv: fixture.adtv });
  it('วันใหม่สุดก่อน แล้ว ADTV', () => {
    expect(rows.slice(0, 4).map(r => [r.ticker, r.date])).toEqual([['MBAX', today], ['SCB', '2026-12-28'], ['LH', '2026-12-28'], ['SOLAR', '2026-12-28']]);
  });
  it('ตัดรายงานซื้อหุ้นคืนประจำวัน / ข่าวเริ่มซื้อขาย / เก่ากว่า 3 วันทำการ', () => {
    expect(rows.some(r => /รายงานผลการซื้อหุ้นคืน|เริ่มซื้อขายวันที่/.test(r.title))).toBe(false);
    expect(rows.every(r => r.date >= '2026-12-24')).toBe(true);
    // ข้ามวันหยุด: จาก 4 ม.ค. ย้อน 3 วันทำการ = 28 ธ.ค.
    expect(recentNews([{ date: '2026-12-28' }, { date: '2026-12-25' }], '2027-01-04')).toEqual([{ date: '2026-12-28' }]);
  });
  it('ไม่มีไฟล์ / ไฟล์ไม่มี flags → ว่าง', () => {
    expect(companyNews(null, { today, inMap, adtv: {} })).toEqual([]);
    expect(xdRows({}, inMap)).toEqual([]);
  });
});

it('signedNum: ค่าลบมีเครื่องหมาย', () => {
  expect([signedNum(-0.01), signedNum(1.234), signedNum(-0.001), signedNum(-0.5, 1)]).toEqual(['−0.01', '+1.23', '0.00', '−0.5']);
});

it('investorAsOf: อ่านจาก oneday.asOfDate เท่านั้น ไม่เดา', () => {
  expect(investorAsOf({ oneday: { asOfDate: '2026-12-29T00:00:00+07:00' } })).toBe('2026-12-29');
  for (const x of [null, {}, { oneday: {} }, { oneday: { asOfDate: 'x' } }]) expect(investorAsOf(x)).toBeNull();
});
