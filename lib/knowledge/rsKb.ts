// Knowledge Base แท็บ "RS Leaders (7)" และ "Martin Luk" — เนื้อหา + กราฟจำลอง + ตัวเลขจริงจาก data/scans
//
// ตัวเลขเกณฑ์ใน "SCAN มองหาอะไร" อ่านจาก config ใน rs7.json / luk.json (ส่งมาเป็น KbData) — key ไหนไม่มี → ข้อความที่ไม่มีตัวเลข
// (ห้าม hard-code ตัวเลขที่อาจไม่ตรงกับระบบ) · "ผลย้อนหลังจริง" มาจาก report_card_events.json · ไม่มีข้อมูล → ไม่แสดงบรรทัดนั้น
// ไฟล์นี้ import แบบ relative (vitest ไม่มี alias @)
import type { KnowledgePattern, KnowledgeTab } from './patterns';
import type { MarkerConfig, Segment, ShapeConfig, ZoneConfig } from './syntheticData';
import { kbHref, regimeText, statusNamed, thaiizeRegimes } from '../rcNames';
import { fmtP, fmtRate, type LukLongGroup, type LukWeakGroup, type RcEventsData, type Rs7BuyGroup, type Rs7WatchGroup } from '../rcEvents';

// ── ข้อมูลที่หน้า KB ใช้ (ส่งจาก server layout → client) ─────────────────────────
export type Cfg = Record<string, number | number[]>;
export interface KbData {
  rs7Config: Cfg | null;
  lukConfig: Cfg | null;
  lukRule: string | null;
  rs7: { byPattern: Rs7BuyGroup[]; byPhase: Rs7BuyGroup[]; watchByPattern: Rs7WatchGroup[] } | null;
  luk: { all: LukLongGroup | null; bySetup: LukLongGroup[]; byRegime: LukLongGroup[]; weak: LukWeakGroup[] } | null;
}
export const EMPTY_KB: KbData = { rs7Config: null, lukConfig: null, lukRule: null, rs7: null, luk: null };

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** เอาเฉพาะค่าที่เป็นตัวเลข / อาเรย์ตัวเลข (ค่าแปลกถูกทิ้ง) */
export function readConfig(raw: unknown): Cfg | null {
  if (!isObj(raw) || !isObj(raw.config)) return null;
  const out: Cfg = {};
  for (const [k, v] of Object.entries(raw.config)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'number' && Number.isFinite(x))) out[k] = v as number[];
  }
  return Object.keys(out).length ? out : null;
}

export function parseKbData(rs7Raw: unknown, lukRaw: unknown, rc: RcEventsData | null): KbData {
  const rule = isObj(lukRaw) && isObj(lukRaw.regime) && typeof lukRaw.regime.rule === 'string' && lukRaw.regime.rule ? thaiizeRegimes(lukRaw.regime.rule) : null;
  const buy = rc?.rs7.buy ?? null;
  const watch = rc?.rs7.watch ?? null;
  const long = rc?.luk.long ?? null;
  return {
    rs7Config: readConfig(rs7Raw), lukConfig: readConfig(lukRaw), lukRule: rule,
    rs7: buy || watch ? { byPattern: buy?.by_pattern ?? [], byPhase: buy?.by_phase ?? [], watchByPattern: watch?.by_pattern ?? [] } : null,
    luk: long || rc?.luk.weak ? { all: long?.all ?? null, bySetup: long?.by_setup ?? [], byRegime: long?.by_regime ?? [], weak: rc?.luk.weak?.by_setup ?? [] } : null,
  };
}

// ── ตัวช่วยอ่าน config ────────────────────────────────────────────────────────
export const num = (c: Cfg | null, k: string): number | null => (typeof c?.[k] === 'number' ? (c[k] as number) : null);
export const pair = (c: Cfg | null, k: string): [number, number] | null => {
  const v = c?.[k];
  return Array.isArray(v) && v.length === 2 ? [v[0], v[1]] : null;
};
export const P = (v: number): string => `${Math.round(v * 100)}%`;
const abs = Math.abs;
const range = (p: [number, number], f: (x: number) => string = String): string => {
  const [a, b] = [Math.min(abs(p[0]), abs(p[1])), Math.max(abs(p[0]), abs(p[1]))];
  return `${f(a)}–${f(b)}`;
};
/** ถ้า key ที่ต้องใช้ครบ → ข้อความมีตัวเลข · ไม่ครบ → ข้อความสำรอง (ไม่มีตัวเลข) */
export function when<T extends (number | null)[]>(vals: T, withNum: (v: { [K in keyof T]: number }) => string, fallback: string): string {
  return vals.every(v => v != null) ? withNum(vals as { [K in keyof T]: number }) : fallback;
}

/** BREAKOUT = ปิดเหนือ pivot + วอลุ่ม ≥ vol_mult × เฉลี่ย vol_avg_win วัน */
const boEntry = (c: Cfg | null) =>
  `${statusNamed('BREAKOUT')} = ปิดเหนือ pivot ` + when([num(c, 'vol_mult'), num(c, 'vol_avg_win')], ([m, w]) => `พร้อมวอลุ่ม ≥ ${m} เท่าของค่าเฉลี่ย ${w} วัน`, 'พร้อมวอลุ่มสูงกว่าปกติ');

// ── กราฟจำลอง: index 100 บนแกนเดียว (หุ้น = แท่งเทียน · SET = เส้นประ) ─────────────────
type Pt = [number, number];
export const SET_PTS: Pt[] = [[0, 100], [15, 98], [30, 90], [45, 84], [50, 82], [55, 85], [58, 88], [70, 91], [90, 95], [120, 99]];
export const STOCK_PTS: Record<number, Pt[]> = {
  1: [[0, 100], [15, 104], [25, 101], [35, 103], [44, 104], [46, 110], [55, 114], [80, 124], [120, 130]],
  2: [[0, 100], [15, 96], [30, 86], [45, 80], [50, 79], [55, 82], [58, 90], [70, 100], [120, 115]],
  3: [[0, 100], [20, 92], [45, 84], [50, 83], [60, 92], [70, 100], [80, 99], [84, 100], [86, 106], [120, 118]],
  4: [[0, 100], [20, 104], [30, 108], [40, 113], [48, 116], [55, 117], [80, 121], [120, 126]],
  5: [[0, 100], [20, 90], [40, 74], [50, 72], [56, 84], [64, 96], [70, 99], [75, 95], [85, 103], [120, 112]],
  6: [[0, 100], [20, 99], [40, 101], [50, 102], [60, 110], [65, 114], [80, 113], [88, 114], [92, 120], [120, 126]],
  7: [[0, 100], [20, 99], [28, 104], [31, 98], [38, 95], [45, 92], [50, 91], [58, 96], [66, 99], [70, 104], [120, 114]],
};
export const MARKS: Record<number, [number, string][]> = {
  1: [[46, 'BREAKOUT']], 2: [[58, 'BREAKOUT']], 3: [[84, 'SETUP'], [86, 'BREAKOUT']], 4: [[40, 'WATCH']],
  5: [[70, 'RUNNING'], [75, 'ย่อแรก']], 6: [[75, 'REST'], [92, 'BREAKOUT']], 7: [[28, 'เบรก'], [31, 'ล้ม'], [70, 'RECLAIM']],
};
export const ORANGE = '#e76624';
export const mk = (atBar: number, label: string, position: MarkerConfig['position'] = 'aboveBar'): MarkerConfig => ({ atBar, label, color: ORANGE, position });
export const PHASE_ZONES: ZoneConfig[] = [
  { fromBar: 15, toBar: 50, color: 'rgba(239,68,68,0.14)', label: 'A ตลาดปรับฐาน' },
  { fromBar: 50, toBar: 58, color: 'rgba(245,158,11,0.14)', label: 'B' },
  { fromBar: 58, toBar: 119, color: 'rgba(0,168,136,0.12)', label: 'C ขาขึ้นยืนยัน' },
];

/** จุดคีย์ → segment (หุ้นเริ่ม 100 · ปลาย segment ตามจุด) · spike = bar ที่วอลุ่มพุ่ง */
export function shapeFromPoints(pts: Pt[], seed: number, spikes: number[] = []): ShapeConfig {
  const segments: Segment[] = [];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const sp = spikes.find(s => s >= x0 && s < x1);
    segments.push({
      bars: x1 - x0, trendPct: (y1 / y0 - 1) * 100, volatilityPct: 1.1, volumeBase: 100,
      ...(sp != null ? { volumeSpikeAt: sp - x0, volumeSpikeMult: 3.5 } : {}),
    });
  }
  return { seed, startPrice: pts[0][1], segments };
}

/** เส้น SET (index 100) ต่อแท่ง 0..N-1 จากจุดคีย์ (ต่อเส้นตรงระหว่างจุด) */
export function interpSeries(pts: Pt[], n: number): number[] {
  const out: number[] = [];
  for (let x = 0; x < n; x++) {
    let v = pts[pts.length - 1][1];
    for (let i = 1; i < pts.length; i++) {
      if (x <= pts[i][0]) { const [a, b] = [pts[i - 1], pts[i]]; v = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); break; }
    }
    out.push(Math.round(v * 100) / 100);
  }
  return out;
}

// ── โครงข้อมูลแท็บ ────────────────────────────────────────────────────────────
export interface RsExtra {
  tag?: string;                 // "เกิดช่วง A" ฯลฯ
  warn: string[];
  rc: string | null;            // บรรทัดผลย้อนหลังจริง · null = ไม่แสดง
  rcHref: string;
  source: string;
  lines?: { color: string; data: number[]; dashed?: boolean }[];
  legend?: { color: string; label: string; dashed?: boolean }[];
  table?: { title: string; head: string[]; rows: string[][] };   // ตารางประกอบ (เช่น ตาราง "สถานะ" ในภาพรวม)
  /** ตาราง "ช่วงตลาด" ในภาพรวม (แสดงก่อนตารางสถานะ) · note = บรรทัดที่มาใต้ตาราง */
  phaseTable?: { title: string; head: string[]; rows: string[][]; note: string };
}
export type RsPattern = KnowledgePattern & { rs: RsExtra };
export type RsTab = Omit<KnowledgeTab, 'patterns'> & { patterns: RsPattern[] };

export const RS7_TAB_ID = 'rs7';
export const LUK_TAB_ID = 'luk';
export const RS7_RC_HREF = '/report-card/rs7';
export const LUK_RC_HREF = '/report-card/luk';

/** ลิงก์เข้า KB: /knowledge?tab=rs7&p=p7 (p ไม่ใส่ = ภาพรวม) */
export function knowledgeHref(tab: typeof RS7_TAB_ID | typeof LUK_TAB_ID, p?: string): string {
  return kbHref(tab, p);
}

// ── ผลย้อนหลังจริง ───────────────────────────────────────────────────────────
const SMALL = ' · ตัวอย่างน้อย';
export function rcBuyLine(g: Rs7BuyGroup | undefined | null): string | null {
  if (!g || g.d20.n <= 0 || g.d20.win_pct == null) return null;
  return `จุดซื้อ ${g.n_events} ครั้ง (วัดครบ 20 วัน ${g.d20.n}) ชนะ ${fmtRate(g.d20.win_pct)} เฉลี่ย ${fmtP(g.d20.avg)}${g.small_sample ? SMALL : ''}`;
}
export function rcWatchLine(g: Rs7WatchGroup | undefined | null): string | null {
  if (!g || g.converted_pct == null) return null;
  const tail = g.d20.n > 0 && g.d20.avg != null ? ` · ถือ 20 วันจากวันเข้า list เฉลี่ย ${fmtP(g.d20.avg)}` : '';
  return `รายการเฝ้า ${g.n_entries} ครั้ง เกิดจุดซื้อใน 20 วัน ${fmtRate(g.converted_pct)}${tail}${g.small_sample ? SMALL : ''}`;
}
export function rcPhasesLine(groups: Rs7BuyGroup[]): string | null {
  const parts = (['A', 'B', 'C'] as const).flatMap(ph => {
    const g = groups.find(x => x.phase === ph);
    return g && g.d20.n > 0 && g.d20.win_pct != null ? [`ช่วง ${ph} ชนะ ${fmtRate(g.d20.win_pct)} (${fmtP(g.d20.avg)})${g.small_sample ? ' ตัวอย่างน้อย' : ''}`] : [];
  });
  return parts.length ? parts.join(' · ') : null;
}
export function rcLukLine(g: LukLongGroup | undefined | null): string | null {
  if (!g || g.r10.n <= 0 || g.r10.win_pct == null) return null;
  return `สัญญาณ ${g.n_events.toLocaleString('en-US')} ครั้ง เข้าได้จริง ${g.triggered.toLocaleString('en-US')} (${fmtRate(g.trigger_pct)}) · ถือครบ 10 วัน เฉลี่ย ${fmtP(g.r10.avg)} ชนะ ${fmtRate(g.r10.win_pct)} · โดน stop วันเข้า ${fmtRate(g.stopped_entry_day_pct)}${g.small_sample ? SMALL : ''}`;
}
export function rcLukRegimeLine(groups: LukLongGroup[]): string | null {
  const parts = groups.flatMap(g => (g.r10.n > 0 && g.r10.win_pct != null
    ? [`${regimeText(g.regime ?? '')} ผล 10 วัน ${fmtP(g.r10.avg)} ชนะ ${fmtRate(g.r10.win_pct)}${g.small_sample ? ' (ตัวอย่างน้อย)' : ''}`] : []));
  return parts.length ? parts.join(' · ') : null;
}
export function rcWeakLine(groups: LukWeakGroup[]): string | null {
  const names: Record<string, string> = { SHORT_WEAK_BOUNCE: 'เด้งอ่อน', PARABOLIC_SHORT: 'วิ่งแนวตั้ง' };
  const parts = groups.flatMap(g => (g.underperform_5_pct != null && g.n_events > 0
    ? [`${names[g.setup ?? ''] ?? g.setup} ${g.n_events} รายการ แพ้ SET ใน 5 วัน ${fmtRate(g.underperform_5_pct)}${g.small_sample ? ' (ตัวอย่างน้อย)' : ''}`] : []));
  return parts.length ? parts.join(' · ') : null;
}

// ═════════════════════════════ RS Leaders (7) ═════════════════════════════════
export const RS7_SRC_NOTE = 'การแยก Pivot reset / Base reset และตัวเลขเกณฑ์ส่วนใหญ่ เราตั้งเองเพื่อแปลงแนวคิดเป็นกฎที่สแกนได้ ไม่ใช่ตัวเลขของ Minervini';
export const SRC_WEBINAR = 'webinar "How to Spot Leading Stocks in a Bear Market" ของ Mark Minervini (จากสรุปวิดีโอ)';

export interface RsDef {
  n: number; phase: string; what: string; scan: (c: Cfg | null) => string[]; entry: (c: Cfg | null) => string[]; warn: string[]; src: string;
  rc: (d: KbData) => string | null;
}

export const RS7_DEFS: RsDef[] = [
  {
    n: 1, phase: 'A',
    what: 'หุ้นตั้งฐานแน่นใกล้ high และเบรกออกก่อนดัชนีทำจุดต่ำ เป็นสัญญาณเร็วที่สุดว่าหุ้นตัวนี้มีแรงซื้อจริงทั้งที่ตลาดยังลง',
    scan: c => [
      'ดัชนีอยู่ช่วง A',
      'ราคาเหนือ SMA50 และ SMA50 เหนือ SMA200 · ' + when([num(c, 'pred_dist')], ([d]) => `ห่าง high ไม่เกิน ${P(d)}`, 'ห่าง high ไม่มาก'),
      'RS line ใกล้ high' + when([num(c, 'rs_near')], ([r]) => ` (ห่างไม่เกิน ${P(1 - r)})`, '') + ' · ผลตอบแทน 20 วันชนะดัชนีชัด',
      when([num(c, 'pred_tight10')], ([t]) => `ฐาน 10 วันแคบ (ไม่เกิน ${P(t)})`, 'ฐาน 10 วันแคบ'),
    ],
    entry: c => [`${statusNamed('SETUP')} = ฐานพร้อมเบรก`, boEntry(c)],
    warn: ['ตลาดอาจลงอีกขาหลังเบรก → ไม้เล็ก stop แคบ'],
    src: SRC_WEBINAR,
    rc: d => rcBuyLine(d.rs7?.byPattern.find(g => g.pattern === 1)),
  },
  {
    n: 2, phase: 'B',
    what: 'หุ้นลงมาพร้อมตลาด แต่ทำ low ไล่เลี่ยกับดัชนี แล้วเบรกฐานราว ๆ วันที่ดัชนีเกิด Follow-Through Day (FTD)',
    scan: c => [
      'ดัชนีอยู่ช่วง B',
      when([num(c, 'coin_dist'), num(c, 'coin_low_lag')], ([d, l]) => `ห่าง high ไม่เกิน ${P(d)} · หุ้นทำ low ไม่ช้ากว่าดัชนีเกิน ${l} วัน`, 'ห่าง high ไม่มาก · หุ้นทำ low ไล่เลี่ยกับดัชนี'),
      'RS line ใกล้ high',
      'เบรกพร้อมวอลุ่มวันนี้',
    ],
    entry: c => [boEntry(c)],
    warn: ['FTD มีทั้งรอบจริงและรอบหลอก ถ้าตลาดล้มกลับ สัญญาณนี้เจ็บที่สุด'],
    src: `${SRC_WEBINAR} · TraderLion เรียกแนวคิดคล้ายกันว่า "right off the lows"`,
    rc: d => rcBuyLine(d.rs7?.byPattern.find(g => g.pattern === 2)),
  },
  {
    n: 3, phase: 'C',
    what: 'หลังตลาดขึ้นยืนยันแล้ว หุ้นผ่าน Trend Template ครบและตั้งฐานใหม่ทางฝั่งขวา เห็นชัดที่สุด และมีจุดเข้าหลายรอบ',
    scan: c => [
      'ดัชนีอยู่ช่วง C ' + when([num(c, 'corr_recent_win')], ([w]) => `(ต้องมีการปรับฐานจริงใน ${w} วันก่อน)`, '(ต้องมีการปรับฐานจริงมาก่อน)'),
      'ผ่าน Trend Template ครบ' + when([num(c, 'rs_rating_min')], ([r]) => ` (รวม RS Rating ≥ ${r})`, ''),
      'RS line ใกล้ high',
      when([num(c, 'conf_tight30'), num(c, 'conf_tight10')], ([a, b]) => `ฐาน 30 วันไม่เกิน ${P(a)} · 10 วันล่าสุดไม่เกิน ${P(b)}`, 'ฐานแคบลงเรื่อย ๆ'),
    ],
    entry: c => [
      `${statusNamed('SETUP')} ` + when([num(c, 'conf_setup_to_pivot')], ([p]) => `เมื่อห่าง pivot ไม่เกิน ${P(p)}`, 'เมื่อใกล้ pivot'),
      boEntry(c),
    ],
    warn: ['มาช้ากว่าแบบอื่น ราคาอาจขึ้นมาไกลแล้ว'],
    src: SRC_WEBINAR,
    rc: d => rcBuyLine(d.rs7?.byPattern.find(g => g.pattern === 3)),
  },
  {
    n: 4, phase: 'A',
    what: '"โดดเด่นเหมือนนิ้วโป้งที่บวม" — ตลาดลงแต่หุ้นตัวนี้ยังทำขาขึ้น RS line ทำ new high เห็นง่ายที่สุดช่วงปรับฐาน',
    scan: c => [
      when([num(c, 'sore_idx_ret63')], ([r]) => `ดัชนีใต้ SMA50 และ 63 วันล่าสุดลงเกิน ${P(abs(r))}`, 'ดัชนีใต้ SMA50 และลงใน 63 วัน'),
      'หุ้นเรียง SMA50 > 150 > 200 · ' + when([num(c, 'sore_ret63'), num(c, 'sore_dist')], ([r, d]) => `บวก 63 วันอย่างน้อย ${P(r)} · ห่าง high ไม่เกิน ${P(d)}`, 'บวก 63 วันชัดเจน · ห่าง high ไม่มาก'),
      when([num(c, 'sore_rsnh_within'), num(c, 'sore_spread63')], ([w, s]) => `RS line ทำ new high ใน ${w} วัน · ชนะดัชนี 63 วันอย่างน้อย ${P(s)}`, 'RS line ทำ new high ในช่วงสั้น ๆ · ชนะดัชนี 63 วันชัด'),
    ],
    entry: () => [`ไม่มีจุดซื้อของตัวเอง (สถานะ ${statusNamed('WATCH')}) → รอให้รูปแบบอื่นเกิดตามมา`],
    warn: ['อย่าซื้อเพราะแข็งอย่างเดียว — ดูผลย้อนหลังด้านล่างว่ารายการเฝ้านี้นำไปสู่จุดซื้อบ่อยแค่ไหน'],
    src: `${SRC_WEBINAR} · หนังสือ Trade Like a Stock Market Wizard`,
    rc: d => rcWatchLine(d.rs7?.watchByPattern.find(g => g.pattern === 4)),
  },
  {
    n: 5, phase: 'B',
    what: 'หลังตลาดทำ low หุ้นเด้งแรงกว่าดัชนีมาก และกลับไปใกล้ high เดิมได้เร็ว ผู้นำตัวจริงมักวิ่งในไม่กี่สัปดาห์แรกของขาขึ้นใหม่',
    scan: c => [
      when([pair(c, 'fast_bsl')?.[0] ?? null, pair(c, 'fast_bsl')?.[1] ?? null], ([a, b]) => `ดัชนีทำ low มาแล้ว ${a}–${b} วัน`, 'ดัชนีเพิ่งทำ low ได้ไม่นาน'),
      when([num(c, 'fast_min'), num(c, 'fast_mult')], ([m, x]) => `เด้งจาก low ตัวเองอย่างน้อย ${P(m)} และอย่างน้อย ${x} เท่าของดัชนี`, 'เด้งจาก low ตัวเองแรง และแรงกว่าดัชนีหลายเท่า'),
      when([num(c, 'fast_reach_pct'), num(c, 'fast_days')], ([r, d]) => `กลับมาห่าง high ไม่เกิน ${P(r)} ภายใน ${d} แท่ง`, 'กลับมาใกล้ high เดิมได้เร็ว'),
    ],
    entry: c => [
      `ไม่ไล่ซื้อ รอย่อแรก (${statusNamed('FIRST_PULLBACK')}` + (pair(c, 'fast_pb') ? `: ย่อ ${range(pair(c, 'fast_pb') as [number, number], x => String(Math.round(x * 100)))}% วอลุ่มเบา)` : ' วอลุ่มเบา)'),
    ],
    warn: ['ตอนวิ่งแรงจะ extended มาก ซื้อตอนวิ่งเสี่ยงโดนย่อ'],
    src: `${SRC_WEBINAR} · TraderLion · หนังสือ Follow the Leaders`,
    rc: d => rcWatchLine(d.rs7?.watchByPattern.find(g => g.pattern === 5)),
  },
  {
    n: 6, phase: 'C',
    what: 'หุ้นที่นำมาตั้งแต่ตลาดลง (RS ใกล้ high ตอนดัชนีทำ low) พอตลาดเด้งกลับพักตัวแคบ ๆ ให้ตลาดตามทัน แล้วค่อยเบรกต่อ',
    scan: c => [
      when([num(c, 'rest_rally')], ([r]) => `ดัชนีเด้งจาก low อย่างน้อย ${P(r)}`, 'ดัชนีเด้งจาก low แล้วระดับหนึ่ง'),
      'วันที่ดัชนีทำ low RS ยังใกล้ high · ตอนนี้ RS พักลงมา' + (pair(c, 'rest_rsgap') ? ` ${range(pair(c, 'rest_rsgap') as [number, number], x => String(Math.round(x * 100)))}%` : ' เล็กน้อย'),
      'เหนือ SMA50 · ' + when([num(c, 'rest_dist'), num(c, 'rest_tight20')], ([d, t]) => `ห่าง high ไม่เกิน ${P(d)} · ฐาน 20 วันไม่เกิน ${P(t)}`, 'ห่าง high ไม่มาก · ฐานแคบ'),
    ],
    entry: c => [`${statusNamed('REST')} = กำลังพักตัว`, boEntry(c)],
    warn: ['ถ้าพักนานจน RS หลุดมาก อาจหมดรอบนำแล้ว'],
    src: `${SRC_WEBINAR} (ช่วงนาทีที่ 38)`,
    rc: d => rcBuyLine(d.rs7?.byPattern.find(g => g.pattern === 6)),
  },
  {
    n: 7, phase: 'A–B',
    what: 'เบรกแล้วล้มช่วงตลาดลง ไม่ได้แปลว่าหุ้นจบ ถ้ากลับมาตั้งตัวเร็ว การล้มนั้นอาจเป็นแค่การเขย่า (shakeout) และให้จุดซื้อใหม่ ระบบแบ่งเป็น 2 แบบ',
    scan: c => [
      'Pivot reset: เบรกแล้วโดนตบกลับใต้ pivot' + when([num(c, 'piv_squat')], ([q]) => ` อย่างน้อย ${P(q)}`, '') + ' แต่ไม่หลุดฐาน → แคบลงใหม่ใกล้ pivot เดิม',
      'Base reset: หลุดฐานเดิม → ' + when([num(c, 'base_min_days')], ([d]) => `ผ่านไปอย่างน้อย ${d} วัน`, 'ผ่านไประยะหนึ่ง') + ' แล้วตั้งฐานใหม่ที่ยก low',
      when([num(c, 'rs_up_bars'), num(c, 'base_min_rs_rating'), num(c, 'base_max_dist')], ([u, r, d]) => `RS สูงกว่า ${u} วันก่อน · RS Rating ≥ ${r} · ห่าง high ไม่เกิน ${P(d)}`, 'RS สูงกว่าเมื่อก่อนหน้า · RS Rating ผ่านเกณฑ์ · ห่าง high ไม่มาก'),
    ],
    entry: () => [`${statusNamed('PIVOT_RECLAIM')} = กลับขึ้นเหนือ pivot เดิมพร้อมวอลุ่ม`, `${statusNamed('BASE_BREAKOUT')} = เบรกฐานใหม่พร้อมวอลุ่ม`],
    warn: ['ห้ามถัวตอนล้ม — ออกตาม stop ก่อน แล้วรอจุดซื้อใหม่'],
    src: 'คลิปเคส MELI ของ Minervini',
    rc: d => rcBuyLine(d.rs7?.byPattern.find(g => g.pattern === 7)),
  },
];
