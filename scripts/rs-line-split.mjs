// แยก data/scans/rs_line.json (data_engine build_rs_line.py) เป็นไฟล์ต่อหุ้นสำหรับ components/RsLineChart
// อ่านได้ 2 รูปแบบ:
//   format 2 (ปัจจุบัน): ต่อหุ้น { e, rs: [int], ma: [int] } · ค่าจริง = ตัวเลข × 10^-e
//   แบบเดิม (ไม่มี e):   ต่อหุ้น { rs: [float], ma: [float] }
// ผลต่อหุ้น: { generated_at, as_of, ma_window, points: [[date, rs, ma|null], ...] } (ค่าจริงทศนิยม · ไม่คิดสูตรใหม่)
// ทบทวนตอน refactor: RS line

const fin = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const TICKER = /^[A-Z0-9&.\-]+$/i;

/** ค่า × 10^-e แล้วปัด 6 หลักนัยสำคัญ (ตัดเศษทศนิยมลอย เช่น 0.012990000000000002) */
function unscale(v, e) {
  const x = fin(v);
  if (x == null) return null;
  if (!e) return x;
  return Number((x * 10 ** -e).toPrecision(6));
}

/** rs_line.json → Map(ticker → ไฟล์ต่อหุ้น) · ไฟล์ไม่มี / รูปแบบผิด → Map ว่าง */
export function splitRsLine(raw) {
  const out = new Map();
  const dates = raw && Array.isArray(raw.dates) ? raw.dates : null;
  const tk = raw && raw.tickers && typeof raw.tickers === 'object' && !Array.isArray(raw.tickers) ? raw.tickers : null;
  if (!dates || !tk) return out;
  for (const [t, s] of Object.entries(tk)) {
    if (!TICKER.test(t) || !s || !Array.isArray(s.rs)) continue;
    const e = Number.isInteger(s.e) ? s.e : 0;
    const ma = Array.isArray(s.ma) ? s.ma : [];
    const points = [];
    dates.forEach((d, i) => {
      const r = unscale(s.rs[i], e);
      if (r != null && r > 0) points.push([d, r, unscale(ma[i], e)]);
    });
    if (!points.length) continue;
    out.set(t.toUpperCase(), {
      generated_at: raw.generated_at ?? null, as_of: raw.as_of ?? null, ma_window: raw.ma_window ?? null, points,
    });
  }
  return out;
}
