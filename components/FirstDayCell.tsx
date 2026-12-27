import { shortThaiDate, type FirstDay } from '@/lib/firstDay';

// "จากวันแรก" column shared by /lekkung /sepa /kell /breakout /oneil.
// The math lives in lib/firstDay.ts; this file only holds the cell and the tooltip
// so the five tables cannot drift apart.

export const FIRST_DAY_TIP =
  'เทียบราคาปิดวันแรกที่ติดสแกนในไม้นี้ · Report Card วัดจากราคาปิดวันถัดไป (ซื้อได้จริงหลังเห็นสแกน) ตัวเลขจึงต่างกันเล็กน้อย';

/** ticker -> start date + close of the current setup, from the history module the page already bundles. */
export { buildFirstDayMap } from '@/lib/firstDayMap';

export default function FirstDayCell({ first, pct }: { first: FirstDay | null; pct: number | null }) {
  if (first == null || pct == null) {
    return <span className="text-white/30" title="ไม้นี้เริ่มก่อนช่วงข้อมูลย้อนหลัง 90 วัน หรือไม่มีราคาวันแรก">—</span>;
  }
  // ปัดแล้วเป็น 0.0 = "0.0%" สีกลาง ไม่มีเครื่องหมาย (ไม่ให้ขึ้น -0.0% / +0.0%)
  const rounded = Number(pct.toFixed(1)) || 0;
  const color = rounded > 0 ? 'text-[#00a888]' : rounded < 0 ? 'text-[#e76624]' : 'text-white/60';
  return (
    <div className="flex flex-col items-end leading-tight">
      <span className={`font-semibold ${color}`}>{(rounded > 0 ? '+' : '') + rounded.toFixed(1) + '%'}</span>
      <span className="text-label text-white/40">เจอ {shortThaiDate(first.date)} · {first.price.toFixed(2)}</span>
    </div>
  );
}
