import { describe, expect, it } from 'vitest';
import { changesInWindow, isFlicker, flickerInRows, flickerMap, filterRecent, recentChangeOf, recentChanges, type StageRun } from './stageTransitions';

// วันทำการ (ข้ามเสาร์-อาทิตย์ + วันหยุด 7 ธ.ค.) — นับวันจาก dates ไม่ใช่ปฏิทิน
const DATES = ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-08'];
const run = (s: string, a: string, b: string): StageRun => [s, a, b];

describe('recentChangeOf', () => {
  it('เข้าขาขึ้น: Warning → Bull วันล่าสุด', () => {
    const c = recentChangeOf('MBK', [run('Warning', '2026-11-01', '2026-12-04'), run('Bull', '2026-12-08', '2026-12-08')], DATES, 5);
    expect(c).toMatchObject({ kind: 'up', from: 'Warning', to: 'Bull', date: '2026-12-08', daysAgo: 0 });
  });
  it('Bull ↔ S.Bull ไม่นับเป็นเข้าขาขึ้น (เป็น other) · Warning ↔ Distribution ไม่นับเป็นตกเป็นอ่อน', () => {
    expect(recentChangeOf('A', [run('Bull', '2026-10-01', '2026-12-04'), run('S.Bull', '2026-12-08', '2026-12-08')], DATES, 5))
      .toMatchObject({ kind: 'other', from: 'Bull', to: 'S.Bull' });
    expect(recentChangeOf('B', [run('Warning', '2026-10-01', '2026-12-04'), run('Distribution', '2026-12-08', '2026-12-08')], DATES, 5))
      .toMatchObject({ kind: 'other' });
  });
  it('Accumulation → Bull → S.Bull ใน N วัน = เข้าขาขึ้นครั้งเดียว (from Accumulation · to S.Bull · วันที่เข้า Bull)', () => {
    const c = recentChangeOf('C', [
      run('Accumulation', '2026-10-01', '2026-12-01'), run('Bull', '2026-12-02', '2026-12-03'), run('S.Bull', '2026-12-04', '2026-12-08'),
    ], DATES, 5);
    expect(c).toMatchObject({ kind: 'up', from: 'Accumulation', to: 'S.Bull', date: '2026-12-02', daysAgo: 3 });
  });
  it('เปลี่ยนหลายครั้งใน N วัน → แถวเดียว = ครั้งล่าสุด · แถวไม่มีตัวนับ changes / flipFlop (สลับบ่อยมีนิยามเดียว = changesInWindow)', () => {
    const runs = [
      run('S.Bull', '2026-10-01', '2026-12-01'), run('Warning', '2026-12-02', '2026-12-02'),
      run('Bull', '2026-12-03', '2026-12-03'), run('Warning', '2026-12-04', '2026-12-08'),
    ];
    const rows = recentChanges([{ ticker: 'AAI', runs }], DATES, 5);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'down', from: 'Bull', to: 'Warning', date: '2026-12-04', daysAgo: 1 });
    expect(rows[0]).not.toHaveProperty('flipFlop');
    expect(rows[0]).not.toHaveProperty('changes');
    // runs นี้ = เปลี่ยนระดับ 3 ครั้งใน 5 วัน → สลับบ่อย
    expect(isFlicker(changesInWindow(runs, DATES, 5))).toBe(true);
  });
  it('N นับวันทำการจาก dates: เปลี่ยน 1 ธ.ค. = 4 วันทำการก่อน (ข้ามวันหยุด 7 ธ.ค. + เสาร์อาทิตย์) · N=1 / 4 ไม่เห็น · N=5 เห็น', () => {
    const runs = [run('Accumulation', '2026-10-01', '2026-11-30'), run('Bull', '2026-12-01', '2026-12-08')];
    expect(recentChangeOf('D', runs, DATES, 1)).toBeNull();
    expect(recentChangeOf('D', runs, DATES, 4)).toBeNull();
    expect(recentChangeOf('D', runs, DATES, 5)).toMatchObject({ daysAgo: 4, kind: 'up' });
  });
  it('ไม่เปลี่ยน / ข้อมูลผิดรูป → null', () => {
    expect(recentChangeOf('E', [run('Bull', '2026-10-01', '2026-12-08')], DATES, 10)).toBeNull();
    expect(recentChangeOf('E', 'junk', DATES, 10)).toBeNull();
    expect(recentChangeOf('E', [run('Bull', '2026-10-01', '2026-12-08')], [], 10)).toBeNull();
  });
});

describe('filterRecent', () => {
  const rows = recentChanges([
    { ticker: 'UP1', runs: [run('Warning', '2026-10-01', '2026-12-04'), run('Bull', '2026-12-08', '2026-12-08')] },
    { ticker: 'THIN', runs: [run('Warning', '2026-10-01', '2026-12-04'), run('Bull', '2026-12-08', '2026-12-08')] },
    { ticker: 'DN1', runs: [run('Bull', '2026-10-01', '2026-12-04'), run('Warning', '2026-12-08', '2026-12-08')] },
    { ticker: 'OTH', runs: [run('Bull', '2026-10-01', '2026-12-04'), run('S.Bull', '2026-12-08', '2026-12-08')] },
    { ticker: 'GONE', runs: [run('Warning', '2026-10-01', '2026-12-04'), run('Bull', '2026-12-08', '2026-12-08')] },
  ], DATES, 5);
  const adtv: Record<string, number> = { UP1: 50, THIN: 1.2, DN1: 8, OTH: 20 };
  const base = { assetType: 'stock' as const, adtvOf: (t: string) => adtv[t] ?? null, listed: (t: string) => t !== 'GONE' };
  const tick = (k: Parameters<typeof filterRecent>[1]) => filterRecent(rows, k).map(r => r.ticker).sort();

  it('หุ้น ADTV ต่ำกว่าขั้นต่ำถูกกรอง · ADTV ทั้งหมด (0) ไม่กรอง · หุ้นที่ไม่อยู่ในลิสต์วันนี้ไม่ขึ้น', () => {
    expect(tick({ ...base, kind: 'updown', minAdtv: 5 })).toEqual(['DN1', 'UP1']);
    expect(tick({ ...base, kind: 'updown', minAdtv: 0 })).toEqual(['DN1', 'THIN', 'UP1']);
  });
  it('ค่าเริ่มต้นไม่แสดงการเปลี่ยนแบบอื่น · ทั้งหมด = แสดง', () => {
    expect(tick({ ...base, kind: 'up', minAdtv: 5 })).toEqual(['UP1']);
    expect(tick({ ...base, kind: 'down', minAdtv: 5 })).toEqual(['DN1']);
    expect(tick({ ...base, kind: 'all', minAdtv: 5 })).toEqual(['DN1', 'OTH', 'UP1']);
  });
});

describe('สลับบ่อยนิยามเดียว: flickerMap + บรรทัดสรุปในรายการ', () => {
  const dates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-08', '2026-12-09', '2026-12-11'];
  // HTECH: Bull → S.Bull (ไม่นับ) แล้ว S.Bull → Warning (นับ 1) = ไม่สลับบ่อย
  const htech = [['Warning', '2026-10-15', '2026-11-30'], ['Bull', '2026-12-01', '2026-12-02'], ['S.Bull', '2026-12-03', '2026-12-09'], ['Warning', '2026-12-11', '2026-12-11']];
  // CPN: S.Bull → Bull (ไม่นับ) → Warning (นับ) → Bull (นับ) = 2 ครั้ง
  const cpn = [['Warning', '2026-11-19', '2026-12-01'], ['S.Bull', '2026-12-02', '2026-12-02'], ['Bull', '2026-12-03', '2026-12-03'], ['Warning', '2026-12-04', '2026-12-09'], ['Bull', '2026-12-11', '2026-12-11']];
  const tickers = [
    { ticker: 'HTECH', runs: htech, confirmed: true }, { ticker: 'CPN', runs: cpn, confirmed: true }, { ticker: 'RAWONLY', runs: cpn, confirmed: false },
  ];
  it('Bull ↔ S.Bull 2 ครั้ง = ไม่ติดป้าย · CPN = สลับบ่อย 2 ครั้ง · หุ้นที่ไม่มี confirmedRuns ไม่ติด', () => {
    const m = flickerMap(tickers, dates);
    expect([...m]).toEqual([['CPN', 2]]);
  });
  it('บรรทัดสรุป = จำนวนแถวที่เห็นซึ่งอยู่ใน flickerMap เดียวกับช่องติ๊ก (X ≤ ทั้งตลาด)', () => {
    const m = flickerMap(tickers, dates);
    expect(flickerInRows([{ ticker: 'HTECH' }, { ticker: 'CPN' }, { ticker: 'ZZZ' }], m)).toBe(1);
    expect(flickerInRows([{ ticker: 'HTECH' }], m)).toBe(0);
    expect(flickerInRows([{ ticker: 'CPN' }], m)).toBeLessThanOrEqual(m.size);
  });
  it('ไม่มี confirmedRuns เลย → Map ว่าง (ไม่มีป้าย / ตัวเลือก / สรุป)', () => {
    expect(flickerMap([{ ticker: 'A', runs: cpn, confirmed: false }], dates).size).toBe(0);
  });
});

describe('สลับบ่อย (confirmedRuns ≥ 2 ครั้งใน 5 วันทำการ)', () => {
  const dates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-09'];
  it('นับการเปลี่ยนของ runs ใน 5 วันทำการล่าสุดเท่านั้น', () => {
    const runs = [['Bull', '2026-11-20', '2026-12-01'], ['Warning', '2026-12-02', '2026-12-03'], ['Bull', '2026-12-04', '2026-12-07'], ['Warning', '2026-12-08', '2026-12-09']];
    // 5 วันล่าสุด = 12-03 … 12-09 → เปลี่ยนเมื่อ 12-04 และ 12-08 = 2 ครั้ง (12-02 อยู่นอกช่วง)
    expect(changesInWindow(runs, dates, 5)).toBe(2);
    expect(isFlicker(changesInWindow(runs, dates, 5))).toBe(true);
    expect(isFlicker(changesInWindow(runs.slice(0, 2), dates, 5))).toBe(false);
  });
  it('Bull ↔ S.Bull และ Warning ↔ Distribution ↔ Bear ไม่นับ · ข้ามระดับนับ', () => {
    const bullFlip = [['Bull', '2026-11-20', '2026-12-01'], ['S.Bull', '2026-12-02', '2026-12-03'], ['Bull', '2026-12-04', '2026-12-07'], ['S.Bull', '2026-12-08', '2026-12-09']];
    expect(changesInWindow(bullFlip, dates, 5)).toBe(0);
    expect(isFlicker(changesInWindow(bullFlip, dates, 5))).toBe(false);
    const weakFlip = [['Warning', '2026-11-20', '2026-12-02'], ['Distribution', '2026-12-03', '2026-12-04'], ['Bear', '2026-12-07', '2026-12-08'], ['Warning', '2026-12-09', '2026-12-09']];
    expect(changesInWindow(weakFlip, dates, 5)).toBe(0);
    // ปนกัน: Bull→S.Bull (ไม่นับ) → Warning (นับ) → Distribution (ไม่นับ) → Bull (นับ) = 2
    const mixed = [['Bull', '2026-11-20', '2026-12-02'], ['S.Bull', '2026-12-03', '2026-12-03'], ['Warning', '2026-12-04', '2026-12-04'], ['Distribution', '2026-12-07', '2026-12-08'], ['Bull', '2026-12-09', '2026-12-09']];
    expect(changesInWindow(mixed, dates, 5)).toBe(2);
    expect(isFlicker(changesInWindow(mixed, dates, 5))).toBe(true);
  });
  it('ไม่มี runs → 0 (ไม่มีป้าย)', () => {
    expect(changesInWindow(undefined, dates, 5)).toBe(0);
    expect(changesInWindow([], dates, 5)).toBe(0);
  });
});
