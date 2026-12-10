import { describe, it, expect } from 'vitest';
import { splitRsLine } from './rs-line-split.mjs';

describe('splitRsLine', () => {
  it('format 2: จำนวนเต็ม × 10^-e → ค่าจริง · null / ไม่มีค่า ข้าม', () => {
    const m = splitRsLine({ generated_at: 'g', as_of: '2026-12-09', ma_window: 30, format: 2, dates: ['2026-12-08', '2026-12-09'],
      tickers: { RJH: { e: 5, rs: [1280, 1299], ma: [null, 1174] }, KBANK: { e: 4, rs: [null, 1731], ma: [null, 1681] } } });
    expect(m.get('RJH')).toEqual({ generated_at: 'g', as_of: '2026-12-09', ma_window: 30,
      points: [['2026-12-08', 0.0128, null], ['2026-12-09', 0.01299, 0.01174]] });
    expect(m.get('KBANK').points).toEqual([['2026-12-09', 0.1731, 0.1681]]);
  });
  it('แบบเดิม (ทศนิยม ไม่มี e) ยังอ่านได้', () => {
    const m = splitRsLine({ dates: ['2026-12-09'], tickers: { CPALL: { rs: [0.034869], ma: [0.032729] } } });
    expect(m.get('CPALL').points).toEqual([['2026-12-09', 0.034869, 0.032729]]);
  });
  it('ไม่มีไฟล์ / รูปแบบผิด / ชื่อหุ้นแปลก → ไม่มีไฟล์', () => {
    for (const x of [undefined, null, {}, { dates: [] }, { dates: ['2026-12-09'], tickers: [] }]) expect(splitRsLine(x).size).toBe(0);
    expect(splitRsLine({ dates: ['2026-12-09'], tickers: { '../X': { rs: [1] }, Y: { rs: [null] }, Z: {} } }).size).toBe(0);
  });
});
