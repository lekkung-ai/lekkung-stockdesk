import { describe, expect, it } from 'vitest';
import luk from '@/data/scans/luk.json';
import { shownBox } from './breakoutBox';
import { breakoutChip } from './quantScanner';
import { floorToSetTick, SET_TICKS } from './setTick';

const TTW = { Price: 10.15, Box_Low: 8.98, 'Box_High(Break)': 10.3, To_Break: '1.46%' };

describe('ขอบบนที่แสดง', () => {
  it('มีราคาจริง → ใช้ราคาจริง · ไม่มี / 0 / ว่าง → ราคาปรับปันผล + approx', () => {
    expect(shownBox({ ...TTW, Box_Low_Real: 9.45, Box_High_Real: 10.6 })).toEqual({ low: 9.45, high: 10.6, away: 4.25, approx: false });
    for (const v of [undefined, null, 0, 'x']) expect(shownBox({ ...TTW, Box_High_Real: v })).toEqual({ low: 8.98, high: 10.3, away: 1.46, approx: true });
  });
  it('คัดด้วยค่าของสแกน แต่ป้าย BROKE และระยะใช้ขอบบนจริง', () => {
    expect(breakoutChip({ Ticker: 'A', boxHigh: 10.6, toBreak: 0, boxWidth: 15, away: 4.2 })).toMatchObject({ color: 'gray', entry: 10.6, toEntryPct: 4.2 });
    expect(breakoutChip({ Ticker: 'A', boxHigh: 10.6, toBreak: 11, boxWidth: 15, away: 1 })).toBeNull();
  });
});

describe('ช่องราคา SET', () => {
  it('ตารางตรงกับ luk.json', () => {
    expect(SET_TICKS).toEqual((luk as unknown as { strategy: { config: { tick_table: unknown } } }).strategy.config.tick_table);
  });
  it('ปัดลง ไม่เพี้ยนทศนิยม', () => {
    expect([147.405, 3.5898, 9.858, 1.4322, 10.05, 24.99, 410.9, 0.57].map(floorToSetTick)).toEqual([147, 3.58, 9.84, 1.43, 10.05, 24.95, 410, 0.57]);
  });
});
