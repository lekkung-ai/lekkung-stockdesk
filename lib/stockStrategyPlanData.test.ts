import { describe, expect, it } from 'vitest';
import { chipsFromTickerRow } from './stockStrategyPlanData';
import { buildRows, nextStepText } from './quantScanner';
import { inputsFromRaw } from './quantScannerInputs';

// แถวจริงของ data/generated/stock_strategy_inputs.json รอบสแกน 8 ธ.ค. 2026 (คัดลอกมา ไม่อ่านไฟล์)
const ROWS: Record<string, Record<string, unknown>> = {
  RJH: {
    combined: { ticker: 'RJH', price: 18.95, stage: 'S.Bull', rs_score: 97, Is_Fund: false },
    marketStage: { Ticker: 'RJH', 'ADTV(MB)': 6.2 },
    sepa: { Ticker: 'RJH', VCP_Pivot: 19.35, VCP_ToPivot: 2.1, VCP_T: 0, VCP_Contracting: false, RS_Rating: 97, '%_From_High': '-3.74%' },
    kell: { Ticker: 'RJH' }, lekkung: { Ticker: 'RJH' }, ppbp: { Ticker: 'RJH' },
  },
  CPALL: {
    combined: { ticker: 'CPALL', price: 51.25, stage: 'S.Bull', rs_score: 79, Is_Fund: false },
    marketStage: { Ticker: 'CPALL', 'ADTV(MB)': 2073.4 },
    kell: { Ticker: 'CPALL' },
    rs7: { ticker: 'CPALL', patterns: [{ id: 1, key: 'PREDICTIVE', status: 'SETUP' }], pivot: 51.5, to_pivot: -0.0049 },
    breakout: { Ticker: 'CPALL', 'Box_High(Break)': 51.25, To_Break: '0.0%', Box_Width: '21.3%' },
  },
  CPAXT: {
    combined: { ticker: 'CPAXT', price: 16.45, stage: 'Accumulation', rs_score: 76, Is_Fund: false },
    marketStage: { Ticker: 'CPAXT', 'ADTV(MB)': 153.2 },
    breakout: { Ticker: 'CPAXT', 'Box_High(Break)': 16.45, To_Break: '0.0%', Box_Width: '17.5%' },
  },
  OSP: {
    combined: { ticker: 'OSP', price: 21.6, stage: 'S.Bull', rs_score: 94, Is_Fund: false },
    marketStage: { Ticker: 'OSP', 'ADTV(MB)': 240.2 },
    sepa: { Ticker: 'OSP', VCP_Pivot: null, VCP_ToPivot: null, VCP_T: 0, VCP_Contracting: null, RS_Rating: 94, '%_From_High': '-0.23%' },
    rs7: { ticker: 'OSP', patterns: [{ id: 4, key: 'SORE_THUMB', status: 'WATCH' }], pivot: 21.15, to_pivot: 0.0213 },
    ppbp: { Ticker: 'OSP' },
  },
  PTT: {
    combined: { ticker: 'PTT', price: 38.4, stage: 'Warning', rs_score: 76, Is_Fund: false },
    marketStage: { Ticker: 'PTT', 'ADTV(MB)': 3513 },
  },
};

const summary = (t: string) => chipsFromTickerRow(t, ROWS[t]).map(c => `${c.key}:${c.color}`);

describe('/stock Kell — ฟิลด์ Signal / EMA10 / Dist_EMA10_% จากแถว oliver_kell.json', () => {
  const row = (kell: Record<string, unknown>) => ({ ...ROWS.CPALL, kell: { Ticker: 'CPALL', ...kell } });
  it('Kell เทาทุก Signal · จุดเข้า EMA10 · ชื่อ Signal ในสถานะ · Status 🔥 ไม่มีผล', () => {
    const g = chipsFromTickerRow('CPALL', row({ Signal: 'EMAC Buy', Status: '🔥 Leader Ready', EMA10: 51.1, 'Dist_EMA10_%': 0.3 })).find(c => c.key === 'kell')!;
    expect(g).toMatchObject({ color: 'gray', status: 'EMAC Buy', entry: 51.1, distNote: 'ห่าง EMA ใกล้สุด 0.30%' });
    const y = chipsFromTickerRow('CPALL', row({ Signal: 'Trend Riding', Status: '🔥 Leader Ready', EMA10: 51.1, 'Dist_EMA10_%': 0.3 })).find(c => c.key === 'kell')!;
    expect(y).toMatchObject({ color: 'gray', status: 'Trend Riding' });
    const n = chipsFromTickerRow('CPALL', row({ Status: '🔥 Leader Ready', EMA10: 51.1 })).find(c => c.key === 'kell')!;
    expect(n.color).toBe('gray');
  });
});

describe('/stock แผนตามกลยุทธ์ — แถวจริง 8 ธ.ค.', () => {
  it('RJH: PPBP เขียว + SEPA รอฐาน + Kell เทา + Lekkung น้ำเงิน', () => {
    expect(summary('RJH')).toEqual(['sepa:gray', 'kell:gray', 'lekkung:blue', 'ppbp:green']);
    const sepa = chipsFromTickerRow('RJH', ROWS.RJH)[0];
    expect(sepa.entry).toBe(19.35);
    expect(nextStepText(sepa)).toBe('รอทะลุ pivot 19.35');   // ราคาปิด 18.95 ยังต่ำกว่า pivot
    expect(sepa.stop ?? null).toBeNull();                       // ไฟล์ 8 ธ.ค. ยังไม่มี VCP_Stop
  });
  it('CPALL: Kell เทา (อยู่ใน oliver_kell.json แม้ RS 79 < 90) + RS-7 ฐานพร้อม เหลือง · Breakout กรอบ 21.3% ไม่นับ', () => {
    expect(summary('CPALL')).toEqual(['kell:gray', 'rs7:yellow']);
    expect(nextStepText(chipsFromTickerRow('CPALL', ROWS.CPALL)[1])).toBe('ใกล้ pivot');
  });
  it('CPAXT: Breakout BROKE เขียว จุดเข้า Box_High', () => {
    const [c] = chipsFromTickerRow('CPAXT', ROWS.CPAXT);
    expect(summary('CPAXT')).toEqual(['breakout:green']);
    expect(c.entry).toBe(16.45);
    expect(nextStepText(c)).toBe('เบรกกรอบวันนี้');
  });
  it('OSP: SEPA เทา + RS-7 เทา + PPBP เหลือง (สัญญาณวันนี้ แต่ไม่ผ่าน Lekkung)', () => {
    expect(summary('OSP')).toEqual(['sepa:gray', 'rs7:gray', 'ppbp:yellow']);
  });
  it('PTT: ไม่ผ่านกลยุทธ์ใด → [] · แถวหาย / ผิดรูป → []', () => {
    expect(chipsFromTickerRow('PTT', ROWS.PTT)).toEqual([]);
    expect(chipsFromTickerRow('XXX', undefined)).toEqual([]);
    expect(chipsFromTickerRow('XXX', 'junk')).toEqual([]);
  });
  it('ป้ายตรงกับ /scanner (buildRows จากไฟล์รวม) ทุกตัว', () => {
    const all = Object.values(ROWS);
    const pick = (k: string) => all.flatMap(r => (r[k] ? [r[k]] : []));
    const rows = buildRows(inputsFromRaw({
      combined: pick('combined'), marketStage: pick('marketStage'), sepa: pick('sepa'), kell: pick('kell'),
      rs7Stocks: pick('rs7'), breakout: pick('breakout'), lekkung: pick('lekkung'), ppbp: pick('ppbp'),
    }, { isFund: () => false, subsectorOf: () => null }));
    for (const t of Object.keys(ROWS)) {
      expect(chipsFromTickerRow(t, ROWS[t])).toEqual(rows.find(r => r.ticker === t)?.chips ?? []);
    }
  });
});
