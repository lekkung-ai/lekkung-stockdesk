// @vitest-environment jsdom
// จากวันแรก: ปัดแล้วเป็น 0.0 = "0.0%" สีกลาง ไม่มีเครื่องหมาย
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import FirstDayCell from './FirstDayCell';

const cell = (pct: number) => new DOMParser().parseFromString(renderToStaticMarkup(createElement(FirstDayCell, { first: { date: '2026-12-01', price: 30.7 }, pct })), 'text/html').querySelector('.font-semibold')!;

describe('FirstDayCell ค่าใกล้ 0', () => {
  it.each([0, -0, 0.04, -0.04, -0.0001])('%s → 0.0%% สีกลาง', pct => {
    expect(cell(pct).textContent).toBe('0.0%');
    expect(cell(pct).className).toContain('text-white/60');
  });
  it.each([[0.06, '+0.1%', '#00a888'], [-0.06, '-0.1%', '#e76624']] as const)('%s → %s', (pct, text, color) => {
    expect(cell(pct).textContent).toBe(text);
    expect(cell(pct).className).toContain(color);
  });
});
