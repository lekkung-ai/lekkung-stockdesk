import { describe, expect, it } from 'vitest';
import { buildRows, type QsInputs } from './quantScanner';
import { buildDesk } from './scanDesk';
import { mergeStocks, type ScannerRaw } from './scannerStocks';
import { ANY, clearButtons, countTabs, filterStocks, formulaCount, inTab, isNewFor, MULTI, receiveQuery, strategyStocks, toggleFormula, toggleStrategy, viewFromUrl, viewToQuery } from './scannerView';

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
const strategyCount = (...a: Parameters<typeof strategyStocks>) => strategyStocks(...a).length;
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
    const n = (q: string, id: string) => formulaCount(rows, open(q), id, NO);
    expect([n('', IDS[0]), n('adtv=0', IDS[0]), n('', IDS[1]), n('', MULTI)]).toEqual([3, 4, 1, 1]);
    expect([n('tab=watch', IDS[0]), n('stage=Bear', IDS[0])]).toEqual([3, 3]);
  });
  it('กดแล้วเห็นครบเท่าเลขบนปุ่ม (รวมหุ้นขาลง) · ยกเลิกแล้วกลับแท็บ / Stage เดิม', () => {
    const v0 = open('tab=near'), v1 = toggleFormula(v0, IDS[0]);
    expect([v1.tab, v1.stages.size]).toEqual(['all', 0]);
    expect(names(v1)).toHaveLength(formulaCount(rows, v0, IDS[0], NO));
    const v2 = toggleFormula(v1, IDS[1]);
    expect([v2.formula, v2.tab, v2.stages.size]).toEqual([IDS[1], 'all', 0]);
    expect(names(v2)).toEqual(['NEAR']);
    // เปลี่ยนแท็บ / Stage ระหว่างเลือกสูตร แล้วสลับ = เห็นครบตามเลข · เลิกเลือก = ค่าก่อนปุ่มแรก
    const moved = { ...v2, tab: 'near' as const, stages: new Set(['Bull']) };
    const v3 = toggleFormula(moved, IDS[0]);
    expect(names(v3)).toHaveLength(formulaCount(rows, moved, IDS[0], NO));
    expect(viewToQuery(toggleFormula(v3, IDS[0]))).toBe(viewToQuery(v0));
    expect(viewToQuery(clearButtons(toggleStrategy(v2, 'sepa')))).toBe(viewToQuery(v0));
  });
  it('ปุ่ม "ทั้งหมด" = ติดอย่างน้อย 1 สูตรและผ่าน ADTV', () => {
    const v = toggleFormula(open(''), ANY);
    expect(names(v)).toEqual(['NEAR', 'EFBEAR', 'PENNY']);
    expect(formulaCount(rows, open('adtv=0'), ANY, NO)).toBe(4);
    expect(viewToQuery(v)).toContain('filter=any');
  });
  it('แถวกลยุทธ์ใช้กฎเดียวกัน: ทีละปุ่ม · ค่าก่อนเลือกใช้ร่วมกันทั้ง 2 แถว', () => {
    const v0 = open('tab=near'), a = toggleStrategy(v0, 'kell'), b = toggleStrategy(a, 'sepa'), c = toggleFormula(b, IDS[0]);
    expect([a.strategy, a.tab, a.stages.size]).toEqual(['kell', 'all', 0]);
    expect(names(a)).toEqual(['BEARK', 'GRAY']);
    expect([b.strategy, names(c)]).toEqual(['sepa', ['NEAR']]);
    const d = toggleStrategy(c, 'sepa');   // ยังเลือกสูตรอยู่ = ยังไม่คืนค่า
    expect([d.tab, d.stages.size, d.formula]).toEqual(['all', 0, IDS[0]]);
    expect(viewToQuery(toggleFormula(d, IDS[0]))).toBe(viewToQuery(v0));
    expect(viewToQuery(toggleStrategy(toggleFormula(c, IDS[0]), 'sepa'))).toBe(viewToQuery(v0));
  });
  it('ปุ่ม "ทั้งหมด" ของแถวกลยุทธ์ = ผ่านอย่างน้อย 1 กลยุทธ์', () => {
    expect(names(toggleStrategy(open(''), ANY))).toEqual(['NEAR', 'BEARK', 'GRAY']);
  });
  it('ลิงก์เก่าที่มีหลายกลยุทธ์ = ใช้ตัวแรกที่รู้จัก · เปิดแท็บทั้งหมด + ทุก Stage', () => {
    const v = open('strategy=zzz,kell,sepa');
    expect([v.strategy, v.tab, v.stages.size]).toEqual(['kell', 'all', 0]);
  });
  it('ลิงก์เก่าที่มีหลายสูตร = ใช้ตัวแรกที่รู้จัก', () => {
    expect(open('filter=zzz,th_52w_high,th_efin_formula').formula).toBe(IDS[1]);
    expect(open('filter=saved,multi').formula).toBe(MULTI);
    expect(open('').formula).toBeNull();
  });
  it('เลือกทั้ง 2 กลุ่ม = ต้องติดทั้งคู่', () => expect(names(toggleStrategy(toggleFormula(open(''), IDS[0]), 'sepa'))).toEqual(['NEAR']));
});

describe('แท็บและ URL', () => {
  it('ติดเฉพาะสูตรนับเฉพาะแท็บทั้งหมด', () => {
    expect(countTabs(rows)).toEqual({ today: 0, near: 1, watch: 2, all: 6 });
    expect(strategyCount(rows, open('tab=near'), 'kell', NO)).toBe(2);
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
    for (const q of ['tab=near', 'tab=all&view=wall&strategy=kell&need=rs7&filter=multi,saved&adtv=2&stage=Bull,Bear&sub=Banking&ticker=NEAR', 'tab=watch&stage=all', 'tab=near&view=table']) expect(viewToQuery(open(q))).toBe(q);
  });
});

it('ป้าย NEW: เลือกสูตร / กลยุทธ์อยู่ = เฉพาะตัวที่เลือก', () => {
  const r = { newIn: [IDS[1]], newStrategies: ['sepa' as const] };
  const f = (formula: string | null, strategy: 'sepa' | 'kell' | typeof ANY | null = null) => isNewFor(r, { formula, strategy });
  expect([f(null), f(IDS[1]), f(IDS[0]), f(MULTI), f(ANY), f(null, 'sepa'), f(null, 'kell'), f(null, ANY), f(IDS[0], 'sepa')])
    .toEqual([true, true, false, true, true, true, false, true, false]);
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

describe('เลขบนปุ่ม = จำนวนที่เห็นหลังกด', () => {
  const STRATEGIES = [ANY, 'sepa', 'kell', 'rs7', 'breakout', 'lekkung', 'ppbp'] as const;
  const FORMULAS = [ANY, ...IDS, MULTI];
  const SAVED = new Set(['NEAR', 'GRAY', 'PENNY']);
  const starts = ['', 'tab=near', 'tab=watch&adtv=0', 'tab=all&stage=all', 'sub=Banking', 'filter=saved', 'need=sepa&adtv=0'];
  const shown = (v: ReturnType<typeof open>) => filterStocks(rows, v, SAVED).filter(r => inTab(r, v.tab)).length;
  it.each(starts)('ทุกคู่ กลยุทธ์ × สูตร ทั้งสองลำดับ (%s)', q => {
    const v0 = open(q, SAVED);
    for (const k of STRATEGIES) {
      expect(strategyCount(rows, v0, k, SAVED)).toBe(shown(toggleStrategy(v0, k)));
      for (const f of FORMULAS) {
        const byStrategy = toggleStrategy(v0, k), byFormula = toggleFormula(v0, f);
        expect(formulaCount(rows, byStrategy, f, SAVED)).toBe(shown(toggleFormula(byStrategy, f)));
        expect(strategyCount(rows, byFormula, k, SAVED)).toBe(shown(toggleStrategy(byFormula, k)));
      }
    }
  });
  it('ปุ่มอื่นในแถวเดียวกันที่กดอยู่ ไม่เปลี่ยนเลขของปุ่มอื่น', () => {
    const v0 = open('tab=all&stage=all');
    expect(strategyCount(rows, toggleStrategy(v0, 'sepa'), 'kell', NO)).toBe(strategyCount(rows, v0, 'kell', NO));
    const f = toggleFormula(v0, IDS[0]);
    expect(formulaCount(rows, f, IDS[1], NO)).toBe(formulaCount(rows, v0, IDS[1], NO));
  });
});
