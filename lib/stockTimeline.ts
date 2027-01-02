// ส่วน "ไทม์ไลน์" ของ /stock/[ticker] — อ่านไฟล์จาก scripts/stock-timeline.mjs แล้วรวมกับปฏิทิน XD/XR/XW/XM ที่หน้าโหลดอยู่แล้ว
// ฟังก์ชันล้วน ไม่คิดสัญญาณใหม่
export type TimelineKind = 'scan' | 'stage' | 'move' | 'biglot' | 'insider' | 'capital' | 'mark' | 'earn' | 'div' | 'mgmt' | 'deal' | 'other';
export interface TimelineEvent {
  date: string;
  kind: TimelineKind;
  title: string;
  detail: string | null;
  link: string | null;
  /** XR / XW — ใช้ตัดแถวซ้ำกับปฏิทิน */
  mark: string | null;
  tone: 'up' | 'down' | null;
  /** ราคาปิดวันนั้น (ราคาดิบ) */
  price: number | null;
}
export interface Timeline { from: string | null; asOf: string | null; price: number | null; events: TimelineEvent[] }

export const KIND_LABEL: Record<TimelineKind, string> = {
  scan: 'สแกน', stage: 'Stage', move: 'ราคา', biglot: 'บิ๊กล็อต', insider: 'ผู้ถือหุ้น', capital: 'เพิ่มทุน',
  mark: 'เครื่องหมาย', earn: 'งบ', div: 'ปันผล', mgmt: 'ผู้บริหาร', deal: 'ดีล/สัญญา', other: 'อื่น ๆ',
};
export type FilterKey = 'main' | 'scan' | 'money' | 'holder' | 'capital' | 'earn' | 'news' | 'all';
/** main = ทุกหมวดยกเว้นข่าวธุรการ */
export const FILTERS: { key: FilterKey; label: string; kinds: TimelineKind[] | null }[] = [
  { key: 'main', label: 'เรื่องสำคัญ', kinds: ['scan', 'stage', 'move', 'biglot', 'insider', 'capital', 'mark', 'earn', 'div', 'mgmt', 'deal'] },
  { key: 'scan', label: 'สแกน & Stage', kinds: ['scan', 'stage'] },
  { key: 'money', label: 'ราคา & บิ๊กล็อต', kinds: ['move', 'biglot'] },
  { key: 'holder', label: 'ผู้บริหาร/รายใหญ่ซื้อขาย', kinds: ['insider'] },
  { key: 'capital', label: 'เพิ่มทุน & เครื่องหมาย', kinds: ['capital', 'mark'] },
  { key: 'earn', label: 'งบ & ปันผล', kinds: ['earn', 'div'] },
  { key: 'news', label: 'ข่าวบริษัท', kinds: ['mgmt', 'deal'] },
  { key: 'all', label: 'ทั้งหมด', kinds: null },
];

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
export const timelineUrl = (ticker: string) => `/generated/timeline/${encodeURIComponent(ticker.toUpperCase())}.json`;

/** ไฟล์ต่อหุ้น → Timeline · รูปแบบผิด = null */
export function parseTimeline(raw: unknown, ticker: string): Timeline | null {
  if (!raw || typeof raw !== 'object' || !Array.isArray((raw as { events?: unknown }).events)) return null;
  const o = raw as Record<string, unknown>;
  const events = (o.events as unknown[]).flatMap((x): TimelineEvent[] => {
    if (!x || typeof x !== 'object') return [];
    const r = x as Record<string, unknown>, date = str(r.d), title = str(r.t), kind = str(r.k), id = str(r.n);
    if (!date || !DAY.test(date) || !title || !kind || !Object.hasOwn(KIND_LABEL, kind)) return [];
    return [{
      date, title, kind: kind as TimelineKind, detail: str(r.s), mark: str(r.m), price: num(r.p),
      tone: r.x === 'up' || r.x === 'down' ? r.x : null,
      link: id && /^\d+$/.test(id) ? `https://www.set.or.th/th/market/news-and-alert/newsdetails?id=${id}&symbol=${encodeURIComponent(ticker)}` : null,
    }];
  });
  return { from: str(o.from), asOf: str(o.as_of), price: num(o.price), events };
}

export interface CalendarLike { caType: string; xDate: string; detail?: string | null }

/** รวมเครื่องหมาย XD / XR / XW / XM จากปฏิทิน · XR / XW ที่ไฟล์มีแล้ว (มีจำนวนหุ้นใหม่) ไม่ใส่ซ้ำ */
export function withCalendar(events: TimelineEvent[], rows: CalendarLike[] | null): TimelineEvent[] {
  const have = new Set(events.filter(e => e.mark).map(e => `${e.mark}|${e.date}`));
  const extra = (rows ?? []).flatMap((r): TimelineEvent[] => {
    const date = typeof r.xDate === 'string' ? r.xDate.slice(0, 10) : '';
    const key = `${r.caType}|${date}`;
    if (!DAY.test(date) || !r.caType || have.has(key)) return [];
    have.add(key);
    return [{ date, kind: r.caType === 'XD' ? 'div' : r.caType === 'XR' || r.caType === 'XW' ? 'capital' : 'other', title: `ขึ้นเครื่องหมาย ${r.caType}`, detail: r.detail || null, link: null, mark: r.caType, tone: null, price: null }];
  });
  return [...events, ...extra].sort((a, b) => b.date.localeCompare(a.date));
}

export const filterEvents = (events: TimelineEvent[], key: FilterKey): TimelineEvent[] => {
  const kinds = FILTERS.find(f => f.key === key)?.kinds;
  return kinds ? events.filter(e => kinds.includes(e.kind)) : events;
};

/** ใหม่ → เก่า รวมตามวัน */
export function groupByDay(events: TimelineEvent[]): { date: string; price: number | null; events: TimelineEvent[] }[] {
  const out: { date: string; price: number | null; events: TimelineEvent[] }[] = [];
  for (const e of events) {
    let g = out[out.length - 1];
    if (!g || g.date !== e.date) out.push(g = { date: e.date, price: null, events: [] });
    g.events.push(e);
    g.price ??= e.price;
  }
  return out;
}

/** % จากราคาปิดวันนั้นถึงราคาปิดล่าสุดในไฟล์ · วันล่าสุดเอง / ไม่มีราคา = null */
export const sincePct = (t: Pick<Timeline, 'price' | 'asOf'>, day: { date: string; price: number | null }): number | null =>
  (t.price != null && day.price != null && day.date !== t.asOf ? (t.price / day.price - 1) * 100 : null);
