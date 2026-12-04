import { describe, expect, it } from 'vitest';
import { PATTERN_PHASE, patternPhase, phaseHere, phaseWhy, type Rs7Phase } from './rs7';
import {
  STATUS_INFO, STATUS_ORDER, STATUS_NOT_MINERVINI, isBuyStatus, statusLabel, statusNamed, statusTh, statusTip, thaiizeStatuses,
} from './rcNames';

// config จริงของ rs7.json (ค่าเริ่มต้นของสแกน) — ใช้ตรวจ template เท่านั้น
const CFG = { corr_th: 0.08, near_low: 0.04, phase_b_bsl: [4, 30], phase_b_ftd_within: 15, b_max_near_high: 0.03, phase_c_rally: 0.1, phase_c_bsl_gt: 30, corr_recent_win: 126 };

const base: Rs7Phase = {
  today: 'A', since: '2026-12-04', date: '2026-12-04', idx_close: 1467.22, idx_dd: -0.1124, idx_high: 1652.97, idx_high_date: '2026-07-21',
  idx_low: 1414.44, idx_low_date: '2026-11-26', above_low: 0.0373, bars_since_low: 6, corr_recent: true, idx_above_sma50: false,
  last_ftd: { date: '2026-06-29', rally_day: 4, bars_ago: 108, pct: 0.023 },
};

describe('phaseWhy — ครบทุกช่วง', () => {
  it('A: ห่าง high + เหนือจุดต่ำ', () => {
    expect(phaseWhy(base, CFG)).toBe('ดัชนีห่าง high 11.2% (ช่วง A ต้อง ≥ 8%) · และเหนือจุดต่ำแค่ 3.7% (ต้องไม่เกิน 4%) → ยังปรับฐานอยู่ใกล้จุดต่ำ');
  });
  it('B: low กี่วัน + FTD + ยังห่าง high', () => {
    const p: Rs7Phase = { ...base, today: 'B', above_low: 0.06, bars_since_low: 9, idx_dd: -0.07, last_ftd: { date: '2026-12-01', rally_day: 4, bars_ago: 3, pct: 0.02 } };
    expect(phaseWhy(p, CFG)).toBe('ดัชนีทำ low มา 9 วัน (ช่วง B = 4–30 วัน) · มี FTD เมื่อ 3 วันก่อน (ต้องไม่เกิน 15 วัน) · ยังห่าง high 7% (ต้องมากกว่า 3%)');
  });
  it('C: เหนือ SMA50 + เด้งจาก low / หรือ low ผ่านมานาน', () => {
    const rally: Rs7Phase = { ...base, today: 'C', idx_above_sma50: true, above_low: 0.12, bars_since_low: 20 };
    expect(phaseWhy(rally, CFG)).toBe('ดัชนียืนเหนือ SMA50 ที่กำลังขึ้น · เด้งจาก low 12% (ช่วง C ต้อง ≥ 10%)');
    const old: Rs7Phase = { ...base, today: 'C', idx_above_sma50: true, above_low: 0.06, bars_since_low: 45 };
    expect(phaseWhy(old, CFG)).toBe('ดัชนียืนเหนือ SMA50 ที่กำลังขึ้น · low ผ่านมา 45 วันแล้ว (ต้องมากกว่า 30 วัน)');
  });
  it('ไม่อยู่ช่วงไหน: บอกว่าไม่ใช่ A / B / C เพราะอะไร (ข้อมูลจำลองแบบ 3 ธ.ค.)', () => {
    const p: Rs7Phase = { ...base, today: 'neutral', idx_dd: -0.106, above_low: 0.044, bars_since_low: 5, last_ftd: { date: '2026-06-29', rally_day: 4, bars_ago: 107, pct: 0.023 } };
    expect(phaseWhy(p, CFG)).toBe(
      'ไม่ใช่ A: เหนือจุดต่ำ 4.4% แล้ว (A ต้องไม่เกิน 4%) · ไม่ใช่ B: low ผ่านมา 5 วัน (B ต้อง 4–30 วัน)'.replace('low ผ่านมา 5 วัน (B ต้อง 4–30 วัน)', 'ยังไม่มี FTD ภายใน 15 วันหลัง low (FTD ล่าสุด 107 วันก่อน)')
      + ' · ไม่ใช่ C: ดัชนียังต่ำกว่า SMA50',
    );
  });
  it('ไม่อยู่ช่วงไหน: ไม่ได้ปรับฐานเลย / ดัชนีเหนือ SMA50 แต่เด้งน้อย', () => {
    expect(phaseWhy({ ...base, today: 'neutral', corr_recent: false }, CFG)).toBe('ดัชนีไม่ได้ปรับฐานเกิน 8% ใน 126 วันที่ผ่านมา → ไม่เข้าช่วง A / B / C');
    const p: Rs7Phase = { ...base, today: 'neutral', idx_above_sma50: true, idx_dd: -0.05, above_low: 0.06, bars_since_low: 12, last_ftd: { date: '2026-11-20', rally_day: 4, bars_ago: 3, pct: 0.02 } };
    const t = phaseWhy(p, CFG) as string;
    expect(t).toContain('ไม่ใช่ A: ห่าง high แค่ 5% (A ต้อง ≥ 8%)');
    expect(t).toContain('ไม่ใช่ C: เด้งจาก low แค่ 6% (C ต้อง ≥ 10%) และ low ผ่านมาแค่ 12 วัน');
  });
  it('ไม่มี config → ไม่ใส่ตัวเลขเกณฑ์ · ไม่มีข้อมูลเลย → null', () => {
    expect(phaseWhy(base, {})).toBe('ดัชนีห่าง high 11.2% · และเหนือจุดต่ำแค่ 3.7% → ยังปรับฐานอยู่ใกล้จุดต่ำ');
    expect(phaseWhy({ ...base, idx_dd: null, above_low: null }, CFG)).toBeNull();
  });
});

describe('phaseHere / สีรูปแบบ', () => {
  it('ตำแหน่งในรอบ', () => {
    expect(phaseHere(base)).toEqual({ text: 'ตอนนี้อยู่ช่วง A', between: null });
    expect(phaseHere({ ...base, today: 'neutral' })).toEqual({ text: 'ตอนนี้อยู่ระหว่าง A กับ B', between: 'AB' });
    expect(phaseHere({ ...base, today: 'neutral', idx_above_sma50: true })).toEqual({ text: 'ตอนนี้อยู่ระหว่าง B กับ C', between: 'BC' });
    expect(phaseHere({ ...base, today: 'neutral', corr_recent: false }).between).toBeNull();
  });
  it('1·4·7 = A · 2·5 = B · 3·6 = C', () => {
    expect([1, 4, 7].map(patternPhase)).toEqual(['A', 'A', 'A']);
    expect([2, 5].map(patternPhase)).toEqual(['B', 'B']);
    expect([3, 6].map(patternPhase)).toEqual(['C', 'C']);
    expect(patternPhase(9)).toBeNull();
    expect(Object.keys(PATTERN_PHASE)).toHaveLength(7);
  });
});

describe('ตารางสถานะ (lib/rcNames.ts)', () => {
  it('ครบ 11 สถานะ ตรงกับที่สแกนผลิต', () => {
    expect([...STATUS_ORDER].sort()).toEqual([
      'BASE_BREAKOUT', 'BASE_RESET', 'BREAKOUT', 'EXTENDED', 'FIRST_PULLBACK', 'PIVOT_RECLAIM', 'PIVOT_RESET', 'REST', 'RUNNING', 'SETUP', 'WATCH',
    ]);
    for (const s of STATUS_ORDER) {
      expect(STATUS_INFO[s].th).toBeTruthy();
      expect(STATUS_INFO[s].meaning.length).toBeGreaterThan(10);
      expect(STATUS_INFO[s].patterns.length).toBeGreaterThan(0);
    }
  });
  it('is_buy = 3 สถานะที่ Report Card นับเป็นจุดซื้อ (RS7_TRIGGERS)', () => {
    const RS7_TRIGGERS = ['BREAKOUT', 'PIVOT_RECLAIM', 'BASE_BREAKOUT'];      // report_card_events.py
    expect(STATUS_ORDER.filter(isBuyStatus).sort()).toEqual([...RS7_TRIGGERS].sort());
    expect(isBuyStatus('SETUP')).toBe(false);
    expect(isBuyStatus('UNKNOWN')).toBe(false);
  });
  it('ชื่อไทยตามที่ผู้ใช้ตัดสิน', () => {
    expect(statusTh('WATCH')).toBe('เฝ้าดู');
    expect(statusTh('SETUP')).toBe('ฐานพร้อม');
    expect(statusTh('REST')).toBe('กำลังพัก');
    expect(statusTh('PIVOT_RESET')).toBe('รอกลับเหนือจุดซื้อเดิม');
    expect(statusTh('BASE_RESET')).toBe('ตั้งฐานใหม่');
    expect(statusTh('RUNNING')).toBe('กำลังวิ่ง');
    expect(statusTh('EXTENDED')).toBe('วิ่งไกลแล้ว ไม่ไล่');
    expect(statusTh('FIRST_PULLBACK')).toBe('ย่อแรก');
    expect(statusTh('BREAKOUT')).toBe('เบรกจุดซื้อ');
    expect(statusTh('PIVOT_RECLAIM')).toBe('กลับขึ้นเหนือจุดซื้อเดิม');
    expect(statusTh('BASE_BREAKOUT')).toBe('เบรกฐานใหม่');
  });
  it('⭐ เฉพาะจุดซื้อ · tooltip บอกว่าเป็นป้ายของระบบ · ไม่รู้จัก → รหัสเดิม', () => {
    expect(statusLabel('BREAKOUT')).toBe('⭐ เบรกจุดซื้อ');
    expect(statusLabel('WATCH')).toBe('เฝ้าดู');
    expect(statusTip('WATCH')).toContain(STATUS_NOT_MINERVINI);
    expect(statusTip('WATCH')).toContain('(ป้ายของระบบ ไม่ใช่คำของ Minervini)');
    expect(statusLabel('WEIRD')).toBe('WEIRD');
    expect(statusTip('WEIRD')).toBe('');
    expect(statusNamed('BREAKOUT')).toBe('เบรกจุดซื้อ ⭐ (BREAKOUT)');
  });
  it('แทนรหัสในข้อความยาว', () => {
    expect(thaiizeStatuses('สถานะที่ดีที่สุด SETUP 43% · แย่ที่สุด PIVOT_RESET 24% · RUNNING 11%')).toBe('สถานะที่ดีที่สุด ฐานพร้อม 43% · แย่ที่สุด รอกลับเหนือจุดซื้อเดิม 24% · กำลังวิ่ง 11%');
    expect(thaiizeStatuses('ไม่มีรหัส')).toBe('ไม่มีรหัส');
  });
});
