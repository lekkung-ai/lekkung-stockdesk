// /scanner (Quant Scanner): ป้าย / แผนของ 5 กลยุทธ์ SEPA · VCP · Kell · RS-7 · CAN SLIM — ฟังก์ชันล้วน ไม่มี I/O
// สถานะและจุดเข้ามาจากกติกาเดิมใน lib/quantScanner / lib/sepaTier (VCP = ฐานของแถว SEPA) ไม่มีเกณฑ์ใหม่ที่นี่
// /stock และ /market-stage ใช้ป้ายชุดนี้ด้วย
import { rs7LimitPrice } from './rs7Study';
import { VCP_STUDY_WARN } from './vcpStudy';
import {
  applyExperimental, cutNote, kellChip, nearestEntryPct, nextStepText, rs7Chip, sepaChip, tabOf,
  type ChipColor, type QsChip, type QsKellIn, type QsRs7In, type QsSepaIn, type QsTab,
} from './quantScanner';
import { num } from './quantScannerInputs';
import { isReady, READY_MIN_T, toNum, vcpTooltip } from './sepaTier';

export type PlanKey = 'sepa' | 'vcp' | 'kell' | 'rs7' | 'oneil';
export const PLAN_ORDER: PlanKey[] = ['sepa', 'vcp', 'kell', 'rs7', 'oneil'];
export const PLAN_LABEL: Record<PlanKey, string> = { sepa: 'SEPA', vcp: 'VCP', kell: 'Kell', rs7: 'RS-7', oneil: 'CAN SLIM' };
export const PLAN_ABOUT: Record<PlanKey, string> = {
  sepa: 'ขาขึ้นเต็มตัว ผ่าน Trend Template ครบ 8 ข้อ', vcp: 'หุ้น SEPA ที่ฐานแกว่งแคบลง มีจุดเข้าและจุดคัท',
  kell: 'ขาขึ้นและราคาเกาะเส้น EMA10 / EMA20', rs7: 'แข็งกว่าตลาดช่วงตลาดย่อ', oneil: 'กำไรโตแรง ROE สูง เป็นหุ้นนำตลาด',
};

/** สีที่แต่ละกลยุทธ์ให้ได้: เขียว = มีสัญญาณซื้อ · เหลือง = มีจุดเข้าให้เตรียม · มีแต่เทา = ยังไม่มีจุดเข้า */
const COLORS: Record<PlanKey, ChipColor[]> = { sepa: ['gray'], vcp: ['yellow', 'gray'], kell: ['gray'], rs7: ['green', 'yellow', 'gray'], oneil: ['gray'] };
export const isPlanKey = (k: string): k is PlanKey => (PLAN_ORDER as string[]).includes(k);
export const hasEntry = (k: PlanKey) => COLORS[k].length > 1;
export const hasSignal = (k: PlanKey) => COLORS[k].includes('green');

export interface PlanChip {
  key: PlanKey;
  color: ChipColor;
  status: string;
  /** สถานะแบบสั้นบนป้าย */
  short: string;
  entry: number | null;
  /** + = ราคายังต่ำกว่าจุดเข้า · − = สูงกว่า */
  toEntryPct: number | null;
  stop: number | null;
  cutNote: string | null;
  next: string;
  note: string | null;
}

/** แถว sepa.json ที่เป็น VCP: หดตัว ≥ 2 ครั้งและแคบลงเป็นขั้น (เงื่อนไขเดียวกับ scan_hits ใน scripts/build-history-summary.mjs) */
export const isVcpRow = (r: Record<string, unknown>) => (toNum(r.VCP_T) ?? 0) >= READY_MIN_T && r.VCP_Contracting === true;

/** จุดคัทของ VCP จากป้ายเดิม (ค่าเดียวกับมุมมองทีละตัว) + % ที่ห่างจากจุดเข้า · ไม่มีค่า = null */
export function vcpCut(chips: Pick<PlanChip, 'key' | 'entry' | 'stop'>[]): { stop: number; pct: number | null } | null {
  const c = chips.find(x => x.key === 'vcp');
  return c?.stop == null ? null : { stop: c.stop, pct: c.entry ? (c.stop / c.entry - 1) * 100 : null };
}

/** ข้อความสรุปว่าจุดคัทมีที่ไหนบ้าง (หน้า /stock ใต้แผนตามกลยุทธ์) · ต้องตรงกับ vcpPlan */
export const CUT_AVAILABILITY_NOTE = 'จุดคัทมีเฉพาะ VCP (pivot × 0.93)';

const NO_TESTED_ENTRY = 'ยังไม่มีจุดเข้าที่ทดสอบแล้ว';
const px = (v: number) => (v >= 100 && Number.isInteger(v) ? v.toFixed(0) : v.toFixed(2));
const plain = (key: PlanKey, status: string, short: string, next: string, note: string | null = null): PlanChip =>
  ({ key, color: 'gray', status, short, entry: null, toEntryPct: null, stop: null, cutNote: null, next, note });
const fromChip = (key: PlanKey, c: QsChip, o: Partial<PlanChip> = {}): PlanChip => ({
  key, color: COLORS[key].includes(c.color) ? c.color : 'gray', status: c.status, short: c.status,
  entry: c.entry, toEntryPct: c.toEntryPct, stop: c.stop ?? null, cutNote: null, next: nextStepText(c), note: null, ...o,
});

function vcpPlan(r: QsSepaIn): PlanChip {
  const c = sepaChip(r), d = c.toEntryPct;
  const status = isReady(r) ? '🎯 ใกล้ pivot' : d == null ? 'ยังไม่มีระยะถึง pivot' : d < 0 ? 'ราคาอยู่เหนือ pivot แล้ว' : 'ยังห่าง pivot';
  return fromChip('vcp', c, { status, short: status, cutNote: cutNote(c), note: vcpTooltip(r) });
}

/** RS-7: ตัดชื่อแบบออกและไม่ซ้ำ (ข้อความเต็มอยู่ในแผน) */
const rs7Short = (status: string) => [...new Set(status.replace(/ \(แบบ [^)]*\)/g, '').split(' · '))].join(' · ');
const growth = (v: unknown, name: string) => { const n = num(v); return n == null ? [] : [`${name} ${n > 0 ? '+' : ''}${n.toFixed(1)}%`]; };

export interface PlanRaw {
  /** แถวเต็มของ sepa.json / oneil.json */
  sepa: Record<string, unknown>[];
  oneil: Record<string, unknown>[];
  kell: QsKellIn[];
  rs7: QsRs7In[];
}

/** ป้ายของทุกหุ้น เรียงตาม PLAN_ORDER · nPass = จำนวนไฟตลาดที่ผ่าน (0 = ป้ายเขียวเป็น "ไม้ทดลอง") */
export function planMap(raw: PlanRaw, nPass?: number | null): Map<string, PlanChip[]> {
  const out = new Map<string, PlanChip[]>();
  const add = (t: unknown, c: PlanChip | null) => {
    if (typeof t !== 'string' || !t || !c) return;
    const list = out.get(t) ?? [];
    if (!list.some(x => x.key === c.key)) out.set(t, [...list, c]);
  };
  for (const r of raw.sepa) add(r.Ticker, plain('sepa', 'ผ่าน Trend Template ครบ 8 ข้อ', 'ผ่านครบ 8 ข้อ', isVcpRow(r) ? 'ดูแผนที่แถว VCP' : 'รอฐาน VCP ก่อน'));
  for (const r of raw.sepa) if (isVcpRow(r)) add(r.Ticker, vcpPlan(r as unknown as QsSepaIn));
  for (const r of raw.kell) {
    const c = kellChip(r);
    add(r.Ticker, plain('kell', c.status, c.status, NO_TESTED_ENTRY, c.entry != null ? `EMA10 ${px(c.entry)}${c.distNote ? ` · ${c.distNote}` : ''}` : null));
  }
  for (const r of raw.rs7) {
    const c = rs7Chip(r);
    if (c) add(r.ticker, fromChip('rs7', c, { short: rs7Short(c.status), cutNote: 'ยังไม่มีจุดคัท' }));
  }
  for (const r of raw.oneil) {
    add(r.Ticker, plain('oneil', ['ผ่านครบ', ...growth(r.NetProfit_Growth_QoQY, 'กำไรไตรมาส'), ...growth(r.Profit_Growth_YoY, 'กำไรปี'), ...(num(r.ROE_Display) != null ? [`ROE ${num(r.ROE_Display)!.toFixed(1)}%`] : [])].join(' · '), 'ผ่านครบ', NO_TESTED_ENTRY));
  }
  for (const [t, list] of out) {
    out.set(t, applyExperimental(list, nPass).map((c, i) => (c.status === list[i].status ? c : { ...c, short: c.short + c.status.slice(list[i].status.length) })));
  }
  return out;
}

type Chips = Pick<PlanChip, 'key' | 'color' | 'toEntryPct'>[];
export const planState = (chips: Chips): QsTab => tabOf(chips as unknown as QsChip[]);
export const planNearest = (chips: Chips): number | null => nearestEntryPct(chips as unknown as QsChip[]);
const RANK: Record<QsTab, number> = { today: 0, near: 1, watch: 2 };

/** เข้าได้วันนี้ → ใกล้จุดเข้า → เฝ้าดู แล้วระยะถึงจุดเข้า → จำนวนกลยุทธ์ → RS → ชื่อ */
export function comparePlans(a: { ticker: string; rs: number | null; chips: Chips }, b: { ticker: string; rs: number | null; chips: Chips }): number {
  const d = (x: Chips) => planNearest(x) ?? Infinity, da = d(a.chips), db = d(b.chips);
  return RANK[planState(a.chips)] - RANK[planState(b.chips)] || (da === db ? 0 : da - db)
    || b.chips.length - a.chips.length || (b.rs ?? -1) - (a.rs ?? -1) || a.ticker.localeCompare(b.ticker);
}

const dist = (c: PlanChip) => (c.toEntryPct == null ? Infinity : Math.abs(c.toEntryPct));
const scoped = (all: PlanChip[], sel: string) => (isPlanKey(sel) && hasEntry(sel) ? all.filter(c => c.key === sel) : all);
/** ชิปเขียว / เหลืองที่ใกล้จุดเข้าที่สุด  */
export const planChip = (all: PlanChip[], sel: string): PlanChip | null =>
  scoped(all, sel).filter(c => c.color !== 'gray').sort((a, b) => dist(a) - dist(b))[0] ?? null;

/** ราคาสดถึงจุดเข้าแล้วแต่ราคาปิดของสแกนยังต่ำกว่า (เฉพาะชิปเหลือง) · แสดงอย่างเดียว ไม่ย้ายกลุ่ม */
export function livePassed(all: PlanChip[], sel: string, scanClose: number | null, livePrice: number | null): string | null {
  if (scanClose == null || livePrice == null) return null;
  const c = scoped(all, sel).filter(x => x.color === 'yellow' && x.entry != null && scanClose < x.entry && livePrice >= x.entry).sort((a, b) => dist(a) - dist(b))[0];
  return c ? `${PLAN_LABEL[c.key]} ${px(c.entry!)}` : null;
}

/** ป้าย "ราคาสดผ่าน" (passed = ผลของ livePassed) · VCP ต่อท้ายผลย้อนหลัง */
export function passedText(passed: string): string {
  const warn = passed.startsWith(`${PLAN_LABEL.vcp} `) ? ` · ${VCP_STUDY_WARN}` : '';
  return `ราคาสดผ่านจุดเข้า ${passed} แล้ว · รอสแกนเย็นยืนยัน${warn}`;
}

/** เส้นจำกัดขาดทุนของ RS-7 (lib/rs7Study) · เฉพาะป้ายเขียว / เหลืองที่มีจุดเข้า · ไม่ใช่ stop จึงไม่ขึ้นกราฟ */
export const rs7LimitOf = (c: Pick<PlanChip, 'key' | 'color' | 'entry'>): number | null =>
  (c.key === 'rs7' && c.color !== 'gray' && c.entry != null ? rs7LimitPrice(c.entry) : null);

/** คำกำกับของสถานะ "เข้าได้วันนี้" — สร้างจาก COLORS ข้างบน */
export function signalNote(sel: string): string {
  if (isPlanKey(sel) && !hasSignal(sel)) return `${PLAN_LABEL[sel]} ยังไม่มีสัญญาณวันทะลุ`;
  return `ตอนนี้มีเฉพาะ ${PLAN_ORDER.filter(hasSignal).map(k => PLAN_LABEL[k]).join(', ')} ที่ให้สัญญาณซื้อ`;
}
