import { describe, expect, it } from 'vitest';
import { latestScanDate, longDate, shortDate } from './dailyReport';

describe('dailyReport dates', () => {
  it('formats Thai dates from ISO', () => {
    expect(shortDate('2026-11-23')).toBe('23 พ.ย.');
    expect(longDate('2026-11-23')).toBe('จันทร์ 23 พ.ย. 2569');
    expect(shortDate(null)).toBe('—');
  });

  it('latest scan date = newest value in generated_at.json', () => {
    expect(latestScanDate({ a: '2026-11-20T18:00:00+07:00', b: '2026-11-23T18:06:51+07:00', c: 5 })).toBe('2026-11-23');
  });
});
