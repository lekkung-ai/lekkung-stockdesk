// ค้นหัวข้อข่าวย้อนหลัง (ฟังก์ชันล้วน) · คลังจาก scripts/news-index.mjs
export interface NewsMonth { sources: string[]; rows: [string, number, number, string, string?][] }
export interface NewsHit { title: string; source: string; ts: number; link: string; ticker: string | null }

/** หัวข้อที่ค้นบ่อย: ตรงคำใดคำหนึ่งก็นับ */
export const TOPICS: { id: string; label: string; re: RegExp }[] = [
  { id: 'buyback', label: 'ซื้อหุ้นคืน', re: /ซื้อหุ้นคืน|ซื้อคืนหุ้น/ },
  { id: 'capital', label: 'เพิ่มทุน / วอร์แรนต์', re: /เพิ่มทุน|ใบสำคัญแสดงสิทธิ|วอร์แรนต์|วอแรนต์|\bPP\b|\bRO\b|หุ้นกู้แปลงสภาพ/ },
  { id: 'dividend', label: 'ปันผล', re: /ปันผล/ },
  { id: 'earnings', label: 'งบ / กำไร', re: /\(F45\)|กำไร|ขาดทุน|ผลประกอบการ|ผลการดำเนินงาน/ },
  { id: 'contract', label: 'ได้งานใหม่', re: /คว้างาน|ได้งาน|เซ็นสัญญา|ลงนามสัญญา|ชนะประมูล|รับงาน|ตุนงาน|ออเดอร์/ },
  { id: 'deal', label: 'ซื้อ–ขายกิจการ', re: /เข้าซื้อ|ซื้อกิจการ|ควบรวม|ร่วมทุน|เทนเดอร์|(?:ได้มา|จำหน่ายไป).*(?:สินทรัพย์|ทรัพย์สิน|หุ้น|ธุรกิจ)/ },
  { id: 'people', label: 'เปลี่ยนผู้บริหาร', re: /(?:ลาออก|แต่งตั้ง|เปลี่ยนแปลง).*(?:กรรมการ|ผู้บริหาร|CEO|CFO|ประธาน)/ },
  { id: 'mark', label: 'เครื่องหมายเตือน', re: /เครื่องหมาย|เพิกถอน|พักการซื้อขาย|Trading Alert|มาตรการกำกับ/ },
];

/** "ํา" (สองตัวอักษร) กับ "ำ" ต้องค้นเจอกัน */
const norm = (s: string) => s.normalize('NFC').replace(/ํา/g, 'ำ').toLowerCase();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** ทุกคำต้องตรง · คำอังกฤษ/ตัวเลขตรงทั้งคำ ("PTT" ไม่ติด "PTTEP") · คำไทยตรงบางส่วน · ว่างทั้งคู่ → null */
export function matcher(query: string, topicId: string | null): ((title: string, ticker?: string) => boolean) | null {
  const topic = TOPICS.find(t => t.id === topicId);
  const words = norm(query).split(/\s+/).filter(Boolean).slice(0, 8);
  if (!topic && words.join('').length < 2) return null;
  const tests = words.map(w => {
    if (!/^[a-z0-9&.\-]+$/.test(w)) return (t: string) => t.includes(w);
    const re = new RegExp(`(?<![a-z0-9])${esc(w)}(?![a-z0-9])`);
    return (t: string, k?: string) => k === w || re.test(t);
  });
  return (title, ticker) => {
    if (topic && !topic.re.test(title)) return false;
    const t = norm(title), k = ticker?.toLowerCase();
    return tests.every(f => f(t, k));
  };
}

export function searchMonth(m: NewsMonth, match: (title: string, ticker?: string) => boolean): NewsHit[] {
  const out: NewsHit[] = [];
  for (const [title, s, min, ref, ticker] of m.rows) {
    if (!match(title, ticker)) continue;
    const link = /^\d+$/.test(ref) ? `https://www.set.or.th/th/market/news-and-alert/newsdetails?id=${ref}${ticker ? `&symbol=${encodeURIComponent(ticker)}` : ''}` : ref;
    out.push({ title, source: m.sources[s], ts: min * 60000, link, ticker: ticker ?? null });
  }
  return out;
}
