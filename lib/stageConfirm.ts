// Stage ยืนยัน (แบบ D) — ตัวช่วยกลางของหน้าเว็บ · ฟังก์ชันล้วน
// pipeline (data_engine tools/scanner/stage_core.py) เขียนฟิลด์เพิ่มใน market_stage.json / stage_all.json:
//   Stage_Confirmed · Stage_Pending · Stage_Pending_Days (+ Bar_Count_Confirmed ใน market_stage.json)
// และ confirmedRuns ใน market_stage_transitions.json
// combined.json (convert_to_json.py) มีชุดเดียวกันแบบตัวเล็ก: stage (ดิบ) · stage_confirmed · stage_pending · stage_pending_days
// กติกา: เข้า Accumulation / Bull / S.Bull (และ Recovery จากขาลง) รอ 3 วันทำการ · ตกเป็น Warning / Distribution / Bear ทันที
// ข้อมูลที่ยังไม่มีฟิลด์ใหม่ → ใช้ Stage ดิบ (Stage / Bar_Count / runs) เหมือนเดิม

export const CONFIRM_UP_DAYS = 3;

export interface StageConfirmFields {
  Stage?: unknown;
  Bar_Count?: unknown;
  Stage_Confirmed?: unknown;
  Stage_Pending?: unknown;
  Stage_Pending_Days?: unknown;
  Bar_Count_Confirmed?: unknown;
  // combined.json (ตัวเล็ก)
  stage?: unknown;
  stage_confirmed?: unknown;
  stage_pending?: unknown;
  stage_pending_days?: unknown;
}

export interface StagePending { stage: string; days: number }

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** มีฟิลด์ Stage ยืนยันในแถวนี้ไหม (ข้อมูลก่อน pipeline ใหม่ = ไม่มี) */
export const hasConfirmed = (r: StageConfirmFields | null | undefined): boolean =>
  (str(r?.Stage_Confirmed) ?? str(r?.stage_confirmed)) != null;

/** Stage ที่หน้าเว็บแสดง / กรอง: ค่ายืนยัน · ไม่มี = ค่าดิบ
 *  ใช้ได้ทั้งแถว market_stage / stage_all (Stage_Confirmed / Stage) และแถว combined.json (stage_confirmed / stage) */
export function shownStage(r: StageConfirmFields | null | undefined): string | null {
  return str(r?.Stage_Confirmed) ?? str(r?.stage_confirmed) ?? str(r?.Stage) ?? str(r?.stage);
}

/** จำนวนวันใน Stage ที่แสดง: Bar_Count_Confirmed เมื่อใช้ค่ายืนยัน · ไม่งั้น Bar_Count เดิม */
export function shownDays(r: StageConfirmFields | null | undefined): number | null {
  return hasConfirmed(r) ? num(r?.Bar_Count_Confirmed) : num(r?.Bar_Count);
}

/** Stage ที่กำลังรอยืนยัน + วันที่รอมาแล้ว · ไม่มี = null */
export function pendingOf(r: StageConfirmFields | null | undefined): StagePending | null {
  const stage = str(r?.Stage_Pending) ?? str(r?.stage_pending);
  const days = num(r?.Stage_Pending_Days) ?? num(r?.stage_pending_days);
  return stage && days != null && days > 0 ? { stage, days } : null;
}

/** ข้อความป้าย: "รอยืนยัน Bull 2/3" */
export function pendingLabel(p: StagePending): string {
  return `รอยืนยัน ${p.stage} ${Math.min(p.days, CONFIRM_UP_DAYS)}/${CONFIRM_UP_DAYS}`;
}

export const PENDING_TITLE =
  `Stage ใหม่ต้องเป็นติดกัน ${CONFIRM_UP_DAYS} วันทำการจึงยืนยัน (ขาขึ้น) · ตกเป็น Warning / Distribution / Bear เปลี่ยนทันที`;

/** แถว market_stage / stage_all → Stage ที่แสดง ต่อ ticker */
export function shownStageMap(rows: unknown, opts: { confirmedOnly?: boolean } = {}): Map<string, string> {
  const out = new Map<string, string>();
  if (!Array.isArray(rows)) return out;
  for (const r of rows as (StageConfirmFields & { Ticker?: unknown })[]) {
    const t = str(r?.Ticker);
    if (!t) continue;
    const s = opts.confirmedOnly ? str(r.Stage_Confirmed) : shownStage(r);
    if (s) out.set(t, s);
  }
  return out;
}

/** ระดับของ Stage (ที่เดียว) — S.Bull / Bull = 4 · Accumulation = 3 · Recovery = 2 · Warning / Distribution / Bear = 1
 *  ต้องตรงกับ STAGE_LEVEL ใน data_engine tools/scanner/stage_core.py (ตารางเดียวกัน · แก้ที่หนึ่งต้องแก้อีกที่)
 *  ใช้นับ "สลับบ่อย": เปลี่ยนระดับเท่านั้นถึงนับ (Bull ↔ S.Bull และ Warning ↔ Distribution ↔ Bear ไม่นับ) · Stage นอกตาราง (IPO) ไม่มีระดับ */
export const STAGE_LEVEL: Record<string, number> = {
  'S.Bull': 4, Bull: 4, Accumulation: 3, Recovery: 2, Warning: 1, Distribution: 1, Bear: 1,
};

/** การเปลี่ยน from → to เป็นการเปลี่ยนระดับไหม · Stage ที่ไม่มีระดับ = เทียบชื่อ Stage ตรง ๆ */
export function isLevelChange(from: string, to: string): boolean {
  const a = STAGE_LEVEL[from], b = STAGE_LEVEL[to];
  return a != null && b != null ? a !== b : from !== to;
}

/** runs ของหุ้นใน market_stage_transitions.json ที่ใช้แสดง: confirmedRuns ถ้ามี · ไม่มี = runs ดิบ */
export function shownRuns<T>(t: { runs?: T; confirmedRuns?: unknown }): T | undefined {
  return Array.isArray(t.confirmedRuns) && t.confirmedRuns.length ? (t.confirmedRuns as T) : t.runs;
}
