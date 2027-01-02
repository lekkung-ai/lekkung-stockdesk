import { expect, it } from 'vitest';
import { parseProfile } from './companyProfile';

const wrap = (assetProfile: object) => ({ quoteSummary: { result: [{ assetProfile }] } });
it('อ่านข้อมูลบริษัท · ลิงก์แปลกไม่เอา · ว่าง → null', () => {
  expect(parseProfile(wrap({ longBusinessSummary: ' A  b ', website: 'https://x.co.th', fullTimeEmployees: 12 }))).toMatchObject({ summary: 'A b', website: 'https://x.co.th', employees: 12 });
  expect(parseProfile(wrap({ website: 'javascript:alert(1)' }))).toBeNull();
  expect(parseProfile({ quoteSummary: { result: null } })).toBeNull();
});
it('ผู้บริหาร + สัดส่วนผู้ถือ', () => {
  const r = parseProfile({ quoteSummary: { result: [{ assetProfile: { companyOfficers: [{ name: 'Mr. A  B', title: 'CEO', yearBorn: 1965 }, { name: 'X' }] }, majorHoldersBreakdown: { insidersPercentHeld: { raw: 0.44 }, institutionsPercentHeld: { raw: 0 } } }] } });
  expect(r).toMatchObject({ officers: [{ name: 'Mr. A B', title: 'CEO', born: 1965 }], insidersPct: 44, institutionsPct: null });
});
