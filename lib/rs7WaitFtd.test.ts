import { describe, expect, it } from 'vitest';
import { parseRs7, phaseHere, phaseKey, phaseNote, phaseNoteWhy, phaseWhy, seriesNote, type Rs7Phase } from './rs7';
import { PHASE_NOTE_INFO, PHASE_NOTE_NOT_MINERVINI, phaseNoteInfo } from './rcNames';

const CFG = { corr_th: 0.08, near_low: 0.04, phase_b_bsl: [4, 30], phase_b_ftd_within: 15, b_max_near_high: 0.03, phase_c_rally: 0.1, phase_c_bsl_gt: 30, corr_recent_win: 126 };
// ตัวเลขจริงของ 3 ธ.ค. 2026 (ช่องว่างระหว่าง A กับ B)
const gap: Rs7Phase = {
  today: 'neutral', since: '2026-12-03', date: '2026-12-03', idx_close: 1477.07, idx_dd: -0.1064, idx_high: 1652.97, idx_high_date: '2026-07-21',
  idx_low: 1414.44, idx_low_date: '2026-11-26', above_low: 0.0443, bars_since_low: 5, corr_recent: true, idx_above_sma50: false,
  last_ftd: { date: '2026-06-29', rally_day: 4, bars_ago: 107, pct: 0.023 }, note: 'WAIT_FTD', note_since: '2026-12-03',
};

describe('ป้าย "รอ FTD" (ป้ายอย่างเดียว ช่วงไม่เปลี่ยน)', () => {
  it('ชื่อ + คำอธิบาย + tooltip อยู่ใน rcNames ที่เดียว', () => {
    expect(PHASE_NOTE_INFO.WAIT_FTD.name).toBe('รอ FTD');
    expect(PHASE_NOTE_NOT_MINERVINI).toBe('(ป้ายของระบบ ไม่ใช่คำของ Minervini — Minervini นับช่วงนี้เป็น B)');
    expect(phaseNoteInfo('SOMETHING_NEW')).toBeNull();
    expect(phaseNoteInfo(null)).toBeNull();
  });
  it('ติดเฉพาะ neutral + รหัสที่รู้จัก · ช่วงยังเป็น neutral', () => {
    expect(phaseNote(gap)?.name).toBe('รอ FTD');
    expect(phaseKey(gap)).toBe('neutral');
    expect(phaseNote({ ...gap, today: 'A' })).toBeNull();
    expect(phaseNote({ ...gap, note: null })).toBeNull();
    expect(phaseNote({ ...gap, note: undefined })).toBeNull();
    expect(phaseNote({ ...gap, note: 'XYZ' })).toBeNull();
  });
  it('ประโยค "ทำไม" สร้างจากตัวเลขจริง', () => {
    expect(phaseNoteWhy(gap, CFG)).toBe(
      'เด้งจากจุดต่ำแล้ว 4.4% เกินเกณฑ์ช่วง A (4%) แต่ยังไม่มี FTD (ทำ low มา 5 วัน) · FTD ล่าสุด 107 วันก่อน เกิดก่อนจุดต่ำรอบนี้ · ดัชนียังห่าง high 10.6%',
    );
    const lateFtd = { ...gap, bars_since_low: 25, last_ftd: { date: '2026-11-10', rally_day: 5, bars_ago: 18, pct: 0.02 } };
    expect(phaseNoteWhy(lateFtd, CFG)).toContain('FTD ล่าสุด 18 วันก่อน เกิน 15 วันที่ช่วง B กำหนด');
    expect(phaseNoteWhy({ ...gap, last_ftd: null }, {})).toBe('เด้งจากจุดต่ำแล้ว 4.4% แต่ยังไม่มี FTD (ทำ low มา 5 วัน) · ดัชนียังห่าง high 10.6%');
    expect(phaseNoteWhy({ ...gap, note: null }, CFG)).toBeNull();
  });
  it('ตำแหน่งในรอบ = ระหว่าง A กับ B · รอ FTD (แม้ดัชนีเหนือ SMA50)', () => {
    expect(phaseHere(gap)).toEqual({ text: 'ตอนนี้อยู่ระหว่าง A กับ B · รอ FTD', between: 'AB' });
    expect(phaseHere({ ...gap, idx_above_sma50: true }).between).toBe('AB');
    expect(phaseHere({ ...gap, note: null })).toEqual({ text: 'ตอนนี้อยู่ระหว่าง A กับ B', between: 'AB' });
  });
  it('ไม่มีป้าย → ประโยคเดิมไม่เปลี่ยน', () => {
    expect(phaseWhy({ ...gap, note: null }, CFG)).toBe(phaseWhy(gap, CFG));
  });
});

describe('parse ฟิลด์ใหม่แบบตรวจทีละฟิลด์', () => {
  const raw = (phase: Record<string, unknown>, series: Record<string, unknown>[]) => ({ as_of: '2026-12-03', config: CFG, stocks: [], phase, series });
  const ph = { today: 'neutral', since: '2026-12-03', date: '2026-12-03', corr_recent: true, idx_above_sma50: false };
  it('มีฟิลด์ → อ่านได้', () => {
    const d = parseRs7(raw({ ...ph, note: 'WAIT_FTD', note_since: '2026-12-03' }, [{ date: '2026-12-03', set_close: 1477.07, phase: '-', phase_note: 'WAIT_FTD' }]))!;
    expect(d.phase?.note).toBe('WAIT_FTD');
    expect(d.phase?.note_since).toBe('2026-12-03');
    expect(seriesNote(d.series[0])?.name).toBe('รอ FTD');
  });
  it('ไม่มีฟิลด์ / null / ผิดชนิด → null (แสดงแบบเดิม)', () => {
    for (const extra of [{}, { note: null }, { note: 5 }]) {
      const d = parseRs7(raw({ ...ph, ...extra }, [{ date: '2026-12-03', set_close: 1477.07, phase: '-' }]))!;
      expect(d.phase?.note).toBeNull();
      expect(phaseNote(d.phase)).toBeNull();
      expect(seriesNote(d.series[0])).toBeNull();
    }
    expect(seriesNote({ phase: 'A', phase_note: 'WAIT_FTD' })).toBeNull();
  });
});
