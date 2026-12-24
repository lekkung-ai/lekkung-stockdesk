import { describe, expect, it } from 'vitest';
import { buildPeerGroup, type PeerCombined } from './peerGroup';
import { reportBarFrom } from './reportCardBar';
import { parseSetNews } from './historySummary/listing';

const c = (ticker: string, over: Partial<PeerCombined> = {}): PeerCombined => ({ ticker, price: 10, stage: 'Bull', rs_score: 50, sepa: false, kell: false, breakout: false, ...over });
const data = {
  sectors: [
    { sector: 'Financials', subsector: 'Banking', tickers: ['KTB', 'TISCO', 'KBANK'] },
    { sector: 'Financials', subsector: 'Insurance', tickers: ['BLA', 'KTB'] },
    { sector: 'Energy', subsector: 'Energy', tickers: ['PTT'] },
  ],
  combined: [c('KTB', { sepa: true, growth_yoy: 5 }), c('PTT')],
  weinstein: [{ Ticker: 'KTB', PE_Ratio: 8, ROE: 0.1, '52W_High': 20 }],
};

describe('buildPeerGroup', () => {
  it('เฉพาะกลุ่มย่อยเดียวกัน · หุ้นที่ไม่มีในไฟล์สแกน = hasScanData false', () => {
    const g = buildPeerGroup(data, 'Financials', 'Banking');
    expect(g).toMatchObject({ groupLabel: 'Banking', usedFallback: false });
    expect(g.peers.map(p => [p.ticker, p.hasScanData])).toEqual([['KTB', true], ['TISCO', false], ['KBANK', false]]);
    expect(g.peers[0]).toMatchObject({ price: 10, high52: 20, pe: 8, roe: 10, revGrowth: 5, npGrowth: null, sepa: true });
  });
  it('กลุ่มย่อยน้อยกว่า 3 ตัว → ทั้ง sector ไม่ซ้ำ', () => {
    const g = buildPeerGroup(data, 'Financials', 'Insurance');
    expect(g).toMatchObject({ groupLabel: 'Financials', usedFallback: true });
    expect(g.peers.map(p => p.ticker)).toEqual(['KTB', 'TISCO', 'KBANK', 'BLA']);
  });
  it('ไม่มี sector → ว่าง', () => expect(buildPeerGroup(data, null, null).peers).toEqual([]));
});

describe('reportBarFrom', () => {
  it('ตัดเฉพาะ D+10 + ช่วงที่วัดของสแกนนั้น', () => {
    const d10 = { n: 5, avg_return_pct: 1, win_rate_pct: 40, n_win: 2, n_flat: 0, n_loss: 3 };
    const raw = { scans: { kell: { horizons: { '5': {}, '10': { ...d10, hist: [1] } }, scan_range: { first_date: 'a', last_date: 'b' }, setups: [1] } } };
    expect(reportBarFrom(raw, 'kell')).toEqual({ d10, first_date: 'a', last_date: 'b' });
    expect(reportBarFrom(raw, 'oneil')).toBeNull();
    expect(reportBarFrom(null, 'kell')).toBeNull();
  });
});

describe('parseSetNews', () => {
  it('array → object · ไม่มี tickerHint = undefined · source พิเศษใช้ค่าของแถว', () => {
    expect(parseSetNews([['t', 'KGI', 1, 'd'], ['u', null, 2, 'e', 'SET x'], { title: 'รูปเก่า' }], 'SET')).toEqual([
      { title: 't', source: 'SET', tickerHint: 'KGI', ts: 1, pubDate: 'd' },
      { title: 'u', source: 'SET x', tickerHint: undefined, ts: 2, pubDate: 'e' },
    ]);
    expect(parseSetNews(undefined, undefined)).toEqual([]);
  });
});
