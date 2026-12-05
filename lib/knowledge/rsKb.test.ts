import { describe, expect, it } from 'vitest';
import { EMPTY_KB, interpSeries, knowledgeHref, parseKbData, readConfig, rcBuyLine, rcLukLine, rcPhasesLine, rcWatchLine, shapeFromPoints, SET_PTS, STOCK_PTS } from './rsKb';
import { buildLukTab, buildRsTab } from './rsKbTabs';
import { parseRcEvents } from '../rcEvents';
import { generateSeries } from './syntheticData';

const RS7_CFG = {
  pred_dist: 0.15, pred_tight10: 0.1, rs_near: 0.97, vol_mult: 1.5, vol_avg_win: 50, coin_dist: 0.25, coin_low_lag: 5, corr_th: 0.08, corr_recent_win: 126,
  rs_rating_min: 70, conf_tight30: 0.25, conf_tight10: 0.08, conf_setup_to_pivot: 0.05, sore_idx_ret63: -0.05, sore_ret63: 0.1, sore_dist: 0.1, sore_rsnh_within: 5,
  sore_spread63: 0.15, fast_bsl: [3, 40], fast_min: 0.2, fast_mult: 2, fast_reach_pct: 0.05, fast_days: 40, fast_pb: [-0.1, -0.03], rest_rally: 0.08,
  rest_rsgap: [-0.15, -0.03], rest_dist: 0.15, rest_tight20: 0.15, piv_squat: 0.03, base_min_days: 15, rs_up_bars: 20, base_min_rs_rating: 70, base_max_dist: 0.25,
};
const LUK_CFG = {
  min_price: 2, min_value20_mb: 50, min_adr_pct: 3, leader_top_n: 30, risk_pct: 0.3, intraday_stop_pct: 1.5, min_stop_ticks: 3, ema_fast: 9, ema_mid: 21, ema_slow: 50,
  pb_min_bars: 3, pb_max_bars: 8, ep_min_gap_pct: 8, ep_min_rvol: 3, vol_avg_win: 50,
};

const hs = (n: number, avg: number, win: number, small = false) => ({ n, pending: 0, small_sample: small, avg, median: avg, win_pct: win });
const grp = (pattern: number, n: number, win: number, avg: number, small = false) => ({
  pattern, name: `p${pattern}`, n_events: n + 2, d5: hs(n, 0, 50), d10: hs(n, 0, 50), d20: hs(n, avg, win, small), mfe_avg: 1, mae_avg: -1, small_sample: small,
});
const lukGrp = (o: Record<string, unknown>) => ({
  n_events: 10, pending: 0, triggered: 5, trigger_pct: 50, stopped_entry_day: 2, stopped_entry_day_pct: 40,
  r_close: hs(1, 0, 0), r5: hs(1, 0, 0), r10: hs(1, 0, 0), r_stop: hs(1, 0, 0), mfe_avg: 1, mae_avg: 1, small_sample: false, ...o,
});
const RC = parseRcEvents({
  generated_at: 'x',
  rs7: {
    buy: {
      all: grp(0, 100, 58, 2.9),
      by_pattern: [grp(1, 4, 25, 0.28, true), grp(3, 25, 72, 4.81, true), grp(7, 83, 62.7, 3.76)],
      by_phase: [
        { ...grp(0, 13, 15.4, -3.38, true), phase: 'A' }, { ...grp(0, 32, 34.4, -1.97), phase: 'B' },
        { ...grp(0, 117, 62.4, 4.56), phase: 'C' }, { ...grp(0, 28, 85, 4, true), phase: 'neutral' },
      ],
    },
    watch: {
      all: { n_entries: 10, converted_pending: 0, converted_pct: 30, converted_n: 10, d20: hs(9, 0.5, 50), small_sample: false },
      by_status: [],
      by_pattern: [{ pattern: 4, name: 'Sore thumbs', n_entries: 54, converted_pending: 0, converted_pct: 27.3, converted_n: 54, d20: hs(50, -4.26, 40), small_sample: false }],
    },
  },
  luk: {
    long: {
      all: lukGrp({ n_events: 2780, triggered: 880, trigger_pct: 31.7, r10: hs(878, 1.09, 50) }),
      by_setup: [],
      by_regime: [lukGrp({ regime: 'LONG', r10: hs(502, 2.04, 55.2) })],
    },
    weak: { by_setup: [{ setup: 'SHORT_WEAK_BOUNCE', n_events: 120, d1: hs(1, 0, 0), d5: hs(1, 0, 0), d10: hs(1, 0, 0), underperform_5_pct: 55.5, small_sample: false }] },
  },
})!;
const FULL = parseKbData({ config: RS7_CFG }, { config: LUK_CFG, regime: { rule: 'LONG: ผู้นำ ≥ 60% …' } }, RC);

describe('readConfig / parseKbData', () => {
  it('เก็บเฉพาะตัวเลข / อาเรย์ตัวเลข', () => {
    expect(readConfig({ config: { a: 1, b: [1, 2], c: 'x', d: [1, 'y'], e: null, f: NaN } })).toEqual({ a: 1, b: [1, 2] });
    expect(readConfig({ config: {} })).toBeNull();
    expect(readConfig(null)).toBeNull();
    expect(readConfig({ config: 5 })).toBeNull();
  });
  it('ไม่มีไฟล์ทั้งหมด → ว่าง', () => {
    expect(parseKbData(null, null, null)).toEqual(EMPTY_KB);
    expect(parseKbData('x', [], null).rs7).toBeNull();
  });
  it('regime.rule จาก luk.json', () => {
    expect(FULL.lukRule).toBe("'ขาขึ้น' (LONG): ผู้นำ ≥ 60% …");
    expect(parseKbData(null, { regime: { rule: 5 } }, null).lukRule).toBeNull();
  });
});

describe('RS Leaders tab — ตัวเลขจาก config เท่านั้น', () => {
  const tab = buildRsTab(FULL);
  it('8 แท็บย่อย: ภาพรวม + 1–7 · id ใช้ลิงก์ได้', () => {
    expect(tab.patterns.map(p => p.id)).toEqual(['overview', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
    expect(knowledgeHref('rs7', 'p7')).toBe('/knowledge?tab=rs7&p=p7');
    expect(knowledgeHref('luk')).toBe('/knowledge?tab=luk');
  });
  it('ตัวเลขเกณฑ์มาจาก config', () => {
    const p1 = tab.patterns[1].checklist.join('|');
    expect(p1).toContain('ห่าง high ไม่เกิน 15%');
    expect(p1).toContain('ไม่เกิน 3%');
    expect(p1).toContain('ไม่เกิน 10%');
    expect(tab.patterns[1].entry.join('|')).toContain('≥ 1.5 เท่าของค่าเฉลี่ย 50 วัน');
    expect(tab.patterns[5].checklist.join('|')).toContain('3–40 วัน');
    expect(tab.patterns[5].entry.join('|')).toContain('ย่อ 3–10%');
    expect(tab.patterns[7].checklist.join('|')).toContain('อย่างน้อย 15 วัน');
    expect(tab.patterns[0].description).toContain('เกิน 8%');
  });
  it('เปลี่ยน config → ตัวเลขเปลี่ยนตาม (ไม่ hard-code)', () => {
    const t2 = buildRsTab({ ...FULL, rs7Config: { ...RS7_CFG, pred_dist: 0.2, vol_mult: 2 } });
    expect(t2.patterns[1].checklist.join('|')).toContain('ห่าง high ไม่เกิน 20%');
    expect(t2.patterns[1].entry.join('|')).toContain('≥ 2 เท่า');
  });
  it('ไม่มี config → ไม่มีตัวเลขเกณฑ์เลย', () => {
    const t0 = buildRsTab(EMPTY_KB);
    for (const p of t0.patterns.slice(1)) {
      const txt = [...p.checklist, ...p.entry].join('|');
      expect(txt).not.toMatch(/\d+%/);
      expect(txt).not.toMatch(/≥ d|d+–d+|d+ เท่า/);
    }
    expect(t0.patterns[1].checklist[1]).toContain('ห่าง high ไม่มาก');
    expect(t0.patterns[0].description).not.toMatch(/\d+%|เกิน \d/);
    expect(t0.patterns.every(p => p.rs.rc === null)).toBe(true);
  });
  it('config บางส่วน → เฉพาะบรรทัดที่ key ไม่ครบกลับเป็นข้อความไม่มีตัวเลข', () => {
    const t = buildRsTab({ ...FULL, rs7Config: { pred_dist: 0.15 } });
    expect(t.patterns[1].checklist[1]).toContain('15%');
    expect(t.patterns[1].checklist[3]).toBe('ฐาน 10 วันแคบ');
  });
  it('ตารางช่วงตลาด: A / B / C + แถว "รอ FTD" (ป้ายของระบบ) + ไม่อยู่ช่วงไหน + บรรทัดที่มา', () => {
    const pt = buildRsTab({ ...FULL, rs7Config: { ...RS7_CFG, near_low: 0.04, b_max_near_high: 0.03, phase_c_rally: 0.1 } }).patterns[0].rs.phaseTable!;
    expect(pt.rows.map(r => r[0])).toEqual(['A ตลาดปรับฐาน', 'B หลัง low ถึง FTD', 'C ขาขึ้นยืนยัน', 'รอ FTD (ป้ายของระบบ)', 'ไม่อยู่ช่วงไหน']);
    expect(pt.rows[0][1]).toContain('8%');
    expect(pt.rows[0][1]).toContain('4%');
    expect(pt.rows[3][1]).toContain('ยังไม่มี FTD');
    expect(pt.note).toContain('(ป้ายของระบบ ไม่ใช่คำของ Minervini — Minervini นับช่วงนี้เป็น B)');
    expect(buildRsTab(EMPTY_KB).patterns[0].rs.phaseTable!.rows).toHaveLength(5);
  });
  it('ที่มาบอกตรง ๆ ว่าตั้งเอง', () => {
    for (const p of tab.patterns.slice(1)) expect(p.rs.source).toContain('ไม่ใช่ตัวเลขของ Minervini');
    expect(tab.patterns[0].rs.source).toContain('สถานะ + การแยก Pivot/Base reset + ตัวเลขเกณฑ์ส่วนใหญ่ = ระบบเราตั้งเอง');
    expect(tab.patterns[0].rs.source).toContain('คลิปเคส MELI');
    expect(tab.patterns[7].rs.source).toContain('MELI');
  });
});

describe('ผลย้อนหลังจริงจาก Report Card', () => {
  const tab = buildRsTab(FULL);
  it('บรรทัดตามรูปแบบ · ตัวอย่างน้อย · ลิงก์', () => {
    const p1 = tab.patterns[1].rs;
    expect(p1.rc).toBe('จุดซื้อ 6 ครั้ง (วัดครบ 20 วัน 4) ชนะ 25% เฉลี่ย +0.3% · ตัวอย่างน้อย');
    expect(p1.rcHref).toBe('/report-card/rs7');
    expect(tab.patterns[7].rs.rc).toContain('ชนะ 63%');
    expect(tab.patterns[7].rs.rc).not.toContain('ตัวอย่างน้อย');
  });
  it('แบบที่ไม่มีกลุ่ม → ไม่แสดง · รูปแบบ 4/5 ใช้ฝั่งเฝ้า', () => {
    expect(tab.patterns[2].rs.rc).toBeNull();
    expect(tab.patterns[4].rs.rc).toBe('รายการเฝ้า 54 ครั้ง เกิดจุดซื้อใน 20 วัน 27% · ถือ 20 วันจากวันเข้า list เฉลี่ย −4.3%');
    expect(tab.patterns[5].rs.rc).toBeNull();
  });
  it('ภาพรวม: ช่วง A/B/C (ไม่เอา neutral)', () => {
    expect(tab.patterns[0].rs.rc).toBe('ช่วง A ชนะ 15% (−3.4%) ตัวอย่างน้อย · ช่วง B ชนะ 34% (−2.0%) · ช่วง C ชนะ 62% (+4.6%)');
    expect(rcPhasesLine([])).toBeNull();
  });
  it('helper คืน null เมื่อไม่มีข้อมูล', () => {
    expect(rcBuyLine(undefined)).toBeNull();
    expect(rcBuyLine({ ...grp(1, 0, 0, 0), d20: hs(0, 0, 0) })).toBeNull();
    expect(rcWatchLine(null)).toBeNull();
    expect(rcLukLine(undefined)).toBeNull();
  });
});

describe('Martin Luk tab', () => {
  const tab = buildLukTab(FULL);
  it('4 แท็บย่อย + ตัวเลขจาก config', () => {
    expect(tab.patterns.map(p => p.id)).toEqual(['overview', 'pullback', 'episodic', 'weak']);
    const ov = tab.patterns[0];
    expect(ov.checklist[0]).toBe('ตัวกรอง: ราคา ≥ 2 บาท · มูลค่าซื้อขายเฉลี่ย 20 วัน ≥ 50 ล้านบาท · ADR ≥ 3%');
    expect(ov.checklist[1]).toBe('ผู้นำ = Top 30 ตาม RS Rating');
    expect(ov.checklist[2]).toBe("'ขาขึ้น' (LONG): ผู้นำ ≥ 60% …");
    expect(ov.entry.join('|')).toContain('ทะลุ high ของวันสัญญาณ + 1 tick');
    expect(ov.entry.join('|')).toContain('1.5% กับ 3 tick');
    expect(ov.entry.join('|')).toContain('risk 0.3%');
    expect(tab.patterns[1].checklist.join('|')).toContain('EMA9 > EMA21 > EMA50');
    expect(tab.patterns[2].checklist[0]).toContain('Gap ≥ 8% และวอลุ่ม ≥ 3 เท่า');
  });
  it('กำกับว่าวัดจากกราฟรายวัน · หุ้นอ่อนแรงไม่ใช่สัญญาณชอร์ต', () => {
    for (const p of tab.patterns) expect(p.rs.source).toContain('กราฟรายวัน');
    expect(tab.patterns[3].description).toContain('ไม่ใช่สัญญาณชอร์ต');
    expect(tab.intro).toContain('กราฟรายวัน');
  });
  it('ไม่มี config → ไม่มีตัวเลขเกณฑ์', () => {
    const t0 = buildLukTab(EMPTY_KB);
    expect(t0.patterns[0].checklist[0]).not.toMatch(/\d/);
    expect(t0.patterns[0].entry.join(' ').replace('+ 1 tick', '')).not.toMatch(/\d/);   // "+ 1 tick" = กติกาจุดเข้า ไม่ใช่ตัวเลขตั้งค่า
    expect(t0.patterns.every(p => p.rs.rc === null)).toBe(true);
  });
  it('ผลย้อนหลัง: ภาพรวมตาม regime · หุ้นอ่อนแรง · ลิงก์ /report-card/luk', () => {
    expect(tab.patterns[0].rs.rc).toBe("'ขาขึ้น' (LONG) ผล 10 วัน +2.0% ชนะ 55%");
    expect(tab.patterns[3].rs.rc).toBe('เด้งอ่อน 120 รายการ แพ้ SET ใน 5 วัน 56%');
    expect(tab.patterns[1].rs.rc).toBeNull();
    expect(tab.patterns[0].rs.rcHref).toBe('/report-card/luk');
  });
});

describe('กราฟจำลอง', () => {
  it('ทุกรูปแบบ RS: 120 แท่ง · SET เส้น 120 จุดเริ่ม 100 · marker อยู่ในช่วง', () => {
    const tab = buildRsTab(EMPTY_KB);
    for (const p of tab.patterns.slice(1)) {
      expect(generateSeries(p.shape).bars).toHaveLength(120);
      expect(p.rs.lines![0].data).toHaveLength(120);
      expect(p.rs.lines![0].data[0]).toBe(100);
      expect(p.markers.every(m => m.atBar >= 0 && m.atBar < 120)).toBe(true);
      expect(p.zones!.length).toBe(3);
    }
    expect(Object.keys(STOCK_PTS)).toHaveLength(7);
  });
  it('หุ้นเริ่ม index 100 · ปลายใกล้จุดคีย์', () => {
    const { bars } = generateSeries(shapeFromPoints(STOCK_PTS[3], 1));
    expect(bars[0].open).toBe(100);
    expect(Math.abs(bars[119].close - 118)).toBeLessThan(12);
  });
  it('interpSeries ต่อเส้นตรง', () => {
    expect(interpSeries([[0, 100], [10, 110]], 11)[5]).toBe(105);
    expect(interpSeries(SET_PTS, 120)).toHaveLength(120);
  });
  it('แท็บ Luk: ทุกกราฟสร้างได้ และ marker อยู่ในช่วง', () => {
    for (const p of buildLukTab(EMPTY_KB).patterns) {
      const n = generateSeries(p.shape).bars.length;
      expect(p.markers.every(m => m.atBar < n)).toBe(true);
    }
  });
});
