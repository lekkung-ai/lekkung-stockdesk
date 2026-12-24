// ช่วง PE / PBV ที่ถูกนับเข้า "ค่ากลาง" ของกลุ่ม (lib/valuation medianPE / medianPBV) — ค่าคงที่ที่เดียว
// แยกไฟล์เพราะ lib/valuation อ่าน market_stage.json ทั้งก้อน (ใช้ฝั่ง server เท่านั้น) · ฝั่ง client (ตารางรายชื่อใน /sector) ต้องรู้แค่เลขสองตัวนี้
/** PE ที่นับ: 0 < PE ≤ PE_MEDIAN_MAX */
export const PE_MEDIAN_MAX = 100;
/** PBV ที่นับ: 0 < PBV ≤ PBV_MEDIAN_MAX */
export const PBV_MEDIAN_MAX = 20;
/** กลุ่มย่อยใช้เป็นกลุ่มเทียบได้เมื่อมีหุ้นที่มี P/E และ P/BV ครบ ≥ กี่ตัว (lib/valuation getValuationGroup) */
export const MIN_SUBSECTOR_COMPLETE_PEERS = 5;
