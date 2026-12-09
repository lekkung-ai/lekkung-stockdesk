import { describe, expect, it } from 'vitest';
import { parseAdtv, parseNeed, parseStages } from './scannerQuery';
import { buildRows, filterRows, type QsInputs } from './quantScanner';

describe('parseNeed', () => {
  it('sepa,kell → ทั้งสอง · ตัดซ้ำ / ชื่อผิด / ช่องว่าง', () => {
    expect(parseNeed('sepa,kell')).toEqual(['sepa', 'kell']);
    expect(parseNeed(' kell , SEPA,kell,foo,')).toEqual(['sepa', 'kell']);
  });
  it('ไม่มี / ว่าง / ผิดหมด → []', () => {
    expect(parseNeed(null)).toEqual([]);
    expect(parseNeed('')).toEqual([]);
    expect(parseNeed('x,y')).toEqual([]);
  });
});
describe('parseAdtv / parseStages', () => {
  it('adtv: 0|2|5|10 เท่านั้น', () => {
    expect(parseAdtv('0', 5)).toBe(0);
    expect(parseAdtv('10', 5)).toBe(10);
    expect(parseAdtv('3', 5)).toBe(5);
    expect(parseAdtv('abc', 5)).toBe(5);
    expect(parseAdtv(null, 5)).toBe(5);
  });
  it('stage=all → ว่าง · อย่างอื่น → ขาขึ้นเริ่มต้น', () => {
    expect(parseStages('all').size).toBe(0);
    expect([...parseStages(null)]).toEqual(['S.Bull', 'Bull', 'Accumulation']);
    expect(parseStages('x').size).toBe(3);
  });
});

describe('filterRows need = AND', () => {
  const empty = (): QsInputs => ({ base: [], adtv: {}, subsector: {}, sepa: [], kell: [], rs7: [], breakout: [], lekkung: [], ppbp: [] });
  const base = (ticker: string) => ({ ticker, price: 10, stage: 'Bull', rs: 70, isFund: false });
  const inp = empty();
  inp.base = ['BOTH', 'SEPA_ONLY', 'KELL_ONLY', 'LEK'].map(base);
  inp.sepa = [{ Ticker: 'BOTH' }, { Ticker: 'SEPA_ONLY' }] as never;
  inp.kell = [{ Ticker: 'BOTH' }, { Ticker: 'KELL_ONLY' }];
  inp.lekkung = ['LEK'];
  inp.adtv = { BOTH: 50, SEPA_ONLY: 50, KELL_ONLY: 50, LEK: 50 };
  const rows = buildRows(inp);
  const f = (need: string[], strategies: string[] = []) => filterRows(rows, {
    minAdtv: 0, stages: new Set(), strategies: new Set(strategies as never), need: new Set(need as never), subsector: null,
  }).map(r => r.ticker).sort();
  it('need = sepa,kell → เฉพาะที่ผ่านทั้งคู่ (ไม่ใช่ OR)', () => expect(f(['sepa', 'kell'])).toEqual(['BOTH']));
  it('need ตัวเดียว = ผ่านตัวนั้น', () => expect(f(['kell'])).toEqual(['BOTH', 'KELL_ONLY']));
  it('need ว่าง = ไม่กรอง', () => expect(f([])).toEqual(['BOTH', 'KELL_ONLY', 'LEK', 'SEPA_ONLY']));
  it('ใช้ร่วมกับตัวกรองกลยุทธ์เดิม (OR) ได้: need sepa+kell แล้ว strategies=lekkung → ว่าง', () => {
    expect(f(['sepa', 'kell'], ['lekkung'])).toEqual([]);
    expect(f(['sepa', 'kell'], ['sepa'])).toEqual(['BOTH']);
  });
  it('ใช้ร่วมกับ ADTV / Stage', () => {
    expect(filterRows(rows, { minAdtv: 100, stages: new Set(), strategies: new Set(), need: new Set(['sepa', 'kell'] as never), subsector: null })).toEqual([]);
    expect(filterRows(rows, { minAdtv: 0, stages: new Set(['Bear']), strategies: new Set(), need: new Set(['sepa', 'kell'] as never), subsector: null })).toEqual([]);
  });
});
