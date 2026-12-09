import { describe, expect, it } from 'vitest';
import {
  buildScanHistoryCard,
  fmtMillion,
  groupRs,
  hitsOnDates,
  isNvdrStale,
  lastTradingDates,
  moneyFlowSummary,
  nvdrForTicker,
  nvdrLagDays,
  setupsForTicker,
  stageByDates,
  statForSetup,
  statsSummary,
  vcpBaseFromSepaRow,
  type StatRow,
} from './stockInsights';

describe('ฐาน VCP ใต้แถว SEPA (card 1)', () => {
  it('RJH 8 ธ.ค.: มีฐาน → 3 ช่องจากฟิลด์เดิม', () => {
    expect(vcpBaseFromSepaRow({
      Ticker: 'RJH', VCP_Weeks: 3.0, VCP_T: 0, VCP_MaxDepth: 0.0, VCP_FinalDepth: 0.0, VCP_Contracting: false,
      VCP_VolRatio: 2.62, VCP_Pivot: 19.35, VCP_Footprint: '3W 0/0 0T',
    })).toEqual({ footprint: '3W 0/0 0T', weeks: 3, contractions: 0, contracting: false, maxDepth: 0, finalDepth: 0, volRatio: 2.62 });
  });
  it('OSP 8 ธ.ค.: no base / ไม่มี pivot / ไม่มีแถว → null (ไม่แสดงบรรทัด)', () => {
    expect(vcpBaseFromSepaRow({ Ticker: 'OSP', VCP_T: 0, VCP_Pivot: null, VCP_Footprint: 'no base' })).toBeNull();
    expect(vcpBaseFromSepaRow({ Ticker: 'X', VCP_Footprint: '5W 10/4 2T', VCP_Pivot: null })).toBeNull();
    expect(vcpBaseFromSepaRow(undefined)).toBeNull();
  });
});

describe('scan history (card 2)', () => {
  const dates = Array.from({ length: 35 }, (_, i) => `2026-10-${String(i + 1).padStart(2, '0')}`).slice(0, 31);

  it('takes the last 30 trading dates from the file (no weekday guessing)', () => {
    const d = lastTradingDates(['2026-11-03', '2026-11-01', 'x', 5, '2026-11-02'], 2);
    expect(d).toEqual(['2026-11-02', '2026-11-03']);
    expect(lastTradingDates(dates)).toHaveLength(30);
    expect(lastTradingDates(null)).toEqual([]);
  });

  it('maps stage runs and hits onto dates', () => {
    const ds = ['2026-11-01', '2026-11-02', '2026-11-03'];
    expect(stageByDates([['Bull', '2026-10-01', '2026-11-01'], ['Warning', '2026-11-03', '2026-11-03']], ds)).toEqual(['Bull', null, 'Warning']);
    expect(hitsOnDates(['2026-11-02'], ds)).toEqual([false, true, false]);
  });

  const summary = {
    n_closed: 496, win_rate_pct: 29.23, avg_return_pct: -1.31, avg_mfe_pct: 8.41,
    by_stage: [{ stage: 'S.Bull', n: 269, avg_return_pct: -1.72, win_rate_pct: 23.42, avg_mfe_pct: 10.37 }, { stage: 'Bear', n: 1, avg_return_pct: -8, win_rate_pct: 0, avg_mfe_pct: 8 }],
  };

  it('uses by_stage of the entry stage when n >= 30, else the scan overall', () => {
    expect(statForSetup('sepa', 'S.Bull', summary)).toMatchObject({ stage: 'S.Bull', n: 269, avgMfe: 10.37 });
    expect(statForSetup('sepa', 'Bear', summary)).toMatchObject({ stage: null, entryStage: 'Bear', n: 496, avgMfe: 8.41 });
    expect(statForSetup('sepa', 'ไม่มีข้อมูล', summary)).toMatchObject({ stage: null, n: 496 });
    expect(statForSetup('sepa', 'S.Bull', undefined)).toBeNull();
    // ช่วงที่วัด: scan_range ของสแกนนั้นในไฟล์ → from / to ติดไปกับแถวสถิติ · ไม่มี → null
    expect(statForSetup('sepa', 'S.Bull', { ...summary, scan_range: { first_date: '2026-06-24', last_date: '2026-12-08' } }))
      .toMatchObject({ from: '2026-06-24', to: '2026-12-08', n: 269 });
    expect(statForSetup('sepa', 'S.Bull', summary)).toMatchObject({ from: null, to: null });
  });

  const rc = {
    sepa: {
      setups: [
        { ticker: 'KBANK', entry_date: '2026-06-25', entry_price: 212, exit_date: '2026-10-05', holding_days: 69, return_pct: 11.32, mfe_pct: 23.11, mae_pct: 0.47, status: 'closed', setup_seq: 1, stage_at_entry: 'S.Bull' },
        { ticker: 'KBANK', entry_date: '2026-10-28', entry_price: 250, holding_days: 16, return_pct: 0, mfe_pct: 3.2, mae_pct: -4.4, status: 'open', setup_seq: 2, stage_at_entry: 'S.Bull' },
        { ticker: 'OTHER', entry_date: '2026-10-28', entry_price: 9, status: 'open', setup_seq: 1 },
      ],
      setup_summary: summary,
    },
    kell: {
      setups: [{ ticker: 'KBANK', entry_date: '2026-09-16', entry_price: 250, exit_date: '2026-09-30', status: 'closed', setup_seq: 2, return_pct: -6.4 }],
      setup_summary: summary,
    },
  };

  it('keeps open setups of this ticker + the latest closed one', () => {
    const { open, lastClosed } = setupsForTicker(rc, 'KBANK');
    expect(open.map(o => `${o.scan}#${o.seq}`)).toEqual(['sepa#2']);
    expect(lastClosed).toMatchObject({ scan: 'sepa', seq: 1, status: 'closed' });
    expect(setupsForTicker(rc, 'NONE')).toEqual({ open: [], lastClosed: null });
  });

  it('builds the card for one ticker (with data)', () => {
    const ds = ['2026-11-18', '2026-11-19'];
    const card = buildScanHistoryCard({
      ticker: 'KBANK', dates: ds, stageRuns: [['S.Bull', '2026-11-10', '2026-11-19']],
      hitDates: { sepa: ['2026-11-19'], kell: [], breakout: undefined },
      scanDays: { sepa: { KBANK: 18 }, kell: { KBANK: 16 } }, reportCard: rc,
    });
    expect(card?.rows.map(r => [r.key, r.days, r.hits])).toEqual([['sepa', 18, [false, true]]]);
    expect(card?.setups.map(s => s.status)).toEqual(['open', 'closed']);
    expect(card?.stats.map(s => s.scan)).toEqual(['sepa']);
    expect(card?.stage).toEqual(['S.Bull', 'S.Bull']);
  });

  it('builds an empty card for a ticker with no data (stage row + message)', () => {
    const card = buildScanHistoryCard({ ticker: 'NONE', dates: ['2026-11-19'], stageRuns: undefined, hitDates: {}, scanDays: null, reportCard: null });
    expect(card).toEqual({ dates: ['2026-11-19'], stage: [null], rows: [], setups: [], stats: [] });
    expect(buildScanHistoryCard({ ticker: 'NONE', dates: undefined, stageRuns: undefined, hitDates: {}, scanDays: null, reportCard: null })).toBeNull();
  });

  const stat = (o: Partial<StatRow>): StatRow => ({ scan: 'sepa', label: 'SEPA', stage: 'S.Bull', entryStage: 'S.Bull', n: 269, winRate: 23.4, avgReturn: -1.72, avgMfe: 10.37, from: null, to: null, ...o });

  it('summary rules', () => {
    expect(statsSummary([stat({})])?.text).toBe('setup แบบนี้มักวิ่งไปก่อน (SEPA เฉลี่ย +10.4%) แต่คืนกำไรเมื่อรอหลุดสแกน → ควรมีจุดขายทำกำไร');
    expect(statsSummary([stat({ avgReturn: 0, avgMfe: 5 })])?.text).toMatch(/^setup แบบนี้มักวิ่งไปก่อน/);
    expect(statsSummary([stat({ winRate: 50, avgReturn: 0.5, avgMfe: 4 })])?.text).toMatch(/^สถิติ setup แบบนี้เป็นบวก/);
    expect(statsSummary([stat({ winRate: 49.9, avgReturn: 0.5, avgMfe: 4 })])?.text).toBe('สถิติ setup แบบนี้ยังไม่ชัด');
    expect(statsSummary([stat({ avgReturn: -0.2, avgMfe: 4.9 })])?.text).toBe('สถิติ setup แบบนี้ยังไม่ชัด');
    expect(statsSummary([])).toBeNull();
  });
});

describe('money flow (card 3)', () => {
  const nvdr = {
    latest_date: '2026-11-18',
    today: [{ Date: '2026-11-18', Symbol: 'KBANK', Buy: 635398828.04, Sell: 765563772.04, Total: 1, Net: -130164944.0 }],
    '5d': [{ Symbol: 'KBANK', Buy: 5815290603.04, Sell: 7348817959.04, Total: 1, Net: -1533527356.0 }],
  };

  it('slices NVDR of one ticker', () => {
    const f = nvdrForTicker(nvdr, 'KBANK');
    expect(f.nvdrDate).toBe('2026-11-18');
    expect(f.today?.net).toBe(-130164944);
    expect(fmtMillion(f.d5!.net)).toBe('−1,534');
    expect(fmtMillion(f.d5!.buy, false)).toBe('5,815');
    expect(nvdrForTicker(nvdr, 'NONE')).toEqual({ nvdrDate: null, today: null, d5: null });
  });

  const series = (last: number, prev: number) => [...Array(10).fill(50), prev, ...Array(19).fill(60), last];
  const hist = {
    sectors: {
      SET: { Financials: { rs_series: series(62, 60), subsectors: { Banking: { rs_series: series(87, 84) }, Empty: { rs_series: [null, null] } } } },
      MAI: { Consumer: { rs_series: series(45, 50), subsectors: {} } },
    },
  };

  it('uses the subsector, falls back to the sector', () => {
    expect(groupRs(hist, 'SET', 'Financials', 'Banking')).toMatchObject({ group: 'Banking', level: 'subsector', latest: 87, prev20: 84 });
    expect(groupRs(hist, 'SET', 'Financials', 'Banking')?.series).toHaveLength(21);
    expect(groupRs(hist, 'SET', 'Financials', 'Empty')).toMatchObject({ group: 'Financials', level: 'sector', latest: 62 });
    expect(groupRs(hist, 'MAI', 'Consumer', null)).toMatchObject({ group: 'Consumer', level: 'sector', latest: 45, prev20: 50 });
    expect(groupRs(hist, 'SET', 'Nope', null)).toBeNull();
    expect(groupRs(hist, null, 'Financials', null)).toBeNull();
  });

  const rs = (latest: number, prev20: number | null) => ({ group: 'Banking', level: 'subsector' as const, latest, prev20, series: [] });

  it('summary rules', () => {
    const sell = { buy: 1, sell: 2, net: -1 };
    expect(moneyFlowSummary({ nvdrDate: null, today: null, d5: sell, rs: rs(87, 84) })).toEqual({ text: 'กลุ่ม Banking ยังแข็ง และแข็งขึ้น · ต่างชาติขายสุทธิ 5 วัน', tone: 'neutral' });
    expect(moneyFlowSummary({ nvdrDate: null, today: null, d5: { buy: 2, sell: 1, net: 1 }, rs: rs(70, 72) })?.text).toBe('กลุ่ม Banking ยังแข็ง · ต่างชาติซื้อสุทธิ 5 วัน');
    expect(moneyFlowSummary({ nvdrDate: null, today: null, d5: null, rs: rs(40, 45) })?.text).toBe('กลุ่ม Banking อ่อน แต่อ่อนลง');
    expect(moneyFlowSummary({ nvdrDate: null, today: null, d5: null, rs: rs(55, null) })?.text).toBe('กลุ่ม Banking กลาง ๆ');
    expect(moneyFlowSummary({ nvdrDate: null, today: null, d5: sell, rs: null })?.text).toBe('ต่างชาติขายสุทธิ 5 วัน');
    expect(moneyFlowSummary({ nvdrDate: null, today: null, d5: null, rs: null })).toBeNull();
  });
});

describe('NVDR lag label', () => {
  it('counts calendar days to the Bangkok scan date', () => {
    expect(nvdrLagDays('2026-11-19', '2026-11-20T18:05:07+07:00')).toBe(1);
    expect(nvdrLagDays('2026-11-20', '2026-11-23T18:05:00+07:00')).toBe(3); // Mon scan, Fri data
    // 00:30 ICT on the 21st = 17:30 UTC on the 20th → Bangkok date is the 21st
    expect(nvdrLagDays('2026-11-20', '2026-11-20T17:30:00Z')).toBe(1);
  });
  it('warns only above 4 calendar days', () => {
    expect(isNvdrStale('2026-11-19', '2026-11-20T18:05:07+07:00')).toBe(false);
    expect(isNvdrStale('2026-11-19', '2026-11-23T18:05:00+07:00')).toBe(false); // 4 = holiday Friday
    expect(isNvdrStale('2026-11-18', '2026-11-23T18:05:00+07:00')).toBe(true);
    expect(isNvdrStale('2026-07-21', '2026-11-23T18:05:00+07:00')).toBe(true);
  });
  it('never warns without a scan date or a valid NVDR date', () => {
    expect(isNvdrStale('2026-07-21', null)).toBe(false);
    expect(isNvdrStale(null, '2026-11-23T18:05:00+07:00')).toBe(false);
    expect(isNvdrStale('2026-07-21', 'bad')).toBe(false);
    expect(nvdrLagDays('x', '2026-11-23T18:05:00+07:00')).toBeNull();
  });
});
