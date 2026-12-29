'use client';

// "วันนี้เปลี่ยนอะไร": 4 บรรทัด SEPA / Growth / Daytrade / Market Stage — ใช้ทั้งหน้าแผนพรุ่งนี้และหน้าแรก
// รายชื่อมาจาก lib/tomorrowPlan buildScanChanges (ไม่คิดอะไรที่นี่)
import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { splitNames, type ScanChanges as Changes } from '@/lib/tomorrowPlan';

const BTN = 'inline-flex items-center rounded px-1.5 text-white/60 underline decoration-white/25 underline-offset-4 hover:text-white max-md:min-h-11 max-md:min-w-11';

function Names({ names, all = false }: { names: string[]; all?: boolean }) {
  const [open, setOpen] = useState(all);
  const { shown, more } = splitNames(names);
  const list = open ? names : shown;
  return (
    <>
      {list.map((t, i) => (
        <span key={t}>{i > 0 && ' '}<Link href={`/stock/${t}`} prefetch={false} className="font-semibold text-white/90 hover:text-white hover:underline">{t}</Link></span>
      ))}
      {!all && more.length > 0 && (
        <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} aria-label={open ? 'ย่อรายชื่อ' : `ดูอีก ${more.length} ชื่อ`} className={`${BTN} ml-1 tabular-nums`}>
          {open ? 'ย่อ' : `+${more.length}`}
        </button>
      )}
    </>
  );
}

function Part({ sign, cls, label, children }: { sign: string; cls: string; label: string; children: ReactNode }) {
  return (
    <span className="block break-words leading-relaxed">
      <span className={`font-semibold ${cls}`}>{sign} {label}</span> {children}
    </span>
  );
}

function Line({ name, href, children, testid }: { name: string; href: string | null; children: ReactNode; testid: string }) {
  return (
    <div className="border-t border-white/[0.06] py-2.5 first:border-t-0 md:grid md:grid-cols-[130px_minmax(0,1fr)] md:gap-4" data-testid={testid}>
      {href ? (
        <Link href={href} className="inline-flex items-center self-start text-[14px] font-semibold text-[#6fb1f5] hover:underline max-md:min-h-11">{name}</Link>
      ) : <span className="text-[14px] font-semibold text-white/70">{name}</span>}
      <div className="min-w-0 text-[14px] text-white/60">{children}</div>
    </div>
  );
}

const NO_DATA = 'รอบนี้ไม่มีข้อมูล';
const UP = 'text-[#5fd0a8]', DOWN = 'text-[#ff8f8d]';

function AddDrop({ v }: { v: { added: string[]; dropped: string[] } | null }) {
  if (!v) return <>{NO_DATA}</>;
  if (!v.added.length && !v.dropped.length) return <>ไม่เปลี่ยนแปลง</>;
  return (
    <>
      {v.added.length > 0 && <Part sign="+" cls={UP} label="เข้าใหม่"><Names names={v.added} /></Part>}
      {v.dropped.length > 0 && <Part sign="−" cls={DOWN} label="หลุด"><Names names={v.dropped} /></Part>}
    </>
  );
}

export default function ScanChanges({ changes }: { changes: Changes }) {
  const [dtOpen, setDtOpen] = useState(false);
  const { sepa, growth, daytrade: dt, stage } = changes;
  return (
    <div data-testid="scan-changes">
      <Line name="SEPA" href={sepa?.href ?? null} testid="change-sepa"><AddDrop v={sepa} /></Line>
      <Line name="Growth" href={growth?.href ?? null} testid="change-growth"><AddDrop v={growth} /></Line>
      <Line name="Daytrade" href={dt?.href ?? null} testid="change-daytrade">
        {!dt ? NO_DATA : !dt.added.length && !dt.dropped.length ? 'ไม่เปลี่ยนแปลง' : (
          <>
            <button type="button" onClick={() => setDtOpen(v => !v)} aria-expanded={dtOpen} className={`${BTN} -ml-1.5 tabular-nums`}>
              เข้าใหม่ {dt.added.length} · หลุด {dt.dropped.length} · {dtOpen ? 'ซ่อนชื่อ' : 'ดูชื่อ'}
            </button>
            {dtOpen && (
              <div className="mt-1">
                {dt.added.length > 0 && <Part sign="+" cls={UP} label="เข้าใหม่"><Names names={dt.added} all /></Part>}
                {dt.dropped.length > 0 && <Part sign="−" cls={DOWN} label="หลุด"><Names names={dt.dropped} all /></Part>}
              </div>
            )}
          </>
        )}
      </Line>
      <Line name="Market Stage" href={stage?.href ?? null} testid="change-stage">
        {!stage ? NO_DATA : !stage.entered.length && !stage.fell.length ? 'ไม่เปลี่ยนแปลง' : (
          <>
            {stage.entered.length > 0 && <Part sign="+" cls={UP} label="เพิ่งเริ่มฟื้นตัว"><Names names={stage.entered} /></Part>}
            {stage.fell.length > 0 && <Part sign="−" cls={DOWN} label="หลุดลงขาลง"><Names names={stage.fell} /></Part>}
          </>
        )}
      </Line>
    </div>
  );
}
