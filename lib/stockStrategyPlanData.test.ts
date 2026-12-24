import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildStockInputs } from '../scripts/stock-strategy-inputs.mjs';
import { loadScanPage } from './scanPagesData';
import { overviewNPass, stockPlanFrom } from './stockStrategyPlanData';

/** ไฟล์สแกนจริงของ repo (เปลี่ยนทุกรอบ pipeline) — เทสต์เทียบ 2 หน้าจากไฟล์ชุดเดียวกัน ไม่ผูกกับค่าของวันใด */
const scan = (name: string): unknown => {
  try { return JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'scans', `${name}.json`), 'utf-8')); } catch { return null; }
};
const data = JSON.parse(JSON.stringify(buildStockInputs(scan))) as Record<string, unknown>;
const nPass = overviewNPass();
const tickers = Object.keys(data.tickers as object);

describe('/stock แผนตามกลยุทธ์ ตรงกับ /scanner และ /scan-desk ทุกหุ้น', () => {
  const scanner = loadScanPage('scanner'), desk = loadScanPage('desk');

  it('หุ้นทุกตัวใน /scanner: กลยุทธ์ที่ผ่าน สถานะ จุดเข้า จุดคัท และสูตรที่ติด เท่ากัน', () => {
    expect(scanner.rows.length).toBeGreaterThan(0);
    const diff = scanner.rows.flatMap(row => {
      const p = stockPlanFrom(data, row.ticker, nPass);
      const same = p.scannerListed
        && JSON.stringify(p.chips) === JSON.stringify(row.chips)
        && JSON.stringify(p.formulas.map(f => f.key)) === JSON.stringify(row.cross)
        && p.scanDate === scanner.scanDate;
      return same ? [] : [row.ticker];
    });
    expect(diff).toEqual([]);
  });

  it('รายชื่อที่ /stock ลิงก์ไป /scanner = รายชื่อของ /scanner พอดี', () => {
    const listed = tickers.filter(t => stockPlanFrom(data, t, nPass).scannerListed);
    expect(listed.sort()).toEqual(scanner.rows.map(r => r.ticker).sort());
  });

  it('สูตรคัดหุ้นของ /stock = /scan-desk (หุ้นที่มีในไฟล์รวม)', () => {
    const inCombined = new Set(tickers);
    const rows = desk.rows.filter(r => inCombined.has(r.ticker));
    expect(rows.length).toBeGreaterThan(0);
    const diff = rows.filter(r => JSON.stringify(stockPlanFrom(data, r.ticker, nPass).formulas.map(f => f.key)) !== JSON.stringify(r.keys)).map(r => r.ticker);
    expect(diff).toEqual([]);
    const withFormula = tickers.filter(t => stockPlanFrom(data, t, nPass).formulas.length);
    expect(withFormula.sort()).toEqual(rows.map(r => r.ticker).sort());
  });
});

describe('/stock แผนตามกลยุทธ์ — แถวตัวอย่าง', () => {
  const rows = {
    VCPX: {
      combined: { ticker: 'VCPX', price: 18.95, stage: 'S.Bull', rs_score: 97, Is_Fund: false },
      sepa: { Ticker: 'VCPX', VCP_Pivot: 19.35, VCP_ToPivot: 2.1, VCP_T: 2, VCP_Contracting: true, VCP_Stop: 18, RS_Rating: 97 },
      kell: { Ticker: 'VCPX', EMA10: 18.5, 'Dist_EMA10_%': 1 },
      breakout: { Ticker: 'VCPX', 'Box_High(Break)': 19, To_Break: '0.0%', Box_Width: '10%' },
    },
    NONE: { combined: { ticker: 'NONE', price: 5, stage: 'Bear', rs_score: 10, Is_Fund: false } },
    CHEAP: { combined: { ticker: 'CHEAP', price: 1.5, stage: 'Bull', rs_score: 90, Is_Fund: false }, kell: { Ticker: 'CHEAP' } },
  };
  const sample = { data_generated_at: '2026-12-23T11:00:00Z', tv: null, daytrade: null, tickers: rows };

  it('SEPA + VCP + Kell เป็นกลยุทธ์ · Breakout เป็นสูตรคัดหุ้น · คัทมีเฉพาะ VCP · Kell ไม่มีจุดเข้า', () => {
    const p = stockPlanFrom(sample, 'VCPX', 3);
    expect(p.chips.map(c => c.key)).toEqual(['sepa', 'vcp', 'kell']);
    expect(p.formulas).toEqual([{ key: 'breakout', label: 'Breakout' }]);
    expect(p.chips.filter(c => c.entry != null).map(c => c.key)).toEqual(['vcp']);
    expect(p.chips.filter(c => c.stop != null).map(c => [c.key, c.stop])).toEqual([['vcp', 18]]);
    expect(p.scannerListed).toBe(true);
  });
  it('ไม่ผ่านอะไร / หุ้นไม่มีในไฟล์ → ว่าง · ราคาต่ำกว่า 2 บาท มีแผนแต่ไม่ลิงก์ /scanner', () => {
    for (const t of ['NONE', 'MISSING']) expect(stockPlanFrom(sample, t, 3)).toMatchObject({ chips: [], formulas: [], scannerListed: false });
    const cheap = stockPlanFrom(sample, 'CHEAP', 3);
    expect(cheap.chips.map(c => c.key)).toEqual(['kell']);
    expect(cheap.scannerListed).toBe(false);
  });
});
