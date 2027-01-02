import { describe, expect, it } from 'vitest';
import { matcher, searchMonth } from './newsSearch';

describe('newsSearch', () => {
  it('อังกฤษตรงทั้งคำ ไทยตรงบางส่วน', () => {
    const m = matcher('ptt กำไร', null)!;
    expect(m('PTTปลื้มกําไรโต')).toBe(true);
    expect(m('PTTEP กำไรโต')).toBe(false);
    expect(m('กำไรโต', 'PTT')).toBe(true);
    expect(m('PTT ขาดทุน')).toBe(false);
  });
  it('หัวข้อ + คำ · ไม่ใส่อะไร → null', () => {
    expect(matcher('', null)).toBeNull();
    expect(matcher('ก', null)).toBeNull();
    const m = matcher('HL', 'buyback')!;
    expect(m('แบบรายงานผลการซื้อหุ้นคืน', 'HL')).toBe(true);
    expect(m('ปันผล', 'HL')).toBe(false);
  });
  it('คืนลิงก์ SET จากเลขข่าว', () => {
    const r = searchMonth({ sources: ['SET'], rows: [['ปันผล', 0, 10, '55', 'A&B'], ['ปันผล', 0, 9, 'https://x.y/1']] }, () => true);
    expect(r.map(x => x.link)).toEqual(['https://www.set.or.th/th/market/news-and-alert/newsdetails?id=55&symbol=A%26B', 'https://x.y/1']);
    expect(r[0].ts).toBe(600000);
  });
});
