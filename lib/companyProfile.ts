// ข้อมูลบริษัทจาก Yahoo quoteSummary (assetProfile) — ฟังก์ชันล้วน
export interface CompanyProfile { summary: string | null; industry: string | null; website: string | null; employees: number | null; city: string | null; phone: string | null; officers: Officer[]; insidersPct: number | null; institutionsPct: number | null }
export interface Officer { name: string; title: string; born: number | null }
const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.replace(/\s+/g, ' ').trim() : null);

/** ไม่มีข้อมูลที่ใช้ได้เลย → null */
export function parseProfile(json: unknown): CompanyProfile | null {
  const r = (json as { quoteSummary?: { result?: { assetProfile?: Record<string, unknown>; majorHoldersBreakdown?: Record<string, { raw?: number } | undefined> }[] } } | null)?.quoteSummary?.result?.[0];
  const p = r?.assetProfile, h = r?.majorHoldersBreakdown;
  if (!p) return null;
  const pct = (v: { raw?: number } | undefined) => (typeof v?.raw === 'number' && v.raw > 0 && v.raw <= 1 ? v.raw * 100 : null);
  const officers = (Array.isArray(p.companyOfficers) ? p.companyOfficers as Record<string, unknown>[] : []).flatMap(o => {
    const name = text(o?.name), title = text(o?.title);
    return name && title ? [{ name, title, born: typeof o.yearBorn === 'number' ? o.yearBorn : null }] : [];
  }).slice(0, 12);
  const site = text(p.website);
  const out: CompanyProfile = {
    summary: text(p.longBusinessSummary), industry: text(p.industry), website: site && /^https?:\/\/[^\s"'<>]+$/i.test(site) ? site : null,
    employees: typeof p.fullTimeEmployees === 'number' && p.fullTimeEmployees > 0 ? p.fullTimeEmployees : null,
    city: text(p.city), phone: text(p.phone), officers, insidersPct: pct(h?.insidersPercentHeld), institutionsPct: pct(h?.institutionsPercentHeld),
  };
  return Object.values(out).some(v => (Array.isArray(v) ? v.length > 0 : v != null)) ? out : null;
}
