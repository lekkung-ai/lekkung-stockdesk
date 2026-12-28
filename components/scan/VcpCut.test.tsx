// @vitest-environment jsdom
// ตาราง VCP ใน /scanner: จุดคัท = ค่าในมุมมองทีละตัว (ป้ายแผนเดิม) และ VCP_Stop ของ sepa.json ทุกตัว
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import sepaFile from '@/data/scans/sepa.json';
import { px } from '@/lib/scanList';
import { loadScanPage } from '@/lib/scanPagesData';
import { vcpCut } from '@/lib/strategyPage';
import PlanRows from './PlanRows';
import ScanPage from './ScanPage';

const url = vi.hoisted(() => ({ query: '' }));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(url.query), usePathname: () => '/scanner', useRouter: () => ({ push: () => {}, replace: () => {} }) }));

const data = loadScanPage('scanner');
const stops = new Map((sepaFile as unknown as { Ticker: string; VCP_Stop?: number | null }[]).map(r => [r.Ticker, r.VCP_Stop ?? null]));
const vcp = data.rows.filter(r => r.keys.includes('vcp'));
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');
const page = (q: string) => { url.query = q; return parse(renderToStaticMarkup(createElement(ScanPage, { data }))); };

describe('จุดคัท VCP ในตาราง', () => {
  it('ทุกตัว = มุมมองทีละตัว = VCP_Stop ในไฟล์ · ไม่มีค่า = —', () => {
    const d = page('strategy=vcp&view=table&adtv=0');
    const rows = [...d.querySelectorAll('tbody tr[data-row]')];
    expect(rows.length).toBe(vcp.length);
    for (const tr of rows) {
      const r = vcp.find(x => x.ticker === tr.getAttribute('data-row'))!;
      const cell = tr.querySelector('td[data-col="cut"]')!.textContent!;
      const cut = vcpCut(r.chips);
      expect(cut?.stop ?? null, r.ticker).toBe(stops.get(r.ticker));
      if (!cut) { expect(cell, r.ticker).toBe('—'); continue; }
      expect(cell.startsWith(px(cut.stop)), r.ticker).toBe(true);
      const plan = parse(renderToStaticMarkup(createElement(PlanRows, { chips: r.chips, date: null, close: r.price, live: null, cols: '' })));
      expect(plan.body.textContent!.replace(/\s/g, ''), r.ticker).toContain(`คัท${px(cut.stop)}`);
    }
  });

  it('ปุ่มอื่นไม่มีคอลัมน์จุดคัท', () => {
    for (const q of ['view=table', 'strategy=rs7&view=table', 'strategy=sepa&view=table', 'strategy=kell&view=table']) expect(page(q).querySelector('td[data-col="cut"]'), q).toBeNull();
  });
});
