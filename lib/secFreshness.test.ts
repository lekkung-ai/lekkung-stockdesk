import { describe, it, expect } from 'vitest';
import { findLatestSecDay, secDueDate, secFreshness, tradingDaysAfter } from './secLatest';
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

describe('secDueDate (day D lands the next trading-day morning, due after 10:00 ICT)', () => {
  const at = (isoLocal: string) => Date.parse(isoLocal + '+07:00');
  it('Friday 4 Dec 2026', () => {
    expect(secDueDate(at('2026-12-04T09:59:00'))).toBe('2026-12-02');
    expect(secDueDate(at('2026-12-04T10:00:00'))).toBe('2026-12-03');
  });
  it('weekend and the 7 Dec holiday (Monday) still expect Thursday 3 Dec', () => {
    expect(secDueDate(at('2026-12-05T12:00:00'))).toBe('2026-12-03');
    expect(secDueDate(at('2026-12-07T12:00:00'))).toBe('2026-12-03');
  });
  it('Tuesday 8 Dec → Friday 4 Dec after 10:00; around the 10 Dec holiday', () => {
    expect(secDueDate(at('2026-12-08T08:00:00'))).toBe('2026-12-03');
    expect(secDueDate(at('2026-12-08T10:30:00'))).toBe('2026-12-04');
    expect(secDueDate(at('2026-12-10T12:00:00'))).toBe('2026-12-08'); // holiday: last due-passed trading day = 9 Dec
    expect(secDueDate(at('2026-12-11T10:30:00'))).toBe('2026-12-09');
  });
  it('Monday 14 Dec: before 10:00 → Wednesday 9 Dec (10 Dec holiday), after → Friday 11 Dec', () => {
    expect(secDueDate(at('2026-12-14T09:00:00'))).toBe('2026-12-09');
    expect(secDueDate(at('2026-12-14T10:01:00'))).toBe('2026-12-11');
  });
  it('freshness with the D+1 rule: 3 trading days ok, 4 warn', () => {
    expect(secFreshness({ latest: '2026-12-02', latestFetch: '2026-12-02' }, secDueDate(at('2026-12-04T10:30:00'))).stale).toBe(false);
    expect(secFreshness({ latest: '2026-11-27', latestFetch: '2026-11-27' }, secDueDate(at('2026-12-04T10:30:00'))).stale).toBe(true);
  });
});
