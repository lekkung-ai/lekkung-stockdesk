import { describe, expect, it } from 'vitest';
import { pendingLabel, pendingOf, shownDays, shownRuns, shownStage, shownStageMap } from './stageConfirm';

const raw = { Ticker: 'AAA', Stage: 'Bull', Bar_Count: 1 };
const conf = { ...raw, Stage_Confirmed: 'Warning', Bar_Count_Confirmed: 6, Stage_Pending: 'Bull', Stage_Pending_Days: 2 };

describe('stageConfirm', () => {
  it('ใช้ค่ายืนยันเมื่อมีฟิลด์', () => {
    expect(shownStage(conf)).toBe('Warning');
    expect(shownDays(conf)).toBe(6);
  });
  it('ไม่มีฟิลด์ → ค่าดิบ', () => {
    expect(shownStage(raw)).toBe('Bull');
    expect(shownDays(raw)).toBe(1);
    expect(pendingOf(raw)).toBeNull();
    expect(shownStage(null)).toBeNull();
  });
  it('ป้ายรอยืนยัน', () => {
    const p = pendingOf(conf);
    expect(p).toEqual({ stage: 'Bull', days: 2 });
    expect(pendingLabel(p!)).toBe('รอยืนยัน Bull 2/3');
    expect(pendingOf({ ...conf, Stage_Pending: null, Stage_Pending_Days: null })).toBeNull();
  });
  it('map: confirmedOnly ข้ามแถวที่ไม่มีฟิลด์', () => {
    const rows = [conf, { Ticker: 'BBB', Stage: 'Bear' }];
    expect([...shownStageMap(rows)]).toEqual([['AAA', 'Warning'], ['BBB', 'Bear']]);
    expect([...shownStageMap(rows, { confirmedOnly: true })]).toEqual([['AAA', 'Warning']]);
    expect(shownStageMap(null).size).toBe(0);
  });
  it('runs: confirmedRuns ก่อน · ไม่มี = runs', () => {
    expect(shownRuns({ runs: [1], confirmedRuns: [2] })).toEqual([2]);
    expect(shownRuns({ runs: [1] })).toEqual([1]);
    expect(shownRuns({ runs: [1], confirmedRuns: [] })).toEqual([1]);
  });
});
