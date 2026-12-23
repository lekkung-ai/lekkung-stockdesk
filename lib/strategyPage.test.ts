import { readFileSync } from 'fs';
import { describe, expect, it } from 'vitest';
import { parsePrefs, DEFAULT_PREFS } from './chartPrefs';
import { planBoxOf, secondOf } from './scanList';
import { isVcpRow, planMap, planState, signalNote } from './strategyPage';

const vcp = { VCP_Contracting: true, VCP_T: 3, VCP_Pivot: 11 };
const M = planMap({
  sepa: [{ Ticker: 'NEAR', ...vcp, VCP_ToPivot: 2 }, { Ticker: 'OVER', ...vcp, VCP_ToPivot: -3 }, { Ticker: 'PLAIN', VCP_T: 1, VCP_Contracting: true }],
  kell: [{ Ticker: 'PLAIN' }], rs7: [], oneil: [{ Ticker: 'CAN', ROE_Display: 25.04, NetProfit_Growth_QoQY: 80 }],
});

describe('planMap', () => {
  it('VCP แยกจาก SEPA · SEPA ไม่มีจุดเข้าเอง', () => {
    expect(M.get('NEAR')!.map(c => [c.key, c.color, c.entry])).toEqual([['sepa', 'gray', null], ['vcp', 'yellow', 11]]);
    expect(M.get('PLAIN')!.map(c => c.key)).toEqual(['sepa', 'kell']);
    expect(M.get('OVER')!.find(c => c.key === 'vcp')!.color).toBe('gray');
    expect(M.get('CAN')![0].status).toBe('ผ่านครบ · กำไรไตรมาส +80.0% · ROE 25.0%');
  });
  it('สถานะและข้อความใกล้จุดเข้า', () => {
    const text = (t: string, sel = 'any') => secondOf(M.get(t)!, sel, null, null, '').text;
    expect([planState(M.get('NEAR')!), planState(M.get('PLAIN')!)]).toEqual(['near', 'watch']);
    expect(planBoxOf(M.get('NEAR')!, 'any', null)).toMatchObject({ kind: 'plan', key: 'vcp', distance: 'อีก 2.0% ถึงจุดเข้า' });
    expect(text('NEAR')).toBe('อีก 2.0% ถึงจุดเข้า');
    expect(text('PLAIN')).toBe('ไม่มีจุดเข้า');
    expect(text('OVER', 'vcp')).toContain('ราคาอยู่เหนือ pivot แล้ว');
  });
  it('คำกำกับ "เข้าได้วันนี้" มาจากกติกา', () => {
    expect(signalNote('any')).toBe('ตอนนี้มีเฉพาะ RS-7 ที่ให้สัญญาณซื้อ');
    expect(signalNote('vcp')).toBe('VCP ยังไม่มีสัญญาณวันทะลุ');
  });
  it('เงื่อนไข VCP ตรงกับสคริปต์ที่สร้าง scan_hits.json', () => {
    expect([{ VCP_T: 2, VCP_Contracting: true }, { VCP_T: 1, VCP_Contracting: true }, { VCP_T: 3, VCP_Contracting: false }, {}].map(isVcpRow)).toEqual([true, false, false, false]);
    const src = readFileSync('scripts/build-history-summary.mjs', 'utf8');
    expect(src).toMatch(/VCP_T\D*>= 2/);
    expect(src).toMatch(/VCP_Contracting === true/);
  });
});

it('chartPrefs: ค่าผิดรูป = ค่าเริ่มต้น', () => {
  for (const x of [null, '', '{', '5', 'null', '{"kind":"x","tf":"9Y"}']) expect(parsePrefs(x)).toEqual(DEFAULT_PREFS);
  expect(parsePrefs('{"kind":"line","tf":"1Y"}')).toEqual({ kind: 'line', tf: '1Y' });
});
