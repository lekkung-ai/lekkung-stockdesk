'use client';

// ผลย้อนหลังจากการศึกษาครั้งเดียว (ค่าคงที่ใน lib/vcpStudy, lib/rs7Study) + วิธีวัดที่แตะเปิดได้
import { useState, type ReactNode } from 'react';

export default function StudyNote({ id, text, how, badge, after }: { id: string; text: string; how: string[]; badge?: string | null; after?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span data-testid={`${id}-study`}>
      <span className="text-white/90">{text}</span>
      {badge && <span className="ml-1.5 inline-block rounded border border-amber-400/50 px-1 text-amber-300" data-testid={`${id}-study-badge`}>{badge}</span>}
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} data-testid={`${id}-study-how`} className="-my-3 ml-1 inline-block px-2 py-3 text-[#6fb1f5] hover:underline">ⓘ วิธีวัด</button>
      {after}
      {open && <span className="mt-1 block rounded-lg border border-white/20 bg-[#1a1e28] p-3 text-white/85" data-testid={`${id}-study-panel`}>{how.map(x => <span key={x} className="block">{x}</span>)}</span>}
    </span>
  );
}
