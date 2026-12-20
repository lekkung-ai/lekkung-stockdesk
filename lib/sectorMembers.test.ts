import { describe, expect, it } from 'vitest';
import { MEMBER_MIN_ADTV_MB, MEMBER_PAGE, PAYOUT_HIGH_PCT, filterMembers, firstDir, nextSort, sortMembers, stageRank, DEFAULT_MEMBER_SORT } from './sectorMembers';
import type { RankMember } from './sectorRank';

const m = (t: string, o: Partial<RankMember> = {}): RankMember => ({ t, rs: 50, stage: 'Bull', above: true, leader: false, pe: 10, pbv: 1, roe: 10, adtv: 10, dy: 3, payout: 50, dyTv: false, ...o });
const names = (l: RankMember[]) => l.map(x => x.t);

describe('sortMembers', () => {
  it('default RS desc · ties → ticker · no RS last', () => {
    const l = [m('B', { rs: 70 }), m('A', { rs: 70 }), m('C', { rs: 90 }), m('D', { rs: null })];
    expect(DEFAULT_MEMBER_SORT).toEqual({ col: 'rs', dir: 'desc' });
    expect(names(sortMembers(l, DEFAULT_MEMBER_SORT))).toEqual(['C', 'A', 'B', 'D']);
    expect(names(sortMembers(l, { col: 'rs', dir: 'asc' }))).toEqual(['A', 'B', 'C', 'D']);
  });
  it('PE asc (first click): cheapest first · PE <= 0 after normal values · "—" last', () => {
    const l = [m('NA', { pe: null }), m('NEG', { pe: -5 }), m('ZERO', { pe: 0 }), m('HI', { pe: 150 }), m('LO', { pe: 3 }), m('MID', { pe: 12 })];
    expect(names(sortMembers(l, { col: 'pe', dir: 'asc' }))).toEqual(['LO', 'MID', 'HI', 'NEG', 'ZERO', 'NA']);
  });
  it('PE desc: still ≤ 0 then "—" at the end', () => {
    const l = [m('NA', { pe: null }), m('NEG', { pe: -5 }), m('HI', { pe: 150 }), m('LO', { pe: 3 })];
    expect(names(sortMembers(l, { col: 'pe', dir: 'desc' }))).toEqual(['HI', 'LO', 'NEG', 'NA']);
  });
  it('PBV same rule as PE', () => {
    const l = [m('NA', { pbv: null }), m('NEG', { pbv: -1 }), m('B', { pbv: 2 }), m('A', { pbv: 0.4 })];
    expect(names(sortMembers(l, { col: 'pbv', dir: 'asc' }))).toEqual(['A', 'B', 'NEG', 'NA']);
  });
  it('ROE / ADTV: negative ROE is a normal value (sorted in place) · null last both ways', () => {
    const l = [m('N', { roe: null }), m('NEG', { roe: -8 }), m('P', { roe: 20 })];
    expect(names(sortMembers(l, { col: 'roe', dir: 'desc' }))).toEqual(['P', 'NEG', 'N']);
    expect(names(sortMembers(l, { col: 'roe', dir: 'asc' }))).toEqual(['NEG', 'P', 'N']);
    const a = [m('N', { adtv: null }), m('S', { adtv: 0.3 }), m('B', { adtv: 80 })];
    expect(names(sortMembers(a, { col: 'adtv', dir: 'desc' }))).toEqual(['B', 'S', 'N']);
  });
  it('Stage: strong uptrend first (S.Bull above Bull) · unknown stage / null last · EMA: above first, no data last', () => {
    const l = [m('X', { stage: null }), m('BEAR', { stage: 'Bear' }), m('IPO', { stage: 'IPO' }), m('B', { stage: 'Bull' }), m('SB', { stage: 'S.Bull' }), m('AC', { stage: 'Accumulation' })];
    expect(names(sortMembers(l, { col: 'stage', dir: 'desc' }))).toEqual(['SB', 'B', 'AC', 'BEAR', 'IPO', 'X']);
    const e = [m('U', { above: null }), m('D', { above: false }), m('Y', { above: true })];
    expect(names(sortMembers(e, { col: 'ema', dir: 'desc' }))).toEqual(['Y', 'D', 'U']);
    expect(names(sortMembers(e, { col: 'ema', dir: 'asc' }))).toEqual(['D', 'Y', 'U']);
  });
  it('ticker sort a→z · does not mutate the input', () => {
    const l = [m('B'), m('A')];
    expect(names(sortMembers(l, { col: 't', dir: 'asc' }))).toEqual(['A', 'B']);
    expect(names(l)).toEqual(['B', 'A']);
  });
});

describe('Div Yield / Payout sorting', () => {
  it('Div Yield: first click high→low · 0 (no dividend) after payers · "—" last', () => {
    const l = [m('NA', { dy: null }), m('ZERO', { dy: 0 }), m('LO', { dy: 1.2 }), m('HI', { dy: 10.39 })];
    expect(nextSort(DEFAULT_MEMBER_SORT, 'dy')).toEqual({ col: 'dy', dir: 'desc' });
    expect(names(sortMembers(l, { col: 'dy', dir: 'desc' }))).toEqual(['HI', 'LO', 'ZERO', 'NA']);
    expect(names(sortMembers(l, { col: 'dy', dir: 'asc' }))).toEqual(['ZERO', 'LO', 'HI', 'NA']);
  });
  it('Payout: first click low→high · ≤ 0 (no dividend) after normal values · "—" last in both directions', () => {
    const l = [m('NA', { payout: null }), m('ZERO', { payout: 0 }), m('OVER', { payout: 115.9 }), m('LO', { payout: 20 }), m('MID', { payout: 66.75 })];
    expect(nextSort(DEFAULT_MEMBER_SORT, 'payout')).toEqual({ col: 'payout', dir: 'asc' });
    expect(names(sortMembers(l, { col: 'payout', dir: 'asc' }))).toEqual(['LO', 'MID', 'OVER', 'ZERO', 'NA']);
    expect(names(sortMembers(l, { col: 'payout', dir: 'desc' }))).toEqual(['OVER', 'MID', 'LO', 'ZERO', 'NA']);
  });
  it('payout over 100 flag threshold', () => {
    expect(PAYOUT_HIGH_PCT).toBe(100);
  });
});

describe('nextSort / firstDir', () => {
  it('new column starts asc for ticker / PE / PBV, desc for the rest; same column toggles', () => {
    expect(['t', 'pe', 'pbv', 'payout'].map(c => firstDir(c as never))).toEqual(['asc', 'asc', 'asc', 'asc']);
    expect(['rs', 'stage', 'ema', 'dy', 'roe', 'adtv'].map(c => firstDir(c as never))).toEqual(['desc', 'desc', 'desc', 'desc', 'desc', 'desc']);
    expect(nextSort({ col: 'rs', dir: 'desc' }, 'pe')).toEqual({ col: 'pe', dir: 'asc' });
    expect(nextSort({ col: 'pe', dir: 'asc' }, 'pe')).toEqual({ col: 'pe', dir: 'desc' });
    expect(nextSort({ col: 'pe', dir: 'desc' }, 'pe')).toEqual({ col: 'pe', dir: 'asc' });
  });
});

describe('filterMembers', () => {
  const l = [m('A', { adtv: 5 }), m('B', { adtv: 4.9 }), m('C', { adtv: null }), m('D', { stage: 'Warning', adtv: 50 }), m('E', { stage: 'Accumulation', adtv: 1 }), m('F', { stage: 'Recovery' }), m('G', { stage: null })];
  it('liquid: ADTV ≥ 5 (no value = out) · uptrend: S.Bull / Bull / Accumulation only', () => {
    expect(MEMBER_MIN_ADTV_MB).toBe(5);
    expect(names(filterMembers(l, { liquid: true, uptrend: false }))).toEqual(['A', 'D', 'F', 'G']);
    expect(names(filterMembers(l, { liquid: false, uptrend: true }))).toEqual(['A', 'B', 'C', 'E']);
    expect(names(filterMembers(l, { liquid: true, uptrend: true }))).toEqual(['A']);
    expect(filterMembers(l, { liquid: false, uptrend: false })).toHaveLength(7);
  });
  it('page size 15', () => { expect(MEMBER_PAGE).toBe(15); });
});

describe('stageRank', () => {
  it('S.Bull > Bull > Accumulation > Recovery > Warning = Distribution = Bear; unknown → null', () => {
    expect(stageRank('S.Bull')! > stageRank('Bull')!).toBe(true);
    expect(stageRank('Bull')! > stageRank('Accumulation')!).toBe(true);
    expect(stageRank('Accumulation')! > stageRank('Recovery')!).toBe(true);
    expect(stageRank('Recovery')! > stageRank('Warning')!).toBe(true);
    expect(stageRank('IPO')).toBeNull();
    expect(stageRank(null)).toBeNull();
  });
});
