// ผลย้อนหลัง "ซื้อเมื่อทะลุ pivot" ของ VCP — ศึกษาครั้งเดียว 27 ธ.ค. 2026 ไม่อัปเดตรายวัน
// ที่มา: scratch/vcp-breakout_2026-12-27/report.md + t1_main.csv แถว mode=open, N=10, var=A
//   (n 120 · days 94 · win 45.0 · ret −0.9487…) · สัญญาณ = ราคาปิดเหนือ pivot ของวันก่อน (ครั้งแรกของแต่ละฐาน)
//   ซื้อราคาเปิดวันถัดไป · ถือ 10 วันทำการ · คัท pivot × 0.93 · หักค่าธรรมเนียมไป-กลับ 0.4%

/** คำเตือนสั้นที่ต้องติดกับจุดเข้า VCP ทุกที่ที่ชวนดูจุดเข้า */
export const VCP_STUDY_WARN = 'ผลย้อนหลังยังไม่ดี';

export const VCP_STUDY = {
  n: 120,
  days: 94,
  winPct: 45,
  avgPct: -0.95,
  holdDays: 10,
} as const;

const avg = `${VCP_STUDY.avgPct < 0 ? '−' : '+'}${Math.abs(VCP_STUDY.avgPct).toFixed(2)}%`;

export const VCP_STUDY_TEXT =
  `ซื้อเมื่อทะลุ pivot: ชนะ ${VCP_STUDY.winPct}% · ${avg} ใน ${VCP_STUDY.holdDays} วัน · ${VCP_STUDY.n} ครั้ง (ศึกษาครั้งเดียว 27 ธ.ค. 69)`;

export const VCP_STUDY_HOW = [
  `วิธีวัด: ราคาปิดเหนือ pivot ครั้งแรกของแต่ละฐาน → ซื้อราคาเปิดวันถัดไป ถือ ${VCP_STUDY.holdDays} วันทำการ คัท pivot × 0.93 หักค่าธรรมเนียม 0.4%`,
  `ช่วง 17 ก.พ. 2025 – 25 ธ.ค. 2026 · ${VCP_STUDY.n} ครั้ง จาก ${VCP_STUDY.days} วัน`,
  'ข้อมูลเกือบทั้งหมดอยู่ในปี 2026',
  'ไม่อัปเดตรายวัน',
];
