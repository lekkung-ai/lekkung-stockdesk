import { describe, expect, it } from 'vitest';
import { sepaCompositeScore } from './compositeScore';
import {
  rankSepa, comparePivot, sepaReadyList, stageWatchLists, type SepaRawRow, type SepaRow, type StageMove, type StageSection,
} from './dailyReportTabs';

const raw = (Ticker: string, RS_Rating: number, fromHigh: string, adtv: number | null, f: boolean | null = null): SepaRawRow =>
  ({ Ticker, RS_Rating, '%_From_High': fromHigh, 'ADTV(MB)': adtv, Fundamental_Pass: f });

describe('rankSepa (same formula as /sepa)', () => {
  const rows = [raw('A', 80, '-10%', 20, true), raw('B', 95, '-2%', 7), raw('C', 99, '-1%', 2), raw('D', 95, '-2%', 9)];

  it('filters by min ADTV and sorts score desc then RS desc, stable on ties', () => {
    const r = rankSepa(rows, 6);
    expect(r.map(x => x.row.Ticker)).toEqual(['B', 'D', 'A']); // C ตกชุด (ADTV < 6) · B/D เสมอกัน → ลำดับไฟล์
    expect(r.map(x => x.rank)).toEqual([1, 2, 3]);
    const sB = sepaCompositeScore({ RS_Rating: 95, Fundamental_Pass: null, '%_From_High': -2 }).total;
    expect(r[0].score).toBeCloseTo(sB);
    expect(rankSepa(rows, 0)[0].row.Ticker).toBe('C');
  });
});

describe('pivot sort', () => {
  it('non-negative small→large, then passed pivot (negative), then missing', () => {
    const vals: unknown[] = [null, -3, 4, 0.5, -1, '2.0', undefined];
    const sorted = [...vals].sort(comparePivot);
    expect(sorted.slice(0, 3)).toEqual([0.5, '2.0', 4]);
    expect(sorted.slice(3, 5)).toEqual([-1, -3]);
    expect(sorted.slice(5).every(v => v == null)).toBe(true);
  });
});

describe('tomorrow watchlist rules', () => {
  it('SEPA: ready only, nearest pivot first, passed/none last', () => {
    const rows = [
      raw('P', 90, '-5%', 10), raw('Q', 90, '-5%', 10), raw('R', 90, '-5%', 10), raw('S', 90, '-5%', 10),
    ].map((r, i) => ({ ...r, status: 'stay', VCP_Contracting: true, VCP_T: 2, VCP_ToPivot: [4, 1, -2, 2][i] }) as unknown as SepaRow);
    rows[3] = { ...rows[3], VCP_Contracting: false } as SepaRow; // S ไม่ใกล้ pivot
    const ranked = rankSepa(rows, 0);
    expect(sepaReadyList(ranked).map(x => x.row.Ticker)).toEqual(['Q', 'P']); // R ติดลบไม่ใช่ ready (ต้อง 0–5%)
    expect(sepaReadyList([])).toEqual([]);
  });

  it('Stage: entered base from outside (liquid only) · fell to Bear', () => {
    const mv = (ticker: string, from: string, to: string, watch: boolean) =>
      ({ ticker, from, to, watch, to_bear: to === 'Bear' }) as unknown as StageMove;
    const ms = {
      focus_rule: { stages: ['Accumulation', 'Recovery'] },
      focus: [mv('A', 'Bear', 'Recovery', true), mv('B', 'Recovery', 'Accumulation', true), mv('C', 'Bear', 'Accumulation', false),
        mv('D', 'Recovery', 'Bear', true), mv('E', 'Accumulation', 'Bear', false)],
    } as unknown as StageSection;
    const r = stageWatchLists(ms);
    expect(r.entered.map(m => m.ticker)).toEqual(['A']);   // B ย้ายภายในกลุ่ม · C สภาพคล่องต่ำ
    expect(r.fellToBear.map(m => m.ticker)).toEqual(['D']); // E สภาพคล่องต่ำ
    expect(stageWatchLists({ focus_rule: { stages: ['Accumulation'] }, focus: [] } as unknown as StageSection)).toEqual({ entered: [], fellToBear: [] });
  });
});
