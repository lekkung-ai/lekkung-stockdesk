// รายชื่อแบบย่อของช่องค้นหา: build สร้างเป็นไฟล์ static (app/search-index.json/route.ts)
// โหลดเมื่อแตะช่องค้นหาครั้งแรก — ไม่ฝังใน JS/HTML ของทุกหน้า · ไฟล์นี้ใช้ใน browser ห้าม import ข้อมูล
export interface SearchIndex {
  /** ticker ทั้งหมด เรียงแล้ว (ลำดับนี้คือลำดับผลค้นหา) */
  tickers: string[];
  names: Record<string, string>;
  /** ticker → [sector, subsector] */
  sectors: Record<string, [string, string]>;
}

export const SEARCH_INDEX_URL = '/search-index.json';

export function fuzzySearch(tickers: readonly string[], query: string, limit = 8): string[] {
  const q = query.toUpperCase();
  const startsWith: string[] = [];
  const contains: string[] = [];
  for (const t of tickers) {
    if (startsWith.length >= limit) break;
    if (t.startsWith(q)) startsWith.push(t);
    else if (t.includes(q) && contains.length < limit) contains.push(t);
  }
  return [...startsWith, ...contains].slice(0, limit);
}

/** โหลดรายชื่อไม่ได้: คำที่หน้าตาเป็นชื่อหุ้นยังกด Enter ไปหน้าหุ้นได้ */
export function typedTicker(query: string): string | null {
  const t = query.trim().toUpperCase();
  return /^[A-Z0-9&.-]{1,12}$/.test(t) && /[A-Z0-9]/.test(t) ? t : null;
}

let pending: Promise<SearchIndex> | null = null;

/** โหลดครั้งเดียวต่อการเปิดเว็บ · ล้มแล้วทิ้ง promise ให้ครั้งต่อไปลองใหม่ */
export function loadSearchIndex(fetcher: typeof fetch = fetch): Promise<SearchIndex> {
  if (!pending) {
    pending = fetcher(SEARCH_INDEX_URL)
      .then(r => {
        if (!r.ok) throw new Error(`search index ${r.status}`);
        return r.json() as Promise<SearchIndex>;
      })
      .catch(e => {
        pending = null;
        throw e;
      });
  }
  return pending;
}
