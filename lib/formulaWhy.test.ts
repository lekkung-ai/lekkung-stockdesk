import { describe, expect, it } from 'vitest';
import { tvCond, whyOf, type WhyRaw } from './formulaWhy';

const raw = (tv: unknown, o: Partial<WhyRaw> = {}): WhyRaw => ({ tv, lekkung: new Map(), daytrade: new Map(), breakout: new Map(), ppbp: new Map(), ...o });
const EF = 'th_efin_formula';

describe('ติดเพราะอะไร', () => {
  it('ไฟล์แบบเก่า: เงื่อนไขครบ ไม่มี ✗ และไม่มี 0 · avgval5 มีอยู่แล้ว', () => {
    const c = whyOf(EF, 'A', raw({ scans: { [EF]: { avgval5: { A: 12e6 } } } }));
    expect(c).toHaveLength(9);
    expect(c.filter(x => x[2] != null)).toEqual([['มูลค่าซื้อขายเฉลี่ย 5 วันก่อนหน้า', expect.any(String), '12.0 ลบ.', true]]);
    expect(c.some(x => x[3] === false)).toBe(false);
  });
  it('ไฟล์แบบใหม่: ค่าจริงตามลำดับเงื่อนไข', () => {
    const tv = { conditions: { [EF]: { rules: [['return_on_equity_fy', 'greater', 15], ['close', 'greater', 'EMA10']], values: { A: [20.5, [10, 9.5]] } } } };
    expect(whyOf(EF, 'A', raw(tv)).map(x => [x[2], x[3]])).toEqual([['20.50%', true], ['10.00 เทียบ 9.50', true]]);
    expect(whyOf(EF, 'B', raw(tv)).every(x => x[2] === null && x[3] === null)).toBe(true);
  });
  it('ผิดรูป / ไม่มีไฟล์ ไม่ throw และไม่มีค่า', () => {
    for (const bad of [null, 5, [], { conditions: 5 }, { conditions: { [EF]: { rules: [5, 'x'], values: 5 } } }]) {
      for (const id of [EF, 'th_52w_high', 'lekkung', 'lekkung_daytrade', 'breakout', 'ppbp', 'th_unknown']) expect(whyOf(id, 'A', raw(bad)).every(x => x[2] === null && x[3] === null)).toBe(true);
    }
  });
  it('เงื่อนไขกลับข้างอ่านเป็น "สูงกว่า"', () => {
    expect(tvCond(['SMA200', 'less', 'close'], [8, 10])).toEqual(['ราคาปิด เทียบ SMA200', 'สูงกว่า', '10.00 เทียบ 8.00', true]);
  });
  it('PPBP: ไม่มีวันลงใน 10 วัน = ผ่าน', () => {
    const c = whyOf('ppbp', 'A', raw(null, { ppbp: new Map([['A', { Volume: 2e6, MaxDownVol10D: 0, Avg50Vol: 1e6 }]]) }));
    expect(c.map(x => x[3])).toEqual([null, true, true]);
  });
});
