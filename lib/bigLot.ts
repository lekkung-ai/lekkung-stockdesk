// Big Lot ของหุ้นหนึ่งตัวย้อนหลังรายวัน: "วันนั้นไม่มีรายการ" (volume 0) ต่างจาก "โหลดวันนั้นไม่ได้" (volume null)

export interface BigLotRow {
  symbol: string;
  /** null = ต้นทางไม่ได้ให้จำนวนรายการมา */
  transactions: number | null;
  volume: number;
  value: number;
  avgPrice: number;
}

export interface BigLotDay {
  date: string;
  volume: number | null;
  row?: BigLotRow;
}

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** แถวของหุ้นในไฟล์รายวัน (รูปแบบ rows หรือแบบเก่า set/mai) · ไม่มีรายการ = undefined */
function findRow(json: Json, symbol: string): BigLotRow | undefined {
  if (Array.isArray(json.rows)) return json.rows.find((r: Json) => r.symbol.toUpperCase() === symbol);
  for (const market of [json.set, json.mai]) {
    const found = market?.rows?.find((x: Json) => String(Object.values(x)[0] ?? '').toUpperCase() === symbol);
    if (found) {
      const vals = Object.values(found) as string[];
      return {
        symbol: vals[0],
        transactions: null,
        volume: parseInt(String(vals[1] || '0').replace(/,/g, ''), 10) * 1000,
        value: parseFloat(String(vals[2] || '0').replace(/,/g, '')),
        avgPrice: parseFloat(String(vals[3] || '0').replace(/,/g, '')),
      };
    }
  }
  return undefined;
}

export async function loadBigLotDay(date: string, symbol: string, cache: Map<string, Json>, fetcher: typeof fetch = fetch): Promise<BigLotDay> {
  const failed: BigLotDay = { date, volume: null };
  try {
    let json = cache.get(date);
    if (!json) {
      // default cache mode: a dated snapshot is only replaced by a deploy, so the browser
      // can revalidate it (304) instead of re-downloading
      const res = await fetcher(`/data/history/${date}/biglot.json`);
      if (res.ok) {
        json = await res.json();
      } else {
        // no snapshot file yet (e.g. a date only the RSS list knows): ask the API for that
        // exact day; it answers with the latest day when it doesn't have the one asked for
        const apiRes = await fetcher(`/api/settrade/biglot?date=${date}`);
        const apiJson = apiRes.ok ? await apiRes.json() : null;
        if (!apiJson || apiJson.date !== date || !Array.isArray(apiJson.rows)) return failed;
        json = apiJson;
      }
      if (!json || !(Array.isArray(json.rows) || json.set || json.mai)) return failed;
      cache.set(date, json);
    }
    const row = findRow(json, symbol);
    return { date, volume: row ? row.volume : 0, row };
  } catch {
    return failed;
  }
}

/** สรุปเฉพาะวันที่โหลดได้ · โหลดไม่ได้เลย = ยอดรวม/เฉลี่ยเป็น null */
export function summarizeBigLot(days: BigLotDay[]) {
  const loaded = days.filter((d): d is BigLotDay & { volume: number } => d.volume != null);
  const total = loaded.length ? loaded.reduce((s, d) => s + d.volume, 0) : null;
  return {
    counted: loaded.length,
    failed: days.length - loaded.length,
    total,
    average: total == null ? null : total / loaded.length,
    active: loaded.filter(d => d.volume > 0),
    max: Math.max(...loaded.map(d => d.volume), 1),
  };
}
