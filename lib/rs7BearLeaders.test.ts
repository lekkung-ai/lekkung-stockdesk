import { describe, expect, it } from 'vitest';
import { badgeNote, badgeTitle, badgeText, readBearLeaders, shareWord, sortBadgeFirst } from './rs7BearLeaders';

const FILE = {
  generated_at: '2026-11-29T22:00:00+07:00', as_of: '2026-11-27', rule_version: 'v1', future_field: { x: 1 },
  window: { phase: 'A', from: '2026-11-02', to: '2026-11-27', is_current: true, trading_days: 20 },
  badge_rule: { min_share: 0.5, min_days: 10 },
  rows: [
    { t: 'KLINIQ', patterns: [4, 1], first_date: '2026-11-02', last_date: '2026-11-26', days: 19, badge: true },
    { t: 'SCB', patterns: [1, 7], first_date: '2026-11-04', last_date: '2026-11-26', days: 17, badge: true },
    { t: 'TOA', patterns: [1], first_date: '2026-11-09', last_date: '2026-11-10', days: 2, badge: false },
    { t: 'BAD', patterns: 'x', days: null, badge: true },
    { patterns: [1], badge: true },
  ],
  warnings: [],
};

describe('readBearLeaders', () => {
  it('reads only badge rows and tolerates odd fields', () => {
    const bl = readBearLeaders(FILE)!;
    expect([...bl.badges.keys()].sort()).toEqual(['BAD', 'KLINIQ', 'SCB']);
    expect(bl.badges.get('KLINIQ')).toMatchObject({ patterns: [1, 4], days: 19, firstDate: '2026-11-02' });
    expect(bl.badges.get('BAD')).toMatchObject({ patterns: [], days: 0 });
    expect(bl.tradingDays).toBe(20);
    expect(bl.isCurrent).toBe(true);
  });
  it('null / stub / missing window → null (no badges, no note)', () => {
    expect(readBearLeaders(null)).toBeNull();
    expect(readBearLeaders({})).toBeNull();
    expect(readBearLeaders({ generated_at: 'x', window: null, rows: [] })).toBeNull();
    expect(readBearLeaders({ window: { from: '2026-11-02', to: '2026-11-27', trading_days: 0 } })).toBeNull();
    expect(readBearLeaders({ window: { from: 'bad', to: '2026-11-27', trading_days: 5 } })).toBeNull();
  });
  it('no rows array still works', () => {
    expect(readBearLeaders({ window: FILE.window })!.badges.size).toBe(0);
  });
});

describe('badge text', () => {
  const bl = readBearLeaders(FILE)!;
  it('text + title', () => {
    expect(badgeText(bl.badges.get('KLINIQ')!, bl)).toBe('★ ผู้นำตอนตลาดลง 19/20 วัน');
    const t = badgeTitle(bl.badges.get('KLINIQ')!, bl);
    expect(t).toContain('1 Predictive · 4 Sore thumbs');
    expect(t).toContain('วันแรก 2 พ.ย.');
    expect(t).toContain('วันล่าสุด 26 พ.ย.');
  });
  it('note: current phase vs latest finished phase', () => {
    expect(badgeNote(bl)).toBe('★ = ติดรูปแบบ RS-7 แบบ 1/4/7 อย่างน้อยครึ่งหนึ่งของช่วง A (2 พ.ย.–27 พ.ย.) · ขั้นต่ำ 10/20 วัน');
    const old = readBearLeaders({ ...FILE, window: { ...FILE.window, is_current: false } })!;
    expect(badgeNote(old)).toContain('ของรอบล่าสุด ช่วง A');
  });
  it('shareWord takes the number from the file', () => {
    expect(shareWord(0.5)).toBe('ครึ่งหนึ่ง');
    expect(shareWord(0.4)).toBe('40%');
    expect(shareWord(null)).toBe('ตามเกณฑ์');
  });
});

describe('sortBadgeFirst', () => {
  const bl = readBearLeaders(FILE)!;
  it('badge rows first by days desc, others keep their order (stable)', () => {
    const rows = ['AAA', 'SCB', 'BBB', 'KLINIQ', 'CCC'].map(Ticker => ({ Ticker }));
    expect(sortBadgeFirst(rows, bl, r => r.Ticker).map(r => r.Ticker)).toEqual(['KLINIQ', 'SCB', 'AAA', 'BBB', 'CCC']);
  });
  it('no file → unchanged', () => {
    const rows = [{ Ticker: 'B' }, { Ticker: 'A' }];
    expect(sortBadgeFirst(rows, null, r => r.Ticker).map(r => r.Ticker)).toEqual(['B', 'A']);
  });
});
