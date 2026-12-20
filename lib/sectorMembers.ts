// ตารางรายชื่อในกลุ่ม (components/SectorMembersTable · หน้า /sector) — เรียง / กรอง / แบ่งหน้า ล้วนๆ ไม่อ่านไฟล์ · ใช้ฝั่ง client ได้
// กติกา: ค่าเริ่มต้นเรียง RS มาก→น้อย · PE / PBV / Payout กดครั้งแรกน้อย→มาก · Div Yield กดครั้งแรกมาก→น้อย · ค่า PE / PBV / Payout ≤ 0 ไว้ท้าย · "—" (ไม่มีข้อมูล) ท้ายสุดเสมอไม่ว่าเรียงขึ้นหรือลง
/** Payout (%) เกินนี้ = จ่ายปันผลมากกว่ากำไรปีล่าสุด → ตัวเลขสีจาง */
export const PAYOUT_HIGH_PCT = 100;
import { DEFAULT_MIN_ADTV_MB, inMinAdtv } from './liquidity';
import type { RankMember } from './sectorRank';
import { STAGE_LEVEL } from './stageConfirm';

export type MemberSortKey = 't' | 'rs' | 'stage' | 'ema' | 'pe' | 'pbv' | 'dy' | 'payout' | 'roe' | 'adtv';
export interface MemberSort { col: MemberSortKey; dir: 'asc' | 'desc' }
export interface MemberFilters { liquid: boolean; uptrend: boolean }

/** ADTV ขั้นต่ำของปุ่ม "สภาพคล่องพอ" = ค่าเริ่มต้นเดียวกับตัวกรองสภาพคล่องของหน้าอื่น */
export const MEMBER_MIN_ADTV_MB = DEFAULT_MIN_ADTV_MB;
/** แถวที่แสดงก่อนกด "ดูทั้งหมด" */
export const MEMBER_PAGE = 15;
/** ROE (%) ที่ถือว่าดี → ตัวเลขสีเขียว (ติดลบ = สีส้ม) */
export const ROE_GOOD_PCT = 15;
/** Stage ที่ปุ่ม "เฉพาะขาขึ้น" ผ่าน */
export const UPTREND_STAGES: readonly string[] = ['S.Bull', 'Bull', 'Accumulation'];

export const DEFAULT_MEMBER_SORT: MemberSort = { col: 'rs', dir: 'desc' };

/** ทิศทางเมื่อกดคอลัมน์ใหม่ครั้งแรก */
export function firstDir(col: MemberSortKey): 'asc' | 'desc' {
  return col === 't' || col === 'pe' || col === 'pbv' || col === 'payout' ? 'asc' : 'desc';
}

/** กดหัวคอลัมน์: คอลัมน์เดิม = สลับทิศ · คอลัมน์ใหม่ = ทิศแรกของคอลัมน์นั้น */
export function nextSort(cur: MemberSort, col: MemberSortKey): MemberSort {
  return cur.col === col ? { col, dir: cur.dir === 'desc' ? 'asc' : 'desc' } : { col, dir: firstDir(col) };
}

/** ระดับ Stage สำหรับเรียง (ขาขึ้นแรง → ขาลง) · Stage ที่ไม่รู้จัก (เช่น IPO) / ไม่มี = null */
export function stageRank(stage: string | null): number | null {
  if (stage == null) return null;
  const lv = STAGE_LEVEL[stage];
  return lv == null ? null : lv + (stage === 'S.Bull' ? 0.5 : 0);
}

function sortValue(m: RankMember, col: MemberSortKey): number | string | null {
  switch (col) {
    case 't': return m.t;
    case 'rs': return m.rs;
    case 'stage': return stageRank(m.stage);
    case 'ema': return m.above == null ? null : m.above ? 1 : 0;
    case 'pe': return m.pe;
    case 'pbv': return m.pbv;
    case 'dy': return m.dy;
    case 'payout': return m.payout;
    case 'roe': return m.roe;
    case 'adtv': return m.adtv;
  }
}

/** 1 = ค่าปกติ · 2 = PE / PBV / Payout ≤ 0 (ขาดทุน / ไม่จ่ายปันผล) · 3 = ไม่มีข้อมูล */
function bucket(v: number | string | null, col: MemberSortKey): 1 | 2 | 3 {
  if (v == null) return 3;
  return (col === 'pe' || col === 'pbv' || col === 'payout') && typeof v === 'number' && v <= 0 ? 2 : 1;
}

/** เรียงรายชื่อ (ไม่แก้ array เดิม) · เท่ากัน → RS มากก่อน → ชื่อ */
export function sortMembers(list: readonly RankMember[], sort: MemberSort): RankMember[] {
  const mul = sort.dir === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    const x = sortValue(a, sort.col), y = sortValue(b, sort.col);
    const bx = bucket(x, sort.col), by = bucket(y, sort.col);
    if (bx !== by) return bx - by;
    let r = 0;
    if (bx === 1) r = typeof x === 'string' || typeof y === 'string' ? mul * String(x).localeCompare(String(y)) : mul * ((x as number) - (y as number));
    return r || (b.rs ?? -1) - (a.rs ?? -1) || a.t.localeCompare(b.t);
  });
}

export function filterMembers(list: readonly RankMember[], f: MemberFilters): RankMember[] {
  return list.filter(m => (!f.liquid || inMinAdtv(m.adtv, MEMBER_MIN_ADTV_MB)) && (!f.uptrend || (m.stage != null && UPTREND_STAGES.includes(m.stage))));
}
