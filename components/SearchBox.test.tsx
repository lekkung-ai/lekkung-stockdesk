// @vitest-environment jsdom
// พิมพ์โดยไม่มี focus event (หรือพิมพ์ไว้ก่อน hydrate) รายชื่อต้องโหลดเองและผลต้องขึ้น · ไม่มีข่าวแต่ง
import { act } from 'react';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SearchBox from './SearchBox';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const INDEX = { tickers: ['PTT', 'PTTEP'], names: { PTT: 'PTT PCL' }, sectors: {} };
const fetcher = vi.fn(async (url: string) => ({ ok: true, json: async () => (url.includes('search-index') ? INDEX : { statuses: {} }) }));
vi.stubGlobal('fetch', fetcher);
let root: Root, box: HTMLElement;
afterEach(() => { act(() => root.unmount()); box.remove(); });

const mount = () => { box = document.body.appendChild(document.createElement('div')); };
const type = (value: string) => {
  const input = box.querySelector('input')!;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
};
const options = () => [...box.querySelectorAll('[role=option]')].map(e => e.textContent);

describe('SearchBox', () => {
  // ลำดับสำคัญ: รายชื่อโหลดครั้งเดียวต่อการเปิดเว็บ ข้อแรกจึงต้องเป็นข้อ hydrate
  it('มีข้อความในช่องก่อน hydrate → โหลดเองและขึ้นผล', async () => {
    mount();
    box.innerHTML = renderToString(<SearchBox />);
    box.querySelector('input')!.value = 'PTT';
    await act(async () => { root = hydrateRoot(box, <SearchBox />); });
    expect(options()).toHaveLength(2);
  });

  it('พิมพ์โดยไม่มี focus event → ผลขึ้น ไม่มีข่าว โหลดครั้งเดียว', async () => {
    mount();
    root = createRoot(box);
    await act(async () => { root.render(<SearchBox />); });
    await act(async () => { type('PTT'); });
    await act(async () => { type('PT'); });
    expect(options()).toHaveLength(2);
    expect(box.textContent).not.toContain('ข่าวล่าสุด');
    expect(fetcher.mock.calls.filter(c => String(c[0]).includes('search-index'))).toHaveLength(1);
  });
});
