import { describe, expect, it } from 'vitest';
import fixture from './fixtures/tomorrowPlan.2026-12-29.json';
import type { DailyReport } from './dailyReport';
import { buildPlan, nextTradingDay, splitNames, styleOf, toEntryPct, type PlanInputs } from './tomorrowPlan';

const inMap = new Set(fixture.inMap), funds = new Set(fixture.funds);
const REAL: PlanInputs = {
  report: fixture.report as unknown as DailyReport,
  sepaScan: fixture.sepaScan,
  adtv: fixture.adtv,
  isStock: t => inMap.has(t) && !funds.has(t),
  // LH, CPALL = แถวจริง 29 ธ.ค. (CPALL กรอบกว้างเกิน 20%) · MAJOR = ตัวอย่างห่างขอบบนเกิน 3%
  breakout: [
    { Ticker: 'LH', Price: 3.74, Box_Low: 3.36, 'Box_High(Break)': 3.77, To_Break: '0.86%', Box_Width: '12.21%' },
    { Ticker: 'CPALL', Price: 51.75, Box_Low: 42.25, 'Box_High(Break)': 51.75, To_Break: '0.0%', Box_Width: '22.49%' },
    { Ticker: 'MAJOR', Price: 9.8, Box_Low: 8.5, 'Box_High(Break)': 10.12, To_Break: '3.14%', Box_Width: '19%' },
  ],
};

describe('แผนพรุ่งนี้ จากสแกนจริง 29 ธ.ค. 2026', () => {
  const plan = buildPlan(REAL);

  it('2 ส่วนตามสูตรที่ให้ราคา · ราคาทุกตัวบอกว่าคืออะไร · Breakout ใช้เกณฑ์ปุ่มเดิม + ห่างไม่เกิน 3%', () => {
    expect(plan.rows.filter(r => styleOf(r) === 'breakout').map(r => [r.ticker, r.entry, r.entryKind, r.stop, r.stopKind])).toEqual([['LH', 3.77, 'ขอบบนกรอบ', 3.5, 'จำกัดขาดทุน −7%']]);
    expect(plan.rows.filter(r => styleOf(r) === 'hold')).toHaveLength(9);
    expect(plan.rows.find(r => r.ticker === 'NSL')).toMatchObject({ entryKind: 'High รอบปี', stopKind: null });
    expect(plan.rows.find(r => r.ticker === 'III')).toMatchObject({ entryKind: 'pivot', stopKind: 'จำกัดขาดทุน −7%' });
  });
  it('แยกกลุ่มรอยืนยัน: Stage ที่ยืนยันยังไม่ใช่ขาขึ้น · รวมสองกลุ่ม = ชุดเดิม ลำดับเดิม · ไม่มีข้อมูล Stage = ไม่แยก', () => {
    const w = (Stage_Pending: string, Stage_Pending_Days: number) => ({ Stage_Confirmed: 'Warning', Stage_Pending, Stage_Pending_Days });
    const split = buildPlan({ ...REAL, stage: { HANA: w('Bull', 1), PSL: w('Bull', 2), AAI: w('S.Bull', 2), BCH: { Stage_Confirmed: 'Bear' }, NSL: { Stage_Confirmed: 'Bull' } } });
    expect(split.waiting.map(r => [r.ticker, r.wait])).toEqual([['HANA', 'รอยืนยัน Bull 1/3'], ['PSL', 'รอยืนยัน Bull 2/3'], ['AAI', 'รอยืนยัน S.Bull 2/3'], ['BCH', 'Stage Bear']]);
    const waits = new Set(split.waiting.map(r => r.ticker));
    expect(split.rows.map(r => r.ticker)).toEqual(plan.rows.map(r => r.ticker).filter(t => !waits.has(t)));
    expect(plan.waiting).toEqual([]);
  });
  it('ใกล้จุดเข้า 10 ตัว ไม่มี Daytrade: ราคา / ต้องผ่าน / อีก / ออก / สูตรที่ให้ราคา', () => {
    expect(plan.rows.map(r => [r.ticker, r.close, r.entry, r.away.toFixed(1), r.stop, r.from[0].key])).toEqual([
      ['NSL', 24.7, 24.8, '0.4', null, 'growth'],
      ['LH', 3.74, 3.77, '0.8', 3.5, 'breakout'],
      ['HANA', 45.4, 46.2, '1.7', 42.75, 'sepa'],
      ['CBG', 66.25, 67.75, '2.2', null, 'growth'],
      ['PSL', 8.9, 9.14, '2.6', 8.5, 'sepa'],
      ['AAI', 4.2, 4.34, '3.2', 4.02, 'sepa'],
      ['III', 4.62, 4.78, '3.3', 4.44, 'sepa'],
      ['TKN', 5.28, 5.48, '3.6', 5.05, 'sepa'],
      ['HTECH', 4.74, 4.94, '4.0', 4.58, 'sepa'],
      ['BCH', 11.35, 11.95, '5.0', 11.1, 'sepa'],
    ]);
  });

  it('ไม่มีกองทุน / ไม่มีจุดเข้า / สภาพคล่องต่ำ', () => {
    for (const t of ['VAYU1', 'TTW', 'PLAT']) expect(plan.rows.some(r => r.ticker === t)).toBe(false);
  });

  it('เข้าใหม่ / หลุด และวันทำการถัดไป', () => {
    expect([...plan.changes.sepa!.added].sort()).toEqual(['AAI', 'BCH', 'HANA', 'III', 'KCE', 'RCL']);
    expect([...plan.changes.growth!.added].sort()).toEqual(['BDMS', 'CENTEL', 'COM7', 'CREDIT', 'MC', 'SIS', 'TFG']);
    expect([...plan.changes.growth!.dropped].sort()).toEqual(['KCG', 'KGI', 'MGC']);
    expect(plan.nextDay).toBe('2026-12-30');
  });

  it('ป้ายสูตร: ติดทั้ง SEPA + Growth', () => {
    const cbg = plan.rows.find(r => r.ticker === 'CBG')!;
    expect(cbg.from.map(f => f.key)).toEqual(['growth', 'sepa']);
    expect(cbg.both).toBe(true);
    expect(plan.rows.find(r => r.ticker === 'HANA')!.from[0].isNew).toBe(true);
    expect(plan.rows.find(r => r.ticker === 'LH')!.events).toBeNull();   // ไม่อยู่ในแหล่งที่มีข่าว = ไม่แสดง ไม่ใช่ "—"
  });
});

const bo = (o = {}) => ({ Ticker: 'AAA', Price: 10, Box_Low: 9, 'Box_High(Break)': 10.2, To_Break: '1.96%', Box_Width: '13%', ...o });
const se = (o = {}) => ({ Ticker: 'AAA', status: 'stay', Price: 10, RS_Rating: 90, '%_From_High': '-5%', 'ADTV(MB)': 20, VCP_Contracting: true, VCP_T: 2, VCP_Pivot: 10.4, VCP_ToPivot: 3.8, VCP_Footprint: '9W 13/4 2T', price_stale: false, events: [], ...o });
const gr = (o = {}) => ({ ticker: 'AAA', status: 'stay', close: 10, high_52w: 10.1, pct_from_52w_high: -1, price_stale: false, events: [], ...o });
const run = (o: { b?: object[]; s?: object[]; g?: object[]; adtv?: number; stock?: boolean; scan?: PlanInputs['sepaScan'] }) => buildPlan({
  report: { date: '2026-12-30', daytrade: { page: '/x', rows: [], dropped: [] }, sepa: { page: '/x', rows: o.s ?? [], prev_rows: [], dropped: [] }, growth: { page: '/x', rows: o.g ?? [], dropped: [] } } as unknown as DailyReport,
  sepaScan: o.scan ?? [{ Ticker: 'AAA', VCP_Pivot: 10.4, VCP_Stop: 9.67 }],
  breakout: o.b ?? [],
  adtv: { AAA: o.adtv ?? 20 },
  isStock: () => o.stock ?? true,
}).rows;

describe('กติกาการรวมแถว', () => {
  it('อีก % = (ต้องผ่าน − ปิด) ÷ ต้องผ่าน', () => {
    expect(toEntryPct(9.5, 10)).toBeCloseTo(5);
    expect(toEntryPct(10, 10)).toBe(0);
  });

  it('หลายสูตร: ราคา SEPA → Breakout → Growth หุ้นละแถวเดียว · จุดออกมาจากสูตรเดียวกับจุดเข้า', () => {
    const [a, ...rest] = run({ s: [se()], b: [bo()], g: [gr()] });
    expect(rest).toEqual([]);
    expect([a.entry, a.stop, a.from.map(f => f.key)]).toEqual([10.4, 9.67, ['sepa', 'breakout', 'growth']]);
    const [b] = run({ b: [bo()], g: [gr()] });
    expect([b.entry, b.stop]).toEqual([10.2, 9.48]); // 10.2 × 0.93 = 9.486 → ช่องละ 0.02
  });

  it('Breakout ใช้ขอบบนจริงบนกราฟ: ราคา ระยะ เส้น −7% · ไฟล์เก่าไม่มีฟิลด์ = ≈ ราคาเดิม', () => {
    const [a] = run({ b: [bo({ Box_Low_Real: 9.1, Box_High_Real: 10.3 })] });
    expect([a.entry, a.stop, a.approx]).toEqual([10.3, 9.56, false]); // 9.579 → 9.56
    expect(a.away).toBeCloseTo(2.913, 2);
    expect(a.why[0]).toContain('9.10–10.30');
    expect(run({ b: [bo({ Box_Low_Real: null, Box_High_Real: null })] })[0]).toMatchObject({ entry: 10.2, approx: true });
    expect(run({ b: [bo({ Box_High_Real: 10.4 })] })).toEqual([]); // ในไฟล์ห่าง 1.96% แต่บนกราฟ 3.8%
    expect(run({ s: [se()], b: [bo()] })[0].approx).toBe(false);   // ราคามาจาก SEPA
  });

  it('สูตรที่ให้ราคาไม่มีจุดออก → "—" ไม่ยืมของสูตรอื่น', () => {
    const [a] = run({ s: [se()], b: [bo()], scan: [] });
    expect([a.entry, a.stop]).toEqual([10.4, null]);
    const [b] = run({ s: [se()], scan: [{ Ticker: 'AAA', VCP_Pivot: 11, VCP_Stop: 10.2 }] }); // sepa.json คนละรอบ
    expect(b.stop).toBeNull();
    const [c] = run({ b: [bo({ To_Break: '3.1%' })], g: [gr()] }); // Breakout ห่างเกิน 3% → ราคา Growth ไม่มีจุดออก
    expect([c.entry, c.stop, c.from.map(f => f.key)]).toEqual([10.1, null, ['growth', 'breakout']]);
  });

  it('ตัดออก: ราคาค้าง · สภาพคล่อง · ไม่ใช่หุ้นใน sector_map · จุดเข้าต่ำกว่าราคาหรือไม่มี', () => {
    expect(run({ g: [gr({ price_stale: true })] })).toEqual([]);
    expect(run({ b: [bo({ Box_Width: '20.1%' })] })).toEqual([]);
    expect(run({ b: [bo()], adtv: 4.9 })).toEqual([]);
    expect(run({ b: [bo()], stock: false })).toEqual([]);
    expect(run({ b: [bo({ 'Box_High(Break)': 9.9 })] })).toEqual([]);
    expect(run({ b: [bo({ 'Box_High(Break)': null })] })).toEqual([]);
    expect(run({ g: [gr({ pct_from_52w_high: -3.1 })] })).toEqual([]);
  });

  it('ข้อมูลหายทั้งไฟล์หรือทั้งส่วนแล้วไม่พัง', () => {
    const none = { sepaScan: [], adtv: {}, isStock: () => true };
    const empty = buildPlan({ ...none, report: null });
    expect([empty.rows, empty.date, empty.nextDay]).toEqual([[], null, null]);
    expect(empty.changes).toEqual({ sepa: null, growth: null, daytrade: null, stage: null });
    const nulls = { date: '2026-12-30', calendar: null, daytrade: null, growth: null, sepa: null, market_stage: null } as unknown as DailyReport;
    expect(buildPlan({ ...none, report: nulls }).rows).toEqual([]);
  });

  it('ก่อนวันหยุดขึ้นวันทำการจริง: 30 ธ.ค. → 4 ม.ค.', () => {
    expect(nextTradingDay('2026-12-30')).toBe('2027-01-04');
    const report = { date: '2026-12-30', calendar: { next_trading_day: '2027-01-04' } } as unknown as DailyReport;
    expect(buildPlan({ report, sepaScan: [], adtv: {}, isStock: () => true }).nextDay).toBe('2027-01-04');
  });

  it('เกิน 8 ชื่อย่อ', () => {
    const n = Array.from({ length: 10 }, (_, i) => `T${i}`);
    expect(splitNames(n).more).toEqual(['T8', 'T9']);
    expect(splitNames(n.slice(0, 8)).more).toEqual([]);
  });
});

it('วันถัดไปในไฟล์ตรงวันหยุด SET → ใช้วันทำการจริง', () => {
  const at = (date: string, next: string) => buildPlan({ report: { date, calendar: { next_trading_day: next } } as unknown as DailyReport, sepaScan: [], adtv: {}, isStock: () => true }).nextDay;
  expect(at('2026-12-30', '2026-12-31')).toBe('2027-01-04');
  expect(at('2026-12-29', '2026-12-30')).toBe('2026-12-30');
});
