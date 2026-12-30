import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SUBSECTOR_TH, buildChecks, bucketStocks, defaultPick, fmtSigned, funnelText, groupRows, groupTh, leadingClusters, leadingSentence, midHeading,
  nextEarnings, parseInput, parseLuk, parseStrategy, sampleNote, setSentence, sizePosition, tickDown, ticksBetween, tickUp, verdict,
  type LukFlow, type LukStock,
} from './luk';
import fixture from './__fixtures__/luk-strategy.json';

const D = parseLuk(fixture)!;
const S = D.strategy!;
const C = S.config;
const T = C.tick_table;
const stock = (symbol: string): LukStock => S.stocks.find(s => s.symbol === symbol)!;
/** หุ้นที่ผ่านครบทุกข้อ แล้วแก้ทีละช่อง */
const good = (extra: Partial<LukStock> = {}): LukStock => ({
  ...stock('KCE'), symbol: 'AAA', bucket: 'leading', squeeze_adr: 0.5, ext_adr: 0.5, trap: false, group_excess_1m: 1,
  ema9: 60, ema21: 59, ema50: 58, ...extra,
});
const clone = () => JSON.parse(JSON.stringify(fixture)) as Record<string, unknown> & { strategy: Record<string, unknown> };

describe('parse — ข้อมูลเสียรูปไม่ throw', () => {
  it('ไม่มี strategy / null / เสียรูป → strategy null แต่ส่วนอื่นอ่านได้', () => {
    const { strategy: _drop, ...old } = clone();
    void _drop;
    expect(parseLuk(old)).toMatchObject({ asOf: '2026-12-28', strategy: null, funnel: { adr: 14 } });
    for (const bad of [null, 5, 'x', [], {}, { ...clone().strategy, config: null }, { ...clone().strategy, market: 'LONG' },
      { ...clone().strategy, stocks: null }, { ...clone().strategy, as_of: null }]) {
      expect(parseLuk({ ...old, strategy: bad })!.strategy).toBeNull();
    }
    for (const raw of [null, undefined, 3, []]) expect(parseLuk(raw)).toBeNull();
    expect(parseLuk({})).toMatchObject({ asOf: null, strategy: null, regime: null, funnel: null, warnings: [] });
  });
  it('luk.json รุ่นก่อน 4 ม.ค. (ไม่มี 4 key ใหม่เลย) → ใช้ค่าชุดเดียวกับ data_engine · มีแล้วใช้ค่าจากไฟล์ · มีไม่ครบ → null', () => {
    const st = clone().strategy, cfg = st.config as Record<string, unknown>, NEW = ['max_stop_pct', 'fee_pct', 'slip_ticks', 'ema_rising_bars'];
    const old = Object.fromEntries(Object.entries(cfg).filter(([k]) => !NEW.includes(k)));
    expect(parseStrategy({ ...st, config: old })!.config).toEqual(C);
    expect(parseStrategy({ ...st, config: { ...cfg, fee_pct: 0.5 } })!.config.fee_pct).toBe(0.5);
    expect(parseStrategy({ ...st, config: { ...old, max_stop_pct: 3 } })).toBeNull();
  });
  it('config ขาด key หรือ tick_table เสียรูป → null ไม่เดาเกณฑ์', () => {
    const st = clone().strategy;
    const cfg = st.config as Record<string, unknown>;
    for (const k of Object.keys(cfg)) expect(parseStrategy({ ...st, config: { ...cfg, [k]: null } }), k).toBeNull();
    for (const t of [[], [[2, 0.01]], [[2, 0], [null, 1]], [[10, 0.02], [2, 0.01], [null, 1]]]) {
      expect(parseStrategy({ ...st, config: { ...cfg, tick_table: t } })).toBeNull();
    }
  });
  it('null ในแต่ละช่องของหุ้น: ทุกสูตรไม่ throw และไม่มี NaN/null หลุดในข้อความ', () => {
    const row = (clone().strategy.stocks as Record<string, unknown>[])[0];
    for (const k of Object.keys(row).filter(x => x !== 'symbol')) {
      const s = parseStrategy({ ...clone().strategy, stocks: [{ ...row, [k]: null }] })!.stocks[0];
      const text = JSON.stringify([verdict(s, C), buildChecks(s, C), groupRows([s]), defaultPick([s], C), midHeading([s]),
        sizePosition({ port: '100000', entry: '60', stop: '59' }, s.adr_pct, C).messages]);
      expect(text, k).not.toMatch(/NaN|undefined|Infinity/);
      expect(verdict(s, C).reason, k).not.toContain('null');
    }
    const s = parseStrategy({ ...clone().strategy, flow: [null, { offset: 0 }], stocks: [null, {}, { symbol: 'X' }] })!;
    expect(s.flow).toEqual([]);
    expect(s.stocks).toHaveLength(1);
    expect(verdict(s.stocks[0], C).text).toBe('ประวัติราคาไม่พอ');
  });
  it('regime null → ไม่มีบรรทัด SET', () => {
    expect(parseLuk({ ...clone(), regime: null })!.regime).toBeNull();
    expect(setSentence(null)).toBeNull();
    expect(setSentence({ mode: 'LONG', setClose: 1, setAboveEma21: null })).toBeNull();
  });
  it('สัญญาณอื่น: แยกตาม setup และไม่พา Long Pullback มา', () => {
    const d = parseLuk({
      ...clone(),
      candidates: [{ symbol: 'A', setup: 'LONG_PULLBACK', note: 'x' }, { symbol: 'B', setup: 'EPISODIC_PIVOT', note: 'gap 9%' }],
      weak: [{ symbol: 'C', setup: 'SHORT_WEAK_BOUNCE', note: 'c' }, { symbol: 'D', setup: 'PARABOLIC_SHORT' }],
    })!;
    expect(d.gappers).toEqual([{ symbol: 'B', setup: 'EPISODIC_PIVOT', note: 'gap 9%' }]);
    expect(d.weakBounce.map(x => x.symbol)).toEqual(['C']);
    expect(d.parabolic).toEqual([{ symbol: 'D', setup: 'PARABOLIC_SHORT', note: '' }]);
  });
});

describe('ตลาดวันนี้', () => {
  const f = (offset: number, leading: number, counted: number): LukFlow => ({ offset, date: '2026-12-28', counted, leading, mediocre: counted - leading, lagging: 0 });
  const say = (now: LukFlow, prev?: LukFlow) => leadingSentence(prev ? [prev, now] : [now], C.flow_offsets);
  it('ลด / เพิ่ม / เท่าเดิม', () => {
    expect(leadingSentence(S.flow, C.flow_offsets)).toBe('หุ้นแข็ง 2 จาก 14 ตัว (14%) ลดลงจาก 4 จาก 14 ตัว (29%) เมื่อ 5 วันทำการก่อน');
    expect(say(f(0, 6, 12), f(5, 4, 12))).toBe('หุ้นแข็ง 6 จาก 12 ตัว (50%) เพิ่มขึ้นจาก 4 จาก 12 ตัว (33%) เมื่อ 5 วันทำการก่อน');
    expect(say(f(0, 6, 12), f(5, 5, 10))).toContain('เท่ากับ 5 จาก 10 ตัว (50%)');
  });
  it('จำนวนเพิ่มแต่สัดส่วนลด → ลดลง', () => {
    expect(say(f(0, 8, 12), f(5, 6, 8))).toBe('หุ้นแข็ง 8 จาก 12 ตัว (67%) ลดลงจาก 6 จาก 8 ตัว (75%) เมื่อ 5 วันทำการก่อน');
  });
  it('ไม่มีข้อมูล 5 วันก่อน → ตัดท่อนหลัง · วันนี้ไม่มี → null', () => {
    expect(say(f(0, 2, 14))).toBe('หุ้นแข็ง 2 จาก 14 ตัว (14%)');
    expect(say(f(0, 2, 14), f(5, 0, 0))).toBe('หุ้นแข็ง 2 จาก 14 ตัว (14%)');
    expect(say(f(0, 2, 14), f(20, 3, 14))).toBe('หุ้นแข็ง 2 จาก 14 ตัว (14%)');
    expect(say(f(0, 0, 0))).toBeNull();
  });
  it('SET', () => {
    expect(setSentence(D.regime)).toBe('SET 1,468.94 อยู่เหนือ EMA21');
    expect(setSentence({ ...D.regime!, setAboveEma21: false })).toContain('อยู่ใต้ EMA21');
  });
});

describe('กลุ่ม', () => {
  it('เรียง excess มาก→น้อย ชื่อไทยตามภาพ', () => {
    const g = groupRows(S.stocks);
    expect(g.map(x => x.name)).toEqual(['ชิ้นส่วนอิเล็กทรอนิกส์', 'ปิโตรเคมี', 'อสังหาริมทรัพย์', 'พลังงาน', 'พาณิชย์', 'รับเหมาก่อสร้าง', 'สื่อ']);
    expect(g[0]).toMatchObject({ excess: 6.38, symbols: ['KCE', 'SMT', 'HANA', 'DELTA'] });
  });
  it('กลุ่มไม่มีค่าไว้ท้าย · หุ้นไม่มี subsector รวมเป็นแถวสุดท้าย', () => {
    const g = groupRows([good({ symbol: 'M1', subsector: null, group_excess_1m: null }), good({ symbol: 'N', subsector: 'New Group', group_excess_1m: null }),
      good({ symbol: 'K', group_excess_1m: -2 }), good({ symbol: 'M2', subsector: null, group_excess_1m: null })]);
    expect(g.map(x => [x.name, x.excess, x.symbols.join()])).toEqual([
      ['ชิ้นส่วนอิเล็กทรอนิกส์', -2, 'K'], ['New Group', null, 'N'], ['ไม่มีข้อมูลกลุ่ม', null, 'M1,M2']]);
  });
  it('ตารางชื่อไทยครบทุก subsector ใน sector_flow.json', () => {
    const flow = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'scans', 'sector_flow.json'), 'utf-8')) as { subsectors: { subsector: string }[] };
    expect(flow.subsectors.map(r => r.subsector).filter(n => !SUBSECTOR_TH[n])).toEqual([]);
    expect(groupTh('Something Else')).toBe('Something Else');
  });
  it('กระจุกกลุ่ม: 2 ตัวไม่เตือน 3 ตัวเตือน · นับเฉพาะถังแข็งที่มีกลุ่ม', () => {
    const two = [good({ symbol: 'A' }), good({ symbol: 'B' }), good({ symbol: 'L', bucket: 'lagging' })];
    expect(leadingClusters(two, C.cluster_min)).toEqual([]);
    expect(leadingClusters([...two, good({ symbol: 'C' })], C.cluster_min)).toEqual([{ name: 'ชิ้นส่วนอิเล็กทรอนิกส์', symbols: ['A', 'B', 'C'] }]);
    expect(leadingClusters(['A', 'B', 'C'].map(symbol => good({ symbol, subsector: null })), C.cluster_min)).toEqual([]);
  });
});

describe('ถัง', () => {
  it('บรรทัดการคัด', () => {
    expect(funnelText(D.funnel!, D.screen)).toBe('สแกน 803 ตัว → ราคา 2 บาทขึ้นไป 419 → ซื้อขาย 50 ล้านบาทขึ้นไป 77 → ADR 3% ขึ้นไป 14 ตัว');
  });
  it('เรียง perf_1m มาก→น้อย ไม่มีค่าไว้ท้าย', () => {
    expect(bucketStocks(S.stocks, 'leading').map(s => s.symbol)).toEqual(['KCE', 'EA']);
    expect(bucketStocks([good({ symbol: 'N', perf_1m: null }), good({ symbol: 'L', perf_1m: -9 })], 'leading').map(s => s.symbol)).toEqual(['L', 'N']);
  });
  it('หัวคอลัมน์กลางทั้ง 2 แบบ', () => {
    const mid = bucketStocks(S.stocks, 'mediocre');
    expect(midHeading(mid)).toBe('เหนือเส้นเดียว · รอกลับเหนือ EMA50');
    expect(midHeading([...mid, good({ bucket: 'mediocre', close: 10, ema50: 9, ema150: 11 })])).toBe('เหนือเส้นเดียว · รอกลับเหนืออีกเส้น');
  });
  it('ตัวที่เลือกตอนเปิดหน้า ตามลำดับ', () => {
    expect(defaultPick(S.stocks, C)).toBe('KCE');
    const ext = good({ symbol: 'EXT', ext_adr: 3, perf_1m: 50 });
    const rest = [good({ symbol: 'M', bucket: 'mediocre' }), good({ symbol: 'G', bucket: 'lagging' }), good({ symbol: 'N', bucket: null })];
    expect(defaultPick([ext, good({ symbol: 'OK', perf_1m: 1 }), ...rest], C)).toBe('OK');
    expect(defaultPick([ext, ...rest], C)).toBe('EXT');
    // ยืดทุกตัว → ตัวที่ยืดน้อยสุด ไม่ใช่ตัวที่ขึ้นมากสุด (ค่าจริง 30 ธ.ค. 2569)
    const dec30 = [['EA', 3.492, 18.9], ['KCE', 1.1525, 18.4], ['SPRC', 1.863, 11.9]].map(([symbol, ext_adr, perf_1m]) => good({ symbol: String(symbol), ext_adr: Number(ext_adr), perf_1m: Number(perf_1m) }));
    expect(defaultPick([...dec30, ...rest], C)).toBe('KCE');
    expect(defaultPick([good({ symbol: 'NULL', ext_adr: null, perf_1m: 99 }), ext], C)).toBe('EXT');
    expect(defaultPick(rest, C)).toBe('M');
    expect(defaultPick(rest.slice(1), C)).toBe('G');
    expect(defaultPick(rest.slice(2), C)).toBe('N');
    expect(defaultPick([], C)).toBeNull();
  });
});

describe('คำตัดสิน', () => {
  const text = (extra: Partial<LukStock>) => verdict(good(extra), C).text;
  it('ครบทุกแถว', () => {
    expect(text({ bucket: null, bars: 120 })).toBe('ประวัติราคาไม่พอ');
    expect(text({ bucket: 'lagging' })).toBe('ยังไม่ดูตัวนี้');
    expect(text({ bucket: 'mediocre', close: 9, ema50: 10, ema150: 8 })).toBe('รอให้กลับขึ้นเหนือ EMA50 ก่อน');
    expect(text({ bucket: 'mediocre', close: 9, ema50: 8, ema150: 10 })).toBe('รอให้กลับขึ้นเหนือ EMA150 ก่อน');
    expect(text({ ext_adr: 1.0001, trap: true })).toBe('อย่าไล่ รอย่อเข้าหาเส้น');
    expect(text({ trap: true, group_excess_1m: -1 })).toBe('เฝ้าได้ แต่ยังไม่รีบเข้า');
    expect(text({ squeeze_adr: 1.0336 })).toBe('เฝ้าได้ ยังไม่ครบเกณฑ์');
    expect(text({ group_excess_1m: 0 })).toBe('เฝ้าได้ ยังไม่ครบเกณฑ์');
    expect(text({ ext_adr: 1, squeeze_adr: 1 })).toBe('เฝ้าหาจุดเข้าในกราฟ 5 นาที');
  });
  it('ถังแข็งที่ขาดข้อมูล → ยังไม่ครบเกณฑ์ + บอกว่าขาดข้อไหน', () => {
    const v = verdict(good({ group_excess_1m: null }), C);
    expect(v.text).toBe('เฝ้าได้ ยังไม่ครบเกณฑ์');
    expect(v.reason).toBe('ขาดข้อมูล: กลุ่มแข็งกว่า SET');
    for (const k of ['squeeze_adr', 'ext_adr', 'trap'] as const) expect(verdict(good({ [k]: null }), C).key).toBe('incomplete');
    expect(verdict(good({ bucket: null, bars: 120 }), C).reason).toContain('120 แท่ง ต้องมีอย่างน้อย 150 แท่ง');
  });
  it('จาก fixture', () => {
    expect(verdict(stock('KCE'), C)).toMatchObject({ text: 'เฝ้าได้ แต่ยังไม่รีบเข้า', reason: expect.stringContaining('5.0 เท่าใน 240 วันทำการ แล้วร่วง 37% จากยอด') });
    expect(buildChecks(stock('KCE'), C).find(x => x.key === 'trap')!.status).toBe('warn');
    expect(verdict(stock('EA'), C)).toMatchObject({ text: 'อย่าไล่ รอย่อเข้าหาเส้น', reason: expect.stringContaining('3.19') });
    const mid = bucketStocks(S.stocks, 'mediocre'), lag = bucketStocks(S.stocks, 'lagging');
    expect([mid.length, lag.length]).toEqual([5, 7]);
    expect(new Set(mid.map(s => verdict(s, C).text))).toEqual(new Set(['รอให้กลับขึ้นเหนือ EMA50 ก่อน']));
    expect(new Set(lag.map(s => verdict(s, C).text))).toEqual(new Set(['ยังไม่ดูตัวนี้']));
  });
  it('เรียงเส้น 9 > 21 > 50: ไม่เรียง = ระวัง ไม่ใช่ไม่ผ่าน', () => {
    const order = (s: LukStock) => buildChecks(s, C).find(x => x.key === 'order')!;
    expect(order(good())).toMatchObject({ status: 'pass', detail: 'ตอนนี้ EMA9 > EMA21 > EMA50' });
    expect(order(stock('KCE'))).toMatchObject({ status: 'warn', detail: 'ตอนนี้ EMA50 > EMA9 > EMA21' });
    expect(order(good({ ema21: 60 }))).toMatchObject({ status: 'warn', detail: 'ตอนนี้ EMA9 = EMA21 > EMA50' });
    expect(order(good({ ema50: null })).status).toBe('none');
    expect(verdict(good({ ema50: 61 }), C).key).toBe('unordered');
    expect(verdict(good({ ema50: 61, trap: true }), C).key).toBe('trap');
    expect(verdict(good({ ema50: 61, group_excess_1m: -1 }), C).key).toBe('incomplete');
    expect(verdict(good({ ema50: null }), C).key).toBe('incomplete');
    expect(verdict(good({ ema50: 61, trap: true, ext_adr: 1.5 }), C).key).toBe('extended');
    expect(verdict(good(), C).key).toBe('watch');
    expect(verdict(good({ ema50: 61 }), C)).toMatchObject({
      text: 'เฝ้าได้ แต่เส้นยังไม่เรียงตัว', short: 'เฝ้าได้ เส้นยังไม่เรียง', reason: 'ตอนนี้ EMA50 > EMA9 > EMA21 · Luk ชอบให้ EMA9 > EMA21 > EMA50',
    });
    expect(verdict(stock('KCE'), C).text).toBe('เฝ้าได้ แต่ยังไม่รีบเข้า');
  });
  it('เส้นชี้ขึ้น: EMA21 เทียบ 5 แท่งก่อน · เท่ากัน = ไม่ผ่าน · แท่งไม่พอ / null = ไม่มีข้อมูล', () => {
    const bars = (e: (number | null)[]) => e.map(ema21 => ({ ...good().chart[0], ema21 }));
    const rise = (e: (number | null)[]) => buildChecks(good({ chart: bars(e) }), C).find(x => x.key === 'rising')!;
    expect(rise([10, 9, 9, 9, 9, 10.1])).toMatchObject({ status: 'pass', detail: 'EMA21 10.10 เทียบกับ 10.00 เมื่อ 5 วันทำการก่อน' });
    expect([rise([10, 11, 11, 11, 11, 10]).status, rise([10, 11, 11, 11, 11, 9.9]).status]).toEqual(['fail', 'fail']);
    expect([rise([10, 11, 12, 13, 14]).status, rise([null, 1, 1, 1, 1, 2]).status, rise([1, 1, 1, 1, 1, null]).status, rise([]).status]).toEqual(['none', 'none', 'none', 'none']);
    expect(verdict(good({ chart: bars([10, 11, 11, 11, 11, 9]) }), C)).toMatchObject({ key: 'incomplete', text: 'เฝ้าได้ ยังไม่ครบเกณฑ์' });
    expect(buildChecks(good(), C).map(x => x.key)).toEqual(['bucket', 'group', 'squeeze', 'rising', 'order', 'extended', 'trap', 'reclaim']);
  });
  it('PLANB: บีบตัว 1.03 ไม่ผ่าน และแสดง 2 ตำแหน่ง', () => {
    const q = buildChecks(stock('PLANB'), C).find(x => x.key === 'squeeze')!;
    expect(q).toMatchObject({ status: 'fail', detail: 'ห่างกัน 1.03 ADR (เกณฑ์ไม่เกิน 1)' });
  });
  it('ข้อความไม่สั่งซื้อหุ้นรายตัว', () => {
    for (const s of [...S.stocks, good()]) expect(JSON.stringify([verdict(s, C), buildChecks(s, C)])).not.toContain('ซื้อ');
  });
});

describe('วันประกาศงบ', () => {
  const cal = [
    { ticker: 'KCE', date: '2027-05-12T17:00:00+07:00', status: 'predicted' }, { ticker: 'KCE', date: '2027-02-10T17:16:00+07:00', status: 'predicted' },
    { ticker: 'EA', date: '2026-12-28T18:00:00+07:00', status: 'confirmed' }, { ticker: 'EA', date: '2026-12-28T18:00:00Z', status: 'confirmed' },
    { ticker: 'ZZZ', date: '2027-01-05T17:00:00+07:00', status: 'confirmed' }, null, { ticker: 'SMT', date: 'x' },
  ];
  it('วันแรกหลังวันที่ข้อมูล นับตามวันที่ไทย เฉพาะหุ้นในหน้า', () => {
    expect(nextEarnings(cal, ['KCE', 'EA', 'SMT'], '2026-12-28')).toEqual({
      KCE: { date: '2027-02-10', predicted: true, days: 44 }, EA: { date: '2026-12-29', predicted: false, days: 1 },
    });
    expect(nextEarnings(undefined, ['KCE'], '2026-12-28')).toEqual({});
  });
});

describe('ช่องราคา (ตารางใหม่ของ SET)', () => {
  it('ลง 1 ช่อง: เส้นแบ่งใช้ช่องฝั่งล่าง · ราคาไม่ตรงช่องลงไปช่องถัดไป', () => {
    const cases = [[10, 9.98], [25, 24.95], [50, 49.9], [100, 99.75], [200, 199.5], [400, 399], [402, 400], [2, 1.99], [10.05, 10], [10.03, 10], [60.1, 60], [7.17, 7.16]];
    for (const [p, want] of cases) expect(tickDown(p, T), String(p)).toBe(want);
    expect(tickDown(0.01, T)).toBeNull();
  });
  it('ขึ้น 1 ช่อง: เส้นแบ่งใช้ช่องฝั่งบน · ราคาไม่ตรงช่องขึ้นไปช่องถัดไป', () => {
    for (const [p, want] of [[9.98, 10], [10, 10.05], [25, 25.1], [50, 50.25], [100, 100.5], [200, 201], [400, 402], [1.99, 2], [10.03, 10.05]]) expect(tickUp(p, T), String(p)).toBe(want);
  });
  it('ค่าตั้งต้น stop ของหุ้นใน fixture', () => {
    const want = { KCE: 59, PLANB: 7.14, SMT: 5.38, STECON: 14.8, EA: 2.62 };
    for (const [t, p] of Object.entries(want)) expect(tickDown(stock(t).low!, T), t).toBe(p);
  });
  it('นับช่องเท่ากับเดินทีละช่องจริง (ข้ามหลายช่วงราคา)', () => {
    for (const [a, b] of [[60.25, 59], [10.1, 9.9], [26, 24.5], [401, 1.5], [10.03, 9.95], [402, 399.5]]) {
      let n = 0;
      for (let p: number | null = a; p != null && p > b; p = tickDown(p, T)) n++;
      expect(ticksBetween(a, b, T), `${a}→${b}`).toBe(n);
    }
    expect(ticksBetween(1e9, 1, T)).toBeGreaterThan(1e8); // ไม่ค้าง
  });
});

describe('คำนวณไม้', () => {
  const size = (port: string | number, entry: string | number, stop: string | number, adr: number | null = 4) =>
    sizePosition({ port: String(port), entry: String(entry), stop: String(stop) }, adr, C);
  it.each([
    // พอร์ต, เข้า, stop, ADR, หุ้น, ช่อง, ผ่าน, เข้าสูงสุด, ข้อความ
    [100000, 60.25, 59, 4.09, 100, 5, false, 60, 'ต้องเข้าไม่เกิน 60.00'],
    [100000, 60, 59, 4.09, 100, 4, true, null, 'ระยะ stop ผ่านเกณฑ์'],
    [10000, 60, 59, 4.09, 0, 4, false, null, 'ไม่ถึง 100 หุ้น'],
    [100000, 10, 9.94, 4, 1800, 3, true, null, 'ผ่าน'],
    [100000, 25, 24.85, 4, 700, 3, true, null, 'ผ่าน'],
    [100000, 50, 49.7, 4, 300, 3, true, null, 'ผ่าน'],
    [100000, 11, 10.6, 4, 500, 8, false, 10.8, 'ต้องเข้าไม่เกิน 10.80'],
    [100000, 11, 10.9, 4, 1200, 2, false, null, 'แคบกว่า 3 ช่อง'],
    [100000, 2.78, 2.62, 4.37, 1400, 8, false, null, 'stop นี้ไม่มีราคาเข้าที่ผ่านทั้งสองเกณฑ์'],
  ])('พอร์ต %s เข้า %s stop %s ADR %s', (port, entry, stop, adr, shares, ticks, ok, maxEntry, msg) => {
    const r = size(port, entry, stop, adr);
    expect(r.calc).toMatchObject({ shares, ticks, maxEntry });
    expect(r.ok).toBe(ok);
    expect(r.messages.join(' ')).toContain(msg);
  });
  // ตัวเลขที่ตกลงกับแชทคู่มือ Martin Luk (rev 169)
  it.each([
    [20, 19.6, 5, 500, 284, true, null], [60, 59, 5, 100, 170.4, true, null], [10, 9.9, 4, 1400, 285.6, true, null], [20, 19.3, 8, 300, 260.4, false, 19.85],
  ])('รวมต้นทุน: เข้า %s stop %s ADR %s', (entry, stop, adr, shares, loss, ok, maxEntry) => {
    const r = size(100000, entry, stop, adr);
    expect(r).toMatchObject({ ok, calc: { shares, maxEntry } });
    expect(r.calc!.loss).toBeCloseTo(loss, 6);
  });
  it('หุ้นยังไม่เข้าเกณฑ์ → ตัวเลขจางแม้ stop ผ่าน (EA 30 ธ.ค.)', () => {
    const r = size(100000, 2.9, 2.84, 4.38);
    expect(r).toMatchObject({ ok: true, calc: { shares: 2700 } });
    expect(r.calc!.loss).toBeCloseTo(296.622, 6);
    const ea = good({ symbol: 'EA', close: 2.9, ext_adr: 3.492, adr_pct: 4.38 });
    expect(verdict(ea, C).key).toBe('extended');
    const note = 'ตัวเลขตัวอย่าง หุ้นยังไม่เข้าเกณฑ์';
    for (const k of ['extended', 'lagging', 'below_ema50', 'below_ema_long', 'no_history'] as const) expect(sampleNote(k, r), k).toBe(note);
    for (const k of ['trap', 'incomplete', 'unordered', 'watch'] as const) expect(sampleNote(k, r), k).toBeNull();
    expect(sampleNote('watch', size(100000, 20, 19.3, 8))).toBe('ตัวเลขตัวอย่าง ยังไม่ผ่านเกณฑ์');
    expect(sampleNote('extended', size('', 60, 59))).toBeNull();   // ใส่เลขไม่ครบ = "—" ไม่ต้องจาง
  });
  it('ระยะ stop และจำนวนช่องไม่รวมต้นทุน · เสียไม่เกิน 0.3% ของพอร์ตเสมอ · เพดาน 25%', () => {
    const r = size(100000, 60.25, 59, 4.09).calc!;
    expect([r.stopPct.toFixed(2), r.ticks]).toEqual(['2.07', 5]);
    expect(size(100000, 9.98, 9.96).calc).toMatchObject({ shares: 2500 });
    for (const x of S.stocks) {
      const c = size(100000, x.close!, tickDown(x.low!, T)!, x.adr_pct).calc;
      if (c) expect(c.loss, x.symbol).toBeLessThanOrEqual(300);
    }
  });
  it('เพดาน stop: บอกว่าติดที่ครึ่ง ADR หรือที่ 3%', () => {
    expect(size(100000, 20, 19.3, 8).messages[0]).toBe('Stop ห่าง 3.50% เกิน 3% ต้องเข้าไม่เกิน 19.85');
    expect(size(100000, 60.25, 59, 4.09).messages[0]).toBe('Stop ห่าง 2.07% เกิน 0.5 ADR (2.05%) ต้องเข้าไม่เกิน 60.00');
    expect(size(100000, 20, 19.4, 8).ok).toBe(true);   // 3.00% พอดี
  });
  it('ใส่ผิด → บอกเหตุผล ไม่มี NaN', () => {
    const cases: [ReturnType<typeof size>, string][] = [
      [size('', 60, 59), 'ยังไม่ได้ใส่พอร์ต'], [size(100000, '', 59), 'ยังไม่ได้ใส่ราคาเข้า'], [size(100000, 60, ' '), 'ยังไม่ได้ใส่ stop'],
      [size(-5, 60, 59), 'มากกว่า 0'], [size(100000, 60, -1), 'มากกว่า 0'], [size(100000, 0, 59), 'มากกว่า 0'],
      [size(100000, 'abc', 59), 'ต้องเป็นตัวเลข'], [size(100000, 59, 59), 'ราคาเข้าต้องสูงกว่า stop'], [size(100000, 58, 59), 'ราคาเข้าต้องสูงกว่า stop'],
    ];
    for (const [r, msg] of cases) {
      expect(r).toMatchObject({ ok: false, calc: null });
      expect(r.messages[0]).toContain(msg);
    }
  });
  it('ไม่มี ADR → คำนวณได้แต่บอกว่าเช็คความกว้างไม่ได้', () => {
    for (const adr of [null, 0]) {
      const r = size(100000, 60, 59, adr);
      expect(r).toMatchObject({ ok: false, calc: { shares: 100, maxStopPct: null } });
      expect(r.messages[0]).toContain('ไม่มีค่า ADR');
    }
  });
  it('รับลูกน้ำ', () => {
    expect(parseInput('1,000,000')).toBe(1_000_000);
    expect(parseInput('1e5')).toBeNull();
    expect(parseInput('.5')).toBe(0.5);
  });
});

it('fmtSigned', () => {
  expect([fmtSigned(6.38), fmtSigned(-0.91, 2), fmtSigned(-0.001, 2), fmtSigned(null)]).toEqual(['+6.4', '−0.91', '0.00', '—']);
});
