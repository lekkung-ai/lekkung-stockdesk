import { describe, expect, it } from 'vitest';
import { isLevelChange, pendingLabel, pendingOf, shownDays, shownRuns, shownStage, shownStageMap, STAGE_LEVEL } from './stageConfirm';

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
  it('แถว combined.json (ตัวเล็ก): ยืนยันก่อน · ไม่มีค่ายืนยัน = stage ดิบ', () => {
    const or = { ticker: 'OR', stage: 'S.Bull', stage_confirmed: 'Warning', stage_pending: 'S.Bull', stage_pending_days: 1 };
    expect(shownStage(or)).toBe('Warning');
    expect(pendingOf(or)).toEqual({ stage: 'S.Bull', days: 1 });
    const old = { ticker: 'OLD', stage: 'Bull' };
    const nul = { ticker: 'NUL', stage: 'Bull', stage_confirmed: null };
    const none = { ticker: 'NONE', stage: null };
    expect(shownStage(old)).toBe('Bull');
    expect(shownStage(nul)).toBe('Bull');
    expect(shownStage(none)).toBeNull();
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
  it('ระดับ Stage: 4 / 3 / 2 / 1 · เปลี่ยนในระดับเดียวกันไม่นับ', () => {
    expect(STAGE_LEVEL).toEqual({ 'S.Bull': 4, Bull: 4, Accumulation: 3, Recovery: 2, Warning: 1, Distribution: 1, Bear: 1 });
    expect(isLevelChange('Bull', 'S.Bull')).toBe(false);
    expect(isLevelChange('Warning', 'Bear')).toBe(false);
    expect(isLevelChange('Distribution', 'Warning')).toBe(false);
    expect(isLevelChange('Bull', 'Accumulation')).toBe(true);
    expect(isLevelChange('Recovery', 'Warning')).toBe(true);
    expect(isLevelChange('IPO', 'Bull')).toBe(true); // ไม่มีระดับ → เทียบชื่อ
    expect(isLevelChange('IPO', 'IPO')).toBe(false);
  });
});
