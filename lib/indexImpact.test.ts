import { describe, expect, it } from 'vitest';
import { computeIndexImpact, mergeStocks, SET100_SHARE_OF_SET, type SettradeStock } from './indexImpact';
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

describe('parseInvestorTypeSummary', () => {
  it('ไม่มีข้อมูล = no_data', () => {
    expect(parseInvestorTypeSummary({ oneday: { investors: [] } })).toEqual({ error: 'no_data' });
    expect(parseInvestorTypeSummary(null)).toEqual({ error: 'no_data' });
  });
});
