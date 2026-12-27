// ช่องของ VCP ที่ใช้ทั้งตาราง SEPA และตาราง VCP ใน /scanner
import { isVolumeDry, READY_MAX_TO_PIVOT, toNum, vcpFootprint, vcpTooltip, type SepaTierFields } from '@/lib/sepaTier';

export function VcpCell({ row }: { row: SepaTierFields }) {
  const fp = vcpFootprint(row);
  if (!fp) return <span className="text-meta">—</span>;
  return (
    <div className="whitespace-nowrap leading-tight" title={vcpTooltip(row) ?? undefined}>
      <div className="tabular-nums">{fp}</div>
      {isVolumeDry(row) && <div className="text-label text-[#1D9E75]">✓ วอลุ่มแห้ง</div>}
    </div>
  );
}

export function ToPivotCell({ value }: { value: unknown }) {
  const v = toNum(value);
  if (v == null) return <span className="text-meta">—</span>;
  if (v < 0) return <span className="text-[#EF9F27]" title="ราคาผ่าน pivot แล้ว">{v.toFixed(1)}%</span>;
  return <span className={v <= READY_MAX_TO_PIVOT ? 'text-[#1D9E75]' : 'text-white/60'} title={`ราคาต่ำกว่า pivot ${v.toFixed(1)}%`}>{v.toFixed(1)}%</span>;
}
