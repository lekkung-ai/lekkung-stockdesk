/** ราคาสูงสุด (High) ย้อนหลัง 1 ปีจากแท่งของ /api/chart (ราคาซื้อขายจริง ไม่ปรับปันผล)
 *  แท่งไม่ครบ 1 ปี (หุ้นใหม่ / ข้อมูลขาด) = null → ผู้เรียกใช้ค่าเดิมจากไฟล์สแกน */
export function yearHigh(bars: readonly { time: string; high: number }[]): number | null {
  const last = bars.at(-1)?.time;
  if (!last) return null;
  const d = new Date(`${last}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  const from = d.toISOString().slice(0, 10);
  if (bars[0].time > from) return null;
  return Math.max(...bars.filter(b => b.time > from).map(b => b.high));
}
