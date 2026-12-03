'use client';

import { useSyncExternalStore } from 'react';
import { formatThaiDate } from '@/lib/utils';
import { isScanStale, scanDateOf } from '@/lib/staleScan';

// Small "last updated" label for a data file's generated_at. Turns orange with
// "ข้อมูลไม่อัปเดต" when the data is older than the expected scan day — the same rule as
// the site-wide bar (lib/staleScan.ts: latest SET trading day after 18:45 ICT, else the
// trading day before; SET holidays skipped), so a frozen pipeline can't hide behind a fixed "today" label.

const noopSubscribe = () => () => {};

function isStale(generatedAt: string | null | undefined): boolean {
  // ไม่มีค่า / อ่านไม่ได้ = ค้าง (เหมือนเดิม) · นอกนั้นใช้กฎเดียวกับ StaleScanBar
  if (!scanDateOf(generatedAt)) return true;
  return isScanStale(generatedAt, Date.now());
}

export default function DataUpdatedBadge({ generatedAt }: { generatedAt: string | null | undefined }) {
  // Evaluated on the client only: the page is prerendered at build time, where
  // "now" would be the build's clock. Server snapshot = not stale (no flash of orange).
  const stale = useSyncExternalStore(noopSubscribe, () => isStale(generatedAt), () => false);
  const label = `อัปเดต ${formatThaiDate(generatedAt)}`;

  if (!stale) {
    return <span className="text-[11.5px] text-white/40 font-medium">{label}</span>;
  }
  return (
    <span className="text-[11.5px] font-semibold text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-md px-2 py-0.5">
      ⚠ ข้อมูลไม่อัปเดต · {label}
    </span>
  );
}
