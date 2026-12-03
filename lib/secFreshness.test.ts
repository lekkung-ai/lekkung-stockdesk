import { describe, it, expect } from 'vitest';
import { findLatestSecDay, secFreshness, tradingDaysAfter } from './secLatest';
import { parseSecFreshness, secDateLabel } from '../components/SecFreshnessNote';

const REAL = { rows: [{ 'ชื่อบริษัท': 'PTT' }] };
const EMPTY_OK = { rows: [], fetched_ok: true };

describe('tradingDaysAfter', () => {
  it('skips weekends and SET holidays (7 + 10 Dec 2026)', () => {
    expect(tradingDaysAfter('2026-12-04', '2026-12-07')).toBe(0);
    expect(tradingDaysAfter('2026-12-04', '2026-12-10')).toBe(2);
    expect(tradingDaysAfter('2026-11-10', '2026-12-03')).toBe(17);
    expect(tradingDaysAfter('2026-12-03', '2026-12-03')).toBe(0);
  });
});

describe('secFreshness', () => {
  it('real gap: fetches stopped after 10 Nov → stale, failing since 11 Nov', () => {
    const r = findLatestSecDay({ dirs: ['2026-11-10', '2026-11-11', '2026-12-03'], days: { '2026-11-10': REAL } }, 'ชื่อบริษัท', '2026-12-03');
    expect(r).toMatchObject({ latest: '2026-11-10', latestFetch: '2026-11-10' });
    expect(secFreshness(r, '2026-12-03')).toEqual({ staleTradingDays: 17, stale: true, fetchFailingSince: '2026-11-11' });
  });

  it('quiet days fetched ok are not a fetch failure', () => {
    const r = findLatestSecDay({ dirs: ['2026-11-26', '2026-11-27', '2026-11-30', '2026-12-01', '2026-12-02'],
      days: { '2026-11-26': REAL, '2026-11-27': EMPTY_OK, '2026-11-30': EMPTY_OK, '2026-12-01': EMPTY_OK, '2026-12-02': EMPTY_OK } }, 'ชื่อบริษัท', '2026-12-02');
    expect(r.latestFetch).toBe('2026-12-02');
    expect(secFreshness(r, '2026-12-02')).toEqual({ staleTradingDays: 4, stale: true, fetchFailingSince: null });
  });

  it('within 3 trading days → not stale', () => {
    expect(secFreshness({ latest: '2026-11-27', latestFetch: '2026-11-27' }, '2026-12-02').stale).toBe(false);
    expect(secFreshness({ latest: '2026-11-27', latestFetch: '2026-11-27' }, '2026-12-03').stale).toBe(true);
  });

  it('no snapshot with filings at all → stale', () => {
    expect(secFreshness({ latest: null, latestFetch: null }, '2026-12-03')).toEqual({ staleTradingDays: null, stale: true, fetchFailingSince: null });
  });
});

describe('SecFreshnessNote helpers', () => {
  it('labels and parses the API answer', () => {
    expect(secDateLabel('2026-11-10')).toBe('10 พ.ย. 2569');
    expect(parseSecFreshness({ latest: '2026-11-10', stale: true, staleTradingDays: 17, fetchFailingSince: '2026-11-11' }))
      .toEqual({ latest: '2026-11-10', stale: true, staleTradingDays: 17, fetchFailingSince: '2026-11-11' });
    expect(parseSecFreshness({ latest: '2026-11-10' })).toBeNull();
    expect(parseSecFreshness(null)).toBeNull();
  });
});
