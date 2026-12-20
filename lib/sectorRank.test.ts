import { describe, expect, it } from 'vitest';
import { MAI_RANK_MIN_ADTV_MB, MAI_RANK_MIN_MEMBERS, buildSectorRank, isRanked, maiRuleText, normGroupKey, rankGroups, seriesChange, type RankGroup, type RankInputs } from './sectorRank';

const series = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => f(i));
const none = () => ({ median: null, n: 0 });

function inputs(over: Partial<RankInputs> = {}): RankInputs {
  return {
    history: {
      dates: Array.from({ length: 30 }, (_, i) => `d${i}`),
      sectors: {
        SET: { Services: { rs_series: series(30, i => 50 + i * 0.5), subsectors: {
          Health: { rs_series: series(30, i => 40 + i), count: 6 },
          Tiny: { rs_series: series(30, () => 60), count: 3 },
          Media: { rs_series: series(30, i => 60 - i), count: 6 } } } },
        MAI: { Services: { rs_series: series(30, i => 30 + i), count: 4 } },
      },
    },
    sectorRs: { sectors: { SET: { Services: { rsScore: 57 } }, MAI: { Services: { rsScore: 33 } } } },
    overview: {
      groups: { filter: { min_members: 5 }, rows: [{ g: 'Health', n: 6 }, { g: 'mai \u00b7 Services', n: 5 }], skipped: [{ g: 'Tiny', n: 3 }] },
      leaders: { rows: [{ t: 'AAA', grp: 'Health' }, { t: 'BBB', grp: 'Health' }, { t: 'MAI1', grp: 'mai \u00b7 Services' }] },
    },
    rsRanking: [{ Ticker: 'AAA', RS_Rating: 90 }, { Ticker: 'BBB', RS_Rating: 80 }],
    stages: [
      { Ticker: 'AAA', Stage: 'Bull', Price: 10, EMA50: 9, 'ADTV(MB)': 50 }, { Ticker: 'BBB', Stage: 'Bear', Price: 8, EMA50: 9, 'ADTV(MB)': 50 },
      { Ticker: 'MAI1', 'ADTV(MB)': 2 }, { Ticker: 'MAI2', 'ADTV(MB)': 3 }, { Ticker: 'MAI3', 'ADTV(MB)': 10 }, { Ticker: 'MAI4', 'ADTV(MB)': 1.9 },
    ],
    sectors: [
      { sector: 'Services', subsector: 'Health', market: 'SET', tickers: ['AAA', 'BBB', 'C1', 'C2', 'C3', 'C4'] },
      { sector: 'Services', subsector: 'Tiny', market: 'SET', tickers: ['T1', 'T2', 'T3'] },
      { sector: 'Services', subsector: 'Media', market: 'SET', tickers: ['M1', 'M2', 'M3', 'M4', 'M5', 'M6'] },
      { sector: 'Services', subsector: 'Services', market: 'MAI', tickers: ['MAI1', 'MAI2', 'MAI3', 'MAI4'] },
    ],
    pe: none, pbv: none,
    ...over,
  };
}

describe('seriesChange', () => {
  it('latest minus k days before; short / null → null', () => {
    expect(seriesChange([1, 2, 3, 4, 5, 6], 5)).toBe(5);
    expect(seriesChange([1, 2, 3], 5)).toBeNull();
    expect(seriesChange([null, 2, 3, 4, 5, 6], 5)).toBeNull();
    expect(seriesChange([50, 51.5, 52, 52.5, 53, 53.25], 5)).toBe(3.3);
  });
});

describe('buildSectorRank', () => {
  const d = buildSectorRank(inputs());
  it('RS change 5 / 20 days from rs_series, as-of dates from history', () => {
    const h = d.markets.SET.groups.find(g => g.key === 'Health')!;
    expect(h.rs).toBe(69);
    expect(h.d5).toBe(5);
    expect(h.d20).toBe(20);
    expect([d.asOf, d.d5Date, d.d20Date]).toEqual(['d29', 'd24', 'd9']);
  });
  it('groups with < 5 liquid stocks are not ranked (overview count, not sector_map total)', () => {
    const by = Object.fromEntries(d.markets.SET.groups.map(g => [g.key, g.ranked]));
    expect(by).toEqual({ Health: true, Tiny: false, Media: false }); // Media: not in overview → 0 liquid
    expect(isRanked(null, 6)).toBe(true);
    expect(isRanked(null, 4)).toBe(false);
  });
  it('mai uses its own rule: ≥ MAI_RANK_MIN_MEMBERS stocks with ADTV ≥ MAI_RANK_MIN_ADTV_MB (boundary included), not the Overview count', () => {
    expect([MAI_RANK_MIN_ADTV_MB, MAI_RANK_MIN_MEMBERS]).toEqual([2, 3]);
    expect(d.markets.MAI.groups[0]).toMatchObject({ liquid: 3, ranked: true }); // MAI1 (=2.0) counts, MAI4 (1.9) does not
    const few = buildSectorRank(inputs({ stages: inputs().stages.map(s => (s.Ticker === 'MAI3' ? { ...s, 'ADTV(MB)': 1 } : s)) }));
    expect(few.markets.MAI.groups[0]).toMatchObject({ liquid: 2, ranked: false }); // Overview says n=5 but mai ignores it
    const noAdtv = buildSectorRank(inputs({ stages: [] }));
    expect(noAdtv.markets.MAI.groups[0]).toMatchObject({ liquid: 0, ranked: false });
  });
  it('SET result does not depend on the mai rule or on ADTV: same ranked flags + liquid counts', () => {
    const noAdtv = buildSectorRank(inputs({ stages: inputs().stages.map(s => ({ Ticker: s.Ticker, Stage: s.Stage, Price: s.Price, EMA50: s.EMA50 })) }));
    expect(noAdtv.markets.SET.groups.map(g => [g.key, g.liquid, g.ranked])).toEqual(d.markets.SET.groups.map(g => [g.key, g.liquid, g.ranked]));
  });
  it('rule text is built from the constants', () => {
    expect(maiRuleText()).toContain(`≥ ${MAI_RANK_MIN_ADTV_MB} ลบ.`);
    expect(maiRuleText()).toContain(`อย่างน้อย ${MAI_RANK_MIN_MEMBERS} ตัว`);
  });
  it('leaders counted by grp; MAI keyed as "mai · sector"', () => {
    expect(d.markets.SET.groups.find(g => g.key === 'Health')!.leaders).toBe(2);
    expect(d.markets.MAI.groups[0]).toMatchObject({ key: 'mai · Services', leaders: 1, ranked: true });
    expect(normGroupKey('mai ? Services')).toBe('mai · Services');
  });
  it('SET and MAI are separate lists; sector head keeps the card numbers (RS from sector_rs.json)', () => {
    expect(d.markets.SET.groups.every(g => g.market === 'SET')).toBe(true);
    expect(d.markets.MAI.groups.every(g => g.market === 'MAI')).toBe(true);
    expect(d.markets.SET.heads[0]).toMatchObject({ sector: 'Services', rs: 57, total: 15, groupKeys: ['Health', 'Tiny', 'Media'] });
  });
  it('EMA50 per group: Price > EMA50 over stocks with both', () => {
    const h = d.markets.SET.groups.find(g => g.key === 'Health')!;
    expect([h.emaAbove, h.emaDenom, h.emaPct]).toEqual([1, 2, 50]);
  });
  it('members sorted by RS desc with leader flag + above-EMA50', () => {
    const m = d.markets.SET.groups.find(g => g.key === 'Health')!.members;
    expect(m.slice(0, 2)).toEqual([
      { t: 'AAA', rs: 90, stage: 'Bull', above: true, leader: true, pe: null, pbv: null, roe: null, adtv: 50, dy: null, payout: null, dyTv: false },
      { t: 'BBB', rs: 80, stage: 'Bear', above: false, leader: true, pe: null, pbv: null, roe: null, adtv: 50, dy: null, payout: null, dyTv: false },
    ]);
  });
  it('members carry PE / PBV / ROE(%) / ADTV from the stage row; group median comes from the injected pe / pbv', () => {
    const x = buildSectorRank(inputs({
      stages: [{ Ticker: 'AAA', Stage: 'Bull', Price: 10, EMA50: 9, 'ADTV(MB)': 50.123, PE_Ratio: 7.456, PBV: 0.5555, ROE: 0.0967 }],
      pe: t => ({ median: 7.5, n: t.length }), pbv: () => ({ median: 0.55, n: 1 }),
    }));
    const h = x.markets.SET.groups.find(g => g.key === 'Health')!;
    expect(h.members.find(m => m.t === 'AAA')).toMatchObject({ pe: 7.46, pbv: 0.56, roe: 9.67, adtv: 50.12 });
    expect(h.members.find(m => m.t === 'C1')).toMatchObject({ pe: null, pbv: null, roe: null, adtv: null });
    expect([h.pe, h.pbv]).toEqual([{ median: 7.5, n: 6 }, { median: 0.55, n: 1 }]);
    expect(x.markets.MAI.groups[0].pe.n).toBe(4);
  });
  it('members read Div_Yield / Payout_Ratio / source tolerantly: old file (no fields) → null / false · bad types → null', () => {
    const x = buildSectorRank(inputs({
      stages: [
        { Ticker: 'AAA', Stage: 'Bull', Div_Yield: 6.124, Payout_Ratio: 66.751, Div_Yield_Source: 'settrade' },
        { Ticker: 'BBB', Stage: 'Bull', Div_Yield: 0, Payout_Ratio: null, Div_Yield_Source: 'tradingview' },
        { Ticker: 'C2', Stage: 'Bull', Div_Yield: 'x' as never, Payout_Ratio: NaN, Div_Yield_Source: 5 as never },
        { Ticker: 'C1', Stage: 'Bull' },
      ],
    }));
    const g = x.markets.SET.groups.find(q => q.key === 'Health')!.members;
    const pick = (t: string) => g.find(m => m.t === t);
    expect(pick('AAA')).toMatchObject({ dy: 6.12, payout: 66.75, dyTv: false });
    expect(pick('BBB')).toMatchObject({ dy: 0, payout: null, dyTv: true });
    expect(pick('C2')).toMatchObject({ dy: null, payout: null, dyTv: false });
    expect(pick('C1')).toMatchObject({ dy: null, payout: null, dyTv: false });
  });
  it('no overview.json → liquid unknown, rank by total members ≥ 5; missing files do not throw', () => {
    const x = buildSectorRank(inputs({ overview: null }));
    expect(x.liquidKnown).toBe(false);
    expect(x.markets.SET.groups.map(g => g.ranked)).toEqual([true, false, true]);
    expect(() => buildSectorRank(inputs({ history: null, sectorRs: null, rsRanking: null, overview: null }))).not.toThrow();
  });
});

describe('rankGroups', () => {
  const g = (name: string, d20: number | null, ranked = true): RankGroup =>
    ({ key: name, name, market: 'SET', sector: 's', total: 9, liquid: 9, ranked, rs: 50, d5: 0, d20, emaPct: 10, emaAbove: 1, emaDenom: 10, leaders: 0, members: [], pe: { median: null, n: 0 }, pbv: { median: null, n: 0 } });
  it('default RS change 20d desc · null last · unranked after ranked, no rank number', () => {
    const r = rankGroups([g('a', 1), g('b', 9), g('c', null), g('d', 99, false), g('e', 5)], 'rs20', 'desc');
    expect(r.map(x => [x.g.name, x.rank])).toEqual([['b', 1], ['e', 2], ['a', 3], ['c', 4], ['d', null]]);
  });
  it('asc + name sort', () => {
    expect(rankGroups([g('b', 1), g('a', 2)], 'name', 'asc').map(x => x.g.name)).toEqual(['a', 'b']);
    expect(rankGroups([g('x', 3), g('y', 1)], 'rs20', 'asc').map(x => x.g.name)).toEqual(['y', 'x']);
  });
});
