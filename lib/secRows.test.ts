import { describe, it, expect } from 'vitest';
import { dedupeSecRows, secTicker } from './secRows';

describe('secTicker', () => {
  it('reads the ticker from SEC-era, SET and RYT9 company cells', () => {
    expect(secTicker('แอสเซทไวส์ จำกัด (มหาชน) บมจ.(ASW)')).toBe('ASW');
    expect(secTicker('บริษัท ซีฟโก้ จำกัด (มหาชน) (SEAFCO)')).toBe('SEAFCO');
    expect(secTicker('BKIH')).toBe('BKIH');
    expect(secTicker('บริษัท บัตรกรุงไทย จำกัด (มหาชน)')).toBeNull();
    expect(secTicker(undefined)).toBeNull();
  });
});

type Row = Record<string, string>;
const r = (day: string, t: string, qty: string, price = '1.27', person = 'นาง ก'): Row =>
  ({ __publishISO: day, t, person, date: '26/11/2569', qty, price });
const key = (x: Row) => [x.t, x.person, x.date, x.qty, x.price];

describe('dedupeSecRows (ticker + person + date + amount + price + ordinal)', () => {
  it('keeps identical rows on the same day as separate trades (ordinal)', () => {
    const rows = [r('2026-12-02', 'ALT', '7,800'), r('2026-12-02', 'ALT', '7,800'), r('2026-12-02', 'ALT', '8,900')];
    expect(dedupeSecRows(rows, key)).toHaveLength(3);
  });
  it('the same filing on two publish days counts once, newest publish day kept', () => {
    const rows = [r('2026-12-01', 'ALT', '7,800'), r('2026-12-02', 'ALT', '7,800')];
    const out = dedupeSecRows(rows, key);
    expect(out).toHaveLength(1);
    expect(out[0].__publishISO).toBe('2026-12-02');
  });
  it('different person / price / amount are different rows; whitespace does not matter', () => {
    const rows = [r('2026-12-02', 'ALT', '7,800'), r('2026-12-02', 'ALT', '7,800', '1.26'),
      r('2026-12-02', 'ALT', '7,800', '1.27', 'นาง  ข'), r('2026-12-03', 'ALT', '7,800', '1.27', 'นาง   ก')];
    expect(dedupeSecRows(rows, key)).toHaveLength(3);
  });
});
