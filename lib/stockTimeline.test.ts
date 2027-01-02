import { describe, expect, it } from 'vitest';
import { filterEvents, groupByDay, parseTimeline, sincePct, withCalendar } from './stockTimeline';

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
});
