'use client';

import { useState, useEffect } from 'react';
import { CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { bangkokParts, bangkokHHMM } from '@/lib/utils';

interface PipelineStatus {
  last_run_at: string | null;
  last_success_at: string | null;
  status: 'success' | 'failure' | null;
  failed_step: string | null;
  source: 'local' | 'cloud' | null;
}

const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export function fmtThaiDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = bangkokParts(d);
  return `${p.day} ${THAI_MONTHS[p.month - 1]} ${p.year + 543} เวลา ${bangkokHHMM(d)} น.`;
}

// ─── 1. ศูนย์สุขภาพระบบ (System Health Center) ───────────────────────────────
export default function SystemHealthCenter() {
  const [status, setStatus] = useState<PipelineStatus | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/data/pipeline_status.json');
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!data || typeof data !== 'object') throw new Error();
        setStatus(data);
      } catch {
        setLoadFailed(true); // โหลดไม่ได้ = บอกว่าไม่รู้ ห้ามแต่งสถานะแทน
      }
    })();
  }, []);

  // เขียว = สำเร็จจริง · แดง = ล้มเหลว · เทา = ไม่รู้ (กำลังโหลด / โหลดไม่ได้ / ไม่มีสถานะในไฟล์)
  const tone = loadFailed ? 'unknown' : status?.status === 'success' ? 'ok' : status?.status === 'failure' ? 'fail' : 'unknown';
  const DOT = { ok: 'bg-[#1D9E75] animate-pulse', fail: 'bg-[#E24B4A] animate-pulse', unknown: 'bg-white/25' };
  const BADGE = { ok: 'bg-[#1D9E75]/15 text-[#1D9E75]', fail: 'bg-[#E24B4A]/15 text-[#E24B4A]', unknown: 'bg-white/[0.08] text-white/45' };

  return (
    <div className="bg-[#13161e] border border-white/[0.07] rounded-xl p-4 md:p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div data-testid="health-dot" data-tone={tone} className={`w-2.5 h-2.5 rounded-full ${DOT[tone]}`} />
          <h2 className="text-[14px] font-bold text-white">ศูนย์สุขภาพระบบ (Pipeline Health)</h2>
        </div>
        <span className="text-[11px] text-white/30">อัปเดตข้อมูลอัตโนมัติ</span>
      </div>

      {loadFailed ? (
        <p className="text-[12px] text-white/30">ไม่สามารถโหลดข้อมูล pipeline_status.json ได้</p>
      ) : !status ? (
        <p className="text-[12px] text-white/30">กำลังโหลดสถานะระบบ...</p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.05]">
            <span className="text-[10px] uppercase font-semibold text-white/30 block mb-1">สถานะ Pipeline</span>
            <div className="flex items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-bold ${
                BADGE[tone]
              }`}>
                {tone === 'ok' ? <CheckCircle2 size={13} /> : tone === 'fail' ? <XCircle size={13} /> : <AlertTriangle size={13} />}
                {tone === 'ok' ? 'ปกติ (Healthy)' : tone === 'fail' ? `ล้มเหลว (${status.failed_step || 'Unknown'})` : 'ไม่ทราบสถานะ'}
              </span>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.05]">
            <span className="text-[10px] uppercase font-semibold text-white/30 block mb-1">รันล่าสุด (Last Run)</span>
            <span className="text-[12px] font-semibold text-white/80">{fmtThaiDateTime(status.last_run_at)}</span>
          </div>

          <div className="p-3 rounded-lg bg-white/[0.03] border border-white/[0.05]">
            <span className="text-[10px] uppercase font-semibold text-white/30 block mb-1">สำเร็จล่าสุด (Last Success)</span>
            <span className="text-[12px] font-semibold text-white/80">{fmtThaiDateTime(status.last_success_at)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
