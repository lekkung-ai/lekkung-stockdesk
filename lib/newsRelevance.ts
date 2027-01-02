// แยก "ข่าวทั่วไป" ที่ไม่เกี่ยวกับหุ้นออกจากรายการหลักของ /news (ฟังก์ชันล้วน) — ซ่อนไว้หลังปุ่ม ไม่ลบ
// หลัก: ซ่อนเฉพาะที่ชัด ถ้าสงสัยให้แสดง · ข่าวที่พูดถึงหุ้นหรือเรื่องตลาด/นโยบายแสดงเสมอ
// (ลองกับคลังข่าว พ.ย. 2569 – 2 ม.ค. 2570: คำอย่าง "รางวัล", "PM2.5", "ของขวัญปีใหม่" เป็นข่าวบริษัทจดทะเบียนเสียส่วนใหญ่ จึงไม่ใช้)
export type OffTopic = 'lottery' | 'entertainment' | 'weather' | 'holiday' | 'politics' | 'royal' | 'crime' | 'lifestyle' | 'gold-repeat';

const GROUPS: [OffTopic, RegExp][] = [
  ['lottery', /หวย|ผลสลาก|ตรวจสลาก|สลากกินแบ่ง|ลอตเตอรี่/],
  ['entertainment', /แฟนคลับ|แฟนคอน|แฟนมีต|คอนเสิร์ต|ซิงเกิล|อัลบั้ม|เวิลด์ทัวร์|ศิลปินดัง|\[ประมวลภาพ\]|Harry Potter/],
  ['weather', /กรมอุตุ|ลมหนาว|พยากรณ์อากาศ|ค่าฝุ่น|ฝุ่นพิษ|PM ?2\.5/],
  ['holiday', /ศปถ|7 ?วันอันตราย|อันตรายปีใหม่|เมาแล้วขับ|บขส/],
  ['politics', /ฉายา(?:รัฐ|นายก|รัฐมนตรี|สภา|ส\.ส)|รักษาการเลขา/],
  ['royal', /พระราชทาน|สภากาชาด|ถวายพระพร/],
  ['crime', /บุหรี่เถื่อน|ข่าวปลอม/],
];
/** มีคำพวกนี้ = เกี่ยวกับตลาด ธุรกิจจดทะเบียน หรือนโยบายที่กระทบธุรกิจ → ไม่ซ่อน */
const MARKET = /หุ้น|ก\.ล\.ต|กลต|ตลท|ตลาดหลักทรัพย์|ดัชนี|กองทุน|บลจ?\.|โบรก|กำไร|ขาดทุน|รายได้|ปันผล|ประมูล|สัมปทาน|ดอกเบี้ย|เงินบาท|ค่าเงิน|เงินเฟ้อ|จีดีพี|GDP|IPO|ส่งออก|นำเข้า|ภาษี|น้ำมัน|ค่าไฟ|พลังงาน|ธนาคาร|แบงก์|ธปท|กนง|สินเชื่อ|คริปโต|บิตคอยน์|ทองคำ|ลงทุน|เศรษฐกิจ|มาตรการ|ค่าโดยสาร|ทางด่วน|BNPL|วงเงิน|[Bb]lockchain|บล็อกเชน|ล้านบาท|ล้าน ?บ\.|\d ?(?:พัน|หมื่น|แสน)?ล้าน(?!คน)/;
/** สำนักที่เน้นไลฟ์สไตล์และการตลาด: แสดงเฉพาะข่าวที่มีหุ้นหรือเรื่องธุรกิจ/เศรษฐกิจ */
const LIFESTYLE_SOURCES = new Set(['TODAY Biz', 'Brand Inside']);
const BUSINESS = /ธุรกิจ|โรงงาน|อุตสาหกรรม|ส่วนแบ่ง|ยอดขาย|ค้าปลีก|ค้าส่ง|รีเทล|ศูนย์การค้า|กำลังซื้อ|สาขา|อสังหา|ท่องเที่ยว|เงินฝาก|เงินออม|หนี้|ซื้อก่อน|ชิป|AI|รัฐบาล|รัฐสั่ง|ครม|กฎหมาย|คดี|ตลาด(?:รถ|สมาร์|แรงงาน|โลก|จีน|อาหาร|เครื่อง)|ผู้บริหาร|CEO|ซีอีโอ|SME|แรงงาน/;

export function offTopic(n: { title: string; source: string; tickers: readonly string[] }): OffTopic | null {
  if (n.tickers.length || MARKET.test(n.title)) return null;
  for (const [id, re] of GROUPS) if (re.test(n.title)) return id;
  return LIFESTYLE_SOURCES.has(n.source) && !BUSINESS.test(n.title) ? 'lifestyle' : null;
}

/** ราคาทองหน้าร้านรายวัน (ไม่ใช่บทวิเคราะห์ทอง) */
const GOLD_DAILY = /^(?:สรุป)?ราคา ?[“"]?ทอง(?:คำ)?[”"]? ?(?:วันนี้|เช้านี้|\d)|^ทอง(?:คำ|ไทย)?(?:เช้านี้|วันนี้|ปิดตลาด|เปิดตลาด)/;

/** ใส่เหตุผลที่ซ่อนให้ทุกข่าว (null = แสดง) · ราคาทองรายวันเหลือข่าวล่าสุดของวัน */
export function markOffTopic<T extends { title: string; source: string; tickers: readonly string[]; ts: number }>(news: T[], dayOf: (ts: number) => string): (T & { off: OffTopic | null })[] {
  const latestGold = new Map<string, number>();
  for (const n of news) if (GOLD_DAILY.test(n.title)) { const d = dayOf(n.ts); latestGold.set(d, Math.max(latestGold.get(d) ?? 0, n.ts)); }
  return news.map(n => ({ ...n, off: GOLD_DAILY.test(n.title) && n.ts < latestGold.get(dayOf(n.ts))! ? 'gold-repeat' : offTopic(n) }));
}
