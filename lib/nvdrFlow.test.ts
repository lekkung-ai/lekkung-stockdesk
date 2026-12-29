import { describe, expect, it } from 'vitest';
import { buildNvdrView, fmtMb, parseDays, searchStocks, sortedGroups, topFlows, NO_GROUP } from './nvdrFlow';

const row = (Symbol: string, Buy: number, Sell: number) => ({ Symbol, Buy, Sell, Total: Buy + Sell, Net: Buy - Sell });
const raw = {
  latest_date: '2026-12-28',
  today: [row('PTT', 600e6, 423.9e6), row('PTTEP', 10e6, 40e6), row('AOT', 5e6, 5e6), row('KTB', 9e6, 1e6)],
  '5d': [row('PTT', 1e9, 2e9), row('PTTGC', 3e6, 1e6), row('KTB', 9e6, 1e6)],
};
const view = buildNvdrView(raw, s => (s === 'KTB' ? 'Financials' : s.startsWith('PTT') ? 'Resources' : null));

describe('fmtMb — ไฟล์เป็นบาท แสดงเป็น ลบ.', () => {
  it('หารล้าน ทศนิยม 1 ตำแหน่ง มีจุลภาค', () => {
    expect(fmtMb(1_023_900_000)).toBe('1,023.9');
    expect(fmtMb(1_079_200_000, true)).toBe('+1,079.2');
    expect(fmtMb(-30e6, true)).toBe('−30.0');
    expect(fmtMb(-31_200, true)).toBe('0.0');
    expect(fmtMb(null)).toBe('—');
  });
});

describe('ตารางซื้อ / ขาย', () => {
  it('Net < 0 หรือ = 0 ไม่หลุดเข้าตารางซื้อ และกลับกัน', () => {
    expect(topFlows(view.stocks, 1, 'buy').map(r => r.symbol)).toEqual(['PTT', 'KTB']);
    expect(topFlows(view.stocks, 1, 'sell').map(r => r.symbol)).toEqual(['PTTEP']);
    expect(topFlows(view.stocks, 5, 'sell').map(r => r.symbol)).toEqual(['PTT']);
  });
  it('ไม่เกิน 20 แถว', () => {
    const many = buildNvdrView({ today: Array.from({ length: 30 }, (_, i) => row(`S${i}`, i + 2, 1)) }, () => null);
    expect(topFlows(many.stocks, 1, 'buy')).toHaveLength(20);
  });
});

it('ค้นหา: หุ้นละ 1 แถว มีทั้งค่า 1 วันและ 5 วัน · ช่วงที่ไม่มีข้อมูล = null', () => {
  const r = searchStocks(view.stocks, ' ptt ');
  expect(r.map(x => x.symbol)).toEqual(['PTT', 'PTTEP', 'PTTGC']);
  expect(r[0].d1!.net).toBeCloseTo(176.1e6);
  expect(r[0].d5!.net).toBe(-1e9);
  expect([r[1].d5, r[2].d1]).toEqual([null, null]);
  expect(searchStocks(view.stocks, '  ')).toEqual([]);
});

it('กลุ่มเรียงสุทธิมาก → น้อย · รวมเท่ายอดทั้งไฟล์', () => {
  const g = sortedGroups(view.groups, 1);
  expect(g.map(x => x.name)).toEqual(['Resources', 'Financials', NO_GROUP]);
  expect(g.reduce((s, x) => s + x.net, 0)).toBeCloseTo(view.totals.d1!.net);
});

it('ไม่มีไฟล์ / ไฟล์ผิดรูป → ว่าง ไม่พัง', () => {
  for (const x of [null, {}, { today: 'x' }]) expect(buildNvdrView(x, () => null)).toEqual({ date: null, stocks: [], groups: [], totals: { d1: null, d5: null } });
  expect([parseDays('5'), parseDays('1'), parseDays(null), parseDays('9')]).toEqual([5, 1, 1, 1]);
});
