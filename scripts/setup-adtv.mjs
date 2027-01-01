// สภาพคล่อง (ADTV เฉลี่ย 50 วัน ลบ./วัน) ณ วันแรกที่ติดสแกน ของไม้ที่ปิดแล้วใน report_card.json
// → data/generated/setup_adtv.json · ใช้แยกผล Report Card เฉพาะหุ้นที่หน้าสแกนแสดง (≥ 5 ลบ.) ที่ lib/reportCardLiquid
// ไม่แตะสูตรของ calculate_report_card.py: แค่บอกว่าไม้ไหนสภาพคล่องเท่าไร
export const NEAR_DAYS = 14;
const dayNo = iso => Date.parse(`${iso}T00:00:00Z`) / 86400000;

/** days = [[วันที่, Map(ticker → ADTV)]] เก่า → ใหม่ · วันนั้นไม่มี → วันก่อนหน้าที่ใกล้สุด → วันถัดไปที่ใกล้สุด (ไม่เกิน NEAR_DAYS)
 *  ไฟล์ปลาย มิ.ย. 2026 มีแค่ ~165 ตัว จึงต้องดูวันถัดไป · ค่าเฉลี่ย 50 วันขยับน้อยในไม่กี่วัน */
export function adtvAt(days, ticker, date) {
  const at = dayNo(date);
  let before = null, after = null;
  for (const [d, map] of days) {
    const v = map.get(ticker);
    if (v == null) continue;
    const gap = dayNo(d) - at;
    if (gap <= 0) { if (-gap <= NEAR_DAYS) before = v; }
    else { if (gap <= NEAR_DAYS) after = v; break; }
  }
  return before ?? after;
}

/** { <สแกน>: { "<ticker>|<first_hit>": ADTV } } · หาไม่ได้ = ไม่มี key */
export function setupAdtv(reportCard, days) {
  const scans = {};
  for (const [id, s] of Object.entries(reportCard?.scans ?? {})) {
    const out = {};
    for (const x of Array.isArray(s?.setups) ? s.setups : []) {
      if (x?.status !== 'closed' || typeof x.first_hit !== 'string') continue;
      const v = adtvAt(days, x.ticker, x.first_hit);
      if (v != null) out[`${x.ticker}|${x.first_hit}`] = v;
    }
    scans[id] = out;
  }
  return scans;
}
