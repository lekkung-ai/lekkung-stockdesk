// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { planMap } from '@/lib/strategyPage';
import { StrategyPlanCard } from '@/components/StockInsightCards';
import { priceLevels } from './PriceChart';
import PlanRows from './PlanRows';
import type { ScanStock } from '@/lib/scanPages';
import { vi } from 'vitest';

vi.mock('next/navigation', () => ({ useParams: () => ({ ticker: 'KGI' }) }));

const sepa = { Ticker: 'KGI', VCP_Pivot: 4.96, VCP_ToPivot: 0.8, VCP_T: 2, VCP_Contracting: true, VCP_Stop: 4.6, VCP_Footprint: '19W 11/4 2T', VCP_Weeks: 19, VCP_MaxDepth: 11.2, VCP_FinalDepth: 4.4, VCP_VolRatio: 1.06 };
const chips = planMap({ sepa: [sepa], oneil: [], kell: [], rs7: [] }, 3).get('KGI')!;
const rows = (live: number | null, close = 4.92) => renderToStaticMarkup(createElement(PlanRows, { chips, cols: '', date: '23 ธ.ค.', close, live }));

describe('ระยะถึงจุดเข้า', () => {
  it('กำกับว่าคิดจากราคาปิดวันไหน · ไม่มีราคาสด / ยังไม่ถึง = แสดงระยะ', () => {
    for (const live of [null, 4.94]) {
      const html = rows(live);
      expect(html).toContain('ราคายังต่ำกว่า 0.80% จากราคาปิด 23 ธ.ค.');
      expect(html).not.toContain('ราคาสดผ่านจุดเข้า');
    }
  });
  it('ราคาสดถึงจุดเข้าแต่ราคาปิดยังต่ำกว่า → ข้อความผ่านจุดเข้า แทนระยะ', () => {
    const html = rows(4.96);
    expect(html).toContain('ราคาสดผ่านจุดเข้า VCP 4.96 แล้ว · รอสแกนเย็นยืนยัน · ผลย้อนหลังยังไม่ดี');
    expect(html).not.toContain('0.80%');
  });
});

describe('ต่ำกว่า / เท่ากับ / สูงกว่า pivot', () => {
  const at = (VCP_ToPivot: number) => renderToStaticMarkup(createElement(PlanRows, {
    chips: planMap({ sepa: [{ ...sepa, VCP_ToPivot }], oneil: [], kell: [], rs7: [] }, 3).get('KGI')!, cols: '', date: '23 ธ.ค.', close: 4.96, live: null,
  }));
  it('ต่ำกว่า', () => expect(at(1.6)).toContain('จุดเข้าตามตำรา 4.96 · ผลย้อนหลังยังไม่ดี'));
  it('เท่ากับ', () => {
    const html = at(0);
    expect(html).toContain('ถึงจุดเข้าตามตำรา 4.96 แล้ว · ผลย้อนหลังยังไม่ดี');
    expect(html).toContain('ราคาเท่ากับจุดเข้า');
    expect(html).not.toContain('0.00%');
  });
  it('สูงกว่า = ข้อความเดิม', () => {
    const html = at(-7);
    expect(html).toContain('เลยจุดเข้า · อย่าไล่');
    expect(html).toContain('ราคาสูงกว่า 7.00%');
  });
});

describe('ประโยคฐาน VCP', () => {
  const vcp = { footprint: '19W 11/4 2T', weeks: 19, contractions: 2, contracting: true, maxDepth: 11.2, finalDepth: 4.4, volRatio: 1.06 };
  const plan = { chips, formulas: [], scannerListed: true, scanDate: '2026-12-23', close: 4.92 };
  const card = (v: typeof vcp | null) => renderToStaticMarkup(createElement(StrategyPlanCard, { plan, vcp: v, livePrice: null, isFund: false }));

  it('/scanner (ไม่มีกล่อง) คงประโยค', () => expect(rows(null)).toContain('ฐาน 19 สัปดาห์ · ย่อลึกสุด'));
  it('/stock มีกล่อง 3 ช่อง → ไม่เขียนซ้ำ ตัวเลขอยู่ในกล่องครบ', () => {
    const html = card(vcp);
    expect(html).not.toContain('ย่อลึกสุด');
    for (const t of ['19 สัปดาห์', 'ย่อ 2 ครั้ง', '11.2% → 4.4%', '1.06×']) expect(html).toContain(t);
  });
  it('ไม่มีกล่อง หรือกล่องความลึกขาดค่า → คงประโยค', () => {
    expect(card(null)).toContain('ย่อลึกสุด');
    expect(card({ ...vcp, finalDepth: null as unknown as number })).toContain('ย่อลึกสุด');
  });
});

describe('เส้นสูงสุด 52 สัปดาห์', () => {
  const s = { closes: [100, 130], chips: [], high52: 133 } as unknown as ScanStock;
  it('ค่าจากราคาปรับปันผลต้องกำกับ', () => {
    expect(priceLevels(s, k => k).map(l => [l.title, l.price])).toEqual([['สูงสุด 52 สัปดาห์', 133]]);
    expect(priceLevels({ ...s, high52Adj: true }, k => k)[0].title).toBe('สูงสุด 52 สัปดาห์ (ปรับปันผล)');
  });
});
