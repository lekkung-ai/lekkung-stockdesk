import { describe, expect, it } from 'vitest';
import { entryStageOf, stageTableOf } from './reportCard';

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
