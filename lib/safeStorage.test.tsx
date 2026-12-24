// @vitest-environment jsdom
// เบราว์เซอร์ปิดการเก็บข้อมูล: เว็บต้องไม่พัง จำเฉพาะรอบที่เปิด · ปกติ: ข้อมูลเดิมใต้ key เดิมยังอ่านได้
import fs from 'node:fs';
import path from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const block = () => {
  for (const m of ['getItem', 'setItem'] as const) {
    vi.spyOn(Storage.prototype, m).mockImplementation(() => { throw new DOMException('blocked', 'SecurityError'); });
  }
};
beforeEach(() => { window.localStorage.clear(); vi.resetModules(); });
afterEach(() => vi.restoreAllMocks());

describe('safeStorage', () => {
  it('ปกติ: อ่าน/เขียนของจริง', async () => {
    const { readStore, writeStore } = await import('./safeStorage');
    expect(writeStore('k', 'v')).toBe(true);
    expect(window.localStorage.getItem('k')).toBe('v');
    expect(readStore('k')).toBe('v');
  });

  it('ปิด: อ่าน = null · เขียน = false แต่จำไว้ในรอบนี้ · สองชนิดไม่ปนกัน', async () => {
    block();
    const { readStore, writeStore } = await import('./safeStorage');
    expect(readStore('k')).toBeNull();
    expect(writeStore('k', 'v')).toBe(false);
    expect(readStore('k')).toBe('v');
    expect(readStore('k', 'sessionStorage')).toBeNull();
  });
});

describe('My Stocks', () => {
  it('รายการที่เก็บไว้เดิมใต้ mystocks:symbols ยังอยู่', async () => {
    window.localStorage.setItem('mystocks:symbols', '["PTT","CBG"]');
    const { loadMyStockSymbols } = await import('./myStocks');
    expect(loadMyStockSymbols()).toEqual(['PTT', 'CBG']);
  });

  it('เก็บไม่ได้: ใช้ได้ในรอบนี้ และบอกผู้ใช้ · เปิดเฉยๆ ไม่เตือน', async () => {
    block();
    const { addMyStockSymbol, isMyStock, saveMyStockSymbols } = await import('./myStocks');
    const { default: Notice } = await import('@/components/StorageNotice');
    const box = document.createElement('div');
    const root = createRoot(box);
    await act(async () => { root.render(<Notice />); });
    act(() => saveMyStockSymbols([]));
    expect(box.textContent).toBe('');
    act(() => addMyStockSymbol('ptt'));
    expect(isMyStock('PTT')).toBe(true);
    expect(box.textContent).toBe('เบราว์เซอร์นี้เก็บรายการไม่ได้');
    act(() => root.unmount());
  });
});

describe('ไม่มีใครเรียก storage ตรง', () => {
  it('ทุกจุดผ่าน lib/safeStorage', () => {
    const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
      const p = path.join(d, e.name);
      return e.isDirectory() ? walk(p) : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
    });
    const direct = ['app', 'components', 'lib', 'context'].flatMap(walk)
      .filter(f => !f.endsWith('safeStorage.ts'))
      .filter(f => /\b(localStorage|sessionStorage)\.(getItem|setItem|removeItem|clear|key)\(/.test(fs.readFileSync(f, 'utf-8')));
    expect(direct).toEqual([]);
  });
});
