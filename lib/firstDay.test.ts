import { describe, it, expect } from 'vitest';
import {
  firstDayOfCurrentSetup, pctFromFirstDay, displayedPrice, shortThaiDate, compareFirstDayPct,
} from './firstDay';

// setupStarts are what scripts/scan_setups.py split_setups writes (a setup ends after
// 5 scan days out in a row), so these cases only check how the web reads them.
describe('firstDayOfCurrentSetup', () => {
  it('re-entry within 5 days keeps the original start (split_setups gave one start)', () => {
    const rec = { setupStarts: ['2026-10-07'], closeByDate: { '2026-10-07': 29.25, '2026-10-12': 30, '2026-10-20': 31 } };
    expect(firstDayOfCurrentSetup(rec)).toEqual({ date: '2026-10-07', price: 29.25 });
  });

  it('new setup after a 5-day gap uses the newer start, not the older one', () => {
    const rec = {
      setupStarts: ['2026-09-17', '2026-10-22'],
      closeByDate: { '2026-09-17': 20, '2026-10-22': 22.9 },
    };
    expect(firstDayOfCurrentSetup(rec)).toEqual({ date: '2026-10-22', price: 22.9 });
  });

  it('is not the first hit of the window when the setup began later', () => {
    const rec = { setupStarts: ['2026-11-30'], closeByDate: { '2026-09-01': 1, '2026-11-30': 4.48 } };
    expect(firstDayOfCurrentSetup(rec)?.price).toBe(4.48);
  });

  it('null when there is no record / no starts / no close for the start date', () => {
    expect(firstDayOfCurrentSetup(undefined)).toBeNull();
    expect(firstDayOfCurrentSetup(null)).toBeNull();
    expect(firstDayOfCurrentSetup({ closeByDate: { '2026-10-07': 5 } })).toBeNull();
    expect(firstDayOfCurrentSetup({ setupStarts: [], closeByDate: {} })).toBeNull();
    // setup began before the 90-day window: its start date has no stored close
    expect(firstDayOfCurrentSetup({ setupStarts: ['2026-08-01'], closeByDate: { '2026-09-16': 7 } })).toBeNull();
  });

  it('null for a non-positive or non-finite stored close', () => {
    expect(firstDayOfCurrentSetup({ setupStarts: ['2026-10-07'], closeByDate: { '2026-10-07': 0 } })).toBeNull();
    expect(firstDayOfCurrentSetup({ setupStarts: ['2026-10-07'], closeByDate: { '2026-10-07': NaN } })).toBeNull();
  });
});

describe('pctFromFirstDay', () => {
  const first = { date: '2026-10-07', price: 29.25 };
  it('(price / first - 1) * 100', () => {
    expect(pctFromFirstDay(36.6, first)).toBeCloseTo(25.128, 2);
    expect(pctFromFirstDay(26.325, first)).toBeCloseTo(-10, 6);
    expect(pctFromFirstDay(29.25, first)).toBe(0);
  });
  it('null when either side is missing', () => {
    expect(pctFromFirstDay(36.6, null)).toBeNull();
    expect(pctFromFirstDay(null, first)).toBeNull();
    expect(pctFromFirstDay(undefined, first)).toBeNull();
    expect(pctFromFirstDay(NaN, first)).toBeNull();
  });
});

describe('displayedPrice (same choice as LivePriceCell)', () => {
  it('live only once the fetch is done and the ticker has a live price', () => {
    expect(displayedPrice(10, 11, true)).toBe(11);
    expect(displayedPrice(10, 11, false)).toBe(10);
    expect(displayedPrice(10, undefined, true)).toBe(10);
    expect(displayedPrice(undefined, undefined, true)).toBeNull();
  });
});

describe('shortThaiDate / compareFirstDayPct', () => {
  it('formats day + short Thai month', () => {
    expect(shortThaiDate('2026-09-17')).toBe('17 ก.ย.');
    expect(shortThaiDate('2026-12-04')).toBe('4 ธ.ค.');
    expect(shortThaiDate('bad')).toBe('bad');
  });
  it('rows without a % sort last in both directions', () => {
    const vals: (number | null)[] = [5, null, -2, 12, null];
    expect([...vals].sort((a, b) => compareFirstDayPct(a, b, 'desc'))).toEqual([12, 5, -2, null, null]);
    expect([...vals].sort((a, b) => compareFirstDayPct(a, b, 'asc'))).toEqual([-2, 5, 12, null, null]);
  });
});
