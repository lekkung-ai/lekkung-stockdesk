// "เส้นจำกัดขาดทุน −7%" ของ SEPA และ Breakout บนหน้าแผนพรุ่งนี้ — ศึกษาครั้งเดียว 1 ม.ค. 2027 ไม่อัปเดตรายวัน
// ที่มา: scratch/sell-rules_2027-01-01/trades.csv คู่ "ไม่มี + ถือ 20" และ "−7% + ถือ 20" (report.md · protocol.md)
//   ซื้อราคาเปิดวันถัดจากวันแรกที่ติดสแกน · ถือ 20 วันทำการ · หักค่าธรรมเนียมไป-กลับ 0.4%
// เส้นนี้ไม่ผ่านเกณฑ์ของการทดสอบ (ครึ่งหลังกำไรเฉลี่ยลดลง) ใช้กันเสียหนักเท่านั้น ห้ามเขียนว่าเพิ่มกำไร
import { RS7_LIMIT_RATIO } from './rs7Study';

export const LIMIT_LABEL = `จำกัดขาดทุน −${Math.round((1 - RS7_LIMIT_RATIO) * 100)}%`;

type Side = { avgPct: number; tail10Pct: number; worstPct: number };
export const EXIT_STUDY: { name: string; n: number; span: string; none: Side; limit: Side }[] = [
  { name: 'SEPA', n: 344, span: 'มี.ค. 2025–ก.ย. 2026', none: { avgPct: 1.6, tail10Pct: -17.02, worstPct: -29.73 }, limit: { avgPct: 1.13, tail10Pct: -8.62, worstPct: -15.13 } },
  { name: 'Breakout', n: 329, span: 'ต.ค. 2024–ก.ย. 2026', none: { avgPct: 0.83, tail10Pct: -13.61, worstPct: -31.37 }, limit: { avgPct: 0.71, tail10Pct: -8.44, worstPct: -14.69 } },
];

export const pctText = (v: number) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}%`;
