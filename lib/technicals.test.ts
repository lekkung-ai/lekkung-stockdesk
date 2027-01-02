import { describe, expect, it } from 'vitest';
import { readAdx, readMacd, technicals } from './technicals';
import type { Bar } from './backtest';

const make = (n: number, f: (i: number) => number): Bar[] => Array.from({ length: n }, (_, i) => ({ time: `d${String(i).padStart(4, '0')}`, open: f(i), high: f(i) + 1, low: f(i) - 1, close: f(i), volume: 100 }));

describe('technicals', () => {
  it('แท่งไม่พอ → null', () => expect(technicals(make(59, i => 10 + i))).toBeNull());
  it('ขึ้นทุกวัน: RSI 100, +DI นำ, ADX 100, ATR = 2', () => {
    const t = technicals(make(250, i => 100 + i))!;
    expect(t.rsi).toBeCloseTo(100); expect(t.adx).toBeCloseTo(100); expect(t.plusDi).toBeGreaterThan(t.minusDi);
    expect(t.atr).toBeCloseTo(2); expect(t.relVol).toBe(1); expect(t.ma.every(m => m.dist! > 0)).toBe(true);
  });
  it('EMA 200 ไม่มีเมื่อแท่งไม่ถึง 200', () => expect(technicals(make(120, i => 100 + i))!.ma[4].value).toBeNull());
  it('คำอ่าน', () => {
    expect(readMacd({ macdHist: 0.1, macdHistPrev: -0.1 })).toBe('เพิ่งตัดขึ้น');
    expect(readMacd({ macdHist: -0.2, macdHistPrev: -0.1 })).toBe('ใต้เส้นสัญญาณ · กว้างขึ้น');
    expect(readAdx({ adx: 15, plusDi: 1, minusDi: 2 })).toBe('ไม่มีเทรนด์ชัด');
    expect(readAdx({ adx: 30, plusDi: 1, minusDi: 2 })).toBe('เทรนด์ลงชัด');
  });
});
