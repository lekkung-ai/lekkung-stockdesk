import { describe, expect, it } from 'vitest';
import { basisStale, buildBasis, dividend12m, dividendYears, ratioSeries, stats } from './valuationHistory';

const row = (type: string, pts: [string, number][], currencyCode = 'THB') => ({ meta: { type: [type] }, [type]: pts.map(([asOfDate, raw]) => ({ asOfDate, currencyCode, reportedValue: { raw } })) });
const Y: [string, number][] = [['2024-12-31', 100], ['2025-12-31', 200]];
const Q: [string, number][] = [['2025-09-30', 40], ['2025-12-31', 50], ['2026-03-31', 60], ['2026-06-30', 70], ['2026-09-30', 80]];
const all = (s: [string, number][]) => s.map(([d]) => [d, 10] as [string, number]);

describe('valuationHistory', () => {
  const b = buildBasis([row('annualNetIncome', Y), row('annualOrdinarySharesNumber', all(Y)), row('annualStockholdersEquity', Y), row('quarterlyNetIncome', Q), row('quarterlyOrdinarySharesNumber', all(Q)), row('quarterlyStockholdersEquity', Q)]);
  it('งบปีเริ่มใช้หลัง 60 วัน · TTM จาก 4 ไตรมาสติดกัน', () => {
    expect(b.find(x => x.from === '2026-03-01')?.eps).toBe(20);
    expect(b.find(x => x.from === '2026-05-15')?.eps).toBeNull();
    expect(b.find(x => x.from === '2026-08-14')?.eps).toBe(22);
    expect(b[b.length - 1]).toEqual({ from: '2026-11-14', eps: 26, bvps: 8 });
  });
  it('ใช้ค่าที่รู้ ณ วันนั้น', () => {
    const p = ratioSeries([{ time: '2025-01-15', close: 100 }, { time: '2025-04-01', close: 100 }, { time: '2026-05-20', close: 100 }], b, 'eps');
    expect(p.map(x => x.value)).toEqual([10, 5]);
  });
  it('งบสกุลอื่น → ว่าง · แตกพาร์ → ตัดช่วงก่อนหน้า', () => {
    expect(buildBasis([row('annualNetIncome', Y, 'USD'), row('annualOrdinarySharesNumber', all(Y))])).toEqual([]);
    expect(buildBasis([row('annualNetIncome', Y), row('annualOrdinarySharesNumber', [['2024-12-31', 1], ['2025-12-31', 10]])])).toHaveLength(1);
  });
  it('สถิติ + ปันผลรายปี', () => {
    const p = Array.from({ length: 60 }, (_, i) => ({ time: `t${i}`, value: i + 1 }));
    expect(stats(p, 't59')).toMatchObject({ now: 60, median: 30.5, min: 1, max: 60 });
    expect(stats(p, 't60')).toBeNull();
    expect(stats(p.slice(0, 51), 't50')).toBeNull();
    expect(dividendYears([{ date: '2025-05-06', amount: 1 }, { date: '2026-04-30', amount: 1 }, { date: '2026-09-01', amount: 0.5 }])).toEqual([{ year: 2026, total: 1.5, times: 2 }, { year: 2025, total: 1, times: 1 }]);
  });
  it('ปันผล 12 เดือนล่าสุด', () => {
    const at = (d: string) => Date.parse(d);
    const kbank = [{ date: '2025-09-10', amount: 2 }, { date: '2026-04-21', amount: 12 }, { date: '2026-09-09', amount: 2 }];
    expect(dividend12m(kbank, at('2027-01-02'))).toEqual({ total: 14, times: 2 });
    const cpall = [{ date: '2025-05-06', amount: 1.35 }, { date: '2026-04-30', amount: 1.65 }];
    expect(dividend12m(cpall, at('2026-05-02'))).toEqual({ total: 1.65, times: 1 }); // XD เร็วกว่าปีก่อน ไม่นับสองรอบ
    expect(dividend12m(cpall, at('2028-01-01'))).toEqual({ total: 0, times: 0 });
    expect(dividend12m([], at('2027-01-02'))).toEqual({ total: 0, times: 0 });
  });
  it('งบค้างเกิน 115 วัน = เก่า', () => {
    const b = [{ from: '2026-08-14', eps: 1, bvps: 1 }], at = (d: string) => Date.parse(d);
    expect([basisStale(b, at('2026-11-14')), basisStale(b, at('2027-01-02')), basisStale([], 0)]).toEqual([false, true, false]);
  });
});
