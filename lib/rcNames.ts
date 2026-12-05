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

export const PHASE_NAME: Record<string, string> = {
  A: 'ตลาดปรับฐาน',
  B: 'หลัง low ถึง FTD',
  C: 'ขาขึ้นยืนยัน',
  neutral: 'ไม่อยู่ช่วงไหน',
};

// ── ป้ายเสริมของวันที่ "ไม่อยู่ช่วงไหน" (rs7.json phase.note / series[].phase_note จาก data_engine scan_rs7.index_features)
// ป้ายอย่างเดียว: ช่วง A/B/C ไม่เปลี่ยน · Report Card / สถิติยังนับวันนี้เป็น "ไม่อยู่ช่วงไหน" เหมือนเดิม · รหัสที่ไม่รู้จัก → แสดงแบบเดิม
export interface PhaseNoteInfo { name: string; blurb: string; doText: string }
export const PHASE_NOTE_INFO: Record<string, PhaseNoteInfo> = {
  WAIT_FTD: {
    name: 'รอ FTD',
    blurb: 'ดัชนีเด้งพ้นจุดต่ำเกินเกณฑ์ช่วง A แล้ว แต่ยังไม่มี FTD ที่เข้าเงื่อนไขช่วง B · ยังห่าง high อยู่',
    doText: 'รอ FTD ของดัชนีก่อน (ช่วง B เริ่มเมื่อมี FTD หลังจุดต่ำ) · ระหว่างนี้เก็บรายชื่อหุ้นที่ยังแข็งและฐานแน่นไว้ · แบบ 7 Failure reset เกิดได้ทุกช่วง',
  },
};
export const PHASE_NOTE_NOT_MINERVINI = '(ป้ายของระบบ ไม่ใช่คำของ Minervini — Minervini นับช่วงนี้เป็น B)';
/** รหัสป้าย → ข้อมูลป้าย · ไม่มี / ไม่รู้จัก → null (แสดงแบบเดิม) */
export const phaseNoteInfo = (code: string | null | undefined): PhaseNoteInfo | null => (code ? PHASE_NOTE_INFO[code] ?? null : null);

export const patternName = (p: number): string => PATTERN_NAME[p] ?? `รูปแบบ ${p}`;
export const patternEn = (p: number): string => PATTERN_EN[p] ?? '';
export const triggerName = (s: string): string => statusTh(s);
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

// ── สถานะของ RS-7 (ป้ายที่ระบบเราตั้งเอง ไม่ใช่คำของ Minervini) — ตารางเดียวของทั้งเว็บ ─────────────────────
// ความหมายเขียนจากกติกาจริงใน data_engine scan_rs7.py (ไม่ใส่ตัวเลขเกณฑ์ — ตัวเลขอยู่ที่ config ใน rs7.json)
// is_buy ⭐ = 3 สถานะที่ Report Card นับเป็นจุดซื้อ (RS7_TRIGGERS ของ report_card_events.py)
export interface StatusInfo { th: string; meaning: string; buy: boolean; patterns: number[] }
export const STATUS_INFO: Record<string, StatusInfo> = {
  WATCH: { th: 'เฝ้าดู', buy: false, patterns: [4], meaning: 'แข็งสวนตลาดตามเงื่อนไขแล้ว แต่ยังไม่ใช่จุดซื้อ (แบบ 4 ไม่มีจุดซื้อของตัวเอง) — เก็บไว้เป็นรายชื่อเฝ้า' },
  SETUP: { th: 'ฐานพร้อม', buy: false, patterns: [1, 3], meaning: 'ผ่านเงื่อนไขของแบบนั้นแล้ว ฐานพร้อม ใกล้ pivot แต่ยังไม่เบรกพร้อมวอลุ่ม — ตั้ง alert' },
  REST: { th: 'กำลังพัก', buy: false, patterns: [6], meaning: 'หุ้นที่นำมาตั้งแต่ตลาดลง ตอนนี้พักตัวแคบ ๆ ให้ตลาดตามทัน — รอเบรกพร้อมวอลุ่ม' },
  PIVOT_RESET: { th: 'รอกลับเหนือจุดซื้อเดิม', buy: false, patterns: [7], meaning: 'เคยเบรกแล้วโดนตบกลับใต้ pivot เดิมแต่ไม่หลุดฐาน ตอนนี้แคบลงใหม่ — รอกลับขึ้นเหนือ pivot เดิมพร้อมวอลุ่ม' },
  BASE_RESET: { th: 'ตั้งฐานใหม่', buy: false, patterns: [7], meaning: 'ฐานเดิมหลุดแล้ว ผ่านไประยะหนึ่งกลับมาตั้งฐานใหม่ที่ยก low — รอเบรกฐานใหม่พร้อมวอลุ่ม' },
  RUNNING: { th: 'กำลังวิ่ง', buy: false, patterns: [5], meaning: 'เด้งแรงกว่าดัชนีและกลับใกล้ high เร็ว ตอนนี้กำลังวิ่ง — ยังไม่ใช่จังหวะย่อ ไม่ไล่' },
  EXTENDED: { th: 'วิ่งไกลแล้ว ไม่ไล่', buy: false, patterns: [5], meaning: 'ราคาห่างเหนือค่าเฉลี่ยระยะสั้นมาก — รอย่อแรกก่อน' },
  FIRST_PULLBACK: { th: 'ย่อแรก', buy: false, patterns: [5], meaning: 'ย่อครั้งแรกหลังวิ่ง วอลุ่มเบา — จุดเข้าคือเมื่อกลับเหนือ high ของฐานสั้น' },
  BREAKOUT: { th: 'เบรกจุดซื้อ', buy: true, patterns: [1, 2, 3, 6], meaning: 'ปิดเหนือ pivot พร้อมวอลุ่มสูงกว่าปกติ — เกิดจุดซื้อวันนี้' },
  PIVOT_RECLAIM: { th: 'กลับขึ้นเหนือจุดซื้อเดิม', buy: true, patterns: [7], meaning: 'หลังโดนตบ กลับขึ้นเหนือ pivot เดิมพร้อมวอลุ่ม — เกิดจุดซื้อวันนี้' },
  BASE_BREAKOUT: { th: 'เบรกฐานใหม่', buy: true, patterns: [7], meaning: 'เบรก high ของฐานใหม่พร้อมวอลุ่ม — เกิดจุดซื้อวันนี้' },
};
export const STATUS_ORDER = ['WATCH', 'SETUP', 'REST', 'PIVOT_RESET', 'BASE_RESET', 'RUNNING', 'EXTENDED', 'FIRST_PULLBACK', 'BREAKOUT', 'PIVOT_RECLAIM', 'BASE_BREAKOUT'];
export const STATUS_NOT_MINERVINI = '(ป้ายของระบบ ไม่ใช่คำของ Minervini)';
export const RS7_SOURCE_NOTE = 'ชื่อรูปแบบ = Minervini (webinar How to Spot Leading Stocks in a Bear Market · Trade Like a Stock Market Wizard · คลิปเคส MELI · แหล่งส่วนใหญ่เป็นบทสรุปวิดีโอ) · สถานะ + การแยก Pivot/Base reset + ตัวเลขเกณฑ์ส่วนใหญ่ = ระบบเราตั้งเอง';

/** "เบรกจุดซื้อ ⭐ (BREAKOUT)" — ใช้ในข้อความอธิบาย */
export const statusNamed = (s: string): string => (STATUS_INFO[s] ? `${STATUS_INFO[s].th}${STATUS_INFO[s].buy ? ' ⭐' : ''} (${s})` : s);
export const isBuyStatus = (s: string): boolean => STATUS_INFO[s]?.buy === true;
/** ชื่อไทย · ไม่รู้จัก → รหัสเดิม */
export const statusTh = (s: string): string => STATUS_INFO[s]?.th ?? s;
/** "⭐ เบรกจุดซื้อ" (จุดซื้อมี ⭐) */
export const statusLabel = (s: string): string => `${isBuyStatus(s) ? '⭐ ' : ''}${statusTh(s)}`;
/** tooltip = ความหมาย + หมายเหตุว่าเป็นป้ายของระบบ · ไม่รู้จัก → '' */
export const statusTip = (s: string): string => (STATUS_INFO[s] ? `${STATUS_INFO[s].meaning} ${STATUS_NOT_MINERVINI}` : '');
const STATUS_RE = /\b(WATCH|SETUP|REST|PIVOT_RESET|BASE_RESET|RUNNING|EXTENDED|FIRST_PULLBACK|BREAKOUT|PIVOT_RECLAIM|BASE_BREAKOUT)\b/g;
/** แทนรหัสสถานะในข้อความยาว (เช่น note ของการ์ด) ด้วยชื่อไทย */
export const thaiizeStatuses = (text: string): string => text.replace(STATUS_RE, (_m, c: string) => STATUS_INFO[c].th);
