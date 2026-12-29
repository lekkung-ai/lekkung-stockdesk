// รูปกราฟจำลองของหน้า Knowledge (แท็บเดิม) · ทุกจุดที่ชี้มี test ใน shapes.test.ts คำนวณจากแท่งจริงของกราฟ
import type { ShapeConfig } from './syntheticData';

/** ช่วงราคา: n แท่งไปถึงราคา to · v = ความผันผวน % · vol = วอลุ่มฐาน · dry = วอลุ่มเปลี่ยน % ตลอดช่วง · spike = [แท่งที่, เท่า] */
interface Leg { n: number; to: number; v?: number; vol?: number; dry?: number; spike?: [number, number] }

/** warmup = แท่งแรกๆ ที่ใช้คำนวณเส้นค่าเฉลี่ยแต่ไม่วาด → เส้นยาวเต็มกราฟ */
function path(seed: number, start: number, warmup: number, legs: Leg[]): ShapeConfig {
  let prev = start;
  return {
    seed, startPrice: start, warmup,
    segments: legs.map(l => {
      const trendPct = (l.to / prev - 1) * 100;
      prev = l.to;
      return { bars: l.n, trendPct, volatilityPct: l.v ?? 1, volumeBase: l.vol ?? 80, volumeTrendPct: l.dry, volumeSpikeAt: l.spike?.[0], volumeSpikeMult: l.spike?.[1] };
    }),
  };
}

// ── Market Stage (EMA15 / 50 / 200) ──────────────────────────────────────────
export const STAGE1 = path(101, 100, 210, [
  { n: 140, to: 96 }, { n: 100, to: 60, v: 1.2, vol: 110 }, { n: 30, to: 52, v: 1.2, vol: 100, dry: -30 },
  { n: 45, to: 54, v: 1.2, vol: 55 }, { n: 30, to: 58, vol: 60 }, { n: 40, to: 63, vol: 65 }, { n: 25, to: 67, vol: 80 },
]);
export const STAGE2 = path(102, 100, 210, [
  { n: 160, to: 80 }, { n: 60, to: 80, vol: 55 }, { n: 30, to: 92, vol: 110, spike: [2, 2.2] }, { n: 50, to: 122, vol: 100 },
  { n: 14, to: 113, vol: 55 }, { n: 60, to: 158, vol: 100 },
]);
export const STAGE3 = path(103, 70, 210, [
  { n: 230, to: 140 }, { n: 60, to: 180, vol: 100 }, { n: 16, to: 164, v: 1.4, vol: 105 }, { n: 16, to: 178, v: 1.4, vol: 85 },
  { n: 22, to: 160, v: 1.4, vol: 115 }, { n: 14, to: 168, v: 1.2, vol: 75 }, { n: 24, to: 140, v: 1.2, vol: 120 },
]);
export const STAGE4 = path(104, 100, 210, [
  { n: 200, to: 150 }, { n: 40, to: 146, v: 1.3, vol: 100 }, { n: 45, to: 112, v: 1.2, vol: 125 }, { n: 14, to: 121, v: 1, vol: 60 },
  { n: 50, to: 84, v: 1.2, vol: 125 }, { n: 12, to: 90, v: 1, vol: 60 }, { n: 25, to: 74, v: 1.2, vol: 130 },
]);

// ── SEPA (SMA50 / 150 / 200) ─────────────────────────────────────────────────
export const TREND_TEMPLATE = path(201, 100, 240, [
  { n: 200, to: 88 }, { n: 60, to: 92, vol: 60 }, { n: 60, to: 118, vol: 95 }, { n: 15, to: 111, vol: 55 }, { n: 60, to: 146, vol: 100 },
  { n: 18, to: 135, vol: 55 }, { n: 55, to: 172, vol: 105 },
]);
const VCP_LEGS: Leg[] = [
  { n: 260, to: 110 }, { n: 60, to: 150, v: 0.9, vol: 100 },
  { n: 14, to: 121, v: 0.8, vol: 110 }, { n: 18, to: 147, v: 0.7, vol: 85 },
  { n: 12, to: 133, v: 0.6, vol: 65 }, { n: 13, to: 147, v: 0.5, vol: 55 },
  { n: 9, to: 140.5, v: 0.4, vol: 32 }, { n: 8, to: 145, v: 0.3, vol: 24 },
  { n: 3, to: 153, v: 0.4, vol: 90, spike: [1, 2.6] }, { n: 28, to: 178, v: 0.9, vol: 100 },
];
export const VCP = path(202, 80, 270, VCP_LEGS);
export const PIVOT = path(203, 80, 250, [
  { n: 250, to: 112 }, { n: 45, to: 131, v: 0.9, vol: 100 }, { n: 10, to: 122, v: 0.7, vol: 75 }, { n: 10, to: 130.5, v: 0.6, vol: 60 },
  { n: 10, to: 123.5, v: 0.6, vol: 55 }, { n: 10, to: 130.5, v: 0.6, vol: 50 }, { n: 10, to: 126, v: 0.4, vol: 35 }, { n: 6, to: 130, v: 0.4, vol: 35 },
  { n: 3, to: 138, v: 0.4, vol: 95, spike: [1, 2.6] }, { n: 7, to: 133.5, v: 0.5, vol: 45 }, { n: 35, to: 158, v: 0.9, vol: 95 },
]);

// ── Oliver Kell (EMA10 / 20) — วงจรเดียวต่อเนื่องกัน ตัดมาทีละช่วง ───────────────────
const KELL_LEGS: Leg[] = [
  { n: 70, to: 108, v: 0.9, vol: 75 },                                   // 0–69   ขาลง
  { n: 12, to: 82, v: 0.7, vol: 120, dry: 70, spike: [11, 1.8] },        // 70–81  ถูกเท → Reversal Extension
  { n: 9, to: 91, v: 0.6, vol: 95 },                                     // 82–90  เด้ง
  { n: 9, to: 85.5, v: 0.5, vol: 55 },                                   // 91–99  ย่อ
  { n: 14, to: 86.5, v: 0.35, vol: 35 },                                 // 100–113 บีบแคบใต้เส้น
  { n: 5, to: 95, v: 0.4, vol: 120, spike: [1, 1.9] },                   // 114–118 Wedge Pop
  { n: 12, to: 106, v: 0.6, vol: 90 },                                   // 119–130
  { n: 7, to: 101, v: 0.35, vol: 40 },                                   // 131–137 ย่อหาเส้นครั้งแรก
  { n: 18, to: 121, v: 0.6, vol: 90 },                                   // 138–155
  { n: 16, to: 120, v: 0.45, vol: 45, dry: -30 },                        // 156–171 ฐาน
  { n: 4, to: 128, v: 0.4, vol: 120, spike: [0, 1.8] },                  // 172–175 Break
  { n: 24, to: 148, v: 0.7, vol: 90 },                                   // 176–199
  { n: 10, to: 146, v: 0.5, vol: 55 },                                   // 200–209 ฐานรอบ 2
  { n: 16, to: 202, v: 0.6, vol: 120, dry: 60, spike: [15, 1.7] },       // 210–225 Exhaustion
  { n: 6, to: 183, v: 0.6, vol: 120 },                                   // 226–231
  { n: 16, to: 187, v: 0.4, vol: 55, dry: -20 },                         // 232–247 บีบแคบเหนือเส้น
  { n: 4, to: 172, v: 0.4, vol: 130, spike: [0, 1.7] },                  // 248–251 Wedge Drop
  { n: 30, to: 146, v: 0.8, vol: 100 },                                  // 252–281
];
const kell = (from: number, legs: number): ShapeConfig => path(300, 130, from, KELL_LEGS.slice(0, legs));
export const KELL = {
  reversal: kell(30, 4), wedgePop: kell(55, 7), crossback: kell(95, 9), base: kell(118, 12), exhaustion: kell(170, 15), wedgeDrop: kell(195, 18),
};

// ── Breakout (SMA150) / PPBP (SMA50) ─────────────────────────────────────────
export const ACCUMULATION = path(401, 100, 175, [
  { n: 170, to: 100, v: 1 }, { n: 25, to: 112, v: 0.9, vol: 70 }, { n: 25, to: 93, v: 0.9, vol: 65 }, { n: 25, to: 111, v: 0.9, vol: 60 }, { n: 25, to: 96, v: 0.8, vol: 50 },
  { n: 25, to: 108, v: 0.7, vol: 45 }, { n: 15, to: 103, v: 0.6, vol: 38 }, { n: 12, to: 110, v: 0.5, vol: 42 },
  { n: 3, to: 119, v: 0.4, vol: 100, spike: [1, 2.6] }, { n: 35, to: 142, v: 0.9, vol: 95 },
]);
export const POCKET = path(501, 90, 60, [
  { n: 90, to: 120, v: 1, vol: 85 }, { n: 12, to: 113, v: 0.7, vol: 65 }, { n: 12, to: 119, v: 0.6, vol: 55 }, { n: 10, to: 115.5, v: 0.5, vol: 48 },
  { n: 1, to: 119, v: 0.2, vol: 170 }, { n: 8, to: 121, v: 0.5, vol: 70 }, { n: 3, to: 127, v: 0.5, vol: 120 }, { n: 32, to: 146, v: 0.9, vol: 85 },
]);

// ── Wyckoff ──────────────────────────────────────────────────────────────────
export const WYCKOFF = path(702, 125, 0, [
  { n: 25, to: 104, v: 0.9, vol: 85 }, { n: 5, to: 86, v: 0.6, vol: 170, spike: [4, 2] },  // 0–29 SC
  { n: 9, to: 98, v: 0.6, vol: 95 }, { n: 10, to: 88, v: 0.6, vol: 70 },                  // 30–48 AR · ST
  { n: 12, to: 97, v: 0.6, vol: 60 }, { n: 12, to: 88.5, v: 0.6, vol: 55 }, { n: 10, to: 95, v: 0.6, vol: 48 }, // 49–82
  { n: 6, to: 88.5, v: 0.5, vol: 50 }, { n: 3, to: 82, v: 0.3, vol: 85 }, { n: 5, to: 91, v: 0.4, vol: 85 },    // 83–96 Spring
  { n: 9, to: 103, v: 0.5, vol: 115 }, { n: 8, to: 97, v: 0.4, vol: 45 },                 // 97–113 SOS · LPS
  { n: 65, to: 156, v: 1, vol: 95 },                                                      // 114–178 Markup
  { n: 10, to: 144, v: 0.7, vol: 90 }, { n: 12, to: 155, v: 0.7, vol: 80 }, { n: 12, to: 144.5, v: 0.7, vol: 80 }, { n: 12, to: 154, v: 0.7, vol: 75 },
  { n: 4, to: 163, v: 0.4, vol: 130, spike: [3, 1.6] }, { n: 7, to: 148, v: 0.5, vol: 110 }, { n: 8, to: 152, v: 0.5, vol: 55 }, // UTAD
  { n: 8, to: 139, v: 0.6, vol: 120 }, { n: 45, to: 98, v: 1.1, vol: 120 },               // Markdown
]);
