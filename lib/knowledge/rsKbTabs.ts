// ประกอบแท็บ Knowledge Base "RS Leaders (7)" และ "Martin Luk" จากเนื้อหา (rsKb.ts) + ข้อมูลจริง (KbData)
import type { ShapeConfig } from './syntheticData';
import {
  LUK_RC_HREF, LUK_TAB_ID, MARKS, PHASE_ZONES, RS7_DEFS, RS7_RC_HREF, RS7_SRC_NOTE, RS7_TAB_ID, SET_PTS, STOCK_PTS,
  interpSeries, mk, num, rcLukLine, rcLukRegimeLine, rcPhasesLine, rcWeakLine, shapeFromPoints, when,
  type Cfg, type KbData, type RsPattern, type RsTab,
} from './rsKb';
import { PHASE_NAME, PHASE_NOTE_INFO, PHASE_NOTE_NOT_MINERVINI, RS7_SOURCE_NOTE, STATUS_INFO, STATUS_NOT_MINERVINI, STATUS_ORDER, patternEn, patternName, statusLabel, statusTh } from '../rcNames';

import { PHASE_INFO, phaseCondition } from '../rs7';

const P = (v: number): string => `${Math.round(v * 100)}%`;

/** ตารางช่วงตลาดของแท็บ RS-7: A / B / C + ป้าย "รอ FTD" + ไม่อยู่ช่วงไหน · เกณฑ์ตัวเลขจาก config จริง (ไม่มี → "?") */
function phaseTable(c: Cfg | null): NonNullable<RsPattern['rs']['phaseTable']> {
  const cfg = c ?? {};
  const look = (k: 'A' | 'B' | 'C' | 'neutral') => PHASE_INFO[k].look.map(n => `${n} ${patternName(n)}`).join(' · ');
  return {
    title: 'ช่วงตลาด (ดัชนี SET)',
    head: ['ช่วง', 'เงื่อนไข', 'หาแบบไหน'],
    rows: [
      ...(['A', 'B', 'C'] as const).map(k => [`${k} ${PHASE_NAME[k]}`, phaseCondition(k, cfg), look(k)]),
      [`${PHASE_NOTE_INFO.WAIT_FTD.name} (ป้ายของระบบ)`, `${PHASE_NOTE_INFO.WAIT_FTD.blurb} · ยังนับเป็น "${PHASE_NAME.neutral}" ในสถิติ / Report Card`, 'ยังไม่ใช่ช่วง B · เก็บรายชื่อรอ'],
      [PHASE_NAME.neutral, 'ไม่เข้าเงื่อนไขช่วง A / B / C และไม่ใช่กรณีรอ FTD', look('neutral')],
    ],
    note: `ชื่อช่วง A / B / C = Minervini · "${PHASE_NOTE_INFO.WAIT_FTD.name}" ${PHASE_NOTE_NOT_MINERVINI} · ตัวเลขเกณฑ์ = ระบบเราตั้งเอง`,
  };
}
const SET_LINE = interpSeries(SET_PTS, 120);
const SET_LEGEND = [{ color: '#1D9E75', label: 'หุ้น (index 100)' }, { color: '#9ca3af', label: 'SET (index 100)', dashed: true }];

// ═════════════════════════════ RS Leaders (7) ═════════════════════════════════
export function buildRsTab(kb: KbData): RsTab {
  const c = kb.rs7Config;
  const overview: RsPattern = {
    id: 'overview', name: 'ภาพรวม · 3 ช่วงตลาด',
    description: 'Minervini มองว่าหุ้นผู้นำรอบใหม่โผล่ออกมาตั้งแต่ตอนตลาดยังลง ทั้ง 7 รูปแบบจึงผูกกับช่วงของดัชนี: A ตลาดปรับฐาน'
      + when([num(c, 'corr_th')], ([t]) => ` (SET ลงจาก high เกิน ${P(t)})`, '') + ` → B ${PHASE_NAME.B} (มี FTD หลังดัชนีทำ low) → C ${PHASE_NAME.C}แล้ว`,
    checklist: [
      'ช่วง A: หา 1 Predictive · 4 Sore thumbs · 7 Failure reset → สะสมรายชื่อหุ้นที่แข็งไว้ก่อน',
      'ช่วง B: หา 2 Coincident · 5 Fast rebound → ไม้แรก (pilot)',
      'ช่วง C: หา 3 Confirming · 6 Lead and rest → เพิ่มน้ำหนักถ้าไม้แรกกำไร',
    ],
    entry: ['ดูช่วงดัชนีก่อนทุกครั้ง แล้วค่อยดูรายชื่อหุ้นของรูปแบบที่ตรงกับช่วงนั้น'],
    failure: [],
    shape: shapeFromPoints(SET_PTS, 7001),
    markers: [mk(50, 'low ของดัชนี', 'belowBar'), mk(58, 'FTD')],
    zones: PHASE_ZONES,
    rs: {
      warn: ['รูปแบบเดียวกันให้ผลต่างกันมากตามช่วงตลาด — ดูผลย้อนหลังแยกช่วงด้านล่างก่อนตัดสินใจ'],
      rc: rcPhasesLine(kb.rs7?.byPhase ?? []), rcHref: RS7_RC_HREF,
      source: RS7_SOURCE_NOTE,
      legend: [{ color: '#9ca3af', label: 'ดัชนี SET (index 100)' }],
      phaseTable: phaseTable(c),
      table: {
        title: `สถานะ ${STATUS_NOT_MINERVINI}`,
        head: ['สถานะ', 'ใช้กับแบบ', 'ความหมาย', 'จุดซื้อ'],
        rows: STATUS_ORDER.map(s => [`${statusLabel(s)} (${s})`, STATUS_INFO[s].patterns.map(n => `${n} ${patternName(n)}`).join(' · '), STATUS_INFO[s].meaning, STATUS_INFO[s].buy ? '⭐ จุดซื้อ' : '—']),
      },
    },
  };
  const patterns: RsPattern[] = RS7_DEFS.map(d => {
    const pts = STOCK_PTS[d.n];
    const marks = MARKS[d.n];
    const shape: ShapeConfig = shapeFromPoints(pts, 7100 + d.n, marks.filter(([, t]) => t === 'BREAKOUT').map(([x]) => x));
    return {
      id: `p${d.n}`, name: `${d.n} ${patternEn(d.n)}`,
      description: d.what, checklist: d.scan(c), entry: d.entry(c), failure: d.warn,
      shape, markers: marks.map(([x, t]) => mk(x, statusTh(t))), zones: PHASE_ZONES,
      rs: {
        tag: `${patternName(d.n)} · เกิดช่วง ${d.phase}`, warn: d.warn, rc: d.rc(kb), rcHref: RS7_RC_HREF,
        source: d.src + ' · ' + RS7_SRC_NOTE,
        lines: [{ color: '#9ca3af', data: SET_LINE, dashed: true }], legend: SET_LEGEND,
      },
    };
  });
  return {
    id: RS7_TAB_ID, label: 'RS Leaders (7)',
    intro: 'หุ้นผู้นำรอบใหม่มักโผล่ตั้งแต่ตลาดยังปรับฐาน — แนวคิดของ Mark Minervini แบ่งเป็น 3 จังหวะเทียบดัชนี (1–3) และ 4 พฤติกรรมราคา (4–7) · หุ้นตัวเดียวติดได้หลายแบบตามเวลา · ตัวเลขเกณฑ์อ่านจากสแกนจริง',
    patterns: [overview, ...patterns],
  };
}

// ═════════════════════════════ Martin Luk ═════════════════════════════════════
const LUK_SRC = 'แนวทางเทรดรายวันสไตล์ momentum ของ Martin Luk ที่เราแปลงเป็นกฎบนกราฟรายวัน — ตัวเลขเกณฑ์ส่วนใหญ่ตั้งเองเพื่อให้สแกนได้ ไม่ใช่ตัวเลขของ Luk';
const DAILY_NOTE = 'ระบบวัดจากกราฟรายวัน ไม่ใช่กราฟ 1–5 นาทีที่ Luk ใช้เข้าเทรดจริง → ใช้ดูทิศทาง ไม่ใช่ผลเทรดจริง';

const lukStop = (c: Cfg | null) =>
  'stop = ค่าที่มากกว่าระหว่าง ' + when([num(c, 'intraday_stop_pct'), num(c, 'min_stop_ticks')], ([p, t]) => `${p}% กับ ${t} tick`, '% คงที่กับจำนวน tick ขั้นต่ำ')
  + ' · risk ' + when([num(c, 'risk_pct')], ([r]) => `${r}% ของพอร์ตต่อไม้`, 'ต่อไม้ตามที่ตั้งไว้');
const ENTRY_RULE = 'จุดเข้า = วันถัดไปราคาทะลุ high ของวันสัญญาณ + 1 tick';

export function buildLukTab(kb: KbData): RsTab {
  const c = kb.lukConfig;
  const luk = kb.luk;
  const bySetup = (s: string) => luk?.bySetup.find(g => g.setup === s);
  const base = (seed: number, segs: ShapeConfig['segments']): ShapeConfig => ({ seed, startPrice: 100, segments: segs });
  const overview: RsPattern = {
    id: 'overview', name: 'ภาพรวม · regime และตัวกรอง',
    description: `ระบบนี้ทำ watchlist สำหรับพรุ่งนี้ ไม่ใช่สัญญาณซื้อ — ดูสภาพตลาด (regime) ก่อน — 'ขาขึ้น' (LONG) · 'ก้ำกึ่ง' (MIXED) · 'ตั้งรับ' (DEFENSIVE) · 'ขาลงชัด' (SHORT) ซึ่งคิดจากหุ้นผู้นำ ไม่ใช่สัญญาณชอร์ต แล้วค่อยดูรายชื่อผู้นำที่ย่อหรืออ่อนแรงตามแบบของ Luk · ` + DAILY_NOTE,
    checklist: [
      when([num(c, 'min_price'), num(c, 'min_value20_mb'), num(c, 'min_adr_pct')],
        ([p, v, a]) => `ตัวกรอง: ราคา ≥ ${p} บาท · มูลค่าซื้อขายเฉลี่ย 20 วัน ≥ ${v} ล้านบาท · ADR ≥ ${a}%`, 'ตัวกรอง: ราคา มูลค่าซื้อขาย และ ADR ผ่านขั้นต่ำ'),
      when([num(c, 'leader_top_n')], ([n]) => `ผู้นำ = Top ${n} ตาม RS Rating`, 'ผู้นำ = กลุ่มบนสุดตาม RS Rating'),
      kb.lukRule ?? "regime แบ่ง 4 แบบ: 'ขาขึ้น' (LONG) · 'ก้ำกึ่ง' (MIXED) · 'ตั้งรับ' (DEFENSIVE) · 'ขาลงชัด' (SHORT) — จากสัดส่วนผู้นำที่ยืนเหนือ EMA21",
      "ป้ายนี้คือสภาพตลาดที่คิดจากหุ้นผู้นำ (หุ้นไทยในระบบนี้ไม่มีชอร์ต) — 'ขาลงชัด' ไม่ใช่สัญญาณชอร์ต",
      when([num(c, 'leader_top_n')], ([n]) => `Top ${n} ตาม RS`, 'กลุ่มผู้นำตาม RS')
        + ' โหมดตลาด 4 แบบ และจุดเข้า/stop ในแท็บนี้ เป็นเกณฑ์ของสแกนที่ Report Card ใช้นับ ส่วนหน้า Martin Luk แบ่งหุ้นด้วย EMA50/EMA150',
    ],
    entry: [ENTRY_RULE, lukStop(c)],
    failure: ['Stop ไม่ครอบคลุมความเสี่ยงจาก gap และหุ้นธีมเดียวกันหลายตัวพร้อมกัน', 'ฝั่งหุ้นอ่อนแรงเป็นคำเตือน ไม่ใช่สัญญาณชอร์ต'],
    shape: base(8001, [
      { bars: 60, trendPct: 28, volatilityPct: 1.1, volumeBase: 100 },
      { bars: 30, trendPct: 3, volatilityPct: 1.2, volumeBase: 90 },
      { bars: 30, trendPct: 14, volatilityPct: 1.1, volumeBase: 110 },
    ]),
    markers: [], zones: [],
    rs: {
      warn: ['Stop ไม่ครอบคลุมความเสี่ยงจาก gap และหุ้นธีมเดียวกันหลายตัวพร้อมกัน', 'ฝั่งหุ้นอ่อนแรงเป็นคำเตือน ไม่ใช่สัญญาณชอร์ต'],
      rc: rcLukRegimeLine(luk?.byRegime ?? []), rcHref: LUK_RC_HREF, source: `${LUK_SRC} · ${DAILY_NOTE}`,
    },
  };
  const pullback: RsPattern = {
    id: 'pullback', name: 'Long Pullback',
    description: 'ผู้นำที่ขาขึ้นชัด ย่อสั้น ๆ มาแตะ EMA หรือ AVWAP แล้วมีโอกาสไปต่อ — เป็นรายชื่อให้เฝ้าพรุ่งนี้ ไม่ใช่สั่งซื้อทันที',
    checklist: [
      when([num(c, 'leader_top_n')], ([n]) => `อยู่ใน Top ${n} ตาม RS`, 'อยู่ในกลุ่มผู้นำตาม RS'),
      when([num(c, 'ema_fast'), num(c, 'ema_mid'), num(c, 'ema_slow')], ([a, b, s]) => `EMA${a} > EMA${b} > EMA${s} และ EMA${b} กำลังขึ้น`, 'EMA สั้น > กลาง > ยาว และ EMA กลางกำลังขึ้น'),
      when([num(c, 'pb_min_bars'), num(c, 'pb_max_bars'), num(c, 'ema_fast'), num(c, 'ema_mid')],
        ([a, b, e1, e2]) => `ย่อจากจุดสูงสุด ${a}–${b} แท่ง · Low แตะ EMA${e1}/${e2} หรือ AVWAP`, 'ย่อจากจุดสูงสุดไม่กี่แท่ง · Low แตะ EMA หรือ AVWAP'),
      'ถ้าวอลุ่มแห้งตอนย่อ ได้คะแนนเพิ่ม',
    ],
    entry: [ENTRY_RULE, lukStop(c)],
    failure: ['แท่งวันเข้าอาจแตะ stop ได้เร็ว — ระบบวัดแบบระวังสุด (แท่งเดียวกันแตะทั้งจุดเข้าและ stop = โดน stop)', DAILY_NOTE],
    shape: base(8002, [
      { bars: 45, trendPct: 25, volatilityPct: 1.1, volumeBase: 100 },
      { bars: 5, trendPct: -5, volatilityPct: 1.0, volumeBase: 100, volumeTrendPct: -45 },
      { bars: 1, trendPct: 2.5, volatilityPct: 0.8, volumeBase: 100, volumeSpikeAt: 0, volumeSpikeMult: 3 },
      { bars: 19, trendPct: 12, volatilityPct: 1.1, volumeBase: 100 },
    ]),
    markers: [mk(47, 'ย่อแตะ EMA', 'belowBar'), mk(50, 'จุดเข้า')], zones: [],
    rs: {
      tag: 'long · Daily', warn: ['แท่งวันเข้าอาจแตะ stop ได้เร็ว — ระบบวัดแบบระวังสุด (แท่งเดียวกันแตะทั้งจุดเข้าและ stop = โดน stop)', DAILY_NOTE],
      rc: rcLukLine(bySetup('LONG_PULLBACK')), rcHref: LUK_RC_HREF, source: `${LUK_SRC} · ${DAILY_NOTE}`,
    },
  };
  const episodic: RsPattern = {
    id: 'episodic', name: 'Episodic Pivot',
    description: 'หุ้นที่ gap ขึ้นแรงพร้อมวอลุ่มผิดปกติหลังมีเหตุการณ์ (เช่น ข่าว/งบ) — ราคาและความสนใจเปลี่ยนระดับในวันเดียว',
    checklist: [
      when([num(c, 'ep_min_gap_pct'), num(c, 'ep_min_rvol'), num(c, 'vol_avg_win')],
        ([g, r, w]) => `Gap ≥ ${g}% และวอลุ่ม ≥ ${r} เท่าของค่าเฉลี่ย ${w} วัน`, 'Gap ขึ้นแรง และวอลุ่มสูงกว่าค่าเฉลี่ยหลายเท่า'),
      'ถ้าวอลุ่มสูงสุดในรอบปี ได้คะแนนเพิ่ม',
    ],
    entry: [ENTRY_RULE, lukStop(c)],
    failure: ['gap แล้วไม่ไปต่อ เสี่ยงปิดใต้จุด gap — ราคาเข้าอาจสูงกว่าที่คิด', DAILY_NOTE],
    shape: base(8003, [
      { bars: 40, trendPct: 2, volatilityPct: 1.0, volumeBase: 80 },
      { bars: 1, trendPct: 10, volatilityPct: 0.6, volumeBase: 80, volumeSpikeAt: 0, volumeSpikeMult: 5 },
      { bars: 20, trendPct: 8, volatilityPct: 1.2, volumeBase: 100 },
      { bars: 5, trendPct: -4, volatilityPct: 1.0, volumeBase: 90 },
      { bars: 14, trendPct: 9, volatilityPct: 1.1, volumeBase: 100 },
    ]),
    markers: [mk(40, 'Gap + วอลุ่มพุ่ง'), mk(63, 'ย่อ', 'belowBar')], zones: [],
    rs: {
      tag: 'long · Daily', warn: ['gap แล้วไม่ไปต่อ เสี่ยงปิดใต้จุด gap', DAILY_NOTE],
      rc: rcLukLine(bySetup('EPISODIC_PIVOT')), rcHref: LUK_RC_HREF, source: `${LUK_SRC} · ${DAILY_NOTE}`,
    },
  };
  const weak: RsPattern = {
    id: 'weak', name: 'หุ้นอ่อนแรง',
    description: 'อดีตผู้นำที่เริ่มอ่อนแรง — เป็นคำเตือน (อย่าซื้อ / ถืออยู่ให้ระวัง) ไม่ใช่สัญญาณชอร์ต',
    checklist: [
      when([num(c, 'sb_leader_perf6m'), num(c, 'sb_breakdown_lookback')],
        ([p, l]) => `เด้งอ่อน: เคยเป็นผู้นำ (บวก ≥ ${p}% ใน 6 เดือน) หลุด EMA21 พร้อมวอลุ่มสูงภายใน ${l} แท่ง`, 'เด้งอ่อน: เคยเป็นผู้นำ แล้วหลุด EMA21 พร้อมวอลุ่มสูง'),
      when([num(c, 'sb_bounce_min'), num(c, 'sb_bounce_max')], ([a, b]) => `เด้งกลับ ${a}–${b} แท่งด้วยวอลุ่มเบา เข้าหา EMA หรือ AVWAP ที่ยึดจากวันหลุด`, 'เด้งกลับสั้น ๆ ด้วยวอลุ่มเบา เข้าหา EMA หรือ AVWAP'),
      when([num(c, 'para_min_up_bars'), num(c, 'para_up_win'), num(c, 'para_min_5d_gain')],
        ([u, w, g]) => `วิ่งแนวตั้ง: ขึ้น ≥ ${u} จาก ${w} แท่ง · +${g}% ใน 5 วัน และห่างเหนือ EMA มาก`, 'วิ่งแนวตั้ง: ขึ้นแรงต่อเนื่องจนห่าง EMA มาก'),
    ],
    entry: ['ไม่มีจุดเข้า — ใช้เป็นเหตุผลไม่ซื้อ หรือทบทวนหุ้นที่ถืออยู่'],
    failure: ['ย้ำ: ไม่ใช่สัญญาณชอร์ต · ย้อนหลังวัดว่า "อ่อนจริงไหม" โดยเทียบผลกับ SET', DAILY_NOTE],
    shape: base(8004, [
      { bars: 50, trendPct: 32, volatilityPct: 1.1, volumeBase: 100 },
      { bars: 4, trendPct: -11, volatilityPct: 1.2, volumeBase: 100, volumeSpikeAt: 1, volumeSpikeMult: 3 },
      { bars: 4, trendPct: 5, volatilityPct: 1.0, volumeBase: 60 },
      { bars: 30, trendPct: -16, volatilityPct: 1.2, volumeBase: 90 },
    ]),
    markers: [mk(51, 'หลุด EMA21'), mk(56, 'เด้งอ่อน')], zones: [],
    rs: {
      tag: 'คำเตือน', warn: ['ไม่ใช่สัญญาณชอร์ต', DAILY_NOTE],
      rc: rcWeakLine(luk?.weak ?? []), rcHref: LUK_RC_HREF, source: `${LUK_SRC} · ${DAILY_NOTE}`,
    },
  };
  return {
    id: LUK_TAB_ID, label: 'Martin Luk',
    intro: 'Watchlist สำหรับพรุ่งนี้จากหลัก momentum ของ Martin Luk บนกราฟรายวัน (SET) — ใช้ดู regime ก่อนแล้วค่อยเลือก setup · ' + DAILY_NOTE,
    patterns: [overview, pullback, episodic, weak],
  };
}
