import { describe, expect, it } from 'vitest';
import { fitCount, groupsOf, listHeight, noEntryHeader, noOwnEntry, orderOf, pickOrder, planBoxOf, secondOf } from './scanList';
import type { ScanStock } from './scanPages';
import type { PlanChip } from './strategyPage';

const chip = (o: Partial<PlanChip>): PlanChip => ({ key: 'vcp', color: 'yellow', status: 'x', short: 'x', entry: 10, toEntryPct: 2, stop: 9.3, cutNote: null, next: '', note: null, ...o });
const rs7 = chip({ key: 'rs7', entry: 17.65, stop: null, toEntryPct: 0.86 });
const stock = (ticker: string, chips: PlanChip[]) => ({ ticker, chips }) as ScanStock;

describe('1. ราคาสดผ่านจุดเข้า = ไม่เขียนระยะในกล่องแผน', () => {
  it('ผ่านแล้ว', () => expect(planBoxOf([rs7], 'any', 'RS-7 17.65')).toMatchObject({ kind: 'plan', distance: null }));
  it('ยังไม่ผ่าน = ระยะ', () => expect(planBoxOf([rs7], 'any', null)).toMatchObject({ distance: 'อีก 0.9% ถึงจุดเข้า' }));
  it('ผ่านของกลยุทธ์อื่น = ระยะยังอยู่', () => expect(planBoxOf([rs7], 'any', 'VCP 10.00')).toMatchObject({ distance: 'อีก 0.9% ถึงจุดเข้า' }));
  it('เสี่ยง % = (เข้า − คัท) ÷ เข้า · ไม่มีคัท = null', () => {
    expect(planBoxOf([chip({})], 'any', null)).toMatchObject({ risk: expect.closeTo(7), stop: 9.3 });
    expect(planBoxOf([rs7], 'any', null)).toMatchObject({ risk: null });
  });
  it('ชิปเทา = กล่องสถานะ ไม่เขียนว่าเข้า', () => expect(planBoxOf([chip({ key: 'rs7', color: 'gray', short: 'กำลังวิ่ง', next: 'อย่าไล่' })], 'any', null)).toEqual({ kind: 'status', key: 'rs7', text: 'กำลังวิ่ง', next: 'อย่าไล่' }));
});

describe('2. เลือกกลยุทธ์ที่ไม่มีจุดเข้า', () => {
  const vcp = chip({ toEntryPct: 1.2 });
  it('หัวรายชื่อ: ท่อนหลังเฉพาะที่โชว์ระยะจริง', () => {
    const rows = [secondOf([vcp], 'sepa', 9, null, ''), secondOf([rs7], 'sepa', 17.5, 17.7, '14:02'), secondOf([], 'sepa', null, null, '')];
    expect(noEntryHeader('sepa', rows)).toBe('SEPA ไม่มีจุดเข้าของตัวเอง · ระยะที่เห็นเป็นของ VCP / RS-7');
    expect(noEntryHeader('kell', [secondOf([], 'kell', null, null, '')])).toBe('Kell ไม่มีจุดเข้าของตัวเอง');
    expect(['sepa', 'kell', 'oneil', 'vcp', 'rs7', 'any'].map(noOwnEntry)).toEqual([true, true, true, false, false, false]);
  });
  it('"สดผ่าน" มีชื่อกลยุทธ์นำหน้าเสมอ', () => {
    expect(secondOf([rs7], 'any', 17.5, 17.7, '14:02').text).toBe('RS-7 สดผ่าน 17.65 · 14:02');
    expect(secondOf([rs7], 'rs7', 17.5, 17.7, '14:02').text).toBe('RS-7 สดผ่าน 17.65 · 14:02');
  });
  it('ระยะของกลยุทธ์อื่นมีชื่อกำกับ', () => {
    expect(secondOf([vcp], 'sepa', null, null, '').text).toBe('VCP อีก 1.2% ถึงจุดเข้า');
    expect(secondOf([vcp], 'vcp', null, null, '').text).toBe('อีก 1.2% ถึงจุดเข้า');
  });
});

describe('กลุ่มรายชื่อ', () => {
  const list = [stock('G', [chip({ color: 'green' })]), stock('Y', [chip({})]), stock('W', [chip({ color: 'gray' })])];
  it('แบ่งกลุ่ม ลำดับเดิม · ผลรวม = ทั้งหมด', () => {
    const g = groupsOf(list, 'any', 'all');
    expect(g.map(x => x.rows.map(r => r.ticker))).toEqual([['G'], ['Y'], ['W']]);
    expect(orderOf('scanner', list, 'any', 'all')).toEqual(list);
    expect(groupsOf(list, 'any', 'near').map(x => x.key)).toEqual(['near']);
  });
  it('ใกล้จุดเข้าแต่ Stage ยังไม่ใช่ขาขึ้น = กลุ่มรอยืนยัน ต่อท้ายใกล้จุดเข้า · ไม่มีหุ้นหาย · ลำดับก่อนหน้า/ถัดไปตรงกับที่แสดง', () => {
    const at = (t: string, color: 'green' | 'yellow' | 'gray', stage: string | null) => ({ ...stock(t, [chip({ color })]), stage, pending: null }) as ScanStock;
    const all = [at('G', 'green', 'Warning'), at('W1', 'yellow', 'Warning'), at('OK', 'yellow', 'Bull'), at('IPO', 'yellow', 'IPO'), at('W2', 'yellow', 'Bear'), at('X', 'gray', 'Warning')];
    expect(groupsOf(all, 'any', 'all').map(g => [g.key, g.rows.map(r => r.ticker)])).toEqual([['today', ['G']], ['near', ['OK', 'IPO']], ['wait', ['W1', 'W2']], ['watch', ['X']]]);
    expect(orderOf('scanner', all, 'any', 'all').map(r => r.ticker)).toEqual(['G', 'OK', 'IPO', 'W1', 'W2', 'X']);
    expect(groupsOf(all, 'any', 'near').map(g => g.key)).toEqual(['near', 'wait']);
  });
  it('หน้า desk ไม่แตะลำดับ', () => expect(orderOf('desk', [list[2], list[0]], 'any', 'all').map(r => r.ticker)).toEqual(['W', 'G']));
});

describe('4. แถวเลือก', () => {
  const picks = ['sepa', 'vcp', 'kell', 'rs7', 'oneil'].map(key => ({ key, label: key, ok: true }));
  it('desk: ติด 2 สูตรขึ้นไป ต่อจาก ทั้งหมด', () => {
    for (const phone of [true, false]) expect(pickOrder('desk', picks, phone).items.slice(0, 3).map(i => i.key)).toEqual(['any', 'multi', 'sepa']);
  });
  it('มือถือ scanner: ทั้งหมด, VCP, RS-7 แล้วเมนู · จอใหญ่ลำดับเดิม', () => {
    const p = pickOrder('scanner', picks, true);
    expect([p.fixed, p.items.map(i => i.key)]).toEqual([3, ['any', 'vcp', 'rs7', 'sepa', 'kell', 'oneil']]);
    expect(pickOrder('scanner', picks, false)).toMatchObject({ fixed: null });
    expect(pickOrder('scanner', picks, false).items.map(i => i.key)).toEqual(['any', 'sepa', 'vcp', 'kell', 'rs7', 'oneil']);
  });
  it('พอดีแถว = ครบ · ไม่พอ = เหลือที่ให้ปุ่มเมนู', () => {
    const w = [100, 100, 100, 100];
    expect(fitCount(w, 418, () => 80, 6)).toBe(4);
    expect(fitCount(w, 400, () => 80, 6)).toBe(3);
    expect(fitCount(w, 350, () => 80, 6)).toBe(2);
    expect(fitCount(w, 100, () => 80, 6)).toBe(2);
  });
});

describe('ความสูงกล่องรายชื่อ', () => {
  // grid อยู่ที่ 180px ในเนื้อหา · #app-scroll เริ่มที่ 56px ของจอ สูง 859px
  const at = (scrollTop: number) => listHeight(859, 56 + 180 - scrollTop, 56, scrollTop);
  it('เลื่อนไปไหนก็ค่าเดิม', () => expect([0, 8, 200, 728, 12000].map(at)).toEqual([667, 667, 667, 667, 667]));
  it('จอเตี้ย = ขั้นต่ำ 320', () => expect(listHeight(400, 236, 56, 0)).toBe(320));
});
