// @vitest-environment jsdom
// โหลดสถานะไม่ได้ / ไม่มีสถานะ ต้องไม่ขึ้น "ปกติ" และจุดต้องไม่เขียว
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SystemHealthCenter from './SystemHealthCenter';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => vi.unstubAllGlobals());

async function render(fetcher: () => Promise<unknown>) {
  vi.stubGlobal('fetch', vi.fn(fetcher));
  const box = document.createElement('div');
  const root = createRoot(box);
  await act(async () => { root.render(<SystemHealthCenter />); });
  const out = { text: box.textContent ?? '', tone: box.querySelector('[data-testid=health-dot]')!.getAttribute('data-tone') };
  act(() => root.unmount());
  return out;
}
const ok = (body: unknown) => async () => ({ ok: true, json: async () => body });
const base = { last_run_at: '2026-01-05T11:00:00Z', last_success_at: '2026-01-05T11:00:00Z', failed_step: null, source: 'cloud' };

describe('ศูนย์สุขภาพระบบ', () => {
  it.each([
    ['เน็ตล่ม', async () => { throw new Error('offline'); }],
    ['404', async () => ({ ok: false })],
    ['ไฟล์ว่าง', ok(null)],
  ])('%s → บอกว่าโหลดไม่ได้ จุดเทา', async (_, f) => {
    const r = await render(f);
    expect(r.text).toContain('ไม่สามารถโหลดข้อมูล pipeline_status.json ได้');
    expect(r.text).not.toContain('ปกติ');
    expect(r.tone).toBe('unknown');
  });

  it.each([
    ['success', 'ปกติ (Healthy)', 'ok'],
    ['failure', 'ล้มเหลว', 'fail'],
    [null, 'ไม่ทราบสถานะ', 'unknown'],
  ])('status %s', async (status, text, tone) => {
    const r = await render(ok({ ...base, status }));
    expect(r.text).toContain(text);
    expect(r.tone).toBe(tone);
  });
});
