import { describe, expect, it } from 'vitest';
import {
  fmtDay, fmtDayRange, fmtPct, fmtPrice, fmtPriceShort, isHalted, lastCumDate, lastCumNote, listingCalc, niceNum, parseRatio, pickSummary, rightsExample, xrCalc, xwCalc,
} from './capitalCalc';
import { hasHolidayCalendar, isSetHoliday, isSetTradingDay } from './setHolidays';
import capitalFixture from './fixtures/capitalEvents.2026-11-26.json';
import { isAfterMarketClose, selectCapitalCard, tradingDaysAhead, tradingDaysBack, type CapitalEvent } from './capitalCalc';

// expected values: mock calendar-capital-v2 + the 2026-11-26 study (close = scan 25 Nov)
const near = (v: number | null | undefined, want: number, tol = 0.1) => {
  expect(v).not.toBeNull();
  expect(Math.abs((v as number) - want)).toBeLessThanOrEqual(tol);
};

describe('parseRatio', () => {
  it('reads Settrade ratios', () => {
    expect(parseRatio('5.500003 : 1')).toEqual({ old: 5.500003, new: 1 });
    expect(parseRatio('1 : 12,100')).toEqual({ old: 1, new: 12100 });
    expect(parseRatio('')).toBeNull();
    expect(parseRatio('0 : 1')).toBeNull();
  });
});

describe('xrCalc', () => {
  it('SOLAR 5.500003:1 @0.32, close 0.32', () => {
    const c = xrCalc({ ratio: '5.500003 : 1', exercise: 0.32, close: 0.32, allotShare: 261424000, upcoming: true })!;
    near(c.pctNew, 18.2); near(c.holdingIfSkip, 84.6); near(c.terp, 0.32, 0.0005); near(c.discountPct, 0);
    expect(Math.abs(c.oldShares! - 1437832744)).toBeLessThan(100);
    expect(c.warn).toBe(false);
  });
  it('B52 2:3 @0.15, close 0.16 → ⚠', () => {
    const c = xrCalc({ ratio: '2 : 3', exercise: 0.15, close: 0.16, allotShare: 1509420294, upcoming: true })!;
    near(c.pctNew, 150); near(c.holdingIfSkip, 40); near(c.terp, 0.154, 0.0005); near(c.terpChgPct, -3.75);
    expect(c.oldShares).toBe(1006280196);
    expect(c.warn).toBe(true);
  });
  it('past XR never warns; halted / no close → ratio numbers only', () => {
    expect(xrCalc({ ratio: '2 : 3', exercise: 0.15, close: 0.16, upcoming: false })!.warn).toBe(false);
    const h = xrCalc({ ratio: '2 : 3', exercise: 0.15, close: 0.16, upcoming: true, halted: true })!;
    expect(h.terp).toBeNull(); expect(h.discountPct).toBeNull(); near(h.pctNew, 150);
    expect(xrCalc({ ratio: '2 : 3', exercise: 0.15, close: null, upcoming: true })!.terp).toBeNull();
  });
});

describe('listingCalc', () => {
  it('KGEN PP 200M on 2,225.7M @1.35, close 2.02 → ⚠', () => {
    const c = listingCalc({ old: 2225726175, added: 200000000, price: 1.35, close: 2.02 })!;
    near(c.pctNew, 9.0); near(c.holderGainPct, 49.6); near(c.newShare, 8.2); expect(c.warn).toBe(true);
  });
  it('STPI RO above the market → no ⚠', () => {
    const c = listingCalc({ old: 1812272387, added: 27374050, price: 5.55, close: 4.28 })!;
    near(c.pctNew, 1.5); expect(c.discountPct!).toBeLessThan(0); expect(c.warn).toBe(false);
  });
  it('IROYAL W +25.2% / 13.6% below → ⚠', () => {
    const c = listingCalc({ old: 230000000, added: 58033232, price: 2.92, close: 3.38 })!;
    near(c.pctNew, 25.2); near(c.discountPct, 13.6); expect(c.warn).toBe(true);
  });
  it('RWI PP +33.3% → ⚠ · AJA CB +0.22% → no ⚠', () => {
    const r = listingCalc({ old: 915277061, added: 304929659, price: 0.2, close: 0.45 })!;
    near(r.pctNew, 33.3); expect(r.warn).toBe(true);
    const a = listingCalc({ old: 5755838869, added: 12626262, price: 0.099, close: 0.1 })!;
    near(a.pctNew, 0.22, 0.01); expect(a.warn).toBe(false);
  });
  it('ROH halted → no price numbers, no ⚠', () => {
    const c = listingCalc({ old: 938917233, added: 280000000, price: 0.6, close: 0.14, halted: true })!;
    expect(c.discountPct).toBeNull(); expect(c.holderGainPct).toBeNull(); expect(c.warn).toBe(false);
  });
});

describe('helpers', () => {
  it('isHalted reads news_flags mark labels', () => {
    expect(isHalted(['เครื่องหมาย SP'])).toBe(true);
    expect(isHalted(['เครื่องหมาย CB, SP, CS'])).toBe(true);
    expect(isHalted(['เครื่องหมาย H'])).toBe(true);
    expect(isHalted(['เครื่องหมาย CB', 'เครื่องหมาย NR'])).toBe(false);
  });
  it('xwCalc / formatting', () => {
    near(xwCalc('2 : 1')!.pctNewMax, 50);
    expect(xwCalc('1 : 12,100')).toBeNull(); // not shares : warrants
    expect(fmtPct(18.18)).toBe('+18.2%');
    expect(fmtPct(150)).toBe('+150%');
    expect(fmtPct(0.219)).toBe('+0.22%');
    expect(fmtPct(-3.75)).toBe('−3.8%');
    expect(fmtPrice(0.154)).toBe('0.154');
    expect(fmtPrice(5.5)).toBe('5.50');
  });
});

// ─── v3 ───

describe('v3 helpers', () => {
  it('lastCumDate = working day before xdate (Mon–Fri)', () => {
    expect(lastCumDate('2026-11-27')).toBe('2026-11-26'); // B52, Friday → Thursday
    expect(lastCumDate('2026-11-30')).toBe('2026-11-27'); // Monday → previous Friday
    expect(lastCumDate('2026-11-28')).toBe('2026-11-27'); // Saturday xdate (not real, still safe)
    expect(lastCumDate('2026-11-26')).toBe('2026-11-25'); // SOLAR
  });
  it('rightsExample: 10,000 shares', () => {
    const b = rightsExample({ ratio: '2 : 3', exercise: 0.15 })!;
    expect(b.rights).toBe(15000); expect(b.money).toBeCloseTo(2250, 6); expect(b.totalIfAll).toBe(25000); near(b.holdingIfSkip, 40);
    const s = rightsExample({ ratio: '5.500003 : 1', exercise: 0.32 })!;
    expect(s.rights).toBe(1818); expect(s.money).toBeCloseTo(581.76, 6); expect(Math.round(s.money!)).toBe(582);
    const w = rightsExample({ ratio: '2 : 1' })!;
    expect(w.rights).toBe(5000); expect(w.money).toBeNull();
    expect(rightsExample({ ratio: 'x' })).toBeNull();
  });
  it('niceNum keeps clean numbers, trims noisy decimals', () => {
    expect(niceNum(5.500003)).toBe('5.5');
    expect(niceNum(34.475238)).toBe('34.48');
    expect(niceNum(3.3533)).toBe('3.35');
    expect(niceNum(0.1714)).toBe('0.1714');
    expect(niceNum(2)).toBe('2');
    expect(niceNum(12100)).toBe('12,100');
  });
  it('fmtPriceShort: 3 decimals under 2 baht', () => {
    expect(fmtPriceShort(0.3031)).toBe('0.303');
    expect(fmtPriceShort(0.32)).toBe('0.32');
    expect(fmtPriceShort(0.3)).toBe('0.30');
    expect(fmtPriceShort(0.154)).toBe('0.154');
    expect(fmtPriceShort(2.02)).toBe('2.02');
    expect(fmtPriceShort(null)).toBe('—');
  });
  it('day labels', () => {
    expect(fmtDay('2026-11-27', '2026-11-26')).toBe('27 พ.ย.');
    expect(fmtDay('2027-01-15', '2026-11-26')).toBe('15 ม.ค. 70');
    expect(fmtDayRange('2027-01-15', '2027-01-21', '2026-11-26')).toBe('15–21 ม.ค. 70');
    expect(fmtDayRange('2026-12-30', '2027-01-05', '2026-11-26')).toBe('30 ธ.ค. – 5 ม.ค. 70');
  });
  it('pickSummary priority and fallback', () => {
    const today = '2026-11-26';
    expect(pickSummary({ lastCum: today, today, discountPct: 6, pctNew: 150 })).toEqual([{ kind: 'last_cum', urgent: true, days: 0 }, { kind: 'bigger' }]);
    expect(pickSummary({ lastCum: '2026-11-27', today, discountPct: -6.7, pctNew: 18 })).toEqual([{ kind: 'last_cum', days: 1 }, { kind: 'expensive' }]);
    expect(pickSummary({ lastCum: '2026-11-25', today, discountPct: -6.7, pctNew: 18.2 })).toEqual([{ kind: 'expensive' }]); // SOLAR on 26 Nov
    expect(pickSummary({ lastCum: '2026-11-25', today, discountPct: 6, pctNew: 150 })).toEqual([{ kind: 'bigger' }]);
    expect(pickSummary({ lastCum: '2026-12-10', today, discountPct: 0, pctNew: 10 })).toEqual([{ kind: 'example' }]);
  });
});

// ─── SET holidays (lib/setHolidays.ts, copied from data_engine tools/core/set_holidays.py) ───

describe('lastCumDate with SET holidays', () => {
  it('Dec 2026: 7 Dec (compensation), 10 Dec and 31 Dec are skipped', () => {
    expect(lastCumDate('2026-12-11')).toBe('2026-12-09'); // Fri after Constitution Day (Thu 10)
    expect(lastCumDate('2026-12-08')).toBe('2026-12-04'); // Tue → Mon 7 holiday, weekend → Fri 4
    expect(lastCumDate('2026-12-09')).toBe('2026-12-08');
    expect(lastCumDate('2026-12-30')).toBe('2026-12-29');
    expect(lastCumDate('2026-12-31')).toBe('2026-12-30'); // xdate itself a holiday: day before
  });
  it('old cases still hold', () => {
    expect(lastCumDate('2026-11-27')).toBe('2026-11-26');
    expect(lastCumDate('2026-11-30')).toBe('2026-11-27');
  });
  it('isSetTradingDay: weekdays minus holidays, incl. the special closure 16 Oct', () => {
    expect(isSetTradingDay('2026-12-10')).toBe(false);
    expect(isSetTradingDay('2026-12-07')).toBe(false);
    expect(isSetTradingDay('2026-12-08')).toBe(true);
    expect(isSetTradingDay('2026-12-05')).toBe(false); // Saturday
    expect(isSetTradingDay('2026-10-16')).toBe(false); // SPECIAL
    expect(isSetHoliday('2026-12-31')).toBe(true);
  });
  it('2027 (SET Calendar 2027): substitution days skipped, New Year crosses into 2026', () => {
    expect(hasHolidayCalendar(2027)).toBe(true);
    expect(lastCumDate('2027-01-04')).toBe('2026-12-30'); // Mon → Fri 1 Jan holiday → Thu 31 Dec holiday → Wed 30
    expect(lastCumNote('2027-01-04')).toBeNull();
    const set2027 = ['2027-01-01', '2027-02-22', '2027-04-06', '2027-04-13', '2027-04-14', '2027-04-15',
      '2027-05-03', '2027-05-04', '2027-05-20', '2027-06-03', '2027-07-19', '2027-07-28',
      '2027-08-12', '2027-10-13', '2027-10-25', '2027-12-06', '2027-12-10', '2027-12-31'];
    for (const d of set2027) expect(isSetTradingDay(d), d).toBe(false);
    expect(isSetTradingDay('2027-02-23')).toBe(true);
    expect(isSetHoliday('2027-02-21')).toBe(false); // the real Makha Bucha (Sunday) is not listed
  });
  it('year without a holiday list: Mon–Fri only + note', () => {
    expect(hasHolidayCalendar(2026)).toBe(true);
    expect(hasHolidayCalendar(2028)).toBe(false); // set_holidays.py has 2026–2027
    expect(lastCumDate('2028-01-04')).toBe('2028-01-03'); // Tue → Mon 3 Jan (no 2028 list, so not skipped)
    expect(lastCumNote('2028-01-04')).toBe('(ยังไม่มีปฏิทินวันหยุดปีนี้)');
    expect(lastCumNote('2026-12-11')).toBeNull();
    expect(lastCumNote('2028-01-03')).not.toBeNull(); // computed day 31 Dec 2027 is covered, xdate year is not
  });
});

// ─── Overview card + calendar helpers ───
const CAP_EVENTS = (capitalFixture as unknown as { events: CapitalEvent[] }).events; // public/data/capital_events.json of 2026-11-26 21:03 (events only)
const PRICES_1126 = { KGEN: 2.02, AJA: 0.1, SOLAR: 0.3, B52: 0.16, STPI: 4.28, CAZ: 2.1, IROYAL: 3.38, RWI: 0.59 };

describe('selectCapitalCard (reference day 2026-11-26)', () => {
  const card = selectCapitalCard(CAP_EVENTS, { today: '2026-11-26', prices: PRICES_1126 });
  it('"เพิ่งเข้ามา": KGEN (⚠) first, then the other listings of the last 5 trading days', () => {
    expect(card.recentStart).toBe('2026-11-19');
    expect(card.recent[0].ticker).toBe('KGEN');
    expect(card.recent[0].warn).toBe(true);
    expect(card.recent[0].label).toBe('PP');
    const tk = card.recent.map(r => r.ticker);
    for (const t of ['STPI', 'CAZ', 'SOLAR', 'AJA']) expect(tk).toContain(t);
    expect(tk).not.toContain('PROEN'); // 18 Nov is before the window
    expect(card.recent.every(r => r.date < '2026-11-26')).toBe(true);
    expect(card.recent.find(r => r.ticker === 'STPI')!.warn).toBe(false); // RO above the market
  });
  it('"กำลังจะเกิด": AJA 27 Nov (new shares), B52 (⚠ first), SOLAR today; nothing past 10 trading days', () => {
    expect(card.upcomingEnd).toBe('2026-12-14');
    const tk = card.upcoming.map(r => `${r.kind}:${r.ticker}:${r.date}`);
    expect(tk).toContain('NEW:AJA:2026-11-27');
    expect(tk).toContain('XR:B52:2026-11-27');
    expect(tk).toContain('XR:SOLAR:2026-11-26');
    expect(card.upcoming[0].ticker).toBe('B52');
    expect(card.upcoming[0].warn).toBe(true);
    expect(card.upcoming.some(r => r.ticker === 'KGEN')).toBe(false); // XW 15 Dec is outside
    expect(card.upcoming.every(r => r.label !== 'board')).toBe(true);
  });
  it('halted stock: no price numbers, no ⚠', () => {
    const c = selectCapitalCard(CAP_EVENTS, { today: '2026-11-26', prices: PRICES_1126, halted: new Set(['KGEN']) });
    const k = c.recent.find(r => r.ticker === 'KGEN')!;
    expect(k.halted).toBe(true); expect(k.warn).toBe(false); expect(k.discountPct).toBeNull(); near(k.pctNew, 9.0);
  });
  it('board events never show; empty input → empty card', () => {
    const c = selectCapitalCard([{ id: 'x', kind: 'board', ticker: 'JAK', date: '2026-11-26', tags: ['W'] } as CapitalEvent], { today: '2026-11-26', prices: {} });
    expect(c.upcoming).toEqual([]); expect(c.recent).toEqual([]);
    expect(selectCapitalCard(null, { today: '2026-11-26', prices: {} }).upcoming).toEqual([]);
  });
});

describe('trading-day steps + market close', () => {
  it('10 trading days back skips weekends and SET holidays (7 and 10 Dec 2026)', () => {
    expect(tradingDaysBack('2026-12-14', 10)).toBe('2026-11-26');
    expect(tradingDaysBack('2026-11-26', 5)).toBe('2026-11-19');
    expect(tradingDaysBack('2026-11-26', 0)).toBe('2026-11-26');
  });
  it('10 trading days ahead', () => {
    expect(tradingDaysAhead('2026-11-26', 10)).toBe('2026-12-14');
  });
  it('after 16:30 Asia/Bangkok (not the machine clock)', () => {
    expect(isAfterMarketClose(new Date('2026-11-26T09:29:00Z'))).toBe(false); // 16:29
    expect(isAfterMarketClose(new Date('2026-11-26T09:30:00Z'))).toBe(true);  // 16:30
    expect(isAfterMarketClose(new Date('2026-11-26T15:00:00Z'))).toBe(true);  // 22:00
    expect(isAfterMarketClose(new Date('2026-11-26T01:00:00Z'))).toBe(false); // 08:00
    expect(isAfterMarketClose(new Date('2026-11-26T17:30:00Z'))).toBe(false); // 00:30 next day
  });
});
