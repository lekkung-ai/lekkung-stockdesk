import { describe, expect, it } from 'vitest';
import {
  computeIndexImpact, mergeStocks, parseIndustryComposition, sumIndustryMarketCap, SET100_SHARE_OF_SET, SET_INDUSTRY_GROUPS,
  TOTAL_MCAP_SOURCE_ESTIMATE, TOTAL_MCAP_SOURCE_REAL, type SettradeStock,
} from './indexImpact';
import { parseInvestorTypeSummary } from './investorType';

const stock = (symbol: string, sectorName: string, prior: number, last: number, listedShare: number): SettradeStock => ({
  symbol, nameEN: symbol, prior, last, change: last - prior, percentChange: ((last - prior) / prior) * 100,
  listedShare, marketCap: prior * listedShare, sectorName,
});
const setIndex = { current: 1400, prevClose: 1410, change: -10, changePercent: -0.709 };

describe('computeIndexImpact (สูตรชุดเดียวของ route + snapshot)', () => {
  it('impact = chg × listed_share × set_close ÷ (SET100 mcap ÷ 0.82) · กลุ่มว่าง = OTHER · เรียงมากไปน้อย', () => {
    const r = computeIndexImpact([stock('A', 'BANK', 10, 11, 1000), stock('B', '', 20, 19, 500)], setIndex);
    const total = (10 * 1000 + 20 * 500) / SET100_SHARE_OF_SET;
    expect(r.totalSETMarketCap).toBeCloseTo(total, 6);
    expect(r.rows.map(x => x.ticker)).toEqual(['A', 'B']);
    expect(r.rows[0].impactRaw).toBeCloseTo((1 * 1000 * 1400) / total, 10);
    expect(r.rows[1].sector).toBe('OTHER');
    expect(r.sectorImpacts.map(s => s.sector)).toEqual(['BANK', 'OTHER']);
  });
  it('หุ้นไม่มี listed share ไม่นับ · supplemental ซ้ำกับ SET100 ไม่เพิ่ม', () => {
    const r = computeIndexImpact([stock('A', 'BANK', 10, 11, 0)], setIndex);
    expect(r.rows).toHaveLength(0);
    const a = stock('THAI', 'TRANS', 5, 5, 10);
    expect(mergeStocks([a], [a]).map(s => s.symbol)).toEqual(['THAI']);
  });
});

// รูปเดียวกับ Settrade /api/set/index/<กลุ่ม>/composition: หุ้นอยู่ใต้ composition.subIndices[].stockInfos
const group = (...subs: { symbol: string; prior: number; listedShare: number }[][]) => ({
  composition: { stockInfos: null, subIndices: subs.map((stockInfos, i) => ({ symbol: `S${i}`, stockInfos })) },
});
const allGroups = (): Record<string, unknown> => Object.fromEntries(SET_INDUSTRY_GROUPS.map((g, i) => [
  g, group([{ symbol: `${g}1`, prior: 10, listedShare: 100 * (i + 1) }], [{ symbol: `${g}2`, prior: 2, listedShare: 50 }]),
]));

describe('มูลค่าตลาดรวม SET จริง (ผลรวม 8 กลุ่มอุตสาหกรรม)', () => {
  it('parse หุ้นจาก subIndices · ไม่มีรายการ = null', () => {
    expect(parseIndustryComposition(group([{ symbol: 'A', prior: 1, listedShare: 2 }], []))).toEqual([{ symbol: 'A', prior: 1, listedShare: 2 }]);
    expect(parseIndustryComposition({ composition: { stockInfos: null, subIndices: [] } })).toBeNull();
    expect(parseIndustryComposition({ message: 'Not found SET composition' })).toBeNull();
  });
  it('ครบ 8 กลุ่ม = Σ prior × listedShare · หุ้นซ้ำข้ามกลุ่มนับครั้งเดียว · ไม่มีราคา/จำนวนหุ้นไม่นับ', () => {
    const g = allGroups();
    const expected = SET_INDUSTRY_GROUPS.reduce((a, _, i) => a + 10 * 100 * (i + 1) + 2 * 50, 0);
    expect(sumIndustryMarketCap(g)).toEqual({ value: expected, nStocks: 16 });
    g.TECH = group([{ symbol: 'AGRO1', prior: 10, listedShare: 100 }, { symbol: 'TECH2', prior: 2, listedShare: 50 }, { symbol: 'X', prior: 0, listedShare: 9 }]);
    expect(sumIndustryMarketCap(g)?.nStocks).toBe(15);
  });
  it('กลุ่มหาย 1 กลุ่ม (404 / ว่าง) → null ห้ามรวมแบบขาดกลุ่ม', () => {
    const g = allGroups();
    g.SERVICE = { message: 'Not found' };
    expect(sumIndustryMarketCap(g)).toBeNull();
    const h = allGroups();
    delete h.AGRO;
    expect(sumIndustryMarketCap(h)).toBeNull();
  });
  it('computeIndexImpact ใช้ค่าจริงเมื่อมี (source จริง) · ไม่มี → ÷ 0.82 (source ขึ้นต้น estimate)', () => {
    const stocks = [stock('A', 'BANK', 10, 11, 1000), stock('B', 'ENERG', 20, 19, 500)];
    const real = computeIndexImpact(stocks, setIndex, { value: 50000, nStocks: 700 });
    expect(real.totalSETMarketCap).toBe(50000);
    expect(real.totalSETMarketCapSource).toBe(TOTAL_MCAP_SOURCE_REAL);
    expect(real.totalSETMarketCapSource.startsWith('estimate')).toBe(false);
    expect(real.totalSETNStocks).toBe(700);
    expect(real.rows[0].impactRaw).toBeCloseTo((1 * 1000 * 1400) / 50000, 10);
    const est = computeIndexImpact(stocks, setIndex, sumIndustryMarketCap({ ...allGroups(), TECH: null }));
    expect(est.totalSETMarketCap).toBeCloseTo(20000 / SET100_SHARE_OF_SET, 6);
    expect(est.totalSETMarketCapSource).toBe(TOTAL_MCAP_SOURCE_ESTIMATE);
    expect(est.totalSETMarketCapSource.startsWith('estimate')).toBe(true);
    // ลำดับเท่าเดิม · อัตราส่วนใหม่/เดิมเท่ากันทุกตัว
    const ratio = real.rows.map((x, i) => x.impactRaw / est.rows[i].impactRaw);
    expect(real.rows.map(x => x.ticker)).toEqual(est.rows.map(x => x.ticker));
    expect(ratio[0]).toBeCloseTo(ratio[1], 12);
  });
});

describe('parseInvestorTypeSummary', () => {
  it('ไม่มีข้อมูล = no_data', () => {
    expect(parseInvestorTypeSummary({ oneday: { investors: [] } })).toEqual({ error: 'no_data' });
    expect(parseInvestorTypeSummary(null)).toEqual({ error: 'no_data' });
  });
});
