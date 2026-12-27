'use client';

// ผลย้อนหลังของ VCP (ค่าคงที่ใน lib/vcpStudy) + วิธีวัดที่แตะเปิดได้ · ไม่ใช่ช่องผลตามไฟตลาด (คนละวิธีวัดกับ Report Card)
import { useState } from 'react';
import { VCP_STUDY_HOW, VCP_STUDY_TEXT } from '@/lib/vcpStudy';

export default function VcpStudyNote() {
  const [open, setOpen] = useState(false);
  return (
    <span data-testid="vcp-study">
      <span className="text-white/90">{VCP_STUDY_TEXT}</span>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} data-testid="vcp-study-how" className="-my-3 ml-1 inline-block px-2 py-3 text-[#6fb1f5] hover:underline">ⓘ วิธีวัด</button>
      {open && <span className="mt-1 block rounded-lg border border-white/20 bg-[#1a1e28] p-3 text-white/85" data-testid="vcp-study-panel">{VCP_STUDY_HOW.map(x => <span key={x} className="block">{x}</span>)}</span>}
    </span>
  );
}
