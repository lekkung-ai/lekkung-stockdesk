// กราฟตัวอย่างต้องตรงกับคำอธิบาย: คำนวณจากแท่งจำลองจริง ณ จุดที่ marker ชี้
import { describe, expect, it } from 'vitest';
import { KNOWLEDGE_TABS, RELATIONSHIP_TABLE, type KnowledgePattern } from './patterns';
import { calcEMA, calcSMA, generateSeries, type OhlcvBar } from './syntheticData';

const pat = (id: string): KnowledgePattern => KNOWLEDGE_TABS.flatMap(t => t.patterns).find(p => p.id === id)!;
const load = (id: string) => {
  const p = pat(id), bars = generateSeries(p.shape).bars;
  const line = (f: typeof calcEMA, n: number) => { const m = new Map(f(bars, n).map(x => [x.time, x.value])); return bars.map(b => m.get(b.time) ?? NaN); };
  return { p, bars, ema: (n: number) => line(calcEMA, n), sma: (n: number) => line(calcSMA, n), at: (label: string) => p.markers.find(m => m.label === label)!.atBar };
};
const hi = (b: OhlcvBar[], from: number, to: number) => Math.max(...b.slice(from, to).map(x => x.high));
const lo = (b: OhlcvBar[], from: number, to: number) => Math.min(...b.slice(from, to).map(x => x.low));
const avgVol = (b: OhlcvBar[], from: number, to: number) => b.slice(from, to).reduce((s, x) => s + x.volume, 0) / (to - from);

/** สูตรเดียวกับ stage_core.get_stage (data_engine) */
function stageOf(p: number, e15: number, e50: number, e200: number): string {
  if (p > e50 && p < e200 && e50 < e200) return 'Recovery';
  if (p > e50 && p > e200 && e50 < e200) return 'Accumulation';
  if (p > e50 && p > e200 && e50 > e200) return p > e15 && e15 > e50 ? 'S.Bull' : 'Bull';
  if (p < e50 && p > e200 && e50 > e200) return 'Warning';
  if (p < e50 && p < e200 && e50 > e200) return 'Distribution';
  return p < e50 && p < e200 && e50 < e200 ? 'Bear' : '?';
}

it('ทุกรูปแบบ: จุดที่ชี้อยู่ในช่วงที่วาด เรียงซ้ายไปขวา มีคำอธิบาย · เส้นยาวเต็มกราฟ', () => {
  for (const t of KNOWLEDGE_TABS) for (const p of t.patterns) {
    const n = generateSeries(p.shape).bars.length, start = p.shape.warmup ?? 0;
    const at = p.markers.map(m => m.atBar);
    expect(at.every(i => i >= start && i < n), p.id).toBe(true);
    expect(at, p.id).toEqual([...at].sort((a, b) => a - b));
    for (const l of t.maLines ?? []) expect(start, `${p.id} ${l.kind}${l.period}`).toBeGreaterThanOrEqual(l.period - 1);
  }
});

describe('Market Stage', () => {
  const stages = (id: string) => { const s = load(id), [a, b, c] = [s.ema(15), s.ema(50), s.ema(200)]; return { ...s, stage: s.bars.map((x, i) => stageOf(x.close, a[i], b[i], c[i])) }; };
  it.each([['stage1-basing', ['Accumulation']], ['stage2-advancing', ['Bull', 'S.Bull']], ['stage3-topping', ['Distribution']], ['stage4-declining', ['Bear']]])('%s: 3 แท่งท้ายกราฟอยู่ใน %s', (id, want) => {
    for (const s of stages(id).stage.slice(-3)) expect(want).toContain(s);
  });
  it('จุดที่ชี้ตรงกับ Stage ที่เขียน', () => {
    const s1 = stages('stage1-basing'), s2 = stages('stage2-advancing'), s3 = stages('stage3-topping'), s4 = stages('stage4-declining');
    expect([s1.stage[s1.at('Recovery')], s1.stage[s1.at('Accumulation')], s1.stage[s1.at('Accumulation') - 1]]).toEqual(['Recovery', 'Accumulation', 'Recovery']);
    expect([s2.stage[s2.at('EMA50 ตัดขึ้น') - 1], s2.stage[s2.at('EMA50 ตัดขึ้น')], s2.stage[s2.at('ย่อแล้วรับอยู่')]]).toEqual(['Accumulation', 'S.Bull', 'Bull']);
    expect([s3.stage[s3.at('Warning')], s3.stage[s3.at('Distribution') - 1], s3.stage[s3.at('Distribution')]]).toEqual(['Warning', 'Warning', 'Distribution']);
    expect([s4.stage[s4.at('หลุดทั้งสองเส้น')], s4.stage[s4.at('Bear') - 1], s4.stage[s4.at('Bear')], s4.stage[s4.at('เด้งไม่ถึงเส้น')]]).toEqual(['Distribution', 'Distribution', 'Bear', 'Bear']);
  });
});

describe('SEPA', () => {
  it('Trend Template: ณ marker ผ่าน T1–T7 จริง · ตอนย่อตก T5', () => {
    const s = load('trend-template'), [a, b, c] = [s.sma(50), s.sma(150), s.sma(200)];
    const t = (i: number) => {
      const p = s.bars[i].close, from = Math.max(0, i - 251);
      return [p > b[i] && p > c[i], a[i] > b[i] && a[i] > c[i], b[i] > c[i], c[i] > c[i - 19], p > a[i], p >= 1.3 * lo(s.bars, from, i + 1), p >= 0.75 * hi(s.bars, from, i + 1)];
    };
    expect(t(s.at('ผ่านครบครั้งแรก')).every(Boolean)).toBe(true);
    expect(t(s.at('ผ่านครบครั้งแรก') - 1).every(Boolean)).toBe(false);
    expect(t(s.at('ผ่านต่อเนื่อง')).every(Boolean)).toBe(true);
    expect(t(s.at('หลุดชั่วคราว'))[4]).toBe(false);
  });
  it('VCP: แต่ละรอบตื้นลง ≤ 75% ของรอบก่อน · วอลุ่มแห้ง · วันทะลุปิดเหนือจุดสูงรอบสุดท้ายครั้งแรก', () => {
    const s = load('vcp'), b = s.bars, top = s.at('ยอดฐาน'), [l1, l2, l3, out] = [s.at('หดรอบ 1'), s.at('หดรอบ 2'), s.at('หดรอบ 3'), s.at('ทะลุ pivot')];
    const h = [b[top].high, hi(b, l1, l2), hi(b, l2, l3)], peak = (from: number, to: number) => b.findIndex((x, i) => i >= from && x.high === hi(b, from, to)), p2 = peak(l1, l2), p3 = peak(l2, l3), l = [lo(b, top, p2), lo(b, p2, p3), lo(b, p3, out)];
    expect([b[l1].low, b[l2].low, b[l3].low]).toEqual(l);
    const d = h.map((x, i) => (1 - l[i] / x) * 100);
    expect(d.map(Math.round)).toEqual([20, 10, 5]);
    expect(d[1] / d[0]).toBeLessThanOrEqual(0.75);
    expect(d[2] / d[1]).toBeLessThanOrEqual(0.75);
    expect(avgVol(b, l2, out - 1)).toBeLessThan(avgVol(b, top, l1) * 0.6);
    expect(b[out].close).toBeGreaterThan(h[2]);
    expect(b.slice(l3, out).every(x => x.close <= h[2])).toBe(true);
    expect(b[out].volume).toBeGreaterThan(avgVol(b, out - 50, out) * 1.5);
  });
  it('ทะลุ pivot: ปิดเหนือยอดฐานครั้งแรก · กลับมาทดสอบแล้วไม่หลุด', () => {
    const s = load('breakout-pivot'), b = s.bars, top = b[s.at('ยอดฐาน')].high, out = s.at('ทะลุ');
    expect(b[out].close).toBeGreaterThan(top);
    expect(hi(b, s.at('ยอดฐาน') + 1, out)).toBeLessThanOrEqual(top);
    expect(b[out].volume).toBeGreaterThan(avgVol(b, out - 50, out) * 1.5);
    expect(lo(b, out + 1, b.length)).toBeGreaterThan(top);
  });
});

describe('Oliver Kell', () => {
  const kell = (id: string) => { const s = load(id); return { ...s, e10: s.ema(10), e20: s.ema(20) }; };
  it('Reversal Extension: ต่ำกว่า EMA10 เกิน 10% ก่อนกลับ และยังไม่เหนือ EMA20', () => {
    const s = kell('reversal-extension'), i = s.at('ยืดห่างใต้เส้น');
    expect(s.bars[i].close).toBeLessThan(s.e10[i] * 0.9);
    expect(s.bars[s.at('เริ่มกลับ')].close).toBeGreaterThan(s.bars[i].close);
    expect(s.bars.slice(i).every((b, k) => b.close < s.e20[i + k])).toBe(true);
  });
  it('Wedge Pop: ปิดเหนือ EMA10 และ EMA20 หลังอยู่ใต้ EMA20 มาตลอด', () => {
    const s = kell('wedge-pop'), i = s.at('Wedge Pop'), from = s.at('Reversal Extension');
    expect(s.bars[i].close).toBeGreaterThan(Math.max(s.e10[i], s.e20[i]));
    for (let k = from; k < i; k++) expect(s.bars[k].close).toBeLessThan(s.e20[k]);
  });
  it('EMA Crossback: Low แตะโซน EMA ปิดเหนือ EMA20 ในการย่อครั้งแรกหลัง Wedge Pop', () => {
    const s = kell('ema-crossback'), i = s.at('EMA Crossback'), pop = s.at('Wedge Pop');
    expect(s.bars[i].low).toBeLessThanOrEqual(s.e10[i]);
    for (let k = pop; k <= i + 1; k++) expect(s.bars[k].close).toBeGreaterThan(s.e20[k]);
    const first = s.bars.findIndex((b, k) => k > pop + 1 && b.low <= s.e10[k]);
    expect(i - first).toBeLessThanOrEqual(3);
    expect(s.bars[s.at('แรงซื้อรับ')].close).toBeGreaterThan(s.e10[s.at('แรงซื้อรับ')]);
  });
  it("Base n' Break: ฐานแคบเหนือ EMA20 แล้วปิดเหนือยอดฐาน", () => {
    const s = kell('base-n-break'), i = s.at('ทะลุฐาน');
    expect(s.bars[i].close).toBeGreaterThan(hi(s.bars, 156, i));
    for (let k = 156; k < i; k++) expect(s.bars[k].close).toBeGreaterThan(s.e20[k]);
    expect(1 - lo(s.bars, 156, i - 1) / hi(s.bars, 156, i - 1)).toBeLessThan(0.03);
  });
  it('Exhaustion Extension: ห่างเหนือ EMA10 มากที่สุดในกราฟ', () => {
    const s = kell('exhaustion-extension'), i = s.at('Exhaustion Extension'), gap = (k: number) => s.bars[k].close / s.e10[k] - 1;
    expect(gap(i)).toBeGreaterThan(0.08);
    expect(s.bars[s.at('ย่อแรง')].close).toBeLessThan(s.e10[s.at('ย่อแรง')]);
  });
  it('Wedge Drop: ปิดใต้ทั้งสองเส้นครั้งแรก หลังอยู่เหนือ EMA20 มาตลอด', () => {
    const s = kell('wedge-drop'), i = s.at('Wedge Drop');
    expect(s.bars[i].close).toBeLessThan(Math.min(s.e10[i], s.e20[i]));
    for (let k = s.p.shape.warmup!; k < i; k++) expect(s.bars[k].close).toBeGreaterThan(s.e20[k]);
  });
});

it('Breakout: ณ จุดที่สแกนเจอ ผ่านเกณฑ์สแกนจริง (ฐาน 150 วัน ≤ 45% · SMA150 แบน · 0–5% ใต้ยอดฐาน) แล้วค่อยทะลุ', () => {
  const s = load('accumulation-to-breakout'), i = s.at('จุดที่สแกนเจอ'), m = s.sma(150);
  const win = s.bars.slice(i - 149, i + 1).map(b => b.close), top = Math.max(...win);
  expect((top / Math.min(...win) - 1) * 100).toBeLessThanOrEqual(45);
  expect(Math.abs(m[i] / m[i - 20] - 1) * 100).toBeLessThanOrEqual(2.5);
  expect((1 - s.bars[i].close / top) * 100).toBeLessThanOrEqual(5);
  expect(s.bars[i].close).toBeGreaterThan(m[i]);
  const out = s.at('ทะลุ');
  expect(s.bars[out].close).toBeGreaterThan(hi(s.bars, 175, out));
});

it('Pocket Pivot: ผ่านทั้งเกณฑ์สแกนและเกณฑ์ต้นตำรับ แถว SMA50 ก่อนทะลุฐาน', () => {
  const s = load('pocket-pivot'), b = s.bars, i = s.at('Pocket Pivot'), m = s.sma(50);
  expect(b[i].close).toBeGreaterThan(b[i].open);
  expect(b[i].close).toBeGreaterThan(b[i - 1].close);
  expect(b[i].volume).toBeGreaterThan(Math.max(...b.slice(i - 10, i).filter(x => x.close <= x.open).map(x => x.volume)));
  expect(b[i].volume).toBeGreaterThan(avgVol(b, i - 50, i));
  expect(Math.abs(b[i].close / m[i] - 1)).toBeLessThan(0.03);
  expect(b[i].close).toBeLessThan(hi(b, 60, i));
  expect(b[s.at('ทะลุฐาน')].close).toBeGreaterThan(hi(b, 60, s.at('ทะลุฐาน')));
});

it('Wyckoff: SC สร้างขอบล่าง · Spring หลุดแล้วกลับ · LPS ยกขึ้นปลาย Accumulation · UTAD หลอก', () => {
  const s = load('wyckoff-cycle'), b = s.bars, sc = s.at('SC (Selling Climax)'), ar = s.at('AR (เด้งแรง)'), sp = s.at('Spring'), sos = s.at('SOS (แสดงแรง)'), lps = s.at('LPS'), ut = s.at('UTAD');
  const floor = b[sc].low, ceil = b[ar].high;
  expect(b[sc].volume).toBe(Math.max(...b.map(x => x.volume)));
  expect(lo(b, 0, sp - 4)).toBe(floor);
  expect(b[sp].low).toBeLessThan(floor);
  expect(b.slice(sp + 1, sp + 4).some(x => x.close > floor)).toBe(true);
  expect(b[sos].close).toBeGreaterThan(ceil);
  expect(b[lps].low).toBeGreaterThan(b[sp].low);
  expect(b[lps].low).toBeGreaterThan(floor);
  const zone = s.p.zones!.find(z => z.label === 'Accumulation')!;
  expect(lps).toBeLessThanOrEqual(zone.toBar);
  expect(b[ut].high).toBeGreaterThan(hi(b, 150, ut - 2));
  expect(b.slice(ut + 1, ut + 8).some(x => x.close < 150)).toBe(true);
});

describe('เนื้อหา', () => {
  const all = JSON.stringify(KNOWLEDGE_TABS);
  it('ไม่มีข้อความผิดเดิม และไม่มีชื่อไฟล์ .py', () => {
    for (const bad of ['.py', 'ไม่มีการตีความเพิ่ม', 'เหนือ SMA50 ตลอด', 'เทขายทะลุกรอบล่าง']) expect(all).not.toContain(bad);
  });
  it('Kell ครบ 6 ขั้นตามลำดับวงจร · id เดิมทุกแท็บ', () => {
    expect(KNOWLEDGE_TABS.map(t => [t.id, t.patterns.map(p => p.id)])).toEqual([
      ['market-stage', ['stage1-basing', 'stage2-advancing', 'stage3-topping', 'stage4-declining']],
      ['sepa', ['trend-template', 'vcp', 'breakout-pivot']],
      ['oliver-kell', ['reversal-extension', 'wedge-pop', 'ema-crossback', 'base-n-break', 'exhaustion-extension', 'wedge-drop']],
      ['breakout', ['accumulation-to-breakout']],
      ['ppbp', ['pocket-pivot']],
      ['dow-theory', ['three-movements', 'primary-trend-phases']],
      ['wyckoff', ['three-laws', 'wyckoff-cycle']],
    ]);
  });
  it('Market Stage จับคู่ครบ 7 ระดับ ทั้งในเนื้อหาและตารางเทียบ', () => {
    const where = (w: string) => KNOWLEDGE_TABS[0].patterns.filter(p => p.checklist.some(c => c.startsWith(`${w}:`))).map(p => p.id);
    const want = { Recovery: 0, Accumulation: 0, Bull: 1, 'S.Bull': 1, Warning: 2, Distribution: 2, Bear: 3 };
    for (const [w, i] of Object.entries(want)) {
      expect(where(w)).toEqual([KNOWLEDGE_TABS[0].patterns[i].id]);
      expect(RELATIONSHIP_TABLE[i].stageLabel).toContain(w);
    }
  });
  it('ทุกแท็บมีลิงก์สแกนและที่มา', () => {
    for (const t of KNOWLEDGE_TABS) expect([!!t.scanLink, !!t.source], t.id).toEqual([true, true]);
  });
});
