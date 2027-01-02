// P/E และ P/BV ย้อนหลัง + ปันผลต่อหุ้นรายปี (ฟังก์ชันล้วน) · งบจาก Yahoo timeseries, ราคาจาก /api/chart
export interface Basis { from: string; eps: number | null; bvps: number | null }
export interface ValPoint { time: string; value: number }
export interface ValStats { now: number; median: number; min: number; max: number; below: number; from: string }
export interface Dividend { date: string; amount: number }

export const BASIS_TYPES = ['OrdinarySharesNumber', 'ShareIssued', 'NetIncomeCommonStockholders', 'NetIncome', 'StockholdersEquity'].flatMap(f => [`annual${f}`, `quarterly${f}`]);
type Results = { meta?: { type?: string[] }; [k: string]: unknown }[];
interface Point { asOfDate?: string; currencyCode?: string; reportedValue?: { raw?: number } }
const DAY = 86400000;
const plus = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10);

/**
 * กำไร/ทุนต่อหุ้นตามวันที่ตลาดรู้แล้ว: งบปี = สิ้นงวด + 60 วัน · งบไตรมาส = + 45 วัน (ไม่ใช้ตัวเลขก่อนประกาศ)
 * กำไร = ทั้งปี หรือรวม 4 ไตรมาสติดกัน · งบไม่ใช่บาท → [] · จำนวนหุ้นเปลี่ยนเกิน 1.5 เท่า (แตก/รวมพาร์) → ตัดช่วงก่อนหน้าทิ้ง
 */
export function buildBasis(results: Results): Basis[] {
  const s = new Map<string, Map<string, number>>();
  for (const r of results) {
    const type = r.meta?.type?.[0];
    if (!type || !BASIS_TYPES.includes(type) || !Array.isArray(r[type])) continue;
    const m = new Map<string, number>();
    for (const p of r[type] as (Point | null)[]) {
      if (!p?.asOfDate || typeof p.reportedValue?.raw !== 'number') continue;
      if (/Income|Equity/.test(type) && p.currencyCode && p.currencyCode !== 'THB') return [];
      m.set(p.asOfDate, p.reportedValue.raw);
    }
    if (m.size) s.set(type, m);
  }
  const pick = (kind: string, ...f: string[]) => f.map(x => s.get(kind + x)).find(Boolean) ?? new Map<string, number>();
  const rows: { d: string; from: string; ni: number | null; eq: number | null; sh: number }[] = [];
  for (const kind of ['annual', 'quarterly']) {
    const ni = pick(kind, 'NetIncomeCommonStockholders', 'NetIncome'), eq = pick(kind, 'StockholdersEquity'), sh = pick(kind, 'OrdinarySharesNumber', 'ShareIssued');
    const days = [...new Set([...ni.keys(), ...eq.keys()])].sort();
    days.forEach((d, i) => {
      const shares = sh.get(d);
      if (!shares || (kind === 'quarterly' && rows.some(r => r.d === d))) return;
      let profit: number | null = null;
      if (kind === 'annual') profit = ni.get(d) ?? null;
      else if (i >= 3) {
        const q = days.slice(i - 3, i + 1), span = (Date.parse(d) - Date.parse(q[0])) / DAY, v = q.map(x => ni.get(x));
        if (span > 265 && span < 285 && v.every(x => x != null)) profit = (v as number[]).reduce((a, b) => a + b, 0);
      }
      rows.push({ d, from: plus(d, kind === 'annual' || d.slice(5, 7) === '12' ? 60 : 45), ni: profit, eq: eq.get(d) ?? null, sh: shares });
    });
  }
  rows.sort((a, b) => a.d.localeCompare(b.d));
  let start = 0;
  for (let i = rows.length - 1; i > 0; i--) { const k = rows[i].sh / rows[i - 1].sh; if (k > 1.5 || k < 1 / 1.5) { start = i; break; } }
  return rows.slice(start).map(r => ({ from: r.from, eps: r.ni == null ? null : r.ni / r.sh, bvps: r.eq == null ? null : r.eq / r.sh }));
}

/** ราคา ÷ ค่าต่อหุ้นล่าสุดที่รู้ ณ วันนั้น · ขาดทุนหรือทุนติดลบ = ไม่มีจุด */
export function ratioSeries(bars: { time: string; close: number }[], basis: Basis[], key: 'eps' | 'bvps'): ValPoint[] {
  const steps = basis.filter(b => b[key] != null);
  const out: ValPoint[] = [];
  let i = -1;
  for (const b of bars) {
    while (i + 1 < steps.length && steps[i + 1].from <= b.time) i++;
    const per = i < 0 ? null : steps[i][key]!;
    if (per != null && per > 0 && b.close > 0) out.push({ time: b.time, value: b.close / per });
  }
  return out;
}

/** ต้องมีอย่างน้อย 52 สัปดาห์ และจุดล่าสุดต้องเป็นแท่งล่าสุด (ตอนนี้ขาดทุน → null) */
export function stats(p: ValPoint[], lastBar: string | undefined): ValStats | null {
  if (p.length < 52 || p[p.length - 1].time !== lastBar) return null;
  const v = p.map(x => x.value).sort((a, b) => a - b), now = p[p.length - 1].value, m = v.length >> 1;
  return { now, median: v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2, min: v[0], max: v[v.length - 1], below: (v.filter(x => x < now).length / v.length) * 100, from: p[0].time };
}

/** รวมปันผลตามปีของวัน XD · ใหม่ → เก่า */
export function dividendYears(d: Dividend[]): { year: number; total: number; times: number }[] {
  const m = new Map<number, { total: number; times: number }>();
  for (const x of d) { const y = Number(x.date.slice(0, 4)), e = m.get(y) ?? { total: 0, times: 0 }; e.total += x.amount; e.times++; m.set(y, e); }
  return [...m].map(([year, e]) => ({ year, ...e })).sort((a, b) => b.year - a.year);
}

/** ปันผลต่อหุ้นที่ขึ้น XD ใน 12 เดือนก่อน now · XD รอบเดียวกันของปีก่อนที่ยังค้างในช่วง (ห่างจากครั้งล่าสุดเกิน 335 วัน) ไม่นับซ้ำ */
export function dividend12m(d: Dividend[], now: number): { total: number; times: number } {
  const t = d.map(x => ({ at: Date.parse(x.date), amount: x.amount })).filter(x => x.at <= now && now - x.at < 365 * DAY);
  const last = Math.max(...t.map(x => x.at)), use = t.filter(x => last - x.at <= 335 * DAY);
  return { total: use.reduce((a, x) => a + x.amount, 0), times: use.length };
}

/** งบใหม่ควรมาห่างกันไม่เกินราว 110 วัน (Q3 → งบปี) · เกินนี้ = Yahoo ยังไม่อัปเดต P/E ที่คิดได้เชื่อไม่ได้ */
export const STALE_DAYS = 115;
export const basisStale = (basis: Basis[], now: number) => basis.length > 0 && now - Date.parse(basis[basis.length - 1].from) > STALE_DAYS * DAY;
