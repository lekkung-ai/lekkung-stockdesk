import { describe, expect, it } from 'vitest';
import type { CapitalEventsFile } from './capitalCalc';
import { keptRightsRows, rightsAsOf, rightsStamp } from './keptRights';

// XR / XW จริงจาก capital_events.json รอบ 2 ม.ค. 2570 17:02
const events = [
  {
    "id": "XR:NOBLE:2026-12-29",
    "kind": "XR",
    "ticker": "NOBLE",
    "date": "2026-12-29",
    "record_date": "2026-12-30",
    "subscription": {
      "begin": "2027-01-15",
      "end": "2027-01-22"
    },
    "ratio": {
      "old": 2.29,
      "new": 1.0,
      "text": "2.29 : 1"
    },
    "price": 1.35,
    "rights_for": "หุ้นสามัญ",
    "allot_share": 597997245,
    "shares": {
      "old": 1369413691,
      "new": 597997245,
      "basis": "max"
    },
    "linked": null,
    "origin": {
      "source": "settrade-calendar"
    }
  },
  {
    "id": "XW:JAK:2027-01-07",
    "kind": "XW",
    "ticker": "JAK",
    "date": "2027-01-07",
    "record_date": "2027-01-08",
    "subscription": {
      "begin": null,
      "end": null
    },
    "ratio": {
      "old": 3.2,
      "new": 1.0,
      "text": "3.2 : 1"
    },
    "price": null,
    "rights_for": "ใบสำคัญแสดงสิทธิ (Warrants)",
    "allot_share": 100000000,
    "shares": {
      "old": 320000000,
      "new": 100000000,
      "basis": "max"
    },
    "linked": null,
    "origin": {
      "source": "settrade-calendar"
    }
  },
  {
    "id": "XR:FTREIT:2027-01-19",
    "kind": "XR",
    "ticker": "FTREIT",
    "date": "2027-01-19",
    "record_date": "2027-01-20",
    "subscription": {
      "begin": null,
      "end": null
    },
    "ratio": {
      "old": null,
      "new": null,
      "text": null
    },
    "price": null,
    "rights_for": "หุ้นสามัญ",
    "allot_share": 182000000,
    "shares": {
      "old": null,
      "new": 182000000,
      "basis": "max"
    },
    "linked": null,
    "origin": {
      "source": "settrade-calendar"
    }
  },
  {
    "id": "XR:VNG:2027-01-20",
    "kind": "XR",
    "ticker": "VNG",
    "date": "2027-01-20",
    "record_date": "2027-01-21",
    "subscription": {
      "begin": "2027-02-08",
      "end": "2027-02-12"
    },
    "ratio": {
      "old": 10.0,
      "new": 1.0,
      "text": "10 : 1"
    },
    "price": 1.69,
    "rights_for": "หุ้นสามัญ",
    "allot_share": 173523748,
    "shares": {
      "old": 1735237480,
      "new": 173523748,
      "basis": "max"
    },
    "linked": null,
    "origin": {
      "source": "settrade-calendar"
    }
  }
] as unknown as CapitalEventsFile['events'];
const file = (cal: object): CapitalEventsFile => ({ generated_at: '2027-01-02T21:01:48+07:00', sources: { settrade_calendar: cal }, events });

describe('XR / XW ที่เก็บไว้', () => {
  const kept = file({ ok: false, as_of: '2027-01-02T17:02:01+07:00', kept: 4 });
  it('แปลงเป็นแถวปฏิทินครบ 4 รายการ พร้อมราคาและช่วงจองซื้อ', () => {
    const rows = keptRightsRows(kept, '2026-12-25', '2027-01-31');
    expect(rows.map(r => `${r.ticker} ${r.bucket}`).sort()).toEqual(['FTREIT XR', 'JAK XW', 'NOBLE XR', 'VNG XR']);
    expect(rows.find(r => r.ticker === 'NOBLE')).toMatchObject({ xDate: '2026-12-29', subscriptionPrice: 1.35, subscriptionBegin: '2027-01-15', subscriptionEnd: '2027-01-22' });
    expect(rows.find(r => r.ticker === 'JAK')!.subscriptionPrice).toBeNull();
  });
  it('เฉพาะช่วงวันที่เลือก', () => expect(keptRightsRows(kept, '2027-01-02', '2027-01-16').map(r => r.ticker)).toEqual(['JAK']));
  it('บอกเวลาที่ดึงได้จริง ไม่ใช่เวลาของรอบที่ล่ม', () => expect(rightsStamp(rightsAsOf(kept), '2027-01-02')).toBe('2 ม.ค. 17:02'));
  it('ไฟล์รูปแบบเดิม: ok → ใช้เวลาไฟล์ · ไม่ ok → ไม่มีข้อมูลให้ใช้', () => {
    expect(rightsAsOf(file({ ok: true }))).toBe('2027-01-02T21:01:48+07:00');
    expect(rightsAsOf(file({ ok: false }))).toBeNull();
    expect(keptRightsRows(file({ ok: false }), '2026-12-25', '2027-01-31')).toEqual([]);
    expect(rightsStamp(null, '2027-01-02')).toBe('');
  });
});
