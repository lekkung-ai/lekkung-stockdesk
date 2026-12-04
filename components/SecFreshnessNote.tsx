// "ข้อมูลล่าสุด {วันที่}" + แถบเตือนของหน้า รายงาน 59-2 / 246-2
// ค่ามาจาก /api/sec/r59|r246?latest=1 (lib/secLatest.ts secFreshness · build-time summary ไม่อ่าน data/history ตอนรัน)
// 2026-11-11..12-03 ดึงจาก ก.ล.ต. ไม่ได้ (403) แต่หน้าเปิดที่ 10 พ.ย. เงียบ ๆ · ตั้งแต่ 2026-12-04 แหล่ง = สรุปผ่าน RYT9 / ข่าว SET (D+1)
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

export interface SecFreshnessInfo {
  latest: string | null;
  stale: boolean;
  staleTradingDays: number | null;
  fetchFailingSince: string | null;
}

export function secDateLabel(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${parseInt(d)} ${MONTHS[parseInt(m) - 1]} ${parseInt(y) + 543}`;
}

/** อ่านค่าจาก JSON ของ ?latest=1 · รูปไม่ตรง = null (ไม่แสดงอะไร) */
export function parseSecFreshness(j: unknown): SecFreshnessInfo | null {
  if (!j || typeof j !== 'object') return null;
  const o = j as Record<string, unknown>;
  if (typeof o.stale !== 'boolean') return null;
  const str = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  return {
    latest: str(o.latest),
    stale: o.stale,
    staleTradingDays: typeof o.staleTradingDays === 'number' ? o.staleTradingDays : null,
    fetchFailingSince: str(o.fetchFailingSince),
  };
}

export default function SecFreshnessNote({ info }: { info: SecFreshnessInfo | null }) {
  if (!info) return null;
  return (
    <div className="space-y-2" data-testid="sec-freshness">
      <p className="text-[13px] text-white/70">
        ข้อมูลล่าสุด <span className="font-semibold text-white/90">{info.latest ? secDateLabel(info.latest) : 'ไม่มี'}</span>
      </p>
      {info.stale && (
        <div role="alert" className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[13px] text-amber-300">
          {info.fetchFailingSince
            ? `ยังไม่ได้สรุปจาก ก.ล.ต. (RYT9 / SET) ตั้งแต่ ${secDateLabel(info.fetchFailingSince)} · รายการหลังวันนั้นยังไม่มีในระบบ`
            : `ไม่มีรายงานใหม่จาก ก.ล.ต. เกิน 3 วันทำการ${info.staleTradingDays != null ? ` (${info.staleTradingDays} วันทำการ)` : ''}`}
        </div>
      )}
    </div>
  );
}
