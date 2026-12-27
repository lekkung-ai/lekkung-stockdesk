// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { planMap } from '@/lib/strategyPage';
import PlanRows from './PlanRows';
import Rs7StudyNote from './Rs7StudyNote';

const rc = { winPct: 52, avgPct: 1.2, n: 100, from: '2025-01-01', to: '2026-12-01', kind: 'event' } as never;
const note = (light: '0' | '1' | null) => renderToStaticMarkup(createElement(Rs7StudyNote, { light, rc }));

describe('RS-7 ผลตามไฟ', () => {
  it('ไฟ 1 + ทุกสภาวะ คนละวิธีวัด', () => {
    const html = note('1');
    expect(html).toContain('ตลาดแบบนี้ (ไฟ 1/3): เฉลี่ย −1.8% ใน 20 วัน · 45 ครั้ง');
    expect(html).toContain('ถือ 10 วัน (คนละวิธี)');
    expect(html).not.toContain('ตัวอย่างน้อย');
  });
  it('ไฟ 0 = ป้ายตัวอย่างน้อย', () => expect(note('0')).toContain('ตัวอย่างน้อย'));
  it('ไม่รู้ไฟ = ผลรวมเท่านั้น', () => expect(note(null)).not.toContain('ตลาดแบบนี้'));
});

describe('เส้นจำกัดขาดทุนบนแถวแผน RS-7', () => {
  const row = (status: string) => {
    const chips = planMap({ sepa: [], oneil: [], kell: [], rs7: [{ ticker: 'A', pivot: 18, to_pivot: -0.003, patterns: [{ id: 1, status }] }] }, 3).get('A')!;
    return { chip: chips[0], html: renderToStaticMarkup(createElement(PlanRows, { chips, cols: '', date: null, close: 17.95, live: null })) };
  };
  it('เขียว / เหลือง = มีเส้น', () => {
    for (const [status, color] of [['BREAKOUT', 'green'], ['SETUP', 'yellow']]) {
      const { chip, html } = row(status);
      expect(chip.color).toBe(color);
      expect(chip.stop).toBeNull();
      expect(html).toContain('จำกัดขาดทุน −7% ≈');
      expect(html).toContain('16.74');
      expect(html).toContain('กันเสียหนัก ไม่ได้เพิ่มกำไร');
      expect(html).not.toContain('ยังไม่มีจุดคัท');
    }
  });
  it('เทา = ไม่มีเส้น', () => {
    const { chip, html } = row('RUNNING');
    expect(chip.color).toBe('gray');
    expect(html).not.toContain('จำกัดขาดทุน');
    expect(html).toContain('ยังไม่มีจุดคัท');
  });
});
