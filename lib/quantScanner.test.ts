import { describe, expect, it } from 'vitest';
import {
  buildRows, chipLabel, filterRows, applyExperimental, nearestEntryPct, nearestStrategy, nearestText, ppbpChip, PPBP_PASS, PPBP_NOT_PASS, tabCounts, sepaChip, cutNote, nextStepText, SEPA_NO_BASE, kellChip, KELL_NEXT, rs7Chip, breakoutChip, tabOf, compareRows,
  QS_DEFAULT_STAGES, type QsInputs, type QsRow,
} from './quantScanner';

const base = (ticker: string, o: Partial<QsInputs['base'][number]> = {}) =>
  ({ ticker, price: 10, stage: 'S.Bull', rs: 85, isFund: false, ...o });

const empty = (): QsInputs => ({ base: [], adtv: {}, subsector: {}, sepa: [], kell: [], rs7: [], breakout: [], lekkung: [], ppbp: [] });

describe('chip colours', () => {
  it('SEPA 🎯 พร้อมยิง (VCP หดตัว ≥2T, ถึง pivot 0–5%) = เหลือง', () => {
    const c = sepaChip({ Ticker: 'A', VCP_Contracting: true, VCP_T: 2, VCP_ToPivot: 4.9, VCP_Pivot: 11 });
    expect(c.color).toBe('yellow');
    expect(c.entry).toBe(11);
  });
  it('SEPA อื่น = เทา "รอฐาน" (เกิน 5%, ไม่หดตัว, ผ่าน pivot แล้ว)', () => {
    expect(sepaChip({ Ticker: 'A', VCP_Contracting: true, VCP_T: 3, VCP_ToPivot: 5.5 }).color).toBe('gray');
    expect(sepaChip({ Ticker: 'A', VCP_Contracting: false, VCP_T: 3, VCP_ToPivot: 1, VCP_Pivot: 11 }).status).toBe('รอฐาน');
    expect(sepaChip({ Ticker: 'A', VCP_Contracting: true, VCP_T: 3, VCP_ToPivot: -1 }).color).toBe('gray');
  });
  it('SEPA ไม่มี pivot → entry null', () => {
    expect(sepaChip({ Ticker: 'A', VCP_Pivot: null }).entry).toBeNull();
  });
  it('SEPA คัท = VCP_Stop จากไฟล์ · ไม่มีฟิลด์ / null = ไม่มีคัท (เว็บไม่คิดเอง)', () => {
    const withStop = sepaChip({ Ticker: 'A', VCP_Pivot: 19.69, VCP_ToPivot: 3.8, VCP_Stop: 18.3 });
    expect(withStop.stop).toBe(18.3);
    expect(cutNote(withStop)).toBe('pivot × 0.93 (ปัดตาม tick)');
    const noField = sepaChip({ Ticker: 'A', VCP_Pivot: 19.69, VCP_ToPivot: 3.8 });
    expect(noField.stop).toBeNull();
    expect(cutNote(noField)).toBe('คัทจาก pivot · รอสแกนรอบถัดไป');
    expect(sepaChip({ Ticker: 'A', VCP_Pivot: 19.69, VCP_Stop: 'x' }).stop).toBeNull();
  });
  it('SEPA ทำอะไรต่อ: ไม่มีฐาน / ต่ำกว่า pivot / ถึง-เลย pivot', () => {
    const none = sepaChip({ Ticker: 'A', VCP_Pivot: null, VCP_Stop: null });
    expect(none.status).toBe(SEPA_NO_BASE);
    expect(nextStepText(none)).toBe('ยังไม่มีฐาน');
    expect(cutNote(none)).toBe('ไม่มี pivot · ยังไม่มีคัท');
    const below = sepaChip({ Ticker: 'A', VCP_Pivot: 19.69, VCP_ToPivot: 3.8, VCP_Stop: 18.3 });
    expect(below.status).toBe('รอฐาน');
    expect(nextStepText(below)).toBe('รอทะลุ pivot 19.69');
    const readyBelow = sepaChip({ Ticker: 'A', VCP_Contracting: true, VCP_T: 2, VCP_ToPivot: 2, VCP_Pivot: 150, VCP_Stop: 139.5 });
    expect(readyBelow.color).toBe('yellow');                        // ป้ายสีไม่เปลี่ยน
    expect(nextStepText(readyBelow)).toBe('รอทะลุ pivot 150');
    expect(nextStepText(sepaChip({ Ticker: 'A', VCP_Contracting: true, VCP_T: 2, VCP_ToPivot: 0, VCP_Pivot: 11 }))).toBe('ใกล้ pivot');
    expect(nextStepText(sepaChip({ Ticker: 'A', VCP_ToPivot: -3, VCP_Pivot: 11 }))).toBe('เลยจุดเข้า · อย่าไล่');
  });
  it('RS-7 วิ่งไปแล้ว: ยังต่ำกว่า pivot ห้ามเขียน "เลยจุดเข้า"', () => {
    const next = (status: string, to_pivot: number | null) => nextStepText(rs7Chip({ ticker: 'A', pivot: 10, to_pivot, patterns: [{ id: 1, status }] } as never)!);
    for (const s of ['RUNNING', 'EXTENDED']) expect([next(s, -0.05), next(s, 0.05), next(s, null)]).toEqual(['วิ่งไปแล้ว · อย่าไล่', 'เลยจุดเข้า · อย่าไล่', 'เลยจุดเข้า · อย่าไล่']);
  });
  it('Kell: เทาทุกกรณี (EMAC Buy / Trend Riding / ไม่มี / อื่น) · ชื่อ Signal อยู่ในสถานะ · ทำอะไรต่อข้อความเดียว', () => {
    const g = kellChip({ Ticker: 'A', Signal: 'EMAC Buy', EMA10: 50.5, Dist_EMA10_Pct: 0.4 });
    expect(g).toMatchObject({ color: 'gray', status: 'EMAC Buy', entry: 50.5, entryField: 'EMA10', distNote: 'ห่าง EMA ใกล้สุด 0.40%' });
    const y = kellChip({ Ticker: 'A', Signal: 'Trend Riding', EMA10: 50.5, Dist_EMA10_Pct: 1.2 });
    expect(y).toMatchObject({ color: 'gray', status: 'Trend Riding', distNote: 'ห่าง EMA ใกล้สุด 1.20%' });
    expect(kellChip({ Ticker: 'A', EMA10: 50.5 })).toMatchObject({ color: 'gray', status: 'ผ่าน 7/7' });
    expect(kellChip({ Ticker: 'A', Signal: 'อื่น', EMA10: 50.5 }).status).toBe('ผ่าน 7/7');
    expect(kellChip().color).toBe('gray');
    for (const c of [g, y, kellChip({ Ticker: 'A' })]) {
      expect(nextStepText(c)).toBe(KELL_NEXT);
      expect(tabOf([c])).toBe('watch');
    }
    expect(KELL_NEXT).toBe('ผ่าน · ยังไม่มีจุดเข้าที่ทดสอบแล้ว');
  });
  it('Kell: ไม่มี EMA10 → จุดเข้า "—" · ไม่มี Dist → ไม่มีป้ายระยะ · เทาจึงไม่เข้าคอลัมน์ใกล้จุดเข้า', () => {
    const c = kellChip({ Ticker: 'A', Signal: 'Trend Riding', Dist_EMA10_Pct: 1.2 });
    expect(c.entry).toBeNull();
    expect(c.toEntryPct).toBeNull();
    expect(kellChip({ Ticker: 'A', Signal: 'EMAC Buy', EMA10: 9 }).distNote).toBeUndefined();
    expect(nearestText([kellChip({ Ticker: 'A', Signal: 'EMAC Buy', EMA10: 9, Dist_EMA10_Pct: 0.5 })])).toBe('ไม่มีจุดเข้า');
  });
  it('Kell ไม่เคยได้ ไม้ทดลอง (ไม่มีเขียว)', () => {
    const out = applyExperimental([kellChip({ Ticker: 'A', Signal: 'EMAC Buy', EMA10: 9 }), kellChip({ Ticker: 'B', Signal: 'Trend Riding', EMA10: 9 })], 0);
    expect(out.map(c => c.status)).toEqual(['EMAC Buy', 'Trend Riding']);
  });
  it('RS-7: ⭐ = เขียว · SETUP = เหลือง · อื่น = เทา', () => {
    const mk = (status: string) => rs7Chip({ ticker: 'A', patterns: [{ id: 1, status }], pivot: 10, to_pivot: -0.02 })!;
    for (const s of ['BREAKOUT', 'PIVOT_RECLAIM', 'BASE_BREAKOUT']) expect(mk(s).color).toBe('green');
    expect(mk('SETUP').color).toBe('yellow');
    for (const s of ['WATCH', 'REST', 'FIRST_PULLBACK', 'PIVOT_RESET', 'BASE_RESET', 'RUNNING', 'EXTENDED']) expect(mk(s).color).toBe('gray');
    expect(mk('SETUP').status).toContain('ฐานพร้อม');
    expect(mk('SETUP').toEntryPct).toBeCloseTo(2);
  });
  it('RS-7 หลายแบบ: ใช้สีที่ดีที่สุด', () => {
    const c = rs7Chip({ ticker: 'A', patterns: [{ id: 4, status: 'WATCH' }, { id: 1, status: 'SETUP' }], pivot: 1, to_pivot: 0 })!;
    expect(c.color).toBe('yellow');
  });
  it('Breakout: BROKE = เขียว · ยังไม่เบรก = เทา · กรอบ > 20% ไม่นับ', () => {
    expect(breakoutChip({ Ticker: 'A', boxHigh: 10, toBreak: 0, boxWidth: 15 })!.color).toBe('green');
    expect(breakoutChip({ Ticker: 'A', boxHigh: 10, toBreak: 1.5, boxWidth: 15 })!.color).toBe('gray');
    expect(breakoutChip({ Ticker: 'A', boxHigh: 10, toBreak: 0, boxWidth: 20.5 })).toBeNull();
    expect(breakoutChip({ Ticker: 'A', boxHigh: 10, toBreak: 10.5, boxWidth: 10 })).toBeNull();
  });
  it('tabOf: เขียว → today · เหลือง → near · เทา/น้ำเงิน → watch', () => {
    const c = (color: 'green' | 'yellow' | 'gray' | 'blue') => ({ key: 'sepa' as const, color, status: '', entry: null, entryField: null, toEntryPct: null });
    expect(tabOf([c('gray'), c('green')])).toBe('today');
    expect(tabOf([c('gray'), c('yellow')])).toBe('near');
    expect(tabOf([c('gray'), c('blue')])).toBe('watch');
  });
});

describe('chipLabel · ไม้ทดลอง', () => {
  const ch = (color: 'green' | 'yellow' | 'gray', status: string) => ({ key: 'breakout' as const, color, status });
  it('ตลาดผ่าน 0/3 → ชิปเขียวต่อท้าย "· ไม้ทดลอง" บนตัวชิป', () => {
    const [c] = applyExperimental([{ ...ch('green', 'BROKE'), entry: null, entryField: null, toEntryPct: null }], 0);
    expect(chipLabel(c)).toBe('Breakout · ไม้ทดลอง');
  });
  it('ชิปสีอื่น / ตลาดไม่ใช่ 0/3 / ไม่มี overview → ไม่ต่อท้าย', () => {
    const base = { entry: null, entryField: null, toEntryPct: null };
    expect(chipLabel(applyExperimental([{ ...ch('yellow', 'x'), ...base }], 0)[0])).toBe('Breakout');
    expect(chipLabel(applyExperimental([{ ...ch('gray', 'x'), ...base }], 0)[0])).toBe('Breakout');
    expect(chipLabel(applyExperimental([{ ...ch('green', 'BROKE'), ...base }], 1)[0])).toBe('Breakout');
    expect(chipLabel(applyExperimental([{ ...ch('green', 'BROKE'), ...base }], null)[0])).toBe('Breakout');
  });
});

describe('ใกล้จุดเข้าที่สุด', () => {
  const chip = (key: 'sepa' | 'rs7' | 'kell', color: 'green' | 'yellow' | 'gray' | 'blue', pct: number | null) =>
    ({ key, color, status: '', entry: 1, entryField: null, toEntryPct: pct });
  it('เลือกกลยุทธ์ที่ไม่ใช่เทา และ |ระยะ| เล็กสุด', () => {
    const cs = [chip('kell', 'gray', 0.1), chip('sepa', 'yellow', 3.7), chip('rs7', 'green', -0.5)];
    expect(nearestStrategy(cs)).toEqual({ key: 'rs7', pct: -0.5 });
    expect(nearestText(cs)).toBe('RS-7 -0.50%');
  });
  it('มีแต่ Kell / Lekkung Growth → ไม่มีจุดเข้า', () => {
    expect(nearestText([chip('kell', 'gray', 0.1), { ...chip('sepa', 'blue', null), key: 'lekkung' as const }])).toBe('ไม่มีจุดเข้า');
  });
  it('เทาที่มีจุดเข้า → ชื่อ + สถานะตามจริง · Breakout ใต้กรอบต่อท้ายระยะ', () => {
    const bo = breakoutChip({ Ticker: 'A', boxHigh: 10, toBreak: 4.43, boxWidth: 15 })!;
    expect(nearestText([chip('kell', 'gray', 0.1), bo])).toBe('Breakout · ยังไม่เบรกกรอบ +4.43%');
    expect(nearestText([sepaChip({ Ticker: 'A' }), kellChip({ Ticker: 'A' })])).toBe('SEPA · ยังไม่มีฐาน');
    expect(nearestText([sepaChip({ Ticker: 'A', VCP_ToPivot: -8, VCP_Pivot: 11 }), bo])).toBe('Breakout · ยังไม่เบรกกรอบ +4.43%');
    expect(nearestText([sepaChip({ Ticker: 'A', VCP_ToPivot: -2, VCP_Pivot: 11 }), bo])).toBe('SEPA · รอฐาน');
    expect(nearestText([sepaChip({ Ticker: 'A' }), { ...bo, toEntryPct: null }])).toBe('SEPA · ยังไม่มีฐาน');
  });
  it('PPBP เหลืองอย่างเดียว (ไม่มีระยะ) → ชื่อกลยุทธ์ + status เดิม', () => {
    expect(nearestText([ppbpChip(false)])).toBe('PPBP · สัญญาณวันนี้ · ยังไม่ผ่านคุณภาพ');
  });
  it('ชิดเขียว/เหลืองไม่มีระยะหลายตัว → ตัวแรกตาม STRATEGY_ORDER', () => {
    const ppbp = ppbpChip(true);
    const noDist = { key: 'kell' as const, color: 'yellow' as const, status: 'x', entry: null, entryField: null, toEntryPct: null };
    expect(nearestText([ppbp, noDist])).toBe('Kell · x');
  });
  it('มีกลยุทธ์ที่มีระยะ + PPBP → ยังเป็นระยะของกลยุทธ์นั้น', () => {
    expect(nearestText([ppbpChip(false), chip('sepa', 'yellow', 3.7)])).toBe('SEPA +3.70%');
  });
});

describe('ไม้ทดลอง', () => {
  const chips = [
    { key: 'breakout', color: 'green', status: 'BROKE', entry: 1, entryField: null, toEntryPct: 0 },
    { key: 'sepa', color: 'gray', status: 'รอฐาน', entry: null, entryField: null, toEntryPct: null },
  ] as never[];
  it('ผ่าน 0/3 → ป้ายเขียวต่อท้าย · ป้ายอื่นไม่เปลี่ยน · ไม่ลบป้าย', () => {
    const out = applyExperimental(chips, 0) as { status: string }[];
    expect(out.map(c => c.status)).toEqual(['BROKE · ไม้ทดลอง', 'รอฐาน']);
  });
  it('ผ่าน ≥ 1 หรือไม่มี overview → ไม่ต่อท้าย', () => {
    for (const n of [1, 2, 3, null, undefined]) expect((applyExperimental(chips, n) as { status: string }[])[0].status).toBe('BROKE');
  });
});

describe('buildRows', () => {
  it('PPBP อย่างเดียวไม่ขึ้นลิสต์ · PPBP + กลยุทธ์อื่น = เขียว (เข้าวันนี้)', () => {
    const inp = empty();
    inp.base = [base('ONLY'), base('BOTH')];
    inp.ppbp = ['ONLY', 'BOTH'];
    inp.lekkung = ['BOTH'];
    const rows = buildRows(inp);
    expect(rows.map(r => r.ticker)).toEqual(['BOTH']);
    expect(rows[0].tab).toBe('today');
    expect(rows[0].chips.map(c => c.key)).toEqual(['lekkung', 'ppbp']);
  });
  it('PPBP: สัญญาณวันนี้ + ผ่าน Lekkung = เขียว · ไม่ผ่าน = เหลือง · ข้อความ "ทำอะไรต่อ" ตามสี', () => {
    const inp = empty();
    inp.base = [base('Q'), base('NQ')];
    inp.sepa = [{ Ticker: 'Q' } as never, { Ticker: 'NQ' } as never];
    inp.lekkung = ['Q'];
    inp.ppbp = ['Q', 'NQ'];
    const rows = buildRows(inp);
    const ppbp = (t: string) => rows.find(r => r.ticker === t)!.chips.find(c => c.key === 'ppbp')!;
    expect(ppbp('Q').color).toBe('green');
    expect(ppbp('NQ').color).toBe('yellow');
    expect(nextStepText(ppbp('Q'))).toBe(PPBP_PASS);
    expect(nextStepText(ppbp('NQ'))).toBe(PPBP_NOT_PASS);
    expect(ppbpChip(true).status).toBe('สัญญาณวันนี้ · คุณภาพผ่าน');
    expect(ppbpChip(false).status).toBe('สัญญาณวันนี้ · ยังไม่ผ่านคุณภาพ');
    // ไม่มีแถวใน ppbp.json = ไม่มีป้าย PPBP
    const none = empty(); none.base = [base('Q')]; none.sepa = [{ Ticker: 'Q' } as never]; none.lekkung = ['Q'];
    expect(buildRows(none)[0].chips.some(c => c.key === 'ppbp')).toBe(false);
  });
  it('Kell RS < 90 (หรือไม่มี RS) ขึ้นลิสต์เป็นชิปเทา · แท็บเฝ้าดู', () => {
    const inp = empty();
    inp.base = [base('LOW', { rs: 80 }), base('NORS', { rs: null }), base('TOP', { rs: 95 })];
    inp.kell = [{ Ticker: 'LOW' }, { Ticker: 'NORS' }, { Ticker: 'TOP' }];
    const rows = buildRows(inp);
    expect(rows.map(r => r.ticker).sort()).toEqual(['LOW', 'NORS', 'TOP']);
    for (const r of rows) {
      expect(r.chips).toHaveLength(1);
      expect(r.chips[0]).toMatchObject({ key: 'kell', color: 'gray', status: 'ผ่าน · ยังไม่มีจุดเข้า' });  // อินพุตไม่มี EMA10
      expect(r.tab).toBe('watch');
    }
  });
  it('SEPA + Kell: หุ้น Kell RS < 90 ที่ผ่าน SEPA ด้วย มีชิปทั้งสอง', () => {
    const inp = empty();
    inp.base = [base('SCB', { rs: 70 })];
    inp.sepa = [{ Ticker: 'SCB' } as never];
    inp.kell = [{ Ticker: 'SCB' }];
    expect(buildRows(inp)[0].chips.map(c => c.key)).toEqual(['sepa', 'kell']);
  });
  it('ตัดกองทุน และราคา < 2 บาท', () => {
    const inp = empty();
    inp.base = [base('F', { isFund: true }), base('P', { price: 1.99 }), base('OK', { price: 2 })];
    inp.lekkung = ['F', 'P', 'OK'];
    expect(buildRows(inp).map(r => r.ticker)).toEqual(['OK']);
  });
  it('Stage อ่อนไม่ขึ้นเมื่อเปิดกรอง Stage · ขึ้นเมื่อปิด', () => {
    const inp = empty();
    inp.base = [base('WEAK', { stage: 'Bear' }), base('GOOD', { stage: 'Bull' })];
    inp.lekkung = ['WEAK', 'GOOD'];
    inp.ppbp = ['WEAK'];
    inp.adtv = { WEAK: 50, GOOD: 50 };
    const rows = buildRows(inp);
    const on = filterRows(rows, { minAdtv: 5, stages: new Set(QS_DEFAULT_STAGES), strategies: new Set(), subsector: null });
    expect(on.map(r => r.ticker)).toEqual(['GOOD']);
    const off = filterRows(rows, { minAdtv: 5, stages: new Set(), strategies: new Set(), subsector: null });
    expect(off.map(r => r.ticker).sort()).toEqual(['GOOD', 'WEAK']);
  });
  it('filter ADTV / กลยุทธ์ / subsector + นับแท็บ', () => {
    const inp = empty();
    inp.base = [base('A'), base('B'), base('C')];
    inp.adtv = { A: 10, B: 3, C: 6 };
    inp.subsector = { A: 'Banking', B: 'Banking', C: 'Food' };
    inp.lekkung = ['A', 'B'];
    inp.breakout = [{ Ticker: 'C', boxHigh: 5, toBreak: 0, boxWidth: 10 }];
    const rows = buildRows(inp);
    const f = (o: Partial<Parameters<typeof filterRows>[1]>) =>
      filterRows(rows, { minAdtv: 5, stages: new Set(), strategies: new Set(), subsector: null, ...o }).map(r => r.ticker).sort();
    expect(f({})).toEqual(['A', 'C']);
    expect(f({ strategies: new Set(['breakout'] as const) })).toEqual(['C']);
    expect(f({ subsector: 'Banking', minAdtv: 0 })).toEqual(['A', 'B']);
    expect(tabCounts(filterRows(rows, { minAdtv: 0, stages: new Set(), strategies: new Set(), subsector: null })))
      .toEqual({ today: 1, near: 0, watch: 2, all: 3 });
  });
  it('เรียง: ระยะถึงจุดเข้าใกล้สุด → จำนวนกลยุทธ์ → RS · ไม่มีจุดเข้าอยู่ท้าย', () => {
    const r = (ticker: string, nearestPct: number | null, n: number, rs: number): QsRow => ({
      ticker, price: 10, stage: 'Bull', rs, adtv: 10, subsector: null, tab: 'watch', nearestPct,
      chips: Array.from({ length: n }, () => ({ key: 'sepa' as const, color: 'gray' as const, status: '', entry: null, entryField: null, toEntryPct: null })),
    });
    const sorted = [r('NONE', null, 5, 99), r('FAR', 4, 1, 99), r('NEAR1', 1, 1, 50), r('NEAR2', 1, 2, 10), r('NEAR3', 1, 2, 60)].sort(compareRows);
    expect(sorted.map(x => x.ticker)).toEqual(['NEAR3', 'NEAR2', 'NEAR1', 'FAR', 'NONE']);
  });
  it('เท่ากันทุกอย่าง → เรียงตามชื่อหุ้น (ลำดับคงที่)', () => {
    const r = (ticker: string): QsRow => ({
      ticker, price: 10, stage: 'Bull', rs: 50, adtv: 10, subsector: null, tab: 'watch', nearestPct: 2,
      chips: [{ key: 'sepa', color: 'gray', status: '', entry: null, entryField: null, toEntryPct: 2 }],
    });
    expect([r('CCC'), r('AAA'), r('BBB')].sort(compareRows).map(x => x.ticker)).toEqual(['AAA', 'BBB', 'CCC']);
    expect([r('BBB'), r('CCC'), r('AAA')].sort(compareRows).map(x => x.ticker)).toEqual(['AAA', 'BBB', 'CCC']);
  });
  describe('nearestEntryPct (ค่าที่ใช้เรียง)', () => {
    const c = (key: 'sepa' | 'kell' | 'breakout' | 'lekkung', color: 'green' | 'yellow' | 'gray' | 'blue', pct: number | null) =>
      ({ key, color, status: '', entry: 1, entryField: null, toEntryPct: pct });
    it('มีเขียว / เหลือง → คิดเฉพาะเขียว / เหลือง (ชิปเทาที่ใกล้กว่าไม่นับ)', () => {
      expect(nearestEntryPct([c('sepa', 'gray', 0.5), c('kell', 'green', 4)])).toBe(4);
      expect(nearestEntryPct([c('sepa', 'gray', 0.5), c('kell', 'yellow', -3), c('breakout', 'green', 6)])).toBe(3);
    });
    it('มีเขียว / เหลืองแต่ไม่มีระยะ → null (ไม่ถอยไปใช้ระยะชิปเทา)', () => {
      expect(nearestEntryPct([c('sepa', 'gray', 0.5), c('kell', 'green', null)])).toBeNull();
    });
    it('มีแต่ชิปเทา / น้ำเงิน → ใช้ระยะชิปเทาได้', () => {
      expect(nearestEntryPct([c('sepa', 'gray', -2), c('breakout', 'gray', 5), c('lekkung', 'blue', null)])).toBe(2);
      expect(nearestEntryPct([c('lekkung', 'blue', null)])).toBeNull();
    });
    it('เรียง: หุ้นเขียว (ระยะ 4) มาก่อนหุ้นเขียว + เทาใกล้ (ระยะเขียว 8) ตามระยะเขียว ไม่ใช่ระยะเทา', () => {
      const row = (ticker: string, chips: ReturnType<typeof c>[]): QsRow => ({
        ticker, price: 10, stage: 'Bull', rs: 50, adtv: 10, subsector: null, tab: 'today', nearestPct: nearestEntryPct(chips), chips,
      });
      const sorted = [row('GRAYNEAR', [c('sepa', 'gray', 0.1), c('kell', 'green', 8)]), row('GREEN4', [c('kell', 'green', 4)])].sort(compareRows);
      expect(sorted.map(x => x.ticker)).toEqual(['GREEN4', 'GRAYNEAR']);
    });
  });
});
