import { describe, expect, it } from 'vitest';
import { buildDesk, inFilter, isNewFor, linePath, monthMarks, relativeToSet, signed, yTicks, LEKKUNG_ID, type DeskRaw } from './scanDesk';

const DATES = ['2026-12-17', '2026-12-18', '2026-12-21'];
const stock = (v: number) => ({ name: 'Carabao Group Public Company Limited', close: 66, chg: 1.54, value_mb: v, pe: 30.3, high52: 67.75, closes: [60, null, 66], ema50: [55, 56, 57] });
const raw = (over: Partial<DeskRaw> = {}): DeskRaw => ({
  tv: {
    generated_at: '2026-12-21T18:06:00+07:00', trade_date: '2026-12-21', dates: DATES, set_close: [1400, 1410, 1420],
    scans: {
      th_efin_formula: { label: 'eFin', desc: 'รายได้โต', ok: true, total: 1, tickers: ['CBG'] },
      th_52w_high: { label: '52W high', ok: false, total: null, tickers: ['ZZZ'] },
      new_scan: { label: 'สูตรใหม่', ok: true, total: 1, tickers: ['BIG'] },
    },
    stocks: { CBG: stock(200), BIG: stock(900), LEK: stock(5) },
  },
  history: { scans: { th_efin_formula: { '2026-12-17': { src: 'efin', tickers: ['CBG'] }, '2020-01-01': { src: 'efin', tickers: ['CBG'] } } } },
  lekkungDiff: { previousDate: '2026-12-18', currentDate: '2026-12-21', newTickers: ['LEK'] },
  lekkung: { generated_at: '2026-12-21T18:05:00+07:00', data: [{ Ticker: 'CBG' }, { Ticker: 'LEK' }] },
  combined: { generated_at: '2026-12-21T18:05:00+07:00', data: [{ ticker: 'CBG', rs_score: 98, sepa: true, stage: 'Bull' }] },
  marketStage: [{ Ticker: 'CBG', Stage: 'S.Bull', Stage_Confirmed: 'Bull', Bar_Count: 1, Bar_Count_Confirmed: 9, 'ADTV(MB)': 250 }],
  ...over,
});

describe('buildDesk', () => {
  it('รวมสูตร เรียงตามจำนวนสูตรแล้วมูลค่า และใช้ Stage ยืนยัน', () => {
    const d = buildDesk(raw())!;
    expect(d.scans.map(s => s.label)).toEqual(['eFin', 'Lekkung Daytrade', '52W high', 'สูตรใหม่']);
    expect(d.scans[0].rule).toBe('รายได้โต');
    expect(d.stocks.map(s => s.ticker)).toEqual(['CBG', 'BIG', 'LEK']);
    expect(d.stocks[0]).toMatchObject({ name: 'Carabao Group', scans: ['th_efin_formula', LEKKUNG_ID], rs: 98, stage: 'Bull', stageDays: 9, adtvMb: 250, otherScans: ['SEPA'], efinDays: [0, 2] });
  });
  it('สูตรที่ล้มไม่ให้หุ้น และบอก ok=false', () => {
    const d = buildDesk(raw())!;
    expect(d.scans.find(s => s.id === 'th_52w_high')!.ok).toBe(false);
    expect(d.stocks.some(s => s.ticker === 'ZZZ')).toBe(false);
  });
  it('lekkung_daytrade ของวันอื่นถือว่าไม่สำเร็จ ไม่ปนข้ามวัน', () => {
    const d = buildDesk(raw({ lekkung: { generated_at: '2026-12-18T18:05:00+07:00', data: [{ Ticker: 'LEK' }] } }))!;
    expect(d.scans.find(s => s.id === LEKKUNG_ID)!.ok).toBe(false);
    expect(d.stocks.some(s => s.ticker === 'LEK')).toBe(false);
  });
  it('ไฟล์อื่นหายยังแสดงได้ · ไม่มี tv_scans = null', () => {
    const d = buildDesk(raw({ history: null, combined: null, marketStage: null, lekkung: null }))!;
    expect(d.stocks[0]).toMatchObject({ rs: null, stage: null, adtvMb: null });
    expect(buildDesk(raw({ tv: null }))).toBeNull();
  });
});

describe('ป้าย NEW', () => {
  const newIn = (days: unknown, t: string) =>
    buildDesk(raw({ history: { scans: { th_efin_formula: days } } }))!.stocks.find(s => s.ticker === t)!.newIn;
  const day = (src: string, ...tickers: string[]) => ({ src, tickers });
  it('ติดวันนี้ ไม่ติดวันก่อนหน้าจากแหล่งเดียวกัน', () => {
    expect(newIn({ '2026-12-18': day('tv', 'BA') }, 'CBG')).toEqual(['th_efin_formula']);
    expect(newIn({ '2026-12-18': day('tv', 'CBG') }, 'CBG')).toEqual([]);
  });
  it('ไม่เทียบ tv กับ efin · ไม่นับผลของวันนี้เอง · ไม่มีวันให้เทียบ = ไม่ขึ้น', () => {
    expect(newIn({ '2026-12-18': day('efin', 'BA'), '2026-12-21': day('tv', 'BA') }, 'CBG')).toEqual([]);
    expect(newIn({ '2026-12-17': day('tv', 'CBG'), '2026-12-18': day('efin', 'BA') }, 'CBG')).toEqual([]);
    expect(newIn(null, 'CBG')).toEqual([]);
  });
  it('Lekkung Daytrade ใช้ไฟล์ diff เดิม เฉพาะที่เป็นวันเดียวกัน', () => {
    expect(newIn(null, 'LEK')).toEqual([LEKKUNG_ID]);
    const old = buildDesk(raw({ lekkungDiff: { previousDate: '2026-12-17', currentDate: '2026-12-18', newTickers: ['LEK'] } }))!;
    expect(old.stocks.find(s => s.ticker === 'LEK')!.newIn).toEqual([]);
  });
  it('กรองสูตรเดียว = ป้ายของสูตรนั้น', () => {
    const s = { ...buildDesk(raw())!.stocks[0], newIn: [LEKKUNG_ID] };
    expect([isNewFor(s, 'all'), isNewFor(s, LEKKUNG_ID), isNewFor(s, 'th_efin_formula')]).toEqual([true, true, false]);
  });
});

describe('ตัวช่วย', () => {
  const s = buildDesk(raw())!.stocks[0];
  it('ตัวกรอง', () => {
    expect([inFilter(s, 'multi', new Set()), inFilter(s, 'saved', new Set(['CBG'])), inFilter(s, 'th_52w_high', new Set())]).toEqual([true, true, false]);
  });
  it('เทียบ SET', () => {
    expect(relativeToSet(s, [1400, 1410, 1420], 2)).toBeCloseTo(10 - 1.4286, 3);
    expect(relativeToSet(s, [1400, 1410, 1420], 63)).toBeNull();
  });
  it('กราฟ', () => {
    expect(linePath([1, null, 3], i => i, v => v)).toBe('M0.0 1.0L2.0 3.0');
    expect(yTicks(38, 68)).toEqual({ values: [40, 50, 60], digits: 0 });
    expect(monthMarks([...Array(20)].map((_, i) => (i < 10 ? '2026-11-02' : '2026-12-01'))).map(m => m.month)).toEqual([11, 12]);
  });
  it('เปอร์เซ็นต์', () => expect([signed(1.5), signed(-2), signed(0.001), signed(null)]).toEqual(['+1.50%', '−2.00%', '0.00%', '—']));
});
