// ช่วง PE / PBV ที่ถูกนับเข้า "ค่ากลาง" ของกลุ่ม (lib/valuation medianPE / medianPBV) — ค่าคงที่ที่เดียว
// แยกไฟล์เพราะ lib/valuation อ่าน market_stage.json ทั้งก้อน (ใช้ฝั่ง server เท่านั้น) · ฝั่ง client (ตารางรายชื่อใน /sector) ต้องรู้แค่เลขสองตัวนี้
/** PE ที่นับ: 0 < PE ≤ PE_MEDIAN_MAX */
export const PE_MEDIAN_MAX = 100;
/** PBV ที่นับ: 0 < PBV ≤ PBV_MEDIAN_MAX */
export const PBV_MEDIAN_MAX = 20;
