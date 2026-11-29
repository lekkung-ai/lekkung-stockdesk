// ป้าย "ผู้นำตอนตลาดลง" ในหน้า /sepa — อ่าน data/scans/rs7_bear_leaders.json (data_engine build_rs7_bear_leaders.py)
// หุ้นที่ติด RS-7 แบบ 1/4/7 ระหว่างช่วง A รอบล่าสุดอย่างน้อยครึ่งหนึ่งของวันทำการในช่วง (badge = true)
//
// ไฟล์มาจาก pipeline ทุกเย็น → อ่านแบบ unknown ตรวจทีละฟิลด์ (เหมือน lib/overviewData.ts) ห้ามผูก type ตรง ๆ:
// ถ้า shape เปลี่ยนแล้ว tsc ในด่าน type-check ของ pipeline ล้ม ข้อมูลทั้งคืนจะไม่ขึ้น
// window = null / ไม่มีไฟล์ / อ่านไม่ได้ → ไม่มีป้ายและไม่มีคำอธิบาย (ห้ามพัง)
// pure (ไม่มี I/O) — ตัวไฟล์ถูก import เป็น JSON โดยหน้า /sepa

import { PATTERN_NAME_FALLBACK } from './rs7';

export interface BearLeader {
  t: string;
  patterns: number[];
  firstDate: string | null;
  lastDate: string | null;
  days: number;
}

export interface BearLeaders {
  windowFrom: string;
  windowTo: string;
  isCurrent: boolean;
  tradingDays: number;
  minShare: number | null;
  minDays: number | null;
  /** เฉพาะแถวที่ badge = true · key = ticker (ตัวใหญ่) */
  badges: Map<string, BearLeader>;
}

type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : null);
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const str = (x: unknown): string | null => (typeof x === 'string' && x.trim() !== '' ? x : null);
const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function readBearLeaders(raw: unknown): BearLeaders | null {
  const o = obj(raw);
  const w = obj(o?.window);
  if (!o || !w) return null;
  const from = str(w.from);
  const to = str(w.to);
  const tradingDays = num(w.trading_days);
  if (!from || !to || !ISO.test(from) || !ISO.test(to) || tradingDays == null || tradingDays < 1) return null;
  const rule = obj(o.badge_rule);
  const badges = new Map<string, BearLeader>();
  for (const r of Array.isArray(o.rows) ? o.rows : []) {
    const ro = obj(r);
    const t = str(ro?.t);
    if (!ro || !t || ro.badge !== true) continue;
    const patterns = (Array.isArray(ro.patterns) ? ro.patterns : [])
      .filter((p): p is number => typeof p === 'number' && Number.isInteger(p))
      .sort((a, b) => a - b);
    badges.set(t.toUpperCase(), {
      t, patterns, firstDate: str(ro.first_date), lastDate: str(ro.last_date), days: num(ro.days) ?? 0,
    });
  }
  return {
    windowFrom: from, windowTo: to, isCurrent: w.is_current === true, tradingDays,
    minShare: num(rule?.min_share), minDays: num(rule?.min_days), badges,
  };
}

const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
/** '2026-11-02' → '2 พ.ย.' */
export function shortDate(iso: string | null): string {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null;
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ''}`.trim() : '-';
}

/** ป้ายในตาราง: ★ ผู้นำตอนตลาดลง {days}/{trading_days} วัน */
export const badgeText = (b: BearLeader, bl: BearLeaders): string => `★ ผู้นำตอนตลาดลง ${b.days}/${bl.tradingDays} วัน`;

/** title ของป้าย: รูปแบบที่เคยติด + วันแรก/วันล่าสุด */
export function badgeTitle(b: BearLeader, bl: BearLeaders): string {
  const pats = b.patterns.map(id => `${id} ${PATTERN_NAME_FALLBACK[id] ?? `แบบ ${id}`}`).join(' · ') || '-';
  return `ติด RS-7 แบบ ${pats} · ${b.days} จาก ${bl.tradingDays} วันทำการของช่วง A · วันแรก ${shortDate(b.firstDate)} · วันล่าสุด ${shortDate(b.lastDate)}`;
}

/** สัดส่วนขั้นต่ำเป็นคำ: 0.5 → "ครึ่งหนึ่ง" · อื่น ๆ → "{n}%" (ตัวเลขมาจากไฟล์ ไม่ hard-code) */
export function shareWord(share: number | null): string {
  if (share == null) return 'ตามเกณฑ์';
  return share === 0.5 ? 'ครึ่งหนึ่ง' : `${Math.round(share * 100)}%`;
}

/** คำอธิบายเหนือตาราง (1 บรรทัด) */
export function badgeNote(bl: BearLeaders): string {
  const win = `${bl.isCurrent ? '' : 'รอบล่าสุด '}`;
  return `★ = ติดรูปแบบ RS-7 แบบ 1/4/7 อย่างน้อย${shareWord(bl.minShare)}ของ${win}ช่วง A (${shortDate(bl.windowFrom)}–${shortDate(bl.windowTo)})` +
    (bl.minDays != null ? ` · ขั้นต่ำ ${bl.minDays}/${bl.tradingDays} วัน` : '');
}

/** ลำดับเริ่มต้น: มีป้ายก่อน (days มาก→น้อย) แล้วคงลำดับเดิม (sort เสถียร) */
export function badgeDays(bl: BearLeaders | null, ticker: string): number {
  return bl?.badges.get(ticker.toUpperCase())?.days ?? 0;
}
export function sortBadgeFirst<T>(rows: T[], bl: BearLeaders | null, getTicker: (r: T) => string): T[] {
  if (!bl || bl.badges.size === 0) return rows;
  return rows.sort((a, b) => badgeDays(bl, getTicker(b)) - badgeDays(bl, getTicker(a)));
}
