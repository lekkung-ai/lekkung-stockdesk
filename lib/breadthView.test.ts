import { describe, expect, it } from 'vitest';
import raw from '@/data/scans/breadth.json';
import type { BreadthRow } from './breadthData';
import { breadthSentence, changeOver, countOf, netHighLow, parseStageRule, pctText, rangeOptions, sharePct, tradableView } from './breadthView';

const ma = (a: number | null, b: number, m: number, l: number) => ({ pct_above_ma10: a, pct_above_ma20: b, pct_above_ma50: m, pct_above_ma200: l });
const HI = 60, LO = 40;

describe('ประโยคสรุป', () => {
  it('ตัวอย่าง 29 ธ.ค. 2569', () => {
    expect(breadthSentence(ma(55.27, 54.04, 37.75, 42.89)))
      .toBe('ระยะสั้นหุ้นเกินครึ่งยืนเหนือเส้น (55% / 54%) แต่ระยะกลางและยาวยังไม่ถึงครึ่ง (38% / 43%)');
  });
  it.each([
    [HI, HI, HI, HI, 'ระยะสั้นหุ้นเกินครึ่งยืนเหนือเส้น (60% / 60%) และระยะกลางและยาวก็เกินครึ่งเช่นกัน (60% / 60%)'],
    [LO, LO, LO, LO, 'ระยะสั้นหุ้นยืนเหนือเส้นไม่ถึงครึ่ง (40% / 40%) และระยะกลางและยาวก็ไม่ถึงครึ่งเช่นกัน (40% / 40%)'],
    [LO, LO, HI, HI, 'ระยะสั้นหุ้นยืนเหนือเส้นไม่ถึงครึ่ง (40% / 40%) แต่ระยะกลางและยาวเกินครึ่ง (60% / 60%)'],
    [HI, HI, HI, LO, 'ระยะสั้นหุ้นเกินครึ่งยืนเหนือเส้น (60% / 60%) · ระยะกลางเกินครึ่ง (60%) แต่ระยะยาวไม่ถึงครึ่ง (40%)'],
    [LO, LO, LO, HI, 'ระยะสั้นหุ้นยืนเหนือเส้นไม่ถึงครึ่ง (40% / 40%) · ระยะกลางไม่ถึงครึ่ง (40%) แต่ระยะยาวเกินครึ่ง (60%)'],
    [HI, LO, HI, HI, 'ระยะสั้นก้ำกึ่ง (60% / 40%) · ระยะกลางและยาวเกินครึ่ง (60% / 60%)'],
    [LO, HI, LO, LO, 'ระยะสั้นก้ำกึ่ง (40% / 60%) · ระยะกลางและยาวไม่ถึงครึ่ง (40% / 40%)'],
    [HI, LO, LO, HI, 'ระยะสั้นก้ำกึ่ง (60% / 40%) · ระยะกลางไม่ถึงครึ่ง (40%) แต่ระยะยาวเกินครึ่ง (60%)'],
  ])('%d/%d/%d/%d', (a, b, m, l, want) => {
    expect(breadthSentence(ma(a, b, m, l))).toBe(want);
  });
  it('พอดี 50 = เกินครึ่ง · 49.6 ไม่แสดงเป็น 50% · ค่าไม่ครบ = null', () => {
    expect(breadthSentence(ma(50, 50, 50, 50))).toContain('ก็เกินครึ่ง');
    expect([pctText(49.6), pctText(49.97), pctText(49.4), pctText(50.2)]).toEqual(['49.6%', '49.9%', '49%', '50%']);
    expect(breadthSentence(ma(null, 1, 1, 1))).toBeNull();
    expect(breadthSentence(null)).toBeNull();
  });
});

const rows = [0, 1, 2, 3, 4, 5].map(i => ({ date: `2026-12-${20 + i}`, ...ma(10 + i, 0, 0, 0), pct_new_52wh: 2.7, pct_new_52wl: 3.8, denom_52w: 816 })) as BreadthRow[];

it('เปลี่ยน 5 วันทำการ = แถวล่าสุด ลบ 5 แถวก่อน · ข้อมูลไม่พอ = null', () => {
  expect(changeOver(rows, 'pct_above_ma10')).toEqual({ diff: 5, from: '2026-12-20' });
  expect(changeOver(rows.slice(1), 'pct_above_ma10')).toBeNull();
});

it('จำนวนตัว 52 สัปดาห์ = % × ตัวหาร ปัดเต็ม · สุทธิ = High − Low', () => {
  expect([countOf(2.7, 816), countOf(3.8, 816), countOf(null, 816), countOf(1, undefined)]).toEqual([22, 31, null, null]);
  expect(netHighLow(rows)[0]).toEqual({ date: '2026-12-20', high: 22, low: 31, net: -9 });
});

it('ปุ่มช่วงซ่อนตัวที่ยาวกว่าข้อมูล', () => {
  expect([rangeOptions(120), rangeOptions(119), rangeOptions(10)]).toEqual([[30, 60, 120], [30, 60], []]);
});

it('หุ้นที่ซื้อขายได้จริง: ตัดกองทุน · EMA ว่างไม่นับ · ADTV ≥ เกณฑ์', () => {
  const r = (Ticker: string, Price: number, EMA50: number | null, EMA200: number | null, adtv: number | null) => ({ Ticker, Price, EMA50, EMA200, 'ADTV(MB)': adtv });
  const v = tradableView([r('A', 2, 1, 3, 5), r('B', 1, 2, null, 4.9), r('C', 2, 1, 1, null), r('FUND', 2, 1, 1, 99)], 5, t => t === 'FUND')!;
  expect(v.ema50).toEqual({ all: { above: 2, total: 3 }, liquid: { above: 1, total: 1 } });
  expect(v.ema200).toEqual({ all: { above: 1, total: 2 }, liquid: { above: 0, total: 1 } });
  expect(sharePct({ above: 0, total: 0 })).toBeNull();
  expect(tradableView([], 5, () => false)).toBeNull();
});

it('เกณฑ์อ่านได้จาก rule จริงในไฟล์ · อ่านไม่ออก = null', () => {
  expect(parseStageRule(raw.market_stage.rule)).toEqual({ correctionDd: 6, pressureDd: 4, pressureMa50: 35 });
  expect(parseStageRule('กติกาใหม่')).toBeNull();
});
