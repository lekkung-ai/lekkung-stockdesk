import { describe, expect, it } from 'vitest';
import { buildTimelines, newsKind, runsOf } from './stock-timeline.mjs';

const cal = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-21', '2026-12-22', '2026-12-23'];

describe('runsOf (กฎ 5 วันเดียวกับ scan_setups.py)', () => {
  it('หลุด 4 วัน = รอบเดิม · หลุดครบ 5 วัน = รอบใหม่', () => {
    expect(runsOf([cal[0], cal[5]], cal)).toEqual([{ start: cal[0], end: cal[5], hits: 2, out: 2 }]);
    expect(runsOf([cal[0], cal[6]], cal).map(r => r.start)).toEqual([cal[0], cal[6]]);
  });
  it('วันที่ไม่อยู่ในปฏิทินสแกนไม่นับ', () => expect(runsOf(['2026-12-19'], cal)).toEqual([]));
});

describe('newsKind', () => {
  it.each([
    ['แจ้งกรรมการลาออก', 'mgmt'],
    ['แจ้งการจัดสรรหุ้นเพิ่มทุนแบบ General Mandate (แก้ไข)', 'capital'],
    ['สรุปผลการดำเนินงานของ บจ. ไตรมาสที่ 3 (F45) (สอบทานแล้ว)', 'earn'],
    ['งบการเงิน ไตรมาสที่ 3/2569 (สอบทานแล้ว)', 'other'],
    ['ตลาดหลักทรัพย์ฯ ขึ้นเครื่องหมาย CB หลักทรัพย์ GROREIT', 'mark'],
    ['การจ่ายเงินปันผลระหว่างกาล', 'div'],
    ['รายงานมูลค่าสินทรัพย์สุทธิ ณ วันที่ 30 พฤศจิกายน 2569', null],
    ['SEC News : สรุปแบบ 59 ประจำวันที่ 22 ธันวาคม 2569', null],
  ])('%s → %s', (t, k) => expect(newsKind(t)).toBe(k));
});

function run(files = {}, pub = {}, extra = {}) {
  return buildTimelines({
    dataDirs: cal, publicDirs: cal,
    read: (d, f) => files[`${d}/${f}`], readPublic: (d, f) => pub[`${d}/${f}`],
    transitions: { dates: cal, tickers: [] }, capital: null, earnings: null, ...extra,
  });
}
const row59 = (qty, o = {}) => ({ 'ชื่อบริษัท': 'บริษัท เอ จำกัด (มหาชน) (AAA)', 'ชื่อผู้บริหาร': 'นาย ก', 'ประเภทหลักทรัพย์': 'หุ้นสามัญ', 'วันที่ได้มา/จำหน่าย': '14/12/2569', 'จำนวน': qty, 'ราคา': '2.00', 'วิธีการได้มา/จำหน่าย': 'ซื้อ', ...o });

describe('buildTimelines', () => {
  it('ไม่มีไฟล์สแกน = ไม่ได้รัน ไม่นับเป็นวันหลุด', () => {
    const files = { [`${cal[0]}/sepa.json`]: [{ Ticker: 'AAA' }], [`${cal[7]}/sepa.json`]: [{ Ticker: 'AAA' }] };
    const e = run(files).get('AAA').events.filter(x => x.k === 'scan');
    expect(e).toHaveLength(1);
    expect(e[0].t).toContain('ติดอยู่แล้วตั้งแต่วันแรก');
    expect(e[0].s).toBe('ติด 2 วัน · ยังติดอยู่');
  });
  it('59-2: รวมไม้ของคนเดียวกัน · ถัวเฉลี่ยตามจำนวน · แถวที่ยกเลิกไม่นับ · รายงานซ้ำข้ามวันไม่นับซ้ำ', () => {
    const rows = [row59('1,000'), row59('3000', { 'ราคา': '4.00' }), row59('20,000Revoked by Reporter')];
    const e = run({ [`${cal[1]}/r59.json`]: { rows }, [`${cal[2]}/r59.json`]: { rows: [row59('1000')] } }).get('AAA').events;
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ d: cal[1], t: 'ผู้บริหารซื้อ 4,000 หน่วย @ 3.5', x: 'up' });
  });
  it('แถว "ไม่พบข้อมูล" ไม่กลายเป็นหุ้น · ไม่มีข้อมูลเลยไม่พัง', () => {
    expect(run({ [`${cal[1]}/r246.json`]: { rows: [{ 'หลักทรัพย์': 'ไม่พบข้อมูล' }] } }).size).toBe(0);
    expect(run({}, {}, { transitions: undefined }).size).toBe(0);
  });
  it('Stage: Bull ↔ S.Bull ไม่ขึ้น · เปลี่ยนเทรนด์ขึ้น', () => {
    const tickers = [{ ticker: 'AAA', confirmedRuns: [['Bull', cal[0], cal[0]], ['S.Bull', cal[1], cal[2]], ['Warning', cal[3], cal[7]]] }];
    expect(run({}, {}, { transitions: { dates: cal, tickers } }).get('AAA').events.map(e => e.t)).toEqual(['Stage S.Bull → Warning']);
  });
  it('ข่าวเก็บซ้ำหลายวัน = แถวเดียว · งบใช้ตัวเลขแทนหัวข้อ F45 ฉบับเดียวกัน · วันที่ตามเวลาไทย', () => {
    const link = 'https://www.set.or.th/x?id=11&symbol=AAA';
    const n = { title: 'แจ้งกรรมการลาออก', link, source: 'SET (ตลาดหลักทรัพย์)', tickerHint: 'AAA', ts: Date.parse('2026-12-15T06:30:00+07:00') };
    const f45 = { ...n, title: 'สรุปผลการดำเนินงาน (F45)', link: link.replace('11', '22') };
    const earnings = { announcements: [{ ticker: 'AAA', announceDate: '2026-12-15T20:00:00+07:00', f45Url: f45.link, quarter: 'ไตรมาส 3/2569', netProfit: -5e6, netProfitYoY: -20 }] };
    const e = run({}, { [`${cal[1]}/news.json`]: [n, f45], [`${cal[2]}/news.json`]: [n] }, { earnings }).get('AAA').events;
    expect(e.map(x => [x.d, x.k, x.t])).toEqual([[cal[1], 'earn', 'งบ ไตรมาส 3/2569 ขาดทุน 5 ลบ.'], [cal[1], 'mgmt', 'แจ้งกรรมการลาออก']]);
  });
});
