'use client';

// แท็บของหน้า Overview: "หลัก" (ค่าเริ่มต้น) / "รายวัน" · จำแท็บผ่าน ?tab=daily (แบบเดียวกับ /kell /funds: Suspense + useSearchParams + router.replace)
// ย้ายบล็อกเดิมทั้งก้อนมาใส่ 2 ช่อง — ไม่แตะเนื้อหา / ตัวเลข · ทั้ง 2 แท็บ render ใน DOM (ไม่ได้ใช้ ซ่อนด้วย hidden) เพื่อให้หน้ายังเป็น static ○
import { Suspense, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { tabFromParam } from '@/lib/tabParam';

export const OV_TABS = ['main', 'daily'] as const;
export type OvTab = (typeof OV_TABS)[number];
const LABEL: Record<OvTab, string> = { main: 'หลัก', daily: 'รายวัน' };

function Panels({ active, main, daily, onSelect }: { active: OvTab; main: ReactNode; daily: ReactNode; onSelect?: (t: OvTab) => void }) {
  return (
    <div className="space-y-6">
      <div className="flex gap-1 border-b border-white/[0.07]" role="tablist" data-testid="ov-tabs">
        {OV_TABS.map(t => (
          <button
            key={t}
            role="tab"
            aria-selected={active === t}
            data-tab={t}
            onClick={() => onSelect?.(t)}
            className={`border-b-2 px-4 py-2 text-[14px] ${active === t ? 'border-[#338ced] font-semibold text-white' : 'border-transparent text-white/50 hover:text-white/80'}`}
          >
            {LABEL[t]}
          </button>
        ))}
      </div>
      <div role="tabpanel" data-testid="ov-panel-main" hidden={active !== 'main'} className="space-y-6">{main}</div>
      <div role="tabpanel" data-testid="ov-panel-daily" hidden={active !== 'daily'} className="space-y-6">{daily}</div>
    </div>
  );
}

function Inner({ main, daily }: { main: ReactNode; daily: ReactNode }) {
  const sp = useSearchParams();
  const router = useRouter();
  const active = tabFromParam(sp.get('tab'), OV_TABS, 'main');
  const select = (t: OvTab) => {
    const params = new URLSearchParams(sp.toString());
    if (t === 'main') params.delete('tab'); else params.set('tab', t);
    const qs = params.toString();
    router.replace(qs ? `/?${qs}` : '/', { scroll: false });
  };
  return <Panels active={active} main={main} daily={daily} onSelect={select} />;
}

export default function OverviewTabs({ main, daily }: { main: ReactNode; daily: ReactNode }) {
  // fallback = แท็บหลัก (หน้า static มีเนื้อหาตั้งแต่ HTML แรก)
  return (
    <Suspense fallback={<Panels active="main" main={main} daily={daily} />}>
      <Inner main={main} daily={daily} />
    </Suspense>
  );
}

