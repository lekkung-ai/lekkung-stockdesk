import { describe, expect, it } from 'vitest';
import { STATEMENT_TYPES, buildStatements, periodLabel, yearAgoIndex, yoy } from './statements';

const row = (type: string, pts: [string, number][]) => ({ meta: { type: [type] }, [type]: [null, ...pts.map(([asOfDate, raw]) => ({ asOfDate, currencyCode: 'THB', reportedValue: { raw } }))] });
const Q: [string, number][] = [['2025-09-30', 100], ['2026-06-30', 150], ['2026-09-30', 120]];

describe('statements', () => {
  it('ขอทั้งรายปีและรายไตรมาส ไม่ซ้ำ', () => {
    expect(new Set(STATEMENT_TYPES).size).toBe(STATEMENT_TYPES.length);
    expect(STATEMENT_TYPES).toContain('quarterlyInvestingCashFlow');
  });
  const s = buildStatements([row('quarterlyOperatingRevenue', Q), row('quarterlyGrossProfit', Q.map(([d, v]) => [d, v / 2])), row('quarterlyNetIncome', [['2025-09-30', -5], ['2026-06-30', 15], ['2026-09-30', 12]]), row('quarterlyInventory', [['2024-01-31', 1]])]);
  it('ช่องหลักว่าง → ใช้ช่องสำรอง · งวดใหม่อยู่ซ้าย · งวดโดดถูกตัด', () => {
    expect(s.quarterly.periods).toEqual(['2026-09-30', '2026-06-30', '2025-09-30']);
    expect(s.quarterly.rows.revenue).toEqual([120, 150, 100]);
    expect(s.quarterly.rows.netMargin![0]).toBeCloseTo(10);
    expect(s.quarterly.rows.inventory).toBeUndefined();
    expect(s.annual.periods).toEqual([]);
    expect(s.currency).toBe('THB');
  });
  it('YoY เทียบไตรมาสเดียวกันปีก่อน · ฐานติดลบไม่คิด %', () => {
    expect(yearAgoIndex(s.quarterly.periods, 0)).toBe(2);
    expect(yoy(s.quarterly, 'revenue', 0)).toBeCloseTo(20);
    expect(yoy(s.quarterly, 'revenue', 1)).toBeNull();
    expect(yoy(s.quarterly, 'net', 0)).toBeNull();
  });
  it('หนี้สินรวม/ทุน ใช้ทุนรวมผู้ถือหุ้นส่วนน้อย (CPALL ก.ย. 69 = 1.90 ไม่ใช่ 4.39)', () => {
    const at = (v: number): [string, number][] => [['2026-09-30', v]];
    const b = buildStatements([row('quarterlyOperatingRevenue', at(252925)), row('quarterlyTotalAssets', at(988066)), row('quarterlyTotalLiabilitiesNetMinorityInterest', at(647852)), row('quarterlyStockholdersEquity', at(147554))]);
    expect(b.quarterly.rows.de![0]).toBeCloseTo(1.904, 3);
  });
  it('ป้ายงวด', () => {
    expect([periodLabel('2026-09-30', 'quarterly'), periodLabel('2025-12-31', 'annual'), periodLabel('2025-09-30', 'annual')]).toEqual(['ก.ย. 69', '2568', 'ก.ย. 2568']);
  });
});
