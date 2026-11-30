import { describe, expect, it } from 'vitest';
import { asPoints, nowTone, parseLukEvents, parseRcEvents, parseRs7Events, parseSummary, type LukEvent } from './rcEvents';
import {
  LUK_ALL, PAGE_SIZE, RS7_ALL, filterLuk, filterRs7, paginate, sortBars, sortLuk, sortRs7, summarizeLuk, summarizeRs7, type BarItem,
} from './rcFilter';
import { patternName, phaseName, triggerName } from './rcNames';
import fixture from './__fixtures__/rs7_consistent.json';

// fixture = ผลจริงของ report_card_events.py รันบนข้อมูลชุดเดียว (กลุ่ม by_pattern / by_phase คิดจากแถวเดียวกับ events)
const data = parseRcEvents({ ...fixture, luk: {} })!;
const rows = data.rs7.events!;

describe('events parsing', () => {
  it('อ่านแถวครบตามจำนวน · ตรง n_events', () => {
    expect(rows.length).toBe(data.rs7.buy!.all.n_events);
    expect(rows[0]).toHaveProperty('ticker');
  });
  it('ฟิลด์ที่ไม่ใช่ตัวเลข → null · แถวขาดฟิลด์บังคับถูกข้าม', () => {
    const t = { fields: ['date', 'ticker', 'pattern', 'status', 'r20'], rows: [['2026-01-01', 'AAA', 3, 'BREAKOUT', 'x'], ['2026-01-02', null, 3, 'BREAKOUT', 1], 'junk'] };
    const r = parseRs7Events(t)!;
    expect(r).toHaveLength(1);
    expect(r[0].r20).toBeNull();
    expect(r[0].set20).toBeNull();                                        // ฟิลด์ที่ไม่มีใน fields
  });
  it('ไม่ใช่ {fields, rows} → null', () => {
    expect(parseRs7Events(undefined)).toBeNull();
    expect(parseRs7Events({ fields: 'x', rows: [] })).toBeNull();
    expect(parseLukEvents([])).toBeNull();
  });
  it('luk events', () => {
    const t = { fields: ['date', 'symbol', 'setup', 'regime', 'entry', 'stop', 'stopped_entry_day', 'r10'], rows: [['2026-01-01', 'AAA', 'LONG_PULLBACK', 'LONG', 10, 9.5, true, 2.5], ['2026-01-01', 'BBB', 'LONG_PULLBACK', null, 'x', 9, 'no', null]] };
    const r = parseLukEvents(t)!;
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ symbol: 'AAA', stoppedEntryDay: true, stop: 9.5, rClose: null });
    expect(r[1]).toMatchObject({ regime: null, entry: null, stoppedEntryDay: null });
  });
  it('summary: ตรวจทีละฟิลด์ · เกรดแปลก → na · ไม่มี verdict → null', () => {
    expect(parseSummary({ detail: 'x' })).toBeNull();
    expect(parseSummary('x')).toBeNull();
    const s = parseSummary({ verdict: 'v', detail: 5, now: null, cards: [{ key: 'a', question: 'q', value: '1', grade: 'weird' }, { key: 'b' }, 7], grade_rules: ['r', 3] })!;
    expect(s.detail).toBeNull();
    expect(s.cards).toHaveLength(1);
    expect(s.cards[0]).toMatchObject({ grade: 'na', note: '', gradeLabel: '' });
    expect(s.gradeRules).toEqual(['r']);
  });
  it('ไฟล์ที่ยังไม่มีฟิลด์ใหม่ → events/summary เป็น null หน้าเดิมยังใช้ได้', () => {
    const d = parseRcEvents({ generated_at: 'x', rs7: { buy: { all: fixture.rs7.buy.all, by_pattern: [], by_phase: [] } }, luk: {} })!;
    expect(d.rs7.events).toBeNull();
    expect(d.rs7.summary).toBeNull();
    expect(d.luk.events).toBeNull();
    expect(d.luk.summary).toBeNull();
  });
});

describe('filterRs7', () => {
  it('ช่วงวันที่ (รวมวันขอบ)', () => {
    const dates = rows.map(r => r.date).sort();
    const mid = dates[Math.floor(dates.length / 2)];
    const a = filterRs7(rows, { ...RS7_ALL, from: mid });
    expect(a.length).toBeGreaterThan(0);
    expect(a.every(r => r.date >= mid)).toBe(true);
    const b = filterRs7(rows, { ...RS7_ALL, from: mid, to: mid });
    expect(b.every(r => r.date === mid)).toBe(true);
    expect(filterRs7(rows, { ...RS7_ALL, from: '2100-01-01' })).toHaveLength(0);
  });
  it('หลายรูปแบบ = รวมกัน · ช่วงตลาดหลายอัน', () => {
    const n1 = filterRs7(rows, { ...RS7_ALL, patterns: [3] }).length;
    const n2 = filterRs7(rows, { ...RS7_ALL, patterns: [7] }).length;
    expect(filterRs7(rows, { ...RS7_ALL, patterns: [3, 7] })).toHaveLength(n1 + n2);
    const pc = filterRs7(rows, { ...RS7_ALL, phases: ['C', 'B'] });
    expect(pc.every(r => r.phase === 'C' || r.phase === 'B')).toBe(true);
    expect(filterRs7(rows, { ...RS7_ALL, patterns: [3], phases: ['neutral'] }).every(r => r.pattern === 3 && r.phase === 'neutral')).toBe(true);
  });
  it('ไม่มีผล → ว่าง · ล้างตัวกรอง = ทั้งหมด', () => {
    expect(filterRs7(rows, { ...RS7_ALL, patterns: [99] })).toHaveLength(0);
    expect(filterRs7(rows, RS7_ALL)).toHaveLength(rows.length);
  });
});

describe('summarizeRs7 ตรงกับ by_pattern / by_phase', () => {
  const buy = data.rs7.buy!;
  it('กรองรูปแบบเดียว = by_pattern.d20', () => {
    for (const g of buy.by_pattern) {
      const s = summarizeRs7(filterRs7(rows, { ...RS7_ALL, patterns: [g.pattern as number] }));
      expect(s.n).toBe(g.n_events);
      expect(s.nDone).toBe(g.d20.n);
      expect(Math.round((s.avg as number) * 100) / 100).toBeCloseTo(g.d20.avg as number, 2);
      expect(Math.round((s.winPct as number) * 10) / 10).toBeCloseTo(g.d20.win_pct as number, 1);
      expect(Math.round((s.excess as number) * 100) / 100).toBeCloseTo(g.d20.excess_avg as number, 1)   // ปัดทศนิยมต่างกันได้ 0.01;
    }
  });
  it('กรองช่วงเดียว = by_phase.d20 · ทั้งหมด = all.d20', () => {
    for (const g of buy.by_phase) {
      const s = summarizeRs7(filterRs7(rows, { ...RS7_ALL, phases: [g.phase as string] }));
      expect(s.nDone).toBe(g.d20.n);
      expect(Math.round((s.avg as number) * 100) / 100).toBeCloseTo(g.d20.avg as number, 2);
    }
    const all = summarizeRs7(rows);
    expect(all.n).toBe(buy.all.n_events);
    expect(Math.round((all.avg as number) * 100) / 100).toBeCloseTo(buy.all.d20.avg as number, 2);
  });
  it('ว่าง → ค่า null ไม่ใช่ NaN', () => {
    expect(summarizeRs7([])).toEqual({ n: 0, nDone: 0, winPct: null, avg: null, setAvg: null, excess: null });
  });
});

describe('sort / paginate', () => {
  it('เรียงใหม่ → เก่า', () => {
    const s = sortRs7(rows);
    for (let i = 1; i < s.length; i++) expect(s[i - 1].date >= s[i].date).toBe(true);
  });
  it('แบ่งหน้า 30 แถว · หน้าเกินช่วงถูกหนีบ', () => {
    const r = Array.from({ length: 65 }, (_, i) => i);
    expect(PAGE_SIZE).toBe(30);
    expect(paginate(r, 1).rows).toHaveLength(30);
    expect(paginate(r, 3).rows).toHaveLength(5);
    expect(paginate(r, 9)).toMatchObject({ page: 3, pages: 3 });
    expect(paginate([], 1)).toMatchObject({ page: 1, pages: 1, rows: [] });
  });
  it('แท่ง: เรียง win มาก → น้อย · ไม่มีค่าท้ายสุด', () => {
    const it = (key: string, win: number | null): BarItem => ({ key, label: key, win, avg: 0, n: 1, small: false });
    expect(sortBars([it('a', 20), it('b', null), it('c', 70), it('d', 55)]).map(x => x.key)).toEqual(['c', 'd', 'a', 'b']);
  });
});

describe('Luk filter / summary', () => {
  const mk = (date: string, symbol: string, o: Partial<LukEvent> = {}): LukEvent => ({
    date, symbol, setup: 'LONG_PULLBACK', regime: 'LONG', entry: 10, stop: 9.5, stoppedEntryDay: false, rClose: 0, r5: 1, r10: 2, rStop: 1, source: 'live', ...o,
  });
  const L = [mk('2026-01-01', 'A'), mk('2026-01-02', 'B', { stoppedEntryDay: true, r10: -3, regime: 'DEFENSIVE' }),
    mk('2026-01-03', 'C', { setup: 'EPISODIC_PIVOT', r10: null }), mk('2026-01-03', 'D', { stoppedEntryDay: null, regime: null })];
  it('regime / setup / stop / ช่วงวันที่', () => {
    expect(filterLuk(L, { ...LUK_ALL, regimes: ['DEFENSIVE'] }).map(r => r.symbol)).toEqual(['B']);
    expect(filterLuk(L, { ...LUK_ALL, setups: ['EPISODIC_PIVOT'] }).map(r => r.symbol)).toEqual(['C']);
    expect(filterLuk(L, { ...LUK_ALL, stop: 'hit' }).map(r => r.symbol)).toEqual(['B']);
    expect(filterLuk(L, { ...LUK_ALL, stop: 'miss' }).map(r => r.symbol)).toEqual(['A', 'C']);     // null (ไม่รู้) ไม่นับเป็นไม่โดน
    expect(filterLuk(L, { ...LUK_ALL, from: '2026-01-02', to: '2026-01-02' }).map(r => r.symbol)).toEqual(['B']);
    expect(filterLuk(L, { ...LUK_ALL, regimes: ['SHORT'] })).toHaveLength(0);
  });
  it('สรุป: ชนะ/เฉลี่ยจากแถวที่ครบ · โดน stop จากแถวที่รู้ค่า', () => {
    const s = summarizeLuk(L);
    expect(s).toMatchObject({ n: 4, nDone: 3 });
    expect(s.winPct).toBeCloseTo((2 / 3) * 100);                          // A +2, B −3, D +2
    expect(s.avg).toBeCloseTo(1 / 3);
    expect(s.stopPct).toBeCloseTo(100 / 3);                               // 1 จาก 3 แถวที่รู้ค่า
    expect(sortLuk(L).map(r => r.symbol)).toEqual(['C', 'D', 'B', 'A']);
    expect(summarizeLuk([])).toEqual({ n: 0, nDone: 0, winPct: null, avg: null, stopPct: null });
  });
});

describe('ชื่อภาษาคน / helper', () => {
  it('ชื่อรูปแบบ สถานะ ช่วง', () => {
    expect(patternName(1)).toBe('นำก่อนตลาดทำ low');
    expect(patternName(7)).toBe('ล้มแล้วตั้งใหม่');
    expect(triggerName('PIVOT_RECLAIM')).toBe('กลับขึ้นเหนือจุดซื้อเดิม');
    expect(phaseName('neutral')).toBe('ไม่อยู่ช่วงไหน');
    expect(patternName(9)).toBe('รูปแบบ 9');
  });
  it('หน่วยจุด + สีแถบ now', () => {
    expect(asPoints('+2.2%')).toBe('+2.2 จุด');
    expect(nowTone('วันนี้ดัชนีอยู่ช่วง A ก่อนจุดต่ำ')).toBe('red');
    expect(nowTone('วันนี้ดัชนีอยู่ช่วง C ขาขึ้น')).toBe('green');
    expect(nowTone('วันนี้ regime = SHORT — x')).toBe('red');
    expect(nowTone('วันนี้ regime = LONG')).toBe('green');
    expect(nowTone(null)).toBe('gray');
  });
});
