import { describe, expect, it } from 'vitest';
import { buildRows, type QsInputs } from './quantScanner';
import { buildDesk } from './scanDesk';
import { mergeStocks, type ScannerRaw } from './scannerStocks';
import { clearButtons, countTabs, filterStocks, formulaCount, inTab, isNewFor, MULTI, receiveQuery, strategyCount, toggleFormula, toggleStrategy, viewFromUrl, viewToQuery } from './scannerView';

const DATES = Array.from({ length: 40 }, (_, i) => new Date(Date.UTC(2026, 9, 29 + i)).toISOString().slice(0, 10));
const DAY = DATES[39];
const base = (ticker: string, stage: string, price = 10) => ({ ticker, price, stage, rs: 80, isFund: false });
const inputs: QsInputs = {
  base: [base('NEAR', 'S.Bull'), base('GRAY', 'Bull'), base('BEARK', 'Bear'), base('EFBEAR', 'Bear'), base('EFLOW', 'Bull'), base('PENNY', 'Bull', 1)],
  adtv: { NEAR: 50, GRAY: 20, BEARK: 30, EFBEAR: 40, EFLOW: 1, PENNY: 9 }, subsector: { NEAR: 'Banking' },
  sepa: [{ Ticker: 'NEAR', VCP_Contracting: true, VCP_T: 2, VCP_ToPivot: 2, VCP_Pivot: 11 }, { Ticker: 'PENNY' }] as never,
  kell: [{ Ticker: 'GRAY' }, { Ticker: 'BEARK' }], rs7: [], breakout: [], lekkung: [], ppbp: [],
};
const px = (n: number) => DATES.map((_, i) => (i >= 40 - n ? 10 + i / 10 : null));
const TV = {
  trade_date: DAY, dates: DATES, set_close: DATES.map(() => 1400),
  scans: {
    th_efin_formula: { label: 'eFin', desc: 'x', ok: true, tickers: ['EFBEAR', 'EFLOW', 'NEAR', 'PENNY'] },
    th_52w_high: { label: '52W high', desc: 'y', ok: true, tickers: ['NEAR'] },
  },
  stocks: { NEAR: { name: 'Near PCL', close: 13.9, chg: 1, closes: px(40), ema50: px(5) }, EFBEAR: { close: 7, closes: px(3), ema50: [] }, GRAY: { closes: px(40), ema50: [] } },
};
const RAW: ScannerRaw = {
  combined: { data: [{ ticker: 'NEAR', rs_score: 80 }, { ticker: 'EFBEAR', price: 8, rs_score: 40, oneil: true }] },
  marketStage: [
    { Ticker: 'EFBEAR', Stage: 'Bull', Stage_Confirmed: 'Bear', Bar_Count_Confirmed: 7, 'ADTV(MB)': 40, PE_Ratio: 12.3 },
    { Ticker: 'EFLOW', Stage: 'Bull', 'ADTV(MB)': 1 }, { Ticker: 'PENNY', Stage: 'Bull', 'ADTV(MB)': 9 },
  ],
  sparklines: { BEARK: Array(30).fill(5), EFBEAR: Array(30).fill(8) },
};
const make = (tv: unknown = TV) => mergeStocks(buildRows(inputs), inputs, buildDesk({ tv, history: null, lekkung: null, lekkungDiff: null }), RAW);
const rows = make(), IDS = ['th_efin_formula', 'th_52w_high'], NO = new Set<string>();
const open = (q: string, saved = NO, r = rows) => viewFromUrl(new URLSearchParams(q), r, IDS, saved);
const names = (v: ReturnType<typeof open>, saved = NO) => filterStocks(rows, v, saved).filter(r => inTab(r, v.tab)).map(r => r.ticker);
const of = (t: string) => rows.find(r => r.ticker === t)!;

describe('mergeStocks', () => {
  it('หุ้นละ 1 แถว · ลำดับของ /scanner ก่อน · ติดเฉพาะสูตรอยู่ท้ายและไม่มีจุดเข้า', () => {
    expect(rows.slice(0, 3).map(r => r.ticker)).toEqual(buildRows(inputs).map(r => r.ticker));
    expect(new Set(rows.map(r => r.ticker)).size).toBe(rows.length);
    expect(rows.slice(3).every(r => r.tab === null && r.chips.length === 0 && r.nearestPct === null)).toBe(true);
    expect(of('PENNY').excluded).toEqual(['sepa']);
  });
  it('Stage ยืนยัน / ADTV / P/E จาก market_stage · RS และราคาจาก combined', () => {
    expect(of('EFBEAR')).toMatchObject({ stage: 'Bear', stageDays: 7, adtv: 40, pe: 12.3, rs: 40, price: 8, canslim: true });
  });
  it('มีราคามากกว่ากราฟย่อ = กราฟเต็มเอง · ไม่งั้นกราฟย่อ · ไม่มีเลย = none', () => {
    expect([of('NEAR').chart, of('GRAY').chart, of('BEARK').chart, of('EFBEAR').chart, of('EFLOW').chart]).toEqual(['full', 'full', 'short', 'short', 'none']);
  });
  it('tv_scans.json หาย / ผิดรูป → เหลือหุ้นของ /scanner ครบ ไม่ throw', () => {
    for (const bad of [null, [], 'x', { scans: [] }, { trade_date: 5, scans: {}, stocks: {} }]) expect(make(bad).map(r => r.ticker)).toEqual(['NEAR', 'BEARK', 'GRAY']);
    const odd = make({ trade_date: DAY, scans: { a: 5, th_efin_formula: { ok: true, tickers: 'x' } }, stocks: { NEAR: 7, GRAY: { closes: 'x' } } });
    expect(odd.map(r => r.ticker)).toEqual(['NEAR', 'BEARK', 'GRAY']);
  });
});

describe('ปุ่มสูตรคัดหุ้น', () => {
  it('เลขบนปุ่ม = ติดสูตร + ผ่าน ADTV เท่านั้น ไม่ขึ้นกับแท็บ / Stage', () => {
    expect([formulaCount(rows, 5, IDS[0]), formulaCount(rows, 0, IDS[0]), formulaCount(rows, 5, IDS[1]), formulaCount(rows, 5, MULTI)]).toEqual([3, 4, 1, 1]);
  });
  it('กดแล้วเห็นครบเท่าเลขบนปุ่ม (รวมหุ้นขาลง) · ยกเลิกแล้วกลับแท็บ / Stage เดิม', () => {
    const v0 = open('tab=near'), v1 = toggleFormula(v0, IDS[0]);
    expect([v1.tab, v1.stages.size]).toEqual(['all', 0]);
    expect(names(v1)).toHaveLength(formulaCount(rows, 5, IDS[0]));
    const v2 = toggleFormula(v1, IDS[1]);
    const back = toggleFormula(toggleFormula(v2, IDS[0]), IDS[1]);
    expect(viewToQuery(back)).toBe(viewToQuery(v0));
    expect(viewToQuery(clearButtons(toggleStrategy(v2, 'sepa')))).toBe(viewToQuery(v0));
  });
  it('เลือกทั้ง 2 กลุ่ม = ต้องติดทั้งคู่', () => expect(names(toggleStrategy(toggleFormula(open(''), IDS[0]), 'sepa'))).toEqual(['NEAR']));
});

describe('แท็บและ URL', () => {
  it('ติดเฉพาะสูตรนับเฉพาะแท็บทั้งหมด', () => {
    expect(countTabs(rows)).toEqual({ today: 0, near: 1, watch: 2, all: 6 });
    expect(strategyCount(rows, open('tab=watch&stage=all'), 'kell')).toBe(2);
  });
  it('ไม่ระบุแท็บ = แท็บแรกที่มีหุ้น · ระบุแล้วใช้ตามนั้นแม้ว่าง', () => {
    expect([open('').tab, open('tab=today').tab, open('tab=zzz').tab]).toEqual(['near', 'today', 'near']);
  });
  it('ลิงก์จาก Overview: tab + need + adtv + stage', () => {
    const v = open('tab=all&need=sepa,kell&adtv=0&stage=all');
    expect(v).toMatchObject({ tab: 'all', need: ['sepa', 'kell'], minAdtv: 0 });
    expect(v.stages.size).toBe(0);
    expect(names({ ...v, need: ['kell'] })).toEqual(['BEARK', 'GRAY']);
  });
  it('ลิงก์เดิมของ /scan-desk: ticker (แม้โดนตัวกรองเริ่มต้นตัด) · view · filter', () => {
    expect(names(open('ticker=efbear'))).toContain('EFBEAR');
    expect(names(open('ticker=EFLOW'))).toContain('EFLOW');
    expect(open('ticker=GRAY').tab).toBe('watch');
    expect(open('view=wall').view).toBe('wall');
    expect(names(open('filter=th_efin_formula'))).toEqual(['NEAR', 'EFBEAR', 'PENNY']);
    expect(names(open('filter=saved', new Set(['GRAY'])), new Set(['GRAY']))).toEqual(['GRAY']);
  });
  it('ไป-กลับ URL ได้ค่าเดิม', () => {
    for (const q of ['tab=near', 'tab=all&view=wall&strategy=sepa,kell&need=rs7&filter=multi,saved&adtv=2&stage=Bull,Bear&sub=Banking&ticker=NEAR', 'tab=watch&stage=all']) expect(viewToQuery(open(q))).toBe(q);
  });
});

it('ป้าย NEW: กรองสูตรอยู่ = เฉพาะสูตรที่เลือก', () => {
  const r = { newIn: [IDS[1]] };
  expect([isNewFor(r, NO), isNewFor(r, new Set([IDS[1]])), isNewFor(r, new Set([IDS[0]])), isNewFor(r, new Set([MULTI]))]).toEqual([true, true, false, true]);
});

describe('receiveQuery', () => {
  it('ค่าที่หน้าเขียนเอง (มาช้า / ข้ามบางค่า) ไม่ใช่การนำทาง', () => {
    expect(receiveQuery(['a', 'b', 'c'], 'b')).toEqual({ navigated: false, written: ['c'] });
    expect(receiveQuery(['c'], 'c')).toEqual({ navigated: false, written: [] });
  });
  it('กดเมนู / back = นำทาง · back ไปค่าที่เคยเขียนและมาถึงแล้วก็ใช่', () => {
    expect(receiveQuery(['a'], '')).toEqual({ navigated: true, written: [] });
    expect(receiveQuery(receiveQuery(['a'], 'a').written, 'a').navigated).toBe(true);
  });
});
