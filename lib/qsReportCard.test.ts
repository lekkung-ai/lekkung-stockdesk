import { describe, expect, it } from 'vitest';
import { reportCardsFromRaw } from './quantScannerInputs';
import { fmtRcRange, isSmallN, rcMetaText } from './reportCardMeta';

// ค่าจริงจาก report_card.json / report_card_events.json รอบ 8 ธ.ค. 2026 (คัดลอกมา ไม่อ่านไฟล์)
const RC = {
  scans: {
    sepa: { scan_range: { first_date: '2026-06-24', last_date: '2026-12-08' }, horizons: { '10': { n: 1077, win_rate_pct: 36.49, avg_return_pct: -0.86 } } },
    kell: { scan_range: { first_date: '2026-06-24', last_date: '2026-12-08' }, horizons: { '10': { n: 2013, win_rate_pct: 39, avg_return_pct: -0.23 } } },
    breakout: { scan_range: { first_date: '2026-06-24', last_date: '2026-12-08' }, horizons: { '10': { n: 252, win_rate_pct: 40, avg_return_pct: 0.1 } } },
    lekkung_growth: { scan_range: { first_date: '2026-07-01', last_date: '2026-12-08' }, horizons: { '10': { n: 269, win_rate_pct: 41, avg_return_pct: -0.42 } } },
    ppbp: { scan_range: { first_date: '2026-06-26', last_date: '2026-12-08' }, horizons: { '10': { n: 3842, win_rate_pct: 38, avg_return_pct: 0.03 } } },
  },
};
// RS-7 events แบบ {fields, rows} เหมือนไฟล์จริง: 3 จุด · จุดล่าสุด 2 ธ.ค. ยังไม่มีผล D+10 → ไม่นับใน n=2
const EV = {
  sources: { rs7: { backfill: { from: '2024-10-01', to: '2026-11-27', days: 523 }, live: { from: '2026-11-30', to: '2026-12-08', days: 6 } } },
  rs7: { buy: {
    all: { d10: { n: 2, win_pct: 58.1, avg: 1.46 } },
    events: {
      fields: ['date', 'ticker', 'pattern', 'status', 'phase', 'entry', 'r5', 'r10', 'r20', 'set5', 'set10', 'set20', 'mfe', 'mae', 'source'],
      rows: [
        ['2025-02-14', 'AAA', 1, 'BREAKOUT', 'A', 10, 1, 2.2, 3, 0, 0, 0, 5, -2, 'backfill'],
        ['2026-11-23', 'BBB', 2, 'BREAKOUT', 'C', 20, 1, -0.4, null, 0, 0, null, 5, -2, 'backfill'],
        ['2026-12-02', 'CCC', 1, 'BREAKOUT', 'A', 30, null, null, null, null, null, null, null, null, 'live'],
      ],
    },
  } },
};

describe('reportCardsFromRaw — ช่วง + n มาจากไฟล์จริง', () => {
  const cards = reportCardsFromRaw(RC, EV);
  it('SEPA / Kell / Breakout / Lekkung / PPBP: ช่วง = scan_range · n = horizons.10.n', () => {
    expect(cards.sepa).toMatchObject({ n: 1077, from: '2026-06-24', to: '2026-12-08', kind: 'scan' });
    expect(cards.breakout?.n).toBe(252);
    expect(cards.lekkung).toMatchObject({ n: 269, from: '2026-07-01' });
    expect(cards.ppbp?.n).toBe(3842);
    expect(rcMetaText({ horizon: 'D+10', from: cards.sepa?.from, to: cards.sepa?.to, n: cards.sepa?.n ?? 0 })).toBe('D+10 · 24 มิ.ย.–8 ธ.ค. 69 · n=1,077');
  });
  it('RS-7: วัดเฉพาะวัน ⭐ (kind event) · ช่วง = วันจุดซื้อจริงที่มีผล D+10 (ไม่ใช่ช่วงข้อมูล sources)', () => {
    expect(cards.rs7).toMatchObject({ n: 2, kind: 'event', from: '2025-02-14', to: '2026-11-23' });
    expect(fmtRcRange(cards.rs7?.from, cards.rs7?.to)).toBe('14 ก.พ. 68 – 23 พ.ย. 69');
  });
  it('RS-7: n ของสถิติไม่ตรงกับ events → ไม่แสดงช่วง (from / to = null)', () => {
    const bad = reportCardsFromRaw(RC, { ...EV, rs7: { buy: { ...EV.rs7.buy, all: { d10: { n: 203, win_pct: 58.1, avg: 1.46 } } } } });
    expect(bad.rs7).toMatchObject({ n: 203, from: null, to: null });
  });
  it('5 สแกนจริงไม่ติด "ตัวอย่างน้อย" · n = 12 ติด', () => {
    expect(Object.values(cards).filter(c => c?.kind === 'scan').some(c => isSmallN(c?.n))).toBe(false);
    const small = reportCardsFromRaw({ scans: { sepa: { horizons: { '10': { n: 12, win_rate_pct: 50, avg_return_pct: 1 } } } } }, null);
    expect(isSmallN(small.sepa?.n)).toBe(true);
    expect(small.sepa).toMatchObject({ from: null, to: null });
  });
  it('ไม่มีไฟล์ / รูปผิด → ว่าง ไม่พัง', () => {
    expect(reportCardsFromRaw(null, null)).toEqual({});
    expect(reportCardsFromRaw('junk', 5)).toEqual({});
    expect(reportCardsFromRaw({ scans: { sepa: { horizons: { '10': { n: 0 } } } } }, { rs7: {} })).toEqual({});
  });
});
