import { describe, expect, it } from 'vitest';
import { bestOf, buildCompare, parseTickers, relative } from './compareStocks';

describe('compareStocks', () => {
  it('รวมจากหลายไฟล์ · ไม่มีข้อมูล = null · P/E ติดลบไม่แสดง', () => {
    const r = buildCompare({
      stage: [{ Ticker: 'BBB', Price: 2, PE_Ratio: -3 }, { Ticker: 'AAA', Price: 9, Stage_Confirmed: 'Bull', Bar_Count_Confirmed: 4, ROE: 0.2, PE_Ratio: 10 }],
      combined: [{ ticker: 'AAA', rs_score: 80, sepa: true, kell: false }], weinstein: [{ Ticker: 'AAA', '52W_High': 10 }], checklist: null,
      nvdr5: [{ Symbol: 'AAA', Net: -2_500_000 }], analysts: [], groupOf: () => 'X',
    });
    expect(r.map(x => x.t)).toEqual(['AAA', 'BBB']);
    expect(r[0]).toMatchObject({ stage: 'Bull', stageDays: 4, rs: 80, fromHigh: -10, scans: ['SEPA'], roe: 20, pe: 10, nvdr5: -2.5, brokers: null });
    expect(r[1]).toMatchObject({ pe: null, rs: null, fromHigh: null });
  });
  it('รายชื่อจาก URL', () => expect(parseTickers('aaa, bbb,AAA,zzz', new Set(['AAA', 'BBB']))).toEqual(['AAA', 'BBB']));
  it('ตัวดีสุดของแถว', () => {
    expect([...bestOf([1, null, 3], 'high')]).toEqual([2]);
    expect([...bestOf([5, null], 'low')]).toEqual([]);
    expect([...bestOf([5, 5], 'low')]).toEqual([]);
  });
  it('เริ่มพร้อมกัน · วันขาดใช้ราคาเดิม', () => {
    const r = relative([[{ time: '1', close: 50 }, { time: '2', close: 100 }, { time: '3', close: 110 }], [{ time: '2', close: 10 }, { time: '4', close: 5 }]]);
    expect(r.dates).toEqual(['2', '3', '4']);
    expect(r.lines.map(l => l.map(x => Math.round(x)))).toEqual([[0, 10, 10], [0, 0, -50]]);
  });
});
