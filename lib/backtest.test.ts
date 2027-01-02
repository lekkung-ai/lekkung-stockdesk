import { describe, expect, it } from 'vitest';
import { cleanBars, ema, paramError, rsi, runBacktest, runDca, type Bar } from './backtest';

const day = (i: number) => new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10);
const bar = (i: number, o: number, c = o, l = Math.min(o, c), h = Math.max(o, c)): Bar => ({ time: day(i), open: o, high: h, low: l, close: c, volume: 1 });
const P = { a: 5, b: 3, stopPct: 0, feePct: 0 };
/** นิ่ง 10 บาท 6 วัน → ทะลุ 11 วันที่ 6 → ตามที่กำหนด → นิ่งต่อ */
const scene = (...rest: Bar[]) => [...Array.from({ length: 6 }, (_, i) => bar(i, 10)), bar(6, 10, 11), ...rest, ...Array.from({ length: 30 }, (_, i) => bar(7 + rest.length + i, rest.at(-1)?.close ?? 11))];

describe('backtest', () => {
  it('ซื้อที่ราคาเปิดวันถัดไป ไม่ใช่ราคาปิดวันที่เกิดสัญญาณ', () => {
    const r = runBacktest(scene(bar(7, 12, 12)), 'breakout', P)!;
    expect(r.trades[0]).toMatchObject({ entryDate: day(7), entry: 12, reason: 'open' });
    expect(r.closed).toBe(0);
    expect(r.winPct).toBeNull();
  });
  it('ขาดทุนระหว่างถืออยู่ใน drawdown แม้สุดท้ายกำไร', () => {
    const r = runBacktest(scene(bar(7, 12, 12, 10), bar(8, 11, 10.5, 10), bar(9, 11, 15)), 'breakout', P)!;
    expect(r.maxDdPct).toBeCloseTo((10.5 / 12 - 1) * 100);
    expect(r.totalPct).toBeCloseTo(25);
  });
  it('ตัดขาดทุน: โดนระหว่างวัน = ราคาตัด · เปิดโดดต่ำกว่า = ราคาเปิด', () => {
    const p = { ...P, stopPct: 10 };
    expect(runBacktest(scene(bar(7, 12, 11.5, 10.5)), 'breakout', p)!.trades[0]).toMatchObject({ reason: 'stop', exit: 10.8 });
    expect(runBacktest(scene(bar(7, 12), bar(8, 9, 9)), 'breakout', p)!.trades[0]).toMatchObject({ reason: 'stop', exit: 9, retPct: -25 });
  });
  it('ค่าคอมหักทั้งขาซื้อและขาขาย', () => {
    const r = runBacktest(scene(bar(7, 12, 12), bar(8, 12, 9), bar(9, 12, 12)), 'breakout', { ...P, feePct: 1 })!;
    expect(r.trades[0].retPct).toBeCloseTo((0.99 * 0.99 - 1) * 100);
  });
  it('EMA / RSI', () => {
    expect(ema([1, 2, 3, 4], 2)).toEqual([null, 1.5, 2.5, 3.5]);
    expect(rsi(Array.from({ length: 20 }, (_, i) => i + 1)).at(-1)).toBe(100);
    expect(rsi(Array(20).fill(5)).at(-1)).toBe(50);
  });
  it('DCA: เริ่มต้นเดือนเต็ม · ซื้อเดือนละครั้ง', () => {
    const r = runDca(Array.from({ length: 70 }, (_, i) => bar(i, i < 40 ? 10 : 20)), { a: 1000, b: 0, stopPct: 0, feePct: 0 })!;
    expect(r).toMatchObject({ from: '2026-02-01', rounds: 2, invested: 2000, value: 3000 });
    expect(r.avgCost).toBeCloseTo(2000 / 150);
  });
  it('ข้อมูลน้อย / ค่าผิด / วันไม่มีซื้อขาย', () => {
    expect(runBacktest(scene().slice(0, 10), 'breakout', P)).toBeNull();
    expect(paramError('ema', { ...P, a: 50, b: 10 })).toContain('ต้องน้อยกว่า');
    expect(paramError('breakout', { ...P, a: 20, b: 10 })).toBeNull();
    expect(cleanBars([bar(0, 1), { ...bar(1, 1), volume: 0 }, null])).toHaveLength(1);
  });
});
