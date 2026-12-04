import { describe, expect, it } from 'vitest';
import { nowTone } from './rcEvents';
import {
  PATTERN_BLURB, PATTERN_NAME, REGIME_TH, kbHref, lukSetupHref, patternHref, patternLine, regimeRuleFor, regimeText, regimeTh, regimeTip, thaiizeRegimes,
} from './rcNames';

const RULE = 'LONG: ผู้นำ ≥ 60% เหนือ EMA21 และ SET เหนือ EMA21 ที่กำลังขึ้น · SHORT: ผู้นำ ≤ 30% เหนือ EMA21 และ SET ต่ำกว่า EMA21 ที่กำลังลง · DEFENSIVE: ผู้นำ ≤ 40% เหนือ EMA21 หรือเบรกล้ม ≥ 25% · นอกนั้น MIXED · DEFENSIVE/MIXED ใช้ risk × 0.5 · ถ้าโดน stop ติดกันหลายไม้ ลด risk เอง';

describe('regime names', () => {
  it('ครบ 4 ป้าย', () => {
    expect(REGIME_TH).toEqual({ LONG: 'ขาขึ้น', MIXED: 'ก้ำกึ่ง', DEFENSIVE: 'ตั้งรับ', SHORT: 'ขาลงชัด' });
    expect(regimeTh('SHORT')).toBe('ขาลงชัด');
    expect(regimeText('LONG')).toBe("'ขาขึ้น' (LONG)");
  });
  it('ค่าไม่รู้จัก → แสดงค่าเดิม ไม่พัง', () => {
    expect(regimeTh('WEIRD')).toBe('WEIRD');
    expect(regimeText('WEIRD')).toBe('WEIRD');
    expect(regimeTip('WEIRD', RULE)).toBe('');
    expect(thaiizeRegimes('ไม่มีรหัส')).toBe('ไม่มีรหัส');
  });
  it('กติกาของแต่ละป้ายจาก regime.rule', () => {
    expect(regimeRuleFor('LONG', RULE)).toContain("'ขาขึ้น' (LONG): ผู้นำ ≥ 60%");
    expect(regimeRuleFor('SHORT', RULE)).toContain('ผู้นำ ≤ 30%');
    expect(regimeRuleFor('DEFENSIVE', RULE)).toContain('≥ 25%');
    expect(regimeRuleFor('MIXED', RULE)).toBe("นอกนั้น 'ก้ำกึ่ง' (MIXED)");
    expect(regimeRuleFor('LONG', null)).toBeNull();
    expect(regimeRuleFor('LONG', 'ข้อความอื่นที่ไม่มีกติกา')).toBeNull();
  });
  it('tooltip: SHORT บอกว่าไม่ใช่สัญญาณชอร์ต · ไม่มี rule ก็ยังมีคำอธิบาย', () => {
    expect(regimeTip('SHORT', RULE)).toContain("'ขาลงชัด' (SHORT)");
    expect(regimeTip('SHORT', RULE)).toContain('ไม่ใช่สัญญาณชอร์ต');
    expect(regimeTip('LONG', RULE)).not.toContain('ไม่ใช่สัญญาณชอร์ต');
    expect(regimeTip('LONG', null)).toContain('หุ้นผู้นำ');
  });
  it('รหัสโดด ๆ ในข้อความยาวถูกแทนด้วยชื่อไทย + รหัสในวงเล็บ', () => {
    const t = thaiizeRegimes(RULE);
    expect(t).not.toMatch(/(?<!\()\b(LONG|MIXED|DEFENSIVE|SHORT)\b(?!\))/);
  });
  it('สีแถบ now: รูปแบบใหม่ (รหัสในวงเล็บ) และแบบเก่า', () => {
    expect(nowTone("วันนี้ตลาด 'ขาลงชัด' (SHORT) — ตลาดอ่อน")).toBe('red');
    expect(nowTone("วันนี้ตลาด 'ขาขึ้น' (LONG) — x")).toBe('green');
    expect(nowTone("วันนี้ตลาด 'ก้ำกึ่ง' (MIXED) — x")).toBe('amber');
    expect(nowTone('วันนี้ regime = DEFENSIVE — x')).toBe('red');
  });
});

describe('ลิงก์ Knowledge Base', () => {
  it('รูปแบบ 1–7 → p1…p7', () => {
    for (let n = 1; n <= 7; n++) {
      expect(patternHref(n)).toBe(`/knowledge?tab=rs7&p=p${n}`);
      expect(PATTERN_NAME[n]).toBeTruthy();
      expect(PATTERN_BLURB[n]).toBeTruthy();
    }
  });
  it('setup ของ Luk → แท็บย่อย · ไม่รู้จัก → ภาพรวม', () => {
    expect(lukSetupHref('LONG_PULLBACK')).toBe('/knowledge?tab=luk&p=pullback');
    expect(lukSetupHref('EPISODIC_PIVOT')).toBe('/knowledge?tab=luk&p=episodic');
    expect(lukSetupHref('SHORT_WEAK_BOUNCE')).toBe('/knowledge?tab=luk&p=weak');
    expect(lukSetupHref('NOPE')).toBe('/knowledge?tab=luk');
    expect(lukSetupHref(null)).toBe('/knowledge?tab=luk');
    expect(kbHref('rs7')).toBe('/knowledge?tab=rs7');
  });
  it('คำอธิบายหนึ่งบรรทัด', () => {
    expect(patternLine(7)).toBe('7 ล้มแล้วตั้งใหม่ · เบรกแล้วล้ม กลับมาตั้งฐานใหม่');
    expect(patternLine(99)).toBe('99 รูปแบบ 99');
  });
});
