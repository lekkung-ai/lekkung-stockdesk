// RS-7: "เส้นจำกัดขาดทุน −7%" และผลย้อนหลังตามไฟตลาด — ศึกษาครั้งเดียว 27 ธ.ค. 2026 ไม่อัปเดตรายวัน
// ที่มา: scratch/rs7-exit_2026-12-27/trades.csv คู่ "ไม่มี + ถือ 20" และ "−7% + ถือ 20" (report.md)
//   สัญญาณ = BREAKOUT / PIVOT_RECLAIM / BASE_BREAKOUT · ซื้อเปิดวันถัดไป · ถือ 20 วันทำการ · หักค่าธรรมเนียม 0.4%
//   ช่วง 14 ก.พ. 2025 – 11 ก.ย. 2026
// เส้นนี้ไม่ใช่จุดคัทที่พิสูจน์แล้ว (ไม่ผ่านเกณฑ์ครึ่งหลังของช่วงเวลา) ใช้กันเสียหนักเท่านั้น
import type { LightKey } from './reportCardLight';
import { isSmallCell } from './reportCardMeta';

export const RS7_LIMIT_RATIO = 0.93;

export const RS7_STUDY = {
  holdDays: 20,
  n: 176,
  days: 131,
  noStop: { avgPct: 2.13, lossOver10: 10, worstPct: -30.7 },
  limit: { avgPct: 2.11, lossOver10: 0, worstPct: -8.89 },
  /** คู่ "ไม่มี + ถือ 20" แยกตามจำนวนไฟตลาดวันสัญญาณ */
  byLight: {
    '0': { avgPct: -0.37, n: 19, days: 18 },
    '1': { avgPct: -1.8, n: 45, days: 31 },
    '2': { avgPct: 3.85, n: 70, days: 54 },
    '3': { avgPct: 4.63, n: 42, days: 28 },
  },
} as const;

const signed = (v: number, d = 1) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(d)}%`;
const studied = '(ศึกษาครั้งเดียว 27 ธ.ค. 69)';

/** ราคาเส้นจำกัดขาดทุนจากจุดเข้าที่แสดง · ปัดลง 2 ตำแหน่ง */
export const rs7LimitPrice = (entry: number) => Math.floor(entry * RS7_LIMIT_RATIO * 100 + 1e-6) / 100;
export const RS7_LIMIT_LABEL = `จำกัดขาดทุน −${Math.round((1 - RS7_LIMIT_RATIO) * 100)}% ≈`;
export const RS7_LIMIT_NOTE = 'คิดจากราคาที่ซื้อจริง · กันเสียหนัก ไม่ได้เพิ่มกำไร';

/** ผลของไฟวันนี้ · ไม่รู้ไฟ = ผลรวมทุกไฟ */
export function rs7StudyText(light: LightKey | null): { text: string; small: boolean } {
  const c = light == null ? null : RS7_STUDY.byLight[light];
  return c
    ? { text: `ตลาดแบบนี้ (ไฟ ${light}/3): เฉลี่ย ${signed(c.avgPct)} ใน ${RS7_STUDY.holdDays} วัน · ${c.n} ครั้ง ${studied}`, small: isSmallCell(c.n, c.days) }
    : { text: `ทุกไฟรวมกัน: เฉลี่ย ${signed(RS7_STUDY.noStop.avgPct)} ใน ${RS7_STUDY.holdDays} วัน · ${RS7_STUDY.n} ครั้ง ${studied}`, small: false };
}

const side = (name: string, x: { avgPct: number; lossOver10: number; worstPct: number }) =>
  `${name}: เฉลี่ย ${signed(x.avgPct)} · เสียเกิน 10% ${x.lossOver10} ครั้ง · เสียมากสุด ${signed(x.worstPct)}`;

export const RS7_STUDY_HOW = [
  `วิธีวัด: ซื้อราคาเปิดวันถัดไป ถือ ${RS7_STUDY.holdDays} วันทำการ หักค่าธรรมเนียม 0.4%`,
  `ช่วง 14 ก.พ. 2025 – 11 ก.ย. 2026 · ${RS7_STUDY.n} ครั้ง จาก ${RS7_STUDY.days} วัน`,
  side('ไม่มีเส้นจำกัดขาดทุน', RS7_STUDY.noStop),
  side('มีเส้น −7%', RS7_STUDY.limit),
  'กำไรเกือบทั้งหมดมาจากช่วง 22 ม.ค.–ก.ย. 2026',
  'ไม่อัปเดตรายวัน',
];
