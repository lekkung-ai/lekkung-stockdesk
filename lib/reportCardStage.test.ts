import { describe, expect, it } from 'vitest';
import { confirmedRangeText, entryStageInfo, entryStageOf, stageTableOf } from './reportCard';

describe('Report Card: Stage ตอนเข้า = Stage ยืนยัน', () => {
  it('stage_at_entry_confirmed ก่อน · ไม่มี = stage_at_entry ดิบ', () => {
    expect(entryStageOf({ stage_at_entry: 'S.Bull', stage_at_entry_confirmed: 'Warning' })).toBe('Warning');
    expect(entryStageOf({ stage_at_entry: 'Bull' })).toBe('Bull');
    expect(entryStageOf({ stage_at_entry: null })).toBeNull();
  });
  it('ตาราง: by_stage_confirmed ถ้ามี (confirmed = true) · ไม่งั้น by_stage', () => {
    const raw = [{ stage: 'S.Bull', n: 3, avg_return_pct: 1, win_rate_pct: 50, avg_mfe_pct: 2 }];
    const conf = [{ stage: 'Warning', n: 3, avg_return_pct: 1, win_rate_pct: 50, avg_mfe_pct: 2 }];
    expect(stageTableOf({ by_stage: raw, by_stage_confirmed: conf })).toEqual({ rows: conf, confirmed: true });
    expect(stageTableOf({ by_stage: raw })).toEqual({ rows: raw, confirmed: false });
    expect(stageTableOf({ by_stage: raw, by_stage_confirmed: [] })).toEqual({ rows: raw, confirmed: false });
    expect(stageTableOf({})).toEqual({ rows: null, confirmed: false });
  });
});

describe('entryStageInfo / confirmedRangeText (ช่วงที่มี Stage ยืนยันจริง)', () => {
  it('ค่ายืนยัน = confirmed · null หรือไม่มีฟิลด์ = ค่าดิบแต่ไม่ใช่ยืนยัน', () => {
    expect(entryStageInfo({ stage_at_entry: 'S.Bull', stage_at_entry_confirmed: 'Warning' })).toEqual({ stage: 'Warning', confirmed: true });
    expect(entryStageInfo({ stage_at_entry: 'S.Bull', stage_at_entry_confirmed: null })).toEqual({ stage: 'S.Bull', confirmed: false });
    expect(entryStageInfo({ stage_at_entry: 'Bull' })).toEqual({ stage: 'Bull', confirmed: false });
  });
  it('ข้อความช่วง', () => {
    expect(confirmedRangeText({ first_date: '2026-06-26', typical_first_date: '2026-07-06', n_tickers: 894 })).toBe('มี Stage ยืนยันตั้งแต่ 26 มิ.ย. (หุ้นส่วนใหญ่ 6 ก.ค.)');
    expect(confirmedRangeText({ first_date: '2026-06-26', typical_first_date: '2026-06-26', n_tickers: 1 })).toBe('มี Stage ยืนยันตั้งแต่ 26 มิ.ย.');
    expect(confirmedRangeText(null)).toBeNull();
    expect(confirmedRangeText(undefined)).toBeNull();
  });
});
