// ลิงก์ Report Card ใต้ปุ่มเลือก: ทุกปุ่มไปหน้าที่มีจริง · ยังไม่มีหน้า = ไม่มีลิงก์ · ขากลับไปปุ่มเดิม
import { existsSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SCAN_LABELS } from '@/lib/reportCard';
import { loadScanPage } from '@/lib/scanPagesData';
import { RC_HREF } from './links';
import ScanPage from './ScanPage';

const url = vi.hoisted(() => ({ query: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.query), usePathname: () => '/scanner', useRouter: () => ({ push: () => {}, replace: () => {} }) }));

const linkOf = (html: string) => /<p[^>]*data-testid="qs-about"[\s\S]*?<\/p>/.exec(html)?.[0].match(/<a[^>]*data-testid="qs-rc-link"[^>]*>/)?.[0].match(/href="([^"]+)"/)?.[1];

describe('ลิงก์ Report Card', () => {
  for (const [page, param] of [['scanner', 'strategy'], ['desk', 'filter']] as const) {
    const data = loadScanPage(page);
    const show = (q: string) => { url.query = q; return renderToStaticMarkup(<ScanPage data={data} />); };
    it(`${page}: ทุกปุ่ม ทุกมุมมอง`, () => {
      expect(linkOf(show(''))).toBe('/report-card');
      if (page === 'desk') expect(linkOf(show('filter=multi'))).toBe('/report-card');
      for (const p of data.picks) for (const view of ['', '&view=table', '&view=wall']) expect(linkOf(show(`${param}=${p.key}${view}`)), p.key).toBe(RC_HREF[p.key]);
    });
  }
  it('ทุกลิงก์มีหน้าจริง', () => {
    for (const href of Object.values(RC_HREF)) {
      const id = href.split('/').pop()!;
      expect(!!SCAN_LABELS[id] || existsSync(`app/report-card/${id}/page.tsx`), href).toBe(true);
    }
  });
});
