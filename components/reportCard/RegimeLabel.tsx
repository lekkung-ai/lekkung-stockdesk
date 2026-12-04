// ป้าย regime ของ Martin Luk: ชื่อไทยตัวหลัก + รหัสเดิมตัวเล็กสีจาง · tooltip = กติกาของป้ายนั้นจาก regime.rule
// regime = สภาพตลาดที่คิดจากหุ้นผู้นำ ไม่ใช่สัญญาณชอร์ต · รหัสที่ไม่รู้จัก → แสดงค่าเดิม ไม่พัง
// (ไม่มี hook / client API → ใช้ได้ทั้ง server และ client component)
import { REGIME_TH, regimeTip } from '@/lib/rcNames';

export default function RegimeLabel({ code, rule, className = '' }: { code: string | null | undefined; rule?: string | null; className?: string }) {
  if (!code) return <span className={className}>—</span>;
  const th = REGIME_TH[code];
  if (!th) return <span className={className}>{code}</span>;
  return (
    <span className={className} title={regimeTip(code, rule)} data-regime={code}>
      {th} <span className="text-[12px] font-normal text-white/40">({code})</span>
    </span>
  );
}
