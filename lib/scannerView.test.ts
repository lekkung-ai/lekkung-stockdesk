import { describe, expect, it } from 'vitest';
import type { QsInputs } from './quantScanner';
import { buildDesk, EFIN_ID, LEKKUNG_ID } from './scanDesk';
import { buildPages, type PagesRaw, type PageId } from './scanPages';
import { ANY, choose, hasPick, hasStates, isNewFor, listOf, MULTI, pickCount, poolOf, receiveQuery, STATE_KEYS, stateOf, toggleStage, viewFromUrl, viewToQuery, type ScanView } from './scannerView';
import { planMap, PLAN_ORDER } from './strategyPage';

const DATES = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2026, 9, 29 + i)).toISOString().slice(0, 10));
const DAY = DATES[39];
const base = (ticker: string, stage: string, price = 10, isFund = false) => ({ ticker, price, stage, rs: 80, isFund });
const SEPA = [{ Ticker: 'NEAR', VCP_Contracting: true, VCP_T: 2, VCP_ToPivot: 2, VCP_Pivot: 11 }, { Ticker: 'GRAY' }, { Ticker: 'PENNY' }];
const inputs: QsInputs = {
  base: [base('NEAR', 'S.Bull'), base('GRAY', 'Bull'), base('BEARK', 'Bear'), base('EFBEAR', 'Bear'), base('EFLOW', 'Bull'), base('PENNY', 'Bull', 1), base('FUND', 'Bull', 9, true)],
  adtv: {}, subsector: { NEAR: 'Banking' },
  sepa: SEPA as never, kell: [{ Ticker: 'GRAY' }, { Ticker: 'BEARK' }, { Ticker: 'FUND' }], rs7: [], breakout: [], lekkung: ['NEAR', 'EFBEAR'], ppbp: ['PENNY'],
};
const px = (n: number) => DATES.map((_, i) => (i >= 40 - n ? 10 + i / 10 : null));
const TV = {
  trade_date: DAY, dates: DATES, set_close: DATES.map(() => 1400),
  scans: {
    [EFIN_ID]: { label: 'eFin', desc: 'x', ok: true, tickers: ['EFBEAR', 'EFLOW', 'NEAR'] },
    th_52w_high: { label: '52W high', desc: 'y', ok: true, tickers: ['NEAR'] },
    th_fin_and_volume: { label: 'Fin&Vol', desc: 'z', ok: false, tickers: [] },
    th_new: { label: 'สูตรใหม่', desc: 'n', ok: true, tickers: ['EFLOW'] },
  },
  stocks: { NEAR: { name: 'Near PCL', close: 13.9, chg: 1, high52: 15, closes: px(40), ema50: px(5) }, EFBEAR: { close: 7, closes: px(3), ema50: [] } },
};
const adtv = (Ticker: string, mb: number, x = {}) => ({ Ticker, Stage: 'Bull', 'ADTV(MB)': mb, ...x });
const pages = (tv: unknown = TV, o: Partial<PagesRaw> = {}) => buildPages({
  inputs, plans: planMap({ sepa: SEPA, oneil: [], kell: inputs.kell, rs7: [] }),
  desk: buildDesk({ tv, history: null, lekkung: null, lekkungDiff: null }),
  why: { tv, lekkung: new Map(), daytrade: new Map(), breakout: new Map(), ppbp: new Map() },
  sepa: SEPA, oneil: [], missing: new Set(),
  combined: { data: [{ ticker: 'NEAR', rs_score: 80 }] },
  marketStage: [adtv('NEAR', 50), adtv('GRAY', 20), adtv('BEARK', 30), adtv('EFBEAR', 40, { Stage_Confirmed: 'Bear', Bar_Count_Confirmed: 7, PE_Ratio: 12.3 }), adtv('EFLOW', 1), adtv('PENNY', 9)],
  checklist: [{ Ticker: 'GRAY', '52W_High': 12 }],
  sparklines: { BEARK: Array(30).fill(5), GRAY: [...Array(29).fill(8), 10] },
  fresh: { kell: new Set(['GRAY']), [EFIN_ID]: new Set(['NEAR']) }, seen: {}, reportCard: {}, ...o,
});
const P = pages(), NO = new Set<string>();
const keysOf = (page: PageId) => P[page].picks.map(p => p.key);
const open = (page: PageId, q: string) => viewFromUrl(page, new URLSearchParams(q), P[page].rows, keysOf(page), Object.keys(P.labels));
const names = (page: PageId, v: ScanView, saved = NO) => listOf(P[page].rows, v, saved).map(r => r.ticker);
const of = (page: PageId, t: string) => P[page].rows.find(r => r.ticker === t)!;

describe('buildPages', () => {
  it('/scanner: หุ้นสามัญ ≥ 2 บาทที่ผ่าน ≥ 1 ใน 5 กลยุทธ์ · ใกล้จุดเข้าก่อน', () => {
    expect(P.scanner.rows.map(r => r.ticker)).toEqual(['NEAR', 'GRAY', 'BEARK']);
    expect(P.scanner.picks.map(p => p.key)).toEqual(PLAN_ORDER);
    expect(P.scanner.picks.map(p => [p.total, p.excluded])).toEqual([[3, 1], [1, 0], [3, 1], [0, 0], [0, 0]]);
    expect(of('scanner', 'NEAR').keys).toEqual(['sepa', 'vcp']);
  });
  it('/scan-desk: เรียงตามจำนวนสูตร (eFin + Lekkung Growth = 1) แล้ว ADTV · สูตรใหม่ต่อท้ายเอง', () => {
    expect(P.desk.rows.map(r => r.ticker)).toEqual(['NEAR', 'EFLOW', 'EFBEAR', 'PENNY']);
    expect(keysOf('desk')).toContain('th_new');
    expect(P.desk.rows.every(r => r.chips.length === 0)).toBe(true);
    expect(of('desk', 'NEAR').why[EFIN_ID].every(c => c[2] === null && c[3] === null)).toBe(true);
  });
  it('แต่ละหน้าบอกว่าอีกหน้าติดอะไร · หุ้นที่อยู่คนละหน้า', () => {
    expect(of('scanner', 'NEAR')).toMatchObject({ cross: [EFIN_ID, 'lekkung', 'th_52w_high'], crossListed: true });
    expect(of('desk', 'PENNY')).toMatchObject({ keys: ['ppbp'], cross: ['sepa'], crossListed: false });
    expect(P.scanner.elsewhere.sort()).toEqual(['EFBEAR', 'EFLOW', 'PENNY']);
    expect(P.desk.elsewhere.sort()).toEqual(['BEARK', 'GRAY']);
  });
  it('แผน / เงื่อนไขของอีกหน้ามาพร้อมแถว (เท่ากับของหน้านั้น) เฉพาะหุ้นที่อยู่ทั้ง 2 หน้า', () => {
    expect(of('desk', 'NEAR').crossChips).toEqual(of('scanner', 'NEAR').chips);
    expect(of('scanner', 'NEAR').crossWhy).toEqual(of('desk', 'NEAR').why);
    expect([of('desk', 'PENNY').crossChips, of('desk', 'EFLOW').crossChips, of('scanner', 'GRAY').crossWhy]).toEqual([undefined, undefined, undefined]);
  });
  it('ราคา / กราฟ / 52 สัปดาห์จากแหล่งที่มี', () => {
    expect(of('desk', 'EFBEAR')).toMatchObject({ stage: 'Bear', adtv: 40, pe: 12.3, chart: 'full' });
    expect(of('scanner', 'GRAY')).toMatchObject({ chart: 'short', high52: 12, chg: 25 });
    expect([of('scanner', 'NEAR').chart, of('scanner', 'BEARK').chart, of('desk', 'EFLOW').chart]).toEqual(['full', 'short', 'none']);
    expect(of('scanner', 'BEARK').chg).toBeNull();
  });
  it('ดึงไม่สำเร็จ ≠ 0 ตัว: ok=false / ไม่มีไฟล์', () => {
    expect(P.desk.picks.filter(p => !p.ok).map(p => p.key)).toEqual(['th_quality_uptrend', 'th_fin_and_volume', LEKKUNG_ID, 'th_top_gainer_daytrade']);
    expect(pages(TV, { missing: new Set(['ppbp']) }).desk.picks.find(p => p.key === 'ppbp')!.ok).toBe(false);
  });
  it('tv_scans.json หาย / ผิดรูป → /scanner ครบ · /scan-desk เหลือสูตรของเราเอง', () => {
    for (const bad of [null, [], 'x', { scans: [] }, { trade_date: 5, scans: {}, stocks: {} }]) {
      const p = pages(bad);
      expect(p.scanner.rows.map(r => r.ticker)).toEqual(['NEAR', 'GRAY', 'BEARK']);
      expect(p.desk.rows.map(r => r.ticker)).toEqual(['NEAR', 'EFBEAR', 'PENNY']);
    }
  });
});

describe('เลขบนปุ่ม = รายชื่อหลังกด', () => {
  const views = (page: PageId) => ['', 'adtv=0', 'stage=Bull', 'sub=Banking', 'filter=saved', 'need=sepa,kell', 'adtv=0&stage=S.Bull,Bull,Accumulation'].map(q => open(page, q));
  it('ทุกปุ่มของทั้ง 2 หน้า ทุกตัวกรอง', () => {
    const saved = new Set(['NEAR', 'PENNY']);
    for (const page of ['scanner', 'desk'] as const) for (const v of views(page)) {
      const pool = poolOf(P[page].rows, v, saved);
      for (const k of [...keysOf(page), ANY, MULTI]) {
        const after = { ...choose({ ...v, sel: k === ANY ? 'x' : ANY }, k) };
        expect([page, k, names(page, after, saved).length]).toEqual([page, k, pickCount(pool, k)]);
        if (hasStates(page, k)) for (const s of STATE_KEYS) expect(names(page, { ...after, state: s }, saved)).toHaveLength(pool.filter(r => hasPick(r, k) && (s === 'all' || stateOf(r, k) === s)).length);
      }
    }
  });
  it('ติด 2 สูตรขึ้นไป: eFin + Lekkung Growth ไม่นับเป็น 2', () => {
    expect(names('desk', open('desk', 'filter=multi&adtv=0'))).toEqual(['NEAR', 'EFLOW']);
  });
  it('กดซ้ำ = ทั้งหมด · เปลี่ยนปุ่ม = ทุกสถานะ', () => {
    const v = choose(open('scanner', 'tab=near'), 'sepa');
    expect(v).toMatchObject({ sel: 'sepa', state: 'all' });
    expect(choose(v, 'sepa').sel).toBe(ANY);
  });
  it('SEPA / Kell / CAN SLIM ไม่มีสถานะ · VCP / RS-7 / ทั้งหมดมี · /scan-desk ไม่มี', () => {
    expect([ANY, ...PLAN_ORDER].map(k => hasStates('scanner', k))).toEqual([true, false, true, false, true, false]);
    expect(hasStates('desk', ANY)).toBe(false);
  });
  it('NEW ตามปุ่มที่เลือก', () => {
    expect([ANY, 'kell', 'sepa'].map(k => isNewFor(of('scanner', 'GRAY'), k))).toEqual([true, true, false]);
  });
});

describe('URL', () => {
  const rt = (page: PageId, q: string) => viewToQuery(page, open(page, q));
  it('ไป-กลับเหมือนเดิม · ค่าเริ่มต้น = ว่าง', () => {
    for (const q of ['', 'tab=near&strategy=vcp', 'view=wall&strategy=kell&adtv=10', 'need=sepa,kell', 'filter=saved', 'stage=S.Bull,Bull,Accumulation', 'sub=Banking&ticker=NEAR']) expect(rt('scanner', q)).toBe(q);
    for (const q of ['', 'filter=lekkung', 'filter=multi,saved', `view=table&filter=${EFIN_ID}`, 'adtv=0&ticker=EFLOW']) expect(rt('desk', q)).toBe(q);
  });
  it('ค่าที่ไม่รู้จักถูกข้าม · หลายปุ่มใช้ตัวแรก · กลยุทธ์ไม่มีจุดเข้า = ทุกสถานะ', () => {
    expect(rt('scanner', 'strategy=x,rs7,sepa&tab=zz&view=q&sub=No&need=foo,SEPA')).toBe('strategy=rs7&need=sepa');
    expect(rt('scanner', 'strategy=sepa&tab=near')).toBe('strategy=sepa');
    expect(rt('desk', 'filter=zzz,ppbp,breakout&tab=near')).toBe('filter=ppbp');
  });
  it('ลิงก์ที่ระบุหุ้นสภาพคล่องต่ำ → เปิดกว้าง', () => {
    expect(open('desk', 'ticker=eflow')).toMatchObject({ ticker: 'EFLOW', minAdtv: 0 });
    expect(open('desk', 'ticker=EFLOW&adtv=10').minAdtv).toBe(10);
  });
  it('need= นับของทั้ง 2 หน้า', () => {
    expect(names('scanner', open('scanner', 'need=sepa,lekkung'))).toEqual(['NEAR']);
    expect(names('scanner', open('scanner', 'need=sepa,kell'))).toEqual(['GRAY']);
  });
  it('Stage: เลือกทีละอัน · เอาออกหมด = ทุก Stage', () => {
    const v = toggleStage(open('scanner', ''), 'Bear');
    expect(names('scanner', v)).toEqual(['BEARK']);
    expect(toggleStage(v, 'Bear').stages.size).toBe(0);
  });
  it('receiveQuery: ค่าที่หน้าเขียนเองไม่ใช่การนำทาง', () => {
    expect(receiveQuery(['a', 'b', 'c'], 'b')).toEqual({ navigated: false, written: ['c'] });
    expect(receiveQuery(['a'], '')).toEqual({ navigated: true, written: [] });
  });
});
