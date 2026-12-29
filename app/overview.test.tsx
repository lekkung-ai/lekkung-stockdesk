// หน้าแรกกับหน้าแผนพรุ่งนี้ต้องใช้จำนวนเดียวกัน · ไฟล์ข้อมูลหาย → ทั้งสองหน้ายังเปิดได้
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const files = vi.hoisted(() => ({ missing: false }));
vi.mock('@/lib/quantScannerFiles', async orig => {
  const real = await orig<typeof import('@/lib/quantScannerFiles')>();
  return { ...real, readJsonFile: (p: string) => (files.missing ? null : real.readJsonFile(p)) };
});
import TomorrowPlanPage from './daily-report/page';
import OverviewPage from './page';

const text = (el: React.ReactElement) => renderToString(el).replace(/<!-- -->/g, '');
afterEach(() => { files.missing = false; });

describe('หน้าแรก ↔ แผนพรุ่งนี้', () => {
  it('"ใกล้จุดเข้า N ตัว" ตรงกัน', () => {
    const plan = /data-testid="plan-count">(\d+)</.exec(text(<TomorrowPlanPage />))![1];
    expect(text(<OverviewPage />)).toContain(`ใกล้จุดเข้า ${plan} ตัว`);
  });

  it('ไม่มีไฟล์ข้อมูลก็ยังเปิดได้และบอกว่าไม่มี', () => {
    files.missing = true;
    const home = text(<OverviewPage />);
    expect(home).toContain('ยังโหลดข่าวบริษัทไม่ได้');
    expect(home).toContain('รอบนี้ไม่มีข้อมูล');
    expect(home).toContain('Market Structure');
    expect(text(<TomorrowPlanPage />)).toContain('ยังไม่มีข้อมูลสแกน');
  });
});
