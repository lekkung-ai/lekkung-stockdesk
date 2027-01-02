import { expect, it } from 'vitest';
import { parseProfile } from './companyProfile';

const wrap = (assetProfile: object) => ({ quoteSummary: { result: [{ assetProfile }] } });
it('อ่านข้อมูลบริษัท · ลิงก์แปลกไม่เอา · ว่าง → null', () => {
  expect(parseProfile(wrap({ longBusinessSummary: ' A  b ', website: 'https://x.co.th', fullTimeEmployees: 12 }))).toMatchObject({ summary: 'A b', website: 'https://x.co.th', employees: 12 });
  expect(parseProfile(wrap({ website: 'javascript:alert(1)' }))).toBeNull();
  expect(parseProfile({ quoteSummary: { result: null } })).toBeNull();
});
