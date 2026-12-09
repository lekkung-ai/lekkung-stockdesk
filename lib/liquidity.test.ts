import { describe, expect, it } from 'vitest';
import { ADTV_URL_VALUES, DEFAULT_MIN_ADTV_MB, adtvCounts, adtvLabel, inMinAdtv, parseAdtv } from './liquidity';

describe('ADTV filter (/sepa /kell /breakout /scanner)', () => {
  it('default is the single shared constant (5) and is one of the options', () => {
    expect(DEFAULT_MIN_ADTV_MB).toBe(5);
    expect(ADTV_URL_VALUES).toContain(DEFAULT_MIN_ADTV_MB);
  });
  it('min ADTV: boundary included, 0 = all incl. rows without ADTV', () => {
    expect([inMinAdtv(5, 5), inMinAdtv(4.99, 5), inMinAdtv(2, 2), inMinAdtv(1.99, 2), inMinAdtv(10, 10)]).toEqual([true, false, true, false, true]);
    expect([inMinAdtv(null, 0), inMinAdtv(undefined, 0), inMinAdtv(null, 2), inMinAdtv(undefined, 5), inMinAdtv(0, 0)]).toEqual([true, true, false, false, true]);
  });
  it('?adtv= parsing: only 0|2|5|10, anything else → fallback', () => {
    expect([parseAdtv('0', 5), parseAdtv('2', 5), parseAdtv('10', 5)]).toEqual([0, 2, 10]);
    expect([parseAdtv(null, 5), parseAdtv('3', 5), parseAdtv('-1', 5), parseAdtv('x', 5), parseAdtv('5.5', 5), parseAdtv('', 5)]).toEqual([5, 5, 5, 5, 5, 5]);
  });
  it('counts per option match the filter, nested (0 ≥ 2 ≥ 5 ≥ 10)', () => {
    const rows = [null, 0.5, 2, 4.9, 5, 7, 10, 25];
    const c = adtvCounts(rows);
    expect(c).toEqual({ 0: 8, 2: 6, 5: 4, 10: 2 });
    for (const m of ADTV_URL_VALUES) expect(c[m]).toBe(rows.filter(r => inMinAdtv(r, m)).length);
  });
  it('labels', () => {
    expect(ADTV_URL_VALUES.map(adtvLabel)).toEqual(['ทั้งหมด', '≥2 ลบ.', '≥5 ลบ.', '≥10 ลบ.']);
  });
});
