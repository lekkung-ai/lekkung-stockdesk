import { describe, expect, it } from 'vitest';
import {
  applyExperimental, nearestEntryPct, sepaChip, cutNote, nextStepText, SEPA_NO_BASE, kellChip, rs7Chip, breakoutChip, tabOf,
} from './quantScanner';

describe('chip colours', () => {
  it('SEPA 🎯 ใกล้ pivot (VCP หดตัว ≥2T, ถึง pivot 0–5%) = เหลือง', () => {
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
    expect(nextStepText(below)).toBe('จุดเข้าตามตำรา 19.69 · ผลย้อนหลังยังไม่ดี');
    const readyBelow = sepaChip({ Ticker: 'A', VCP_Contracting: true, VCP_T: 2, VCP_ToPivot: 2, VCP_Pivot: 150, VCP_Stop: 139.5 });
    expect(readyBelow.color).toBe('yellow');                        // ป้ายสีไม่เปลี่ยน
    expect(nextStepText(readyBelow)).toBe('จุดเข้าตามตำรา 150 · ผลย้อนหลังยังไม่ดี');
    expect(nextStepText(sepaChip({ Ticker: 'A', VCP_Contracting: true, VCP_T: 2, VCP_ToPivot: 0, VCP_Pivot: 11 }))).toBe('ถึงจุดเข้าตามตำรา 11.00 แล้ว · ผลย้อนหลังยังไม่ดี');
    expect(nextStepText(sepaChip({ Ticker: 'A', VCP_ToPivot: -3, VCP_Pivot: 11 }))).toBe('เลยจุดเข้า · อย่าไล่');
  });
  it('RS-7 วิ่งไปแล้ว: ยังต่ำกว่า pivot ห้ามเขียน "เลยจุดเข้า"', () => {
    const next = (status: string, to_pivot: number | null) => nextStepText(rs7Chip({ ticker: 'A', pivot: 10, to_pivot, patterns: [{ id: 1, status }] } as never)!);
    for (const s of ['RUNNING', 'EXTENDED']) expect([next(s, -0.05), next(s, 0.05), next(s, null)]).toEqual(['วิ่งไปแล้ว · อย่าไล่', 'เลยจุดเข้า · อย่าไล่', 'เลยจุดเข้า · อย่าไล่']);
  });
  it('Kell: เทาทุกกรณี (EMAC Buy / Trend Riding / ไม่มี / อื่น) · ชื่อ Signal อยู่ในสถานะ', () => {
    const g = kellChip({ Ticker: 'A', Signal: 'EMAC Buy', EMA10: 50.5, Dist_EMA10_Pct: 0.4 });
    expect(g).toMatchObject({ color: 'gray', status: 'EMAC Buy', entry: 50.5, entryField: 'EMA10', distNote: 'ห่าง EMA ใกล้สุด 0.40%' });
    const y = kellChip({ Ticker: 'A', Signal: 'Trend Riding', EMA10: 50.5, Dist_EMA10_Pct: 1.2 });
    expect(y).toMatchObject({ color: 'gray', status: 'Trend Riding', distNote: 'ห่าง EMA ใกล้สุด 1.20%' });
    expect(kellChip({ Ticker: 'A', EMA10: 50.5 })).toMatchObject({ color: 'gray', status: 'ผ่าน 7/7' });
    expect(kellChip({ Ticker: 'A', Signal: 'อื่น', EMA10: 50.5 }).status).toBe('ผ่าน 7/7');
    expect(kellChip().color).toBe('gray');
    for (const c of [g, y, kellChip({ Ticker: 'A' })]) expect(tabOf([c])).toBe('watch');
  });
  it('Kell: ไม่มี EMA10 → จุดเข้า "—" · ไม่มี Dist → ไม่มีป้ายระยะ · ไม่มีระยะ', () => {
    const c = kellChip({ Ticker: 'A', Signal: 'Trend Riding', Dist_EMA10_Pct: 1.2 });
    expect(c.entry).toBeNull();
    expect(c.toEntryPct).toBeNull();
    expect(kellChip({ Ticker: 'A', Signal: 'EMAC Buy', EMA10: 9 }).distNote).toBeUndefined();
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
  it('tabOf: เขียว → today · เหลือง → near · เทา → watch', () => {
    const c = (color: 'green' | 'yellow' | 'gray') => ({ key: 'sepa' as const, color, status: '', entry: null, entryField: null, toEntryPct: null });
    expect(tabOf([c('gray'), c('green')])).toBe('today');
    expect(tabOf([c('gray'), c('yellow')])).toBe('near');
    expect(tabOf([c('gray')])).toBe('watch');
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

describe('nearestEntryPct (ค่าที่ใช้เรียง)', () => {
  const c = (color: 'green' | 'yellow' | 'gray', pct: number | null) =>
    ({ key: 'sepa' as const, color, status: '', entry: 1, entryField: null, toEntryPct: pct });
  it('มีเขียว / เหลือง → คิดเฉพาะเขียว / เหลือง (ชิปเทาที่ใกล้กว่าไม่นับ)', () => {
    expect(nearestEntryPct([c('gray', 0.5), c('green', 4)])).toBe(4);
    expect(nearestEntryPct([c('gray', 0.5), c('yellow', -3), c('green', 6)])).toBe(3);
  });
  it('มีเขียว / เหลืองแต่ไม่มีระยะ → null (ไม่ถอยไปใช้ระยะชิปเทา)', () => {
    expect(nearestEntryPct([c('gray', 0.5), c('green', null)])).toBeNull();
  });
  it('มีแต่ชิปเทา → ใช้ระยะชิปเทาได้', () => {
    expect(nearestEntryPct([c('gray', -2), c('gray', 5)])).toBe(2);
    expect(nearestEntryPct([c('gray', null)])).toBeNull();
  });
});
