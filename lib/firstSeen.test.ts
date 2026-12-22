import { describe, expect, it } from 'vitest';
import fixture from './__fixtures__/lekkung_setups.json';
import { buildSeen, pickSeen, splitSetups, type SeenInfo, type SeenRaw } from './firstSeen';
import { buildDesk, LEKKUNG_ID } from './scanDesk';
import { ANY, MULTI } from './scannerView';

const CAL = Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10));
const at = (...i: number[]) => i.map(x => CAL[x]);

describe('splitSetups = split_setups (scripts/scan_setups.py)', () => {
  it('ตรงกับ setupStarts ของ lekkung_history.json ทุกหุ้น', () => {
    const all = Object.entries(fixture.tickers);
    expect(all.length).toBeGreaterThan(30);
    for (const [t, r] of all) {
      const hits = r.hits.map(i => fixture.calendar[i]);
      // รอบที่เริ่มก่อนช่วงของไฟล์: ในไฟล์มีแค่วันที่ติดวันแรกของช่วง
      const want = r.starts.map(s => (s < hits[0] ? hits[0] : s));
      expect([t, splitSetups(hits, fixture.calendar).map(s => s.start)]).toEqual([t, want]);
    }
  });
  it('หลุด 4 วัน = รอบเดิม · หลุด 5 วัน = รอบใหม่ · วันที่ไม่มีข้อมูลไม่นับ', () => {
    expect(splitSetups(at(0, 5), CAL)).toEqual([{ start: CAL[0], hits: 2 }]);
    expect(splitSetups(at(0, 6, 7), CAL)).toEqual([{ start: CAL[0], hits: 1 }, { start: CAL[6], hits: 2 }]);
    expect(splitSetups(at(0, 6), CAL.filter((_, i) => i !== 3))).toHaveLength(1);
    expect(splitSetups([], CAL)).toEqual([]);
  });
});

const DAY = CAL[29];
const tv = {
  trade_date: DAY, dates: CAL.slice(10), set_close: [],
  scans: { efin: { label: 'eFin', ok: true, tickers: ['AAA', 'BBB', 'CCC', 'DDD'] }, down: { label: 'ล้ม', ok: false, tickers: ['AAA'] } },
  stocks: Object.fromEntries(['AAA', 'BBB', 'CCC', 'DDD'].map(t => [t, { closes: CAL.slice(10).map((_, i) => 50 + i) }])),
};
const day = (i: number, tickers: string[], src = 'efin') => [CAL[i], { src, tickers }];
const history = { scans: { efin: Object.fromEntries(CAL.map((_, i) => day(i, [...(i >= 20 ? ['AAA'] : []), ...(i < 3 || i > 24 ? ['BBB'] : []), 'CCC'], i > 27 ? 'tv' : 'efin'))) } };
const rec = (ticker: string, hits: number[], setupStarts?: string[]) => ({ ticker, hitDates: at(...hits), setupStarts, closeByDate: Object.fromEntries(at(...hits).map((d, i) => [d, 10 + i])) });
const raw = (o: Partial<SeenRaw> = {}): SeenRaw => ({ sepa: null, kell: null, breakout: null, lekkung: null, oneil: null, daytrade: null, formulas: history, reportCard: null, ...o });
const desk = (h: unknown = history) => buildDesk({ tv, history: h, lekkung: { generated_at: `${DAY}T18:00:00+07:00`, data: [{ Ticker: 'AAA' }] }, lekkungDiff: null });

describe('buildSeen', () => {
  const s = buildSeen(raw({
    lekkung: { tickers: [rec('AAA', [20, 21, 29], at(20)), rec('OLD', [1, 2], at(1)), rec('PRE', [28, 29], ['2026-07-01']), rec('ST', [28, 29], ['2026-06-24']), rec('TWO', [2, 28, 29], at(2, 28))] },
    daytrade: { tickers: [rec('AAA', [5, 6, 20, 29]), rec('EDGE', [4, 8, 14, 20, 26, 29])] },
    reportCard: { scans: { lekkung_growth: { scan_range: { first_date: '2026-06-24' } } } },
  }), desk(), DAY);
  it('สูตร TradingView: รอบปัจจุบัน + ราคาจาก closes + จำนวนวันที่ติด', () => {
    expect(s.efin.get('AAA')).toEqual({ date: CAL[20], price: 60, days: 10, kind: 'first' });
    expect(s.efin.get('BBB')).toMatchObject({ date: CAL[25], days: 5, kind: 'again' });
  });
  it('ติดตั้งแต่วันแรกที่เก็บข้อมูล ≠ เจอครั้งแรก · ไม่มีราคา = null · เพิ่งติดวันนี้ = 1 วัน', () => {
    expect(s.efin.get('CCC')).toEqual({ date: CAL[0], price: null, days: 30, kind: 'since' });
    expect(s.efin.get('DDD')).toMatchObject({ date: DAY, days: 1, kind: 'first' });
  });
  it('สูตรที่ดึงไม่สำเร็จไม่มีข้อมูล · ประวัติหาย / ผิดรูปไม่ throw', () => {
    expect(s.down).toBeUndefined();
    for (const h of [null, 'x', { scans: { efin: 5 } }]) expect(buildSeen(raw({ formulas: h, lekkung: { tickers: [5, { ticker: 'A' }] } }), desk(h), DAY).efin.get('AAA')).toMatchObject({ date: DAY, kind: 'since' });
    expect(buildSeen(raw(), null, null).sepa.size).toBe(0);
  });
  it('กลยุทธ์: วันเริ่มจาก setupStarts · หุ้นที่ไม่ติดแล้วไม่นับ', () => {
    expect(s.lekkung.get('AAA')).toEqual({ date: CAL[20], price: 10, days: 3, kind: 'first' });
    expect(s.lekkung.get('TWO')).toMatchObject({ date: CAL[28], price: 11, days: 2, kind: 'again' });
    expect(s.lekkung.get('OLD')).toBeUndefined();
    expect(s.lekkung.get('PRE')).toEqual({ date: '2026-07-01', price: null, days: 2, kind: 'first', atLeast: true });
    expect(s.lekkung.get('ST')?.kind).toBe('since');
  });
  it('Lekkung Daytrade: กฎเดิม ห่างเกิน 7 วันปฏิทิน = เจอใหม่', () => {
    expect(s[LEKKUNG_ID].get('AAA')).toMatchObject({ date: CAL[29], days: 1, kind: 'again' });
    expect(s[LEKKUNG_ID].get('EDGE')).toMatchObject({ date: CAL[4], days: 6, kind: 'since' });
  });
});

it('pickSeen: สูตร → กลยุทธ์ → ตัวที่ติดมานานสุด', () => {
  const i = (date: string): SeenInfo => ({ date, price: 1, days: 1, kind: 'first' });
  const seen = { sepa: i('2026-12-10'), f1: i('2026-12-01'), f2: i('2026-12-20') };
  const F = [{ id: 'f1', label: 'F1' }, { id: 'f2', label: 'F2' }];
  const p = (formula: string | null, strategy: 'sepa' | 'rs7' | typeof ANY | null) => { const x = pickSeen(seen, { formula, strategy }, F); return x && [x.label, x.info?.date ?? null]; };
  expect(p('f2', 'sepa')).toEqual(['F2', '2026-12-20']);
  expect(p(null, 'sepa')).toEqual(['SEPA', '2026-12-10']);
  expect(p(null, 'rs7')).toEqual(['RS-7', null]);
  for (const f of [null, ANY, MULTI]) for (const k of [null, ANY] as const) expect(p(f, k)).toEqual(['F1', '2026-12-01']);
  expect(pickSeen({}, { formula: null, strategy: null }, F)).toBeNull();
});
