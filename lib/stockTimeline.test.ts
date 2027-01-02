import { describe, expect, it } from 'vitest';
import { filterEvents, groupByDay, mergeBiglots, parseTimeline, sincePct, withCalendar, withNews } from './stockTimeline';

const raw = { from: '2026-06-24', as_of: '2026-12-30', price: 11, events: [
  { d: '2026-12-30', k: 'scan', t: 'เริ่มติด SEPA', p: 11 }, { d: '2026-12-29', k: 'capital', t: 'XR 2 : 1', m: 'XR', p: 10 },
  { d: '2026-12-29', k: 'other', t: 'ข่าว', n: '123' }, { d: 'x', k: 'scan', t: 'เสีย' }, { d: '2026-12-01', k: 'constructor', t: 'เสีย' }, null] };

describe('stockTimeline', () => {
  const t = parseTimeline(raw, 'F&D')!;
  it('ข้ามแถวผิดรูป · สร้างลิงก์ SET', () => {
    expect(t.events).toHaveLength(3);
    expect(t.events[2].link).toBe('https://www.set.or.th/th/market/news-and-alert/newsdetails?id=123&symbol=F%26D');
    expect(parseTimeline({}, 'A')).toBeNull();
  });
  it('ปฏิทิน: XR ที่มีแล้วไม่ซ้ำ · XD อนาคตอยู่บนสุด', () => {
    const e = withCalendar(t.events, [{ caType: 'XR', xDate: '2026-12-29' }, { caType: 'XD', xDate: '2027-01-05', detail: '0.5' }]);
    expect(e.filter(x => x.mark === 'XR')).toHaveLength(1);
    expect(e[0]).toMatchObject({ date: '2027-01-05', kind: 'div' });
  });
  it('เรื่องสำคัญตัดข่าวธุรการ · รวมวัน · % ถึงล่าสุด', () => {
    const days = groupByDay(filterEvents(t.events, 'main'));
    expect(days.map(d => [d.date, d.events.length])).toEqual([['2026-12-30', 1], ['2026-12-29', 1]]);
    expect(sincePct(t, days[1])).toBeCloseTo(10);
    expect(sincePct(t, days[0])).toBeNull();
  });
  it('รวมข่าวสด: ประกาศที่ไฟล์มีแล้วไม่ซ้ำ · หัวข้อเดียวกันหลายเว็บ = แถวเดียว · รายงานสองภาษา = แถวเดียว', () => {
    const ts = Date.parse('2026-12-29T18:00:00Z'); // 30 ธ.ค. เวลาไทย
    const e = withNews(t.events, [
      { title: 'ข่าว', link: 'https://www.set.or.th/th/market/news-and-alert/newsdetails?id=123&symbol=X', ts, source: 'SET (ตลาดหลักทรัพย์)' },
      { title: 'กำไร โต', link: 'https://a', ts, source: 'EFIN' }, { title: 'กำไรโต', link: 'https://b', ts, source: 'RYT9' },
    ], [
      { title: 'A', link: 'https://r1', ts, broker: 'KSS', rating: 'BUY', fileUrl: 'https://p1' }, { title: 'B', link: 'https://r2', ts, broker: 'KSS', rating: 'BUY' },
      { title: 'LHS | Trading Ideas | บทวิเคราะห์ประจำวันที่ 28', link: 'https://r3', ts, broker: 'LHS', rating: null },
    ]);
    expect(filterEvents(e, 'press')).toMatchObject([{ date: '2026-12-30', detail: 'EFIN, RYT9', price: 11 }]);
    expect(filterEvents(e, 'research').map(x => [x.title, x.link])).toEqual([['KSS · BUY', 'https://p1'], ['LHS | Trading Ideas', 'https://r3']]);
    expect(filterEvents(e, 'set')).toHaveLength(1);
  });
  it('บิ๊กล็อตเล็กรวมเป็นเดือนละแถว · รายการใหญ่แยกไว้', () => {
    const b = (date: string, v: string) => ({ date, kind: 'biglot' as const, title: `บิ๊กล็อต ${v} ลบ. @ 5`, detail: null, link: null, mark: null, tone: null, price: null });
    const out = mergeBiglots([b('2026-12-29', '10.5'), b('2026-12-28', '1,250'), b('2026-12-17', '4.5'), b('2026-11-02', '3')]);
    expect(out.map(e => e.title)).toEqual(['บิ๊กล็อต 2 วัน รวม 15.0 ลบ.', 'บิ๊กล็อต 1,250 ลบ. @ 5', 'บิ๊กล็อต 3 ลบ. @ 5']);
  });
});
