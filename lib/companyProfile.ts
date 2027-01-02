// ข้อมูลบริษัทจาก Yahoo quoteSummary (assetProfile) — ฟังก์ชันล้วน
export interface CompanyProfile { summary: string | null; industry: string | null; website: string | null; employees: number | null; city: string | null; phone: string | null }
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim() : null);

/** ไม่มีข้อมูลที่ใช้ได้เลย → null */
export function parseProfile(json: unknown): CompanyProfile | null {
  const p = (json as { quoteSummary?: { result?: { assetProfile?: Record<string, unknown> }[] } } | null)?.quoteSummary?.result?.[0]?.assetProfile;
  if (!p) return null;
  const site = text(p.website);
  const out: CompanyProfile = {
    summary: text(p.longBusinessSummary), industry: text(p.industry), website: site && /^https?:\/\/[^\s"'<>]+$/i.test(site) ? site : null,
    employees: typeof p.fullTimeEmployees === 'number' && p.fullTimeEmployees > 0 ? p.fullTimeEmployees : null,
    city: text(p.city), phone: text(p.phone),
  };
  return Object.values(out).some(v => v != null) ? out : null;
}
