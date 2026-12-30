import { describe, expect, it } from 'vitest';
import file from '@/data/scans/index_impact.json';
import { impactSnapshot, investorSnapshot } from './impactSnapshot';

describe('ค่าหลังปิดตลาดสำหรับหน้าแรก', () => {
  it('ไฟล์จริง: ตัวเลขตรงกับไฟล์ เรียงแรงสุดก่อน ไม่เกิน 10 ตัว', () => {
    const s = impactSnapshot(file)!, by = new Map(file.impact.stocks.map(r => [r.ticker, r]));
    expect(s.date).toBe(file.impact.date);
    expect(s.setIndex).toEqual({ current: file.impact.set_close, prevClose: file.impact.set_prev_close, change: file.impact.set_chg_pts, changePercent: file.impact.set_chg_pct });
    // รวมทุกตัว ไม่ใช่แค่ที่แสดง
    expect(s.netImpact).toBeCloseTo(file.impact.net_impact_set100 + file.impact.net_impact_supplemental, 6);
    expect(Math.abs(s.netImpact - file.impact.stocks.reduce((a, r) => a + r.impact_pts, 0))).toBeLessThan(0.01);
    for (const list of [s.gainers, s.losers]) {
      expect(list.length).toBeLessThanOrEqual(10);
      for (const r of list) expect([r.price, r.priceChange, r.pctChange, r.impact]).toEqual([by.get(r.ticker)!.close, by.get(r.ticker)!.chg, by.get(r.ticker)!.pct, by.get(r.ticker)!.impact_pts]);
      const abs = list.map(r => Math.abs(r.impact));
      expect(abs).toEqual([...abs].sort((a, b) => b - a));
    }
    expect(s.gainers.every(r => r.impact > 0) && s.losers.every(r => r.impact < 0)).toBe(true);
    expect(s.sectorImpacts).toHaveLength(file.impact.sectors.length);
  });
  it('แรงซื้อขาย: ครบ 4 กลุ่ม ชื่อไทย · ไม่ครบ / หน่วยผิด → null', () => {
    const g = (type: string) => ({ type, buy: 2, sell: 1, net: 1 }), all = ['individual', 'foreign', 'institution', 'proprietary'].map(g);
    const v = (o = {}) => investorSnapshot({ investor_type: { date: '2026-12-30', unit: 'million_thb', groups: all, ...o } });
    expect(v()!.data.map(r => r.type)).toEqual(['สถาบัน', 'ต่างประเทศ', 'บัญชีบล.', 'รายย่อย']);
    expect(v()!.total).toBeNull();   // ซื้อ 8 ขาย 4 ไม่เท่ากัน
    expect(v({ groups: all.map(x => ({ ...x, sell: 2 })) })!.total).toBe(8);
    expect([v({ groups: all.slice(1) }), v({ unit: 'thb' }), v({ date: null }), v({ groups: null })]).toEqual([null, null, null, null]);
  });
  it('ไฟล์หาย / เสียรูป → null', () => {
    for (const x of [null, [], {}, { impact: null }, { impact: { ...file.impact, stocks: [] } }, { impact: { ...file.impact, set_close: null } }]) expect(impactSnapshot(x)).toBeNull();
    expect(investorSnapshot(null)).toBeNull();
  });
});
