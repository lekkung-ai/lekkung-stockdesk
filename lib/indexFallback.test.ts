import { expect, it } from 'vitest';
import { parseTvConstituents } from './indexFallback';

const rows = (n: number) => ({ data: Array.from({ length: n }, (_, i) => ({ d: [`S${i}`, 10, 0.5, 5, 1e9, null, 1.2, 'x'] })) });
it('ครบจำนวนของดัชนีเท่านั้นถึงใช้ · ค่าที่ไม่ใช่ตัวเลข = null', () => {
  expect(parseTvConstituents('SET50', rows(50))?.[0]).toEqual({ symbol: 'S0', last: 10, change: 0.5, percentChange: 5, marketCap: 1e9, pe: null, pb: 1.2, divYield: null, sectorCode: '', nameTH: '' });
  expect(parseTvConstituents('SET50', rows(49))).toBeNull();
  expect(parseTvConstituents('SET100', rows(50))).toBeNull();
  expect(parseTvConstituents('SET100', rows(100))).toHaveLength(100);
  expect(parseTvConstituents('SET50', null)).toBeNull();
});
