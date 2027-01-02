// @vitest-environment jsdom
// เมนูซ้าย: ลิงก์ครบเท่าเดิม · กาง/พับ · กางเองตามหน้า · เก็บข้อมูลไม่ได้ก็ไม่พัง
import fs from 'node:fs';
import path from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import nextConfig from '../next.config';
import Sidebar from './Sidebar';

const nav = vi.hoisted(() => ({ path: '/' }));
vi.mock('next/navigation', () => ({
  usePathname: () => nav.path,
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('next/link', () => ({
  default: ({ onClick, ...props }: React.ComponentProps<'a'>) => (
    <a {...props} onClick={e => { e.preventDefault(); onClick?.(e); }} />
  ),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// ลิงก์ของเมนูก่อนจัดใหม่ (ตัด /my-stocks และหน้ากองทุนออก)
const HREFS = [
  '/', '/daily-report', '/breadth', '/sector', '/sector-flow', '/set-index/set100', '/macro',
  '/top-movers', '/top-movers/biglot', '/top-movers/r59', '/top-movers/r246', '/nvdr', '/news', '/analysts', '/earnings',
  '/calendar', '/calculator', '/knowledge', '/compare', '/report-card', '/backtest', '/survivor.html',
  '/scanner', '/scan-desk', '/rs-leaders', '/luk', '/market-stage',
  '/valuation/pe-pbv', '/valuation/dcf', '/valuation/ddm', '/settings',
];

let box: HTMLElement;
let root: Root;
const onClose = vi.fn();
const show = (path: string) => {
  nav.path = path;
  act(() => root.render(<Sidebar open desktopOpen onClose={onClose} counts={{ uptrend: 2 }} />));
};
const arrow = (name: string) =>
  box.querySelector<HTMLButtonElement>(`button[aria-label$="เมนูย่อย ${name}"]`)!;
const expanded = (name: string) => arrow(name).getAttribute('aria-expanded') === 'true';
const click = (el: Element) => act(() => { (el as HTMLElement).click(); });
const head = (href: string) => box.querySelector(`a[href="${href}"]`)!;

beforeEach(() => {
  window.localStorage.clear();
  onClose.mockClear();
  box = document.createElement('div');
  root = createRoot(box);
});
afterEach(() => { act(() => root.unmount()); vi.restoreAllMocks(); });

describe('Sidebar', () => {
  it('ลิงก์ครบเท่าเดิมทุกตัว', () => {
    show('/');
    const hrefs = new Set([...box.querySelectorAll('a')].map(a => a.getAttribute('href')));
    expect([...hrefs].sort()).toEqual([...HREFS].sort());
  });

  it('เริ่มต้นพับ · ลูกศรกาง/พับโดยลิ้นชักไม่ปิด และจำค่าไว้', () => {
    show('/');
    expect(expanded('Sector')).toBe(false);
    expect(expanded('Top Movers')).toBe(false);
    const panel = box.querySelector<HTMLElement>(`#${arrow('Sector').getAttribute('aria-controls')}`)!;
    expect(panel.hidden).toBe(true);
    click(arrow('Sector'));
    expect(expanded('Sector')).toBe(true);
    expect(panel.hidden).toBe(false);
    expect(window.localStorage.getItem('sidebarGroup:sector')).toBe('1');
    click(arrow('Sector'));
    expect(expanded('Sector')).toBe(false);
    expect(window.localStorage.getItem('sidebarGroup:sector')).toBe('0');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ค่าที่จำไว้ถูกใช้ตอนเปิดใหม่', () => {
    window.localStorage.setItem('sidebarGroup:top-movers', '1');
    show('/news');
    expect(expanded('Top Movers')).toBe(true);
    expect(expanded('Sector')).toBe(false);
  });

  it('กดชื่อหัวข้อ = กางและปิดลิ้นชัก', () => {
    show('/');
    click(head('/top-movers'));
    expect(expanded('Top Movers')).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('อยู่หน้าในกลุ่มกางเอง (รวมหน้าลึก) แต่พับได้ และหัวข้อยังมีสี', () => {
    window.localStorage.setItem('sidebarGroup:sector', '0');
    show('/sector/BANK');
    expect(expanded('Sector')).toBe(true);
    expect(expanded('Top Movers')).toBe(false);
    click(arrow('Sector'));
    expect(expanded('Sector')).toBe(false);
    expect(head('/sector').className).toContain('text-[#8b9cff]');
    show('/top-movers/r59');
    expect(expanded('Top Movers')).toBe(true);
    expect(expanded('Sector')).toBe(false);
    show('/sector-flow');
    expect(expanded('Sector')).toBe(true);
  });

  it('กลุ่มข่าว: กาง/พับ · กางเองที่ประกาศงบและปฏิทิน · หน้าหลักของกลุ่มก็กางเอง', () => {
    show('/');
    expect(expanded('ข่าว & บทวิเคราะห์')).toBe(false);
    click(arrow('ข่าว & บทวิเคราะห์'));
    expect(expanded('ข่าว & บทวิเคราะห์')).toBe(true);
    click(arrow('ข่าว & บทวิเคราะห์'));
    expect(expanded('ข่าว & บทวิเคราะห์')).toBe(false);
    for (const path of ['/earnings', '/calendar', '/news']) {
      show('/');
      if (expanded('ข่าว & บทวิเคราะห์')) click(arrow('ข่าว & บทวิเคราะห์'));
      show(path);
      expect(expanded('ข่าว & บทวิเคราะห์'), path).toBe(true);
    }
    show('/top-movers');
    expect(expanded('Top Movers')).toBe(true);
  });

  it('/my-stocks ส่งต่อไปตัวกรองหุ้นที่เก็บไว้ (ชั่วคราว)', async () => {
    expect(await nextConfig.redirects!()).toContainEqual(
      { source: '/my-stocks', destination: '/scanner?filter=saved', permanent: false },
    );
  });

  it('หน้ากองทุนเดิมส่งต่อไป /sector (ชั่วคราว) และไม่มีลิงก์เหลือในโค้ด', async () => {
    expect(await nextConfig.redirects!()).toContainEqual({ source: '/funds', destination: '/sector', permanent: false });
    const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
      const p = path.join(d, e.name);
      return e.isDirectory() ? walk(p) : /\.tsx?$/.test(e.name) ? [p] : [];
    });
    const left = ['app', 'components', 'lib', 'context'].flatMap(walk)
      .filter(f => !f.endsWith('Sidebar.test.tsx') && /\/funds\b/.test(fs.readFileSync(f, 'utf-8')));
    expect(left).toEqual([]);
  });

  it('ไม่มีชื่อหน้าเดิมเหลือในโค้ดที่ขึ้นเว็บ', () => {
    const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
      const p = path.join(d, e.name);
      return e.isDirectory() ? walk(p) : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
    });
    const left = ['app', 'components', 'lib', 'context'].flatMap(walk)
      .filter(f => /My\s+Stocks/.test(fs.readFileSync(f, 'utf-8')));
    expect(left).toEqual([]);
  });

  it('localStorage ใช้ไม่ได้: ไม่พัง กาง/พับได้', () => {
    for (const m of ['getItem', 'setItem'] as const) {
      vi.spyOn(Storage.prototype, m).mockImplementation(() => { throw new DOMException('blocked', 'SecurityError'); });
    }
    show('/');
    click(arrow('Sector'));
    expect(expanded('Sector')).toBe(true);
    click(arrow('Sector'));
    expect(expanded('Sector')).toBe(false);
  });
});
