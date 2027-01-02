import { describe, expect, it } from 'vitest';
import { buildNewsIndex } from './news-index.mjs';

const ts = Date.parse('2026-12-31T18:00:00Z'); // = 1 ม.ค. 2027 เวลาไทย
const set = { title: 'ซื้อหุ้นคืน', link: 'https://www.set.or.th/th/market/news-and-alert/newsdetails?id=123&symbol=HL', ts, source: 'SET (ตลาดหลักทรัพย์)', tickerHint: 'HL' };

describe('buildNewsIndex', () => {
  const m = buildNewsIndex([['a', [set, { title: 'ข่าว  เก่า', link: '/x', ts: ts - 6e4, source: 'TODAY Biz' }]], ['b', [set, { title: 'ไม่มีลิงก์', link: '/y', ts, source: 'อื่น' }]]]);
  it('แบ่งเดือนตามเวลาไทย ตัดข่าวซ้ำและลิงก์เสีย', () => {
    expect([...m.keys()]).toEqual(['2027-01']);
    expect(m.get('2027-01').rows).toEqual([
      ['ซื้อหุ้นคืน', 0, ts / 6e4, '123', 'HL'],
      ['ข่าว เก่า', 1, ts / 6e4 - 1, 'https://workpointtoday.com/x'],
    ]);
  });
});
