// คลังหัวข้อข่าวสำหรับค้นด้วยคำ (/news?tab=search) → public/generated/news-index/<YYYY-MM>.json + months.json
// แถว = [หัวข้อ, ลำดับแหล่งใน sources, ts เป็นนาที, ลิงก์ หรือเลขข่าว SET, ticker ของข่าว SET]
const MONTH = ts => new Date(ts + 7 * 3600000).toISOString().slice(0, 7);
const SET_LINK = /^https:\/\/www\.set\.or\.th\/th\/market\/news-and-alert\/newsdetails\?id=(\d+)(?:&|$)/;
const BASE = { 'TODAY Biz': 'https://workpointtoday.com' }; // ฟีดนี้ให้ลิงก์แบบไม่มีโดเมน

/** days = [[วัน, เนื้อ news.json]] → Map(เดือน → { sources, rows ใหม่→เก่า }) */
export function buildNewsIndex(days) {
  const seen = new Set(), months = new Map();
  for (const [, raw] of days) {
    const list = Array.isArray(raw) ? raw : raw?.items;
    for (const it of Array.isArray(list) ? list : []) {
      const title = typeof it?.title === 'string' ? it.title.replace(/\s+/g, ' ').trim() : '';
      let link = typeof it?.link === 'string' ? it.link : '';
      if (link.startsWith('/') && BASE[it.source]) link = BASE[it.source] + link;
      if (!title || !/^https?:\/\//.test(link) || !(it.ts > 0) || seen.has(link)) continue;
      seen.add(link);
      const key = MONTH(it.ts), m = months.get(key) ?? { sources: [], rows: [] };
      months.set(key, m);
      let s = m.sources.indexOf(it.source);
      if (s < 0) s = m.sources.push(it.source) - 1;
      const row = [title, s, Math.round(it.ts / 60000), link.match(SET_LINK)?.[1] ?? link];
      if (typeof it.tickerHint === 'string' && it.tickerHint) row.push(it.tickerHint);
      m.rows.push(row);
    }
  }
  for (const m of months.values()) m.rows.sort((a, b) => b[2] - a[2]);
  return months;
}
