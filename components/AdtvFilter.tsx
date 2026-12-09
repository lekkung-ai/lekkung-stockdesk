'use client';

import { ADTV_URL_VALUES, adtvLabel } from '@/lib/liquidity';

/** ตัวเลือก ADTV ขั้นต่ำ (ทั้งหมด / ≥2 / ≥5 / ≥10 ลบ.) — ใช้ที่ /sepa /kell /breakout · ผูก ?adtv= ที่หน้าเรียก */
export default function AdtvFilter({
  value,
  counts,
  onChange,
  windowDays,
}: {
  value: number;
  counts: Record<number, number>;
  onChange: (min: number) => void;
  windowDays: number;
}) {
  return (
    <div
      className="flex items-center gap-1.5 flex-wrap"
      data-testid="adtv-filter"
      title={`ADTV ขั้นต่ำ (ลบ./วัน เฉลี่ย ${windowDays} วัน) · หุ้นที่ไม่มีค่า ADTV อยู่ในตัวเลือก ทั้งหมด เท่านั้น`}
    >
      <span className="text-label text-white/40">ADTV</span>
      {ADTV_URL_VALUES.map(k => (
        <button
          key={k}
          onClick={() => onChange(k)}
          data-testid={`adtv-opt-${k}`}
          aria-pressed={value === k}
          className={`px-2.5 py-1 rounded-lg text-label font-medium transition-all border ${
            value === k
              ? 'bg-[#7F77DD]/15 text-[#7F77DD] border-[#7F77DD]/30'
              : 'bg-white/[0.04] text-white/35 border-white/[0.06] hover:text-white/60'
          }`}
        >
          {adtvLabel(k)} ({counts[k] ?? 0})
        </button>
      ))}
    </div>
  );
}
