import { describe, expect, it } from 'vitest';
import { buildRows, type QsInputs } from './quantScanner';
import { mergeStocks } from './scannerStocks';
import { toggleFormula, toggleStrategy, viewFromUrl } from './scannerView';
import { cardNumbers, newFromDiffs, strategyFiles } from './strategyCards';

const base = (ticker: string, price = 10, isFund = false) => ({ ticker, price, stage: 'Bear', rs: 80, isFund });
const inputs: QsInputs = {
  base: [base('A'), base('B'), base('C'), base('PENNY', 1), base('FUND', 10, true)],
  adtv: { A: 50, B: 1, C: 20, PENNY: 9, FUND: 9 }, subsector: {},
  sepa: [{ Ticker: 'A', VCP_Contracting: true, VCP_T: 2, VCP_ToPivot: 2, VCP_Pivot: 11 }, { Ticker: 'B' }, { Ticker: 'C' }, { Ticker: 'PENNY' }, { Ticker: 'FUND' }] as never,
  kell: [{ Ticker: 'A' }], rs7: [],
  breakout: [{ Ticker: 'A', boxHigh: 10, toBreak: 0, boxWidth: 12 }, { Ticker: 'B', boxHigh: 10, toBreak: 1, boxWidth: 25 }, { Ticker: 'C', boxHigh: 10, toBreak: 15, boxWidth: 9 }],
  lekkung: ['A'], ppbp: ['A', 'ZZZ'],
};
const rowsQ = buildRows(inputs), files = strategyFiles(inputs, rowsQ);
const diff = { currentDate: '2026-12-22', previousDate: '2026-12-21', newTickers: ['A', 'B'] };
const newBy = newFromDiffs({ sepa: diff, kell: { ...diff, currentDate: '2026-12-21' }, breakout: null, lekkung: 'x' }, '2026-12-22');
const rows = mergeStocks(rowsQ, inputs, null, { combined: null, marketStage: null, sparklines: {}, newBy });
const NO = new Set<string>(), v0 = viewFromUrl(new URLSearchParams(''), rows, ['f'], NO);
const KEYS = ['sepa', 'kell', 'rs7', 'breakout', 'lekkung', 'ppbp'] as const;

describe('การ์ดกลยุทธ์', () => {
  it('เหตุที่หายแยกถูก และรวมกันลงตัวทุกตัวกรอง', () => {
    expect(files.sepa).toEqual({ total: 5, lost: { price: 2 } });
    expect(files.breakout).toEqual({ total: 3, lost: { box: 1, toBreak: 1 } });
    expect(files.ppbp).toEqual({ total: 2, lost: { alone: 1 } });
    for (const v of [v0, { ...v0, minAdtv: 0 }, { ...v0, mine: true }, toggleFormula(v0, 'f'), toggleStrategy(v0, 'kell')]) {
      for (const k of KEYS) {
        const c = cardNumbers(rows, v, k, NO, files[k], true);
        expect(c.shown + c.lost.reduce((n, x) => n + x.n, 0)).toBe(files[k].total);
      }
    }
  });
  it('บรรทัดจุดเข้ามาจากสีชิปของกลยุทธ์นั้นเอง · Kell / Lekkung Growth = ไม่มีจุดเข้า', () => {
    const n = (k: (typeof KEYS)[number]) => { const c = cardNumbers(rows, v0, k, NO, files[k], false); return [c.today, c.near, c.fresh]; };
    expect(n('sepa')).toEqual([0, 1, null]);
    expect(n('breakout')).toEqual([1, 0, null]);
    expect([n('kell'), n('lekkung')]).toEqual([[null, null, null], [null, null, null]]);
  });
  it('ใหม่ N = เฉพาะไฟล์วันเดียวกับสแกน และเฉพาะตัวที่เห็นในรายชื่อ', () => {
    expect(Object.keys(newBy)).toEqual(['sepa']);
    expect(cardNumbers(rows, v0, 'sepa', NO, files.sepa, true).fresh).toBe(1);   // B ใหม่ แต่ ADTV ไม่ถึง
    expect(cardNumbers(rows, { ...v0, minAdtv: 0 }, 'sepa', NO, files.sepa, true).fresh).toBe(2);
  });
});
