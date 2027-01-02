// ส่วน "ไทม์ไลน์" ของ /stock/[ticker] — อ่านไฟล์จาก scripts/stock-timeline.mjs แล้วรวมกับปฏิทิน XD/XR/XW/XM ที่หน้าโหลดอยู่แล้ว
// ฟังก์ชันล้วน ไม่คิดสัญญาณใหม่
export type TimelineKind = 'scan' | 'stage' | 'move' | 'biglot' | 'insider' | 'capital' | 'mark' | 'earn' | 'div' | 'mgmt' | 'deal' | 'other' | 'press' | 'research';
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
  mark: 'เครื่องหมาย', earn: 'งบ', div: 'ปันผล', mgmt: 'ผู้บริหาร', deal: 'ดีล/สัญญา', other: 'ประกาศ SET', press: 'ข่าว', research: 'บทวิเคราะห์',
};
export type FilterKey = 'main' | 'press' | 'research' | 'set' | 'scan' | 'holder' | 'capital' | 'earn' | 'money' | 'all';
/** main = ทุกหมวดยกเว้นประกาศธุรการ (บิ๊กล็อตเล็ก ๆ รวมเป็นเดือนละแถว) · set = ทุกแถวที่มีลิงก์ประกาศ SET */
export const FILTERS: { key: FilterKey; label: string; match: (e: TimelineEvent) => boolean }[] = [
  { key: 'main', label: 'เรื่องสำคัญ', match: e => e.kind !== 'other' },
  { key: 'press', label: 'ข่าว', match: e => e.kind === 'press' },
  { key: 'research', label: 'บทวิเคราะห์', match: e => e.kind === 'research' },
  { key: 'set', label: 'ประกาศ SET', match: e => !!e.link?.includes('set.or.th/') },
  { key: 'scan', label: 'สแกน & Stage', match: e => e.kind === 'scan' || e.kind === 'stage' },
  { key: 'holder', label: 'ผู้บริหาร/รายใหญ่ซื้อขาย', match: e => e.kind === 'insider' },
  { key: 'capital', label: 'เพิ่มทุน & เครื่องหมาย', match: e => e.kind === 'capital' || e.kind === 'mark' },
  { key: 'earn', label: 'งบ & ปันผล', match: e => e.kind === 'earn' || e.kind === 'div' },
  { key: 'money', label: 'ราคา & บิ๊กล็อต', match: e => e.kind === 'move' || e.kind === 'biglot' },
  { key: 'all', label: 'ทั้งหมด', match: () => true },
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

export interface NewsLike { title: string; link: string; ts: number; source: string }
export interface ResearchLike { title: string; link: string; ts: number; broker: string | null; rating: string | null; fileUrl?: string | null }
const bkkDay = (ts: number) => new Date(ts + 7 * 3600000).toISOString().slice(0, 10);
const blank = { mark: null, tone: null, price: null } as const;
const setId = (link: string | null) => link?.match(/set\.or\.th\/.*[?&]id=(\d+)/)?.[1] ?? null;

/** รวมข่าวและบทวิเคราะห์ที่หน้าโหลดสดเข้ากับไทม์ไลน์ · ประกาศ SET ที่ไฟล์มีแล้วไม่ใส่ซ้ำ · หัวข้อเดียวกันวันเดียวกันจากหลายเว็บ = แถวเดียว */
export function withNews(events: TimelineEvent[], news: NewsLike[] | null, research: ResearchLike[] | null): TimelineEvent[] {
  const ids = new Set(events.map(e => setId(e.link)).filter(Boolean));
  const price = new Map(events.filter(e => e.price != null).map(e => [e.date, e.price]));
  const extra: TimelineEvent[] = [], press = new Map<string, { e: TimelineEvent; sources: string[] }>();
  for (const n of news ?? []) {
    if (!n.title || !(n.ts > 0)) continue;
    const date = bkkDay(n.ts), isSet = n.source.startsWith('SET') || n.link.includes('set.or.th');
    if (isSet) {
      const id = setId(n.link);
      if (id && ids.has(id)) continue;
      if (id) ids.add(id);
      extra.push({ ...blank, date, kind: 'other', title: n.title, detail: null, link: n.link });
      continue;
    }
    const key = `${date}|${n.title.replace(/\s+/g, '')}`, had = press.get(key);
    if (had) { if (!had.sources.includes(n.source)) had.sources.push(n.source); had.e.detail = had.sources.join(', '); continue; }
    const e: TimelineEvent = { ...blank, date, kind: 'press', title: n.title, detail: n.source, link: n.link };
    press.set(key, { e, sources: [n.source] });
    extra.push(e);
  }
  const seen = new Set<string>();
  for (const r of research ?? []) {
    if (!(r.ts > 0)) continue;
    const date = bkkDay(r.ts), title = r.broker && r.rating ? `${r.broker} · ${r.rating}` : r.title.replace(/\s*\|\s*บทวิเคราะห์ประจำวันที่.*$/, '');
    if (seen.has(`${date}|${title}`)) continue; // ฉบับไทย / อังกฤษของรายงานเดียวกัน
    seen.add(`${date}|${title}`);
    extra.push({ ...blank, date, kind: 'research', title, detail: r.fileUrl ? 'เปิดอ่าน PDF' : null, link: r.fileUrl || r.link });
  }
  for (const e of extra) e.price = price.get(e.date) ?? null;
  return [...events, ...extra].sort((a, b) => b.date.localeCompare(a.date));
}

/** บิ๊กล็อตตั้งแต่เท่านี้ (ล้านบาท) แสดงแยกแถวใน "เรื่องสำคัญ" */
export const BIG_BIGLOT = 100;
const biglotValue = (e: TimelineEvent) => Number(e.title.match(/([\d,]+(?:\.\d+)?)\s*ลบ/)?.[1].replace(/,/g, '') ?? NaN);
/** บิ๊กล็อตเล็ก ๆ ในเดือนเดียวกัน → แถวเดียวพร้อมยอดรวม วางที่วันล่าสุดของเดือนนั้น */
export function mergeBiglots(events: TimelineEvent[]): TimelineEvent[] {
  const small = (e: TimelineEvent) => e.kind === 'biglot' && biglotValue(e) < BIG_BIGLOT;
  const months = new Map<string, TimelineEvent[]>();
  for (const e of events) if (small(e)) { const m = e.date.slice(0, 7); months.set(m, [...(months.get(m) ?? []), e]); }
  const done = new Set<string>();
  return events.flatMap(e => {
    const list = small(e) ? months.get(e.date.slice(0, 7))! : null;
    if (!list || list.length === 1) return [e];
    const m = e.date.slice(0, 7);
    if (done.has(m)) return [];
    done.add(m);
    const days = list.map(x => Number(x.date.slice(8))), sum = list.reduce((a, x) => a + biglotValue(x), 0);
    return [{ ...e, title: `บิ๊กล็อต ${new Set(days).size} วัน รวม ${sum.toFixed(1)} ลบ.`, detail: `วันที่ ${Math.min(...days)}–${Math.max(...days)} ของเดือน · ดูรายวันที่ปุ่ม "ราคา & บิ๊กล็อต"` }];
  });
}

export const filterEvents = (events: TimelineEvent[], key: FilterKey): TimelineEvent[] => {
  const f = FILTERS.find(x => x.key === key);
  const out = f ? events.filter(f.match) : events;
  return key === 'main' ? mergeBiglots(out) : out;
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
