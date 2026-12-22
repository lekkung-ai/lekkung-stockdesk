import { describe, expect, it } from 'vitest';
import fixture from './__fixtures__/lekkung_setups.json';
import { buildSeen, currentRound, newFromHits, pickSeen, splitSetups, type SeenInfo, type SeenRaw } from './firstSeen';
import { parseScanHits } from './historySummary/scanHits';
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
  it('สูตร TradingView: ทุกรอบ + ราคาจาก closes + จำนวนวันที่ติดในรอบ', () => {
    expect(s.efin.get('AAA')).toEqual({ rounds: [{ date: CAL[20], price: 60, days: 10 }] });
    expect(s.efin.get('BBB')).toEqual({ rounds: [{ date: CAL[0], price: null, days: 3 }, { date: CAL[25], price: 65, days: 5 }], since: true });
  });
  it('ติดตั้งแต่วันแรกที่เก็บข้อมูล = since · ไม่มีราคา = null · เพิ่งติดวันนี้ = 1 วัน', () => {
    expect(s.efin.get('CCC')).toEqual({ rounds: [{ date: CAL[0], price: null, days: 30 }], since: true });
    expect(s.efin.get('DDD')?.rounds).toMatchObject([{ date: DAY, days: 1 }]);
    expect(s.efin.get('DDD')?.since).toBeUndefined();
  });
  it('สูตรที่ดึงไม่สำเร็จไม่มีข้อมูล · ประวัติหาย / ผิดรูปไม่ throw', () => {
    expect(s.down).toBeUndefined();
    for (const h of [null, 'x', { scans: { efin: 5 } }]) expect(buildSeen(raw({ formulas: h, lekkung: { tickers: [5, { ticker: 'A' }] } }), desk(h), DAY).efin.get('AAA')).toMatchObject({ rounds: [{ date: DAY }], since: true });
    expect(buildSeen(raw(), null, null).sepa.size).toBe(0);
  });
  it('กลยุทธ์: วันเริ่มจาก setupStarts · หุ้นที่ไม่ติดแล้วไม่นับ', () => {
    expect(s.lekkung.get('AAA')).toEqual({ rounds: [{ date: CAL[20], price: 10, days: 3 }] });
    expect(s.lekkung.get('TWO')?.rounds).toEqual([{ date: CAL[2], price: 10, days: 1 }, { date: CAL[28], price: 11, days: 2 }]);
    expect(s.lekkung.get('OLD')).toBeUndefined();
    expect(s.lekkung.get('PRE')).toEqual({ rounds: [{ date: '2026-07-01', price: null, days: 2 }], atLeast: true });
    expect(s.lekkung.get('ST')?.since).toBe(true);
  });
  it('Lekkung Daytrade: กฎเดิม ห่างเกิน 7 วันปฏิทิน = เจอใหม่', () => {
    expect(currentRound(s[LEKKUNG_ID].get('AAA')!)).toMatchObject({ date: CAL[29], days: 1 });
    expect(s[LEKKUNG_ID].get('EDGE')).toMatchObject({ rounds: [{ date: CAL[4], days: 6 }], since: true });
  });
});

describe('scan_hits.json (VCP / RS-7 / PPBP)', () => {
  // จันทร์ 14 – จันทร์ 21 ธ.ค. · มี snapshot วันอาทิตย์และวันหยุดพิเศษ 16 ธ.ค. ที่ต้องตัดทิ้ง
  const D = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-20', '2026-12-21'];
  const H = parseScanHits({ scans: { vcp: { dates: D, hits: { A: [[0, 5], [1, 6]], B: [[5, 9], [6, 9]], C: [[3, 'x']] } }, bad: { dates: 'x' }, none: { dates: [] } } });
  it('ตัดวันที่ไม่ใช่วันทำการ · ผิดรูป / ไม่มีวัน = ไม่มีสแกนนั้น', () => {
    expect(Object.keys(H)).toEqual(['vcp']);
    expect(H.vcp.dates).toEqual(D.filter(d => d !== '2026-12-20' && d !== '2026-12-16'));
    expect(H.vcp.hits.get('B')).toEqual([{ date: '2026-12-21', price: 9 }]);
    expect(H.vcp.hits.get('C')).toEqual([{ date: '2026-12-17', price: null }]);
    for (const x of [null, [], 'x', { scans: 5 }]) expect(parseScanHits(x)).toEqual({});
  });
  const today = new Map([['A', 7], ['B', 10], ['N', 3]]), T = '2026-12-22';
  const s = buildSeen(raw(), null, T, H, { vcp: today, rs7: today });
  it('รวมผลวันนี้ · ติดตั้งแต่วันแรก = since · ไม่มีประวัติ = ไม่มี key', () => {
    expect(s.vcp.get('A')).toEqual({ rounds: [{ date: D[0], price: 5, days: 3 }], since: true });
    expect(s.vcp.get('B')).toEqual({ rounds: [{ date: '2026-12-21', price: 9, days: 2 }] });
    expect(s.vcp.get('N')).toEqual({ rounds: [{ date: T, price: 3, days: 1 }] });
    expect(s.rs7).toBeUndefined();
  });
  it('snapshot ของวันสแกนอยู่ในไฟล์แล้ว ไม่นับซ้ำ', () => {
    expect(buildSeen(raw(), null, '2026-12-21', H, { vcp: today }).vcp.get('B')).toEqual({ rounds: [{ date: '2026-12-21', price: 10, days: 1 }] });
  });
  it('ใหม่วันนี้ = ไม่ติดวันก่อนหน้า · ไม่มีวันให้เทียบ = null', () => {
    expect([...newFromHits(H.vcp, today, T)!]).toEqual(['A', 'N']);
    expect(newFromHits(undefined, today, T)).toBeNull();
    expect(newFromHits(H.vcp, today, D[0])).toBeNull();
  });
});

it('pickSeen: ปุ่มที่เลือก → ตัวที่ติดต่อเนื่องมานานสุด', () => {
  const i = (date: string): SeenInfo => ({ rounds: [{ date: '2026-11-01', price: 1, days: 1 }, { date, price: 1, days: 1 }] });
  const seen = { sepa: i('2026-12-10'), kell: i('2026-12-01') }, keys = ['sepa', 'kell', 'rs7'];
  const p = (sel: string) => { const x = pickSeen(seen, keys, sel)!; return [x.key, x.info && currentRound(x.info).date]; };
  expect(p('sepa')).toEqual(['sepa', '2026-12-10']);
  expect(p('rs7')).toEqual(['rs7', null]);
  for (const k of [ANY, MULTI, 'oneil']) expect(p(k)).toEqual(['kell', '2026-12-01']);
  expect(pickSeen({}, [], ANY)).toBeNull();
  expect(pickSeen({}, ['rs7'], ANY)).toEqual({ key: 'rs7', info: null });
});
