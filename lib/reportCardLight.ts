// Report Card แยกตามไฟสัญญาณตลาด 0–3 (ขั้น 3) — ฟังก์ชันล้วน ไม่มี fs
// ข้อมูลมาจาก report_card.json: by_light (ทุกกลยุทธ์รวม) · scans.<สแกน>.by_light · days_by_light (data_engine/stockdesk 53be0883)
// + market_regime_history.json (ช่วงวันที่ติดธง / จำนวนรอบขาขึ้น — อ่านตอน build เท่านั้น)
// อ่านทีละฟิลด์ ไม่เชื่อ shape: ไม่มีฟิลด์ = null แล้วหน้าซ่อนส่วนใหม่ · ห้ามพิมพ์ตัวเลขลงข้อความ — ทุกตัวเลขมาจากไฟล์
import { fmtRcRange, isSmallCell, RC_SMALL_DAYS, RC_SMALL_N } from './reportCardMeta';

export const LIGHT_KEYS = ['0', '1', '2', '3'] as const;
export type LightKey = (typeof LIGHT_KEYS)[number];
export type LightHorizon = 'd10' | 'd20';

/** บวกเขียว · ลบส้ม (ตามสีของหน้าใหม่) */
export const LIGHT_POS = '#00a888';
export const LIGHT_NEG = '#e76624';
/** สีจุดของไฟ: 0 แดง · 1–2 เหลือง · 3 เขียว (ตามไฟ Overview) */
export const LIGHT_DOT: Record<LightKey, string> = { '0': '#e5484d', '1': '#e9b93a', '2': '#e9b93a', '3': '#00a888' };
export const LIGHT_NAME: Record<LightKey, string> = { '0': 'แดง', '1': 'เหลือง', '2': 'เหลือง', '3': 'เขียว' };
export const HORIZON_LABEL: Record<LightHorizon, string> = { d10: 'D+10', d20: 'D+20' };
export const HORIZON_DAYS: Record<LightHorizon, number> = { d10: 10, d20: 20 };

export interface LightCell {
  avg: number | null;
  winPct: number | null;
  n: number;
  nDays: number | null;
  se: number | null;
  nFlagged: number;
}
export type LightTable = Record<LightKey, Record<LightHorizon, LightCell | null>>;

export interface DaysByLight {
  counts: Record<LightKey, number>;
  total: number;
  nFlagged: number | null;
  first: string | null;
  last: string | null;
}
export interface ByLight {
  all: LightTable | null;
  scans: Record<string, LightTable>;
  /** สแกนที่นับรวมใน "ทุกกลยุทธ์รวม" (null = ไฟล์ไม่บอก) */
  allScans: string[] | null;
  days: DaysByLight | null;
  /** ช่วงของสแกนเอง (สแกนที่เพิ่ม 28 ธ.ค. 2026 เริ่มคนละวันกับ days) */
  scanDays?: Record<string, DaysByLight>;
}
/** จาก market_regime_history.json (ช่วงเดียวกับ days_by_light) — ไม่มีไฟล์ = null */
export interface RegimeExtras {
  flagFirst: string | null;
  flagLast: string | null;
  /** จำนวนช่วงที่ไฟ 3 ติดกันหลายวัน (รอบขาขึ้น) */
  upRuns: number | null;
}

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : null);
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const str = (x: unknown): string | null => (typeof x === 'string' && x.trim() !== '' ? x : null);
const ISO = /^\d{4}-\d{2}-\d{2}$/;

function readCell(raw: unknown): LightCell | null {
  const o = obj(raw);
  const n = o ? num(o.n) : null;
  if (!o || n == null) return null;
  return { avg: num(o.avg), winPct: num(o.win_pct), n, nDays: num(o.n_days), se: num(o.se), nFlagged: num(o.n_flagged) ?? 0 };
}

/** {"0": {d10, d20}, …} → ตาราง · ไม่มีเลยสักช่อง → null */
export function readLightTable(raw: unknown): LightTable | null {
  const o = obj(raw);
  if (!o) return null;
  const out = {} as LightTable;
  let any = false;
  for (const k of LIGHT_KEYS) {
    const row = obj(o[k]);
    const d10 = readCell(row?.d10), d20 = readCell(row?.d20);
    out[k] = { d10, d20 };
    if (d10 || d20) any = true;
  }
  return any ? out : null;
}

export function readDaysByLight(raw: unknown): DaysByLight | null {
  const o = obj(raw);
  if (!o) return null;
  const counts = {} as Record<LightKey, number>;
  let total = 0;
  for (const k of LIGHT_KEYS) {
    const v = num(o[k]);
    if (v == null) return null;
    counts[k] = v;
    total += v;
  }
  const f = str(o.first_date), l = str(o.last_date);
  return { counts, total, nFlagged: num(o.n_flagged), first: f && ISO.test(f) ? f : null, last: l && ISO.test(l) ? l : null };
}

/** report_card.json ทั้งไฟล์ (หรือ null) → ฟิลด์แยกตามไฟ · ไม่มี by_light เลย (ไฟล์เก่า) → null */
export function readByLight(rc: unknown): ByLight | null {
  const root = obj(rc);
  if (!root) return null;
  const bl = obj(root.by_light);
  const all = readLightTable(bl?.all);
  const scans: Record<string, LightTable> = {}, scanDays: Record<string, DaysByLight> = {};
  for (const [k, v] of Object.entries(obj(root.scans) ?? {})) {
    const t = readLightTable(obj(v)?.by_light);
    if (t) scans[k] = t;
    const sd = readDaysByLight(obj(v)?.days_by_light);
    if (sd) scanDays[k] = sd;
  }
  if (!all && Object.keys(scans).length === 0) return null;
  const al = Array.isArray(bl?.all_scans) ? (bl!.all_scans as unknown[]).filter((s): s is string => typeof s === 'string') : null;
  return { all, scans, allScans: al && al.length ? al : null, days: readDaysByLight(root.days_by_light), scanDays };
}

/** market_regime_history.json → ช่วงวันติดธง + จำนวนรอบที่ไฟ 3 (เฉพาะวัน from..to ที่ days_by_light ใช้) */
export function readRegimeExtras(raw: unknown, from: string | null, to: string | null): RegimeExtras | null {
  const days = obj(raw)?.days;
  if (!Array.isArray(days) || !from || !to) return null;
  let flagFirst: string | null = null, flagLast: string | null = null, upRuns = 0, prev3 = false, seen = 0;
  for (const d of days) {
    const o = obj(d);
    const date = o ? str(o.date) : null;
    if (!o || !date || date < from || date > to) continue;
    seen++;
    if (o.flag) {
      if (flagFirst == null || date < flagFirst) flagFirst = date;
      if (flagLast == null || date > flagLast) flagLast = date;
    }
    const is3 = num(o.n_pass) === 3;
    if (is3 && !prev3) upRuns++;
    prev3 = is3;
  }
  return seen ? { flagFirst, flagLast, upRuns } : null;
}

// ── ข้อความ (ชิ้นส่วน: b = ตัวหนา · tone = สีบวก/ลบ)
export interface Seg { t: string; b?: boolean; tone?: 'pos' | 'neg' }

export const signedPctText = (v: number | null, digits = 2): string =>
  v == null ? '—' : `${v < 0 ? '−' : v > 0 ? '+' : ''}${Math.abs(v).toFixed(digits)}%`;
export const toneOf = (v: number | null): 'pos' | 'neg' | undefined => (v == null || v === 0 ? undefined : v > 0 ? 'pos' : 'neg');
const fmtN = (n: number) => n.toLocaleString('en-US');

export function lightKeyOf(nPass: number | null | undefined): LightKey | null {
  return nPass != null && Number.isInteger(nPass) && nPass >= 0 && nPass <= 3 ? (String(nPass) as LightKey) : null;
}

/**
 * ประโยคหลักของหน้า: ไฟวันนี้ → ผลในอดีตวันที่ไฟเท่ากัน (ถือ D+20 ตามที่ผู้ใช้เลือก)
 * subject = null → "ทุกกลยุทธ์รวม" (พร้อม "(แดง · ผ่าน x/3)") · ชื่อสแกน → "หุ้นที่ติด <ชื่อ>"
 * ไม่มีไฟวันนี้ / ไม่มีช่องข้อมูล / n = 0 → null (ไม่แสดงประโยค)
 */
export function lightSentence(nPass: number | null | undefined, cell: LightCell | null | undefined, subject: string | null, horizon: LightHorizon = 'd20'): Seg[] | null {
  const k = lightKeyOf(nPass);
  if (k == null || !cell || cell.n <= 0) return null;
  const segs: Seg[] = [{ t: 'ไฟวันนี้ ' }, { t: k, b: true }];
  if (subject == null) segs.push({ t: ` (${LIGHT_NAME[k]} · ผ่าน ${k}/3)` });
  segs.push(
    { t: ` → ในอดีตวันที่ไฟ ${k} ${subject == null ? 'ทุกกลยุทธ์รวม' : `หุ้นที่ติด ${subject}`} ถือ ${HORIZON_DAYS[horizon]} วัน เฉลี่ย ` },
    { t: signedPctText(cell.avg), b: true, tone: toneOf(cell.avg) },
    { t: ' ชนะ ' },
    { t: cell.winPct == null ? '—' : `${cell.winPct.toFixed(1)}%`, b: true },
    { t: ` (n ${fmtN(cell.n)}${cell.nDays != null ? ` · ${fmtN(cell.nDays)} วัน` : ''})` },
  );
  if (isSmallCell(cell.n, cell.nDays)) segs.push({ t: ' · ตัวอย่างน้อย' });
  return segs;
}
export const segsText = (segs: Seg[] | null): string => (segs ? segs.map(s => s.t).join('') : '');

/** กล่องคำเตือน (ข้อ 1–2 คิดจากไฟล์ · ข้อ 3 ข้อความคงที่) — ส่วนที่ไม่มีข้อมูลจะไม่ถูกเดา */
export function lightWarnings(days: DaysByLight | null, extras: RegimeExtras | null): Seg[][] {
  const out: Seg[][] = [];
  if (days) {
    const range = fmtRcRange(days.first, days.last);
    const runs = extras?.upRuns;
    out.push([
      { t: 'ขาขึ้น (ไฟ 3) มี ' }, { t: `${fmtN(days.counts['3'])} วัน`, b: true },
      { t: ' ในข้อมูล ' }, { t: `${fmtN(days.total)} วัน`, b: true },
      ...(range ? [{ t: ` (${range})` }] : []),
      ...(runs != null && runs > 0 ? [{ t: ` · มาจากตลาด${runs === 1 ? 'ขาขึ้นรอบเดียว' : `ขาขึ้น ${runs} รอบ`}` }] : []),
    ]);
    if (days.nFlagged != null && days.nFlagged > 0) {
      const fr = extras ? fmtRcRange(extras.flagFirst, extras.flagLast) : null;
      out.push([
        ...(fr ? [{ t: `${fr} ` }] : []),
        { t: 'ข้อมูลวอลุ่มตลาดไม่ครบ ' }, { t: `${fmtN(days.nFlagged)} วัน`, b: true },
        { t: ' → ไฟช่วงนั้นคลาดได้' },
      ]);
    }
  }
  out.push([{ t: 'แสดงเพื่อดูประกอบ ยังไม่ใช้คัดหุ้น' }]);
  return out;
}

/** ประโยคคะแนน SEPA (หน้า /report-card/sepa) — ผลสืบ 11 ธ.ค. ไม่อยู่ใน pipeline จึงเป็นข้อความอย่างเดียว */
export const SEPA_SCORE_NOTE = 'คะแนน SEPA: ยังไม่เห็นว่าคะแนนสูงได้ผลดีกว่า (ผลสืบ 11 ธ.ค.)';
/** คำอธิบายใต้ตารางไฟ */
export const LIGHT_TABLE_NOTE = `ไฟของไม้ = ไฟของวันที่หุ้นติดสแกน · ซื้อราคาปิดวันถัดไป · ถือ 10 / 20 วันทำการ นับจากวันติดสแกน · ±SE จับกลุ่มตามวัน (ไม้วันเดียวกันขึ้นลงพร้อมกัน) · "ตัวอย่างน้อย" = n < ${RC_SMALL_N} หรือมาจากไม่ถึง ${RC_SMALL_DAYS} วัน`;
/** หัวคำอธิบายของกล่อง "สถิติ Report Card" ใน /stock เมื่อมี by_light */
export const STOCK_LIGHT_NOTE = 'ผลถือ 10 วันทำการหลังติดสแกน (ซื้อปิดวันถัดไป) · แยกตามไฟของวันที่ติดสแกน';

/** แถวตารางหน้า /stock: สแกนที่หุ้นติด × ผลถือ 10 วัน ณ ไฟวันนี้ */
export interface LightStatRow { scan: string; label: string; cell: LightCell | null }
export interface LightStats { nPass: number; rows: LightStatRow[] }

/** ไม่มีไฟวันนี้ / ไม่มีตารางไฟเลย / ไม่มีช่องของสแกนไหนเลย → null (หน้าใช้ตารางเดิม + ข้อความเดิม) */
export function buildLightStats(
  nPass: number | null | undefined,
  tables: Record<string, LightTable | null | undefined> | null | undefined,
  scans: { scan: string; label: string }[],
): LightStats | null {
  const k = lightKeyOf(nPass);
  if (k == null || !tables || scans.length === 0) return null;
  const rows = scans.map(s => ({ scan: s.scan, label: s.label, cell: tables[s.scan]?.[k]?.d10 ?? null }));
  return rows.some(r => r.cell && r.cell.n > 0) ? { nPass: Number(k), rows } : null;
}
