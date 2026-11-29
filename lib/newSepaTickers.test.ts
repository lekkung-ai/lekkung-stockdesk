import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getNewSepaTickers, previousTradingDay } from './newSepaTickers';

describe('previousTradingDay', () => {
  it('skips weekends and SET holidays', () => {
    expect(previousTradingDay('2026-11-27')).toBe('2026-11-26');
    expect(previousTradingDay('2026-11-30')).toBe('2026-11-27'); // จันทร์ → ศุกร์
    expect(previousTradingDay('2026-12-08')).toBe('2026-12-04'); // ข้ามเสาร์–อาทิตย์ + ชดเชย 7 ธ.ค.
    expect(previousTradingDay('2026-04-16')).toBe('2026-04-10'); // หลังสงกรานต์
    expect(previousTradingDay('2026-10-19')).toBe('2026-10-15'); // หลังวันหยุดพิเศษ 16 ต.ค.
  });
});

describe('getNewSepaTickers', () => {
  let dir: string;
  const write = (rel: string, data: unknown) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), JSON.stringify(data));
  };
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sepa-new-')); });
  afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });

  it("compares with the previous trading day, not today's own snapshot", () => {
    write('index.json', ['2026-11-26', '2026-11-27']);
    write('2026-11-26/sepa.json', [{ Ticker: 'A' }, { Ticker: 'B' }]);
    write('2026-11-27/sepa.json', [{ Ticker: 'A' }, { Ticker: 'C' }]); // = วันนี้ (เขียนรอบเดียวกับ scans)
    expect([...getNewSepaTickers(['A', 'C'], '2026-11-27', dir)]).toEqual(['C']);
    expect([...getNewSepaTickers(['A', 'C'], null, dir)]).toEqual(['C']); // ไม่มี scanDate → index ล่าสุด = วันนี้
  });

  it('Monday compares with Friday', () => {
    write('2026-11-27/sepa.json', [{ Ticker: 'A' }]);
    expect([...getNewSepaTickers(['A', 'D'], '2026-11-30', dir)]).toEqual(['D']);
  });

  it('missing previous snapshot → empty set', () => {
    expect(getNewSepaTickers(['A'], '2026-11-27', dir).size).toBe(0);
  });
});
