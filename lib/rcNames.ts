// ชื่อภาษาคนของรูปแบบ RS-7 / สถานะ / ช่วงตลาด — ไฟล์เดียว ใช้ร่วมกับ Report Card และ Knowledge Base (รอบหน้า)

export const PATTERN_NAME: Record<number, string> = {
  1: 'นำก่อนตลาดทำ low',
  2: 'เบรกพร้อม FTD',
  3: 'ฐานหลังตลาดขึ้น',
  4: 'แข็งสวนตลาด',
  5: 'กลับ high เร็ว',
  6: 'นำแล้วพัก',
  7: 'ล้มแล้วตั้งใหม่',
};

export const PATTERN_EN: Record<number, string> = {
  1: 'Predictive', 2: 'Coincident', 3: 'Confirming', 4: 'Sore thumbs', 5: 'Fast rebound', 6: 'Lead and rest', 7: 'Failure reset',
};

export const TRIGGER_NAME: Record<string, string> = {
  BREAKOUT: 'เบรกจุดซื้อ',
  PIVOT_RECLAIM: 'กลับขึ้นเหนือจุดซื้อเดิม',
  BASE_BREAKOUT: 'เบรกฐานใหม่',
};

export const PHASE_NAME: Record<string, string> = {
  A: 'ตลาดปรับฐาน',
  B: 'หลัง low ถึง FTD',
  C: 'ขาขึ้นยืนยัน',
  neutral: 'ไม่อยู่ช่วงไหน',
};

export const patternName = (p: number): string => PATTERN_NAME[p] ?? `รูปแบบ ${p}`;
export const patternEn = (p: number): string => PATTERN_EN[p] ?? '';
export const triggerName = (s: string): string => TRIGGER_NAME[s] ?? s;
export const phaseName = (ph: string | null | undefined): string => (ph ? PHASE_NAME[ph] ?? ph : '—');
/** ป้ายสั้น: A / B / C / neutral → "A" … "ไม่อยู่ช่วงไหน" */
export const phaseTag = (ph: string | null | undefined): string => (ph === 'neutral' ? 'ไม่อยู่ช่วงไหน' : ph ?? '—');

// ── คำอธิบายสั้นของแต่ละรูปแบบ (1 บรรทัด ใต้ชื่อในกราฟแท่ง / ตาราง) ──────────────────────
export const PATTERN_BLURB: Record<number, string> = {
  1: 'ตั้งฐานแน่นแล้วเบรกก่อนดัชนีทำ low',
  2: 'เบรกฐานราววันที่ดัชนีเกิด FTD',
  3: 'ผ่าน Trend Template แล้วตั้งฐานใหม่หลังตลาดขึ้น',
  4: 'ตลาดลงแต่หุ้นยังทำขาขึ้น RS ทำ new high',
  5: 'เด้งแรงกว่าดัชนีและกลับใกล้ high เร็ว',
  6: 'นำมาก่อน พักแคบ ๆ ตอนตลาดเด้ง แล้วเบรกต่อ',
  7: 'เบรกแล้วล้ม กลับมาตั้งฐานใหม่',
};
export const patternBlurb = (p: number): string => PATTERN_BLURB[p] ?? '';
/** "7 ล้มแล้วตั้งใหม่ · เบรกแล้วล้ม กลับมาตั้งฐานใหม่" */
export const patternLine = (p: number): string => `${p} ${patternName(p)}${PATTERN_BLURB[p] ? ` · ${PATTERN_BLURB[p]}` : ''}`;

// ── ลิงก์เข้า Knowledge Base (เปิดแท็บเดียวกัน) ─────────────────────────────────────────
/** /knowledge?tab=rs7&p=p7 · p ไม่ใส่ = ภาพรวมของแท็บ */
export const kbHref = (tab: 'rs7' | 'luk', p?: string): string => `/knowledge?tab=${tab}${p ? `&p=${p}` : ''}`;
export const patternHref = (n: number): string => kbHref('rs7', `p${n}`);
const LUK_SETUP_TAB: Record<string, string> = {
  LONG_PULLBACK: 'pullback', EPISODIC_PIVOT: 'episodic', SHORT_WEAK_BOUNCE: 'weak', PARABOLIC_SHORT: 'weak',
};
/** setup ของ Luk → แท็บย่อยใน KB · ไม่รู้จัก → ภาพรวมแท็บ Luk */
export const lukSetupHref = (setup: string | null | undefined): string => kbHref('luk', setup ? LUK_SETUP_TAB[setup] : undefined);

// ── ป้าย regime ของ Martin Luk (ค่าใน JSON ไม่เปลี่ยน · ชุดเดียวกับ data_engine rc_summary_config.REGIME_TH) ────────
// regime = สภาพตลาดที่คิดจากหุ้นผู้นำ ไม่ใช่สัญญาณชอร์ต
export const REGIME_TH: Record<string, string> = { LONG: 'ขาขึ้น', MIXED: 'ก้ำกึ่ง', DEFENSIVE: 'ตั้งรับ', SHORT: 'ขาลงชัด' };
export const regimeTh = (code: string): string => REGIME_TH[code] ?? code;
/** ข้อความล้วน: 'ขาลงชัด' (SHORT) · ไม่รู้จัก → ค่าเดิม */
export const regimeText = (code: string): string => (REGIME_TH[code] ? `'${REGIME_TH[code]}' (${code})` : code);
const REGIME_RE = /\b(LONG|MIXED|DEFENSIVE|SHORT)\b/g;
/** แทนรหัสในข้อความยาว (เช่น regime.rule) ด้วยชื่อไทย + รหัสในวงเล็บ */
export const thaiizeRegimes = (text: string): string => text.replace(REGIME_RE, (_m, c: string) => `'${REGIME_TH[c]}' (${c})`);

/** กติกาของป้ายนั้นจาก regime.rule (แบ่งด้วย " · ") · หาไม่เจอ → null */
export function regimeRuleFor(code: string, rule: string | null | undefined): string | null {
  if (!rule) return null;
  const parts = rule.split(' · ');
  const seg = code === 'MIXED' ? parts.find(p => p.includes('นอกนั้น')) : parts.find(p => p.startsWith(`${code}:`));
  return seg ? thaiizeRegimes(seg) : null;
}
/** tooltip ของป้าย regime: ชื่อ + กติกา (ถ้ามี) · SHORT เติม "ไม่ใช่สัญญาณชอร์ต" */
export function regimeTip(code: string, rule: string | null | undefined): string {
  if (!REGIME_TH[code]) return '';
  const r = (regimeRuleFor(code, rule) ?? 'สภาพตลาดที่คิดจากหุ้นผู้นำ (ผู้นำยืนเหนือ EMA21 กี่ %)').replace(/^'[^']+' \([A-Z]+\):\s*/, '');
  return `${regimeText(code)} — ${r}${code === 'SHORT' ? ' · ไม่ใช่สัญญาณชอร์ต' : ''}`;
}
