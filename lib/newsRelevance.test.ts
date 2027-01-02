import { describe, expect, it } from 'vitest';
import { extractTickers } from './feedParsing';
import { markOffTopic, offTopic } from './newsRelevance';

const tk = (t: string) => extractTickers(t).sort();
const off = (title: string, source = 'มติชน') => offTopic({ title, source, tickers: extractTickers(title) });

describe('จับชื่อหุ้นในหัวข่าว', () => {
  it('คำอังกฤษทั่วไปไม่ใช่หุ้น', () => {
    for (const t of ['SET ปิดพุ่ง 17 จุด รับ Window Dressing', 'SIAM SQUARE COUNTDOWN PARTY 2027', 'ปักหมุด Global Countdown Destination', 'เลือก Green Loan', 'Adani Green ร่วง',
      'เฟดขึ้นดอกเบี้ย 70 bps', 'ห้างลดราคา Mega Sale', 'Quick Transformation', 'DRAGON AND THE SUN CONCERT', 'SILENT CITY 13-14 ก.พ.', 'ดีมานด์ AI แกร่ง', 'PT Max Card', 'เปิดใช้ SAP S/4HANA']) expect(tk(t), t).toEqual([]);
    expect(tk('AIS SIAM x PMCU เปิดแคมเปญ')).toEqual([]);
    expect(tk('SMT คว้ารางวัล CSR-DIW Continuous')).toEqual(['SMT']);
    expect(tk('EA คว้าคะแนน FTSE ติด TOP 2% ของกลุ่ม')).toEqual(['EA']);
  });
  it('รหัสจริงยังจับได้ รวมที่เคยหลุด', () => {
    expect(tk('TOP ปิดดีลขาย CAP 15% รับ 3.08 หมื่นล้าน')).toEqual(['TOP']);
    expect(tk('CK รับอานิสงส์เมกะโปรเจกต์')).toEqual(['CK']);
    expect(tk('โบรกชู GLOBAL-HMPRO-TOP เด่น')).toEqual(['GLOBAL', 'HMPRO', 'TOP']);
    expect(tk('ชู 3 หุ้น รพ.BDMS-BH · ผถห.PRIN')).toEqual(['BDMS', 'BH', 'PRIN']);
    expect(tk('BPS Q3 รายได้ 148 ล้าน')).toEqual(['BPS']);
    expect(tk('88TH เปิดตัวแบรนด์ใหม่')).toEqual(['88TH']);
    expect(tk('B-WORK คว้ารางวัล Best REIT')).toEqual([]);
  });
  it('ชื่อไทย · โบรกและคนให้ความเห็นไม่นับ', () => {
    expect(tk('บีโอไอไฟเขียว เดลต้า ลงทุน 1.3 หมื่นล้าน')).toEqual(['DELTA']);
    expect(tk('ราช กรุ๊ป เดินเครื่องโรงไฟฟ้าพลังน้ำซองเกียง 1')).toEqual(['RATCH']);
    expect(tk('เริ่มพรุ่งนี้ โออาร์ ลดน้ำมัน 1 บ.')).toEqual(['OR']);
    expect(tk('เคทีซี–เจซีบี ต่อยอดความร่วมมือ')).toEqual(['KTC']);
    expect(tk('ปตท.สผ. ลงนามสัญญา')).toEqual(['PTTEP']);
    for (const t of ['บล.กสิกรไทย คาดหุ้นขึ้น', 'กสิกรไทยคาดบาทแกว่ง', 'ทิสโก้ ลุ้น SET ผ่านจุดต่ำสุด', 'กรุงศรีชูหุ้นเด่น', 'เดลต้าแอร์ไลน์ยกเลิกเที่ยวบิน']) expect(tk(t), t).toEqual([]);
  });
});

describe('ข่าวทั่วไปที่ไม่เกี่ยวกับหุ้น', () => {
  it('ซ่อนเฉพาะกลุ่มที่ชัด', () => {
    expect(off('ตรวจหวย ผลสลากกินแบ่งรัฐบาล งวด 2 มกราคม 2570')).toBe('lottery');
    expect(off('EXO-KASE เตรียมเดบิวต์แฟนคอนในไทย!', 'TODAY Biz')).toBe('entertainment');
    expect(off('กรมอุตุฯ เตือนไทยตอนบนหนาวลงอีก 1-3 องศาฯ', 'ข่าวหุ้น')).toBe('weather');
    expect(off('“ศปถ.” เผย 7 วันอันตรายปีใหม่ 70', 'ข่าวหุ้น')).toBe('holiday');
    expect(off('ตอนทำงานก็สนิท แต่พอลาออกก็หายไป', 'TODAY Biz')).toBe('lifestyle');
    expect(off('ตอนทำงานก็สนิท แต่พอลาออกก็หายไป', 'InfoQuest')).toBeNull();
  });
  it('ข่าวสำคัญที่มีคำเดียวกันต้องไม่หาย', () => {
    for (const t of ['เปิดผลประมูลมอเตอร์เวย์ 3 สาย PTTRM ได้งาน', 'ทรูจ่ายค่าประมูลคลื่น 900 MHz ให้ กสทช. กว่า 4 พันล้าน', 'ของขวัญปีใหม่ PTT และ BCP ลดราคาน้ำมัน', 'ก.ล.ต. จำกัดการถอนคริปโต สกัดบัญชีม้า มิจฉาชีพ',
      'กรุงไทยจำกัดวงเงินโอน สกัดมิจฉาชีพ', 'ภาวะตลาดอนุพันธ์: ทองคำ', 'SA ส่ง Air Ventilation สู้ PM2.5', 'ก.ล.ต. เตือนข่าวปลอมแนะนำหุ้น', 'เปิด 6 มาตรการปีใหม่ 2570 ฟรีทางด่วน ลดค่าโดยสาร บขส.']) expect(off(t), t).toBeNull();
    expect(off('เคาะแล้ว! เกณฑ์ BNPL กำหนดวงเงินไม่เกิน 20,000 บาท', 'TODAY Biz')).toBeNull();
    expect(off('แอสเซทไวส์ x เวิร์คพอยท์ เปิดฮอลล์คอนเสิร์ต', 'TODAY Biz')).toBeNull();
  });
  it('ราคาทองรายวันเหลือข่าวล่าสุดของวัน · บทวิเคราะห์ทองไม่เกี่ยว', () => {
    const g = (title: string, ts: number) => ({ title, ts, source: 'Thai PBS (เศรษฐกิจ)', tickers: [] });
    const r = markOffTopic([g('ราคา“ทองคำ”วันนี้ -100 บาท', 1), g('สรุปราคาทองคำ 21 ธ.ค. 2569', 5), g('“ทองคำ”เสี่ยงลงต่อ จับตาสหรัฐฯ', 2), g('ราคา "ทองคำ" วันนี้ +150 บาท', 101)], ts => (ts > 100 ? 'b' : 'a'));
    expect(r.map(x => x.off)).toEqual(['gold-repeat', null, null, null]);
  });
});
