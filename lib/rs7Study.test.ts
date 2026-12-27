import { describe, expect, it } from 'vitest';
import { RS7_LIMIT_LABEL, RS7_LIMIT_NOTE, RS7_STUDY_HOW, rs7LimitPrice, rs7StudyText } from './rs7Study';

describe('ผลย้อนหลัง RS-7', () => {
  it('ข้อความตามไฟ ตรงกับผลคู่ "ไม่มี + ถือ 20"', () => {
    expect(rs7StudyText('1')).toEqual({ text: 'ตลาดแบบนี้ (ไฟ 1/3): เฉลี่ย −1.8% ใน 20 วัน · 45 ครั้ง (ศึกษาครั้งเดียว 27 ธ.ค. 69)', small: false });
    expect(rs7StudyText('2').text).toContain('+3.9% ใน 20 วัน · 70 ครั้ง');
    expect(rs7StudyText('3').text).toContain('+4.6% ใน 20 วัน · 42 ครั้ง');
  });
  it('n < 30 = ตัวอย่างน้อย (ไฟ 0)', () => expect(rs7StudyText('0')).toMatchObject({ small: true, text: expect.stringContaining('−0.4% ใน 20 วัน · 19 ครั้ง') }));
  it('ไม่รู้ไฟ = ผลรวมเท่านั้น', () => {
    const x = rs7StudyText(null);
    expect(x.text).toBe('ทุกไฟรวมกัน: เฉลี่ย +2.1% ใน 20 วัน · 176 ครั้ง (ศึกษาครั้งเดียว 27 ธ.ค. 69)');
    expect(x.text).not.toContain('ตลาดแบบนี้');
  });
  it('วิธีวัด: มี/ไม่มีเส้น และข้อจำกัด', () => {
    expect(RS7_STUDY_HOW).toContain('ไม่มีเส้นจำกัดขาดทุน: เฉลี่ย +2.1% · เสียเกิน 10% 10 ครั้ง · เสียมากสุด −30.7%');
    expect(RS7_STUDY_HOW).toContain('มีเส้น −7%: เฉลี่ย +2.1% · เสียเกิน 10% 0 ครั้ง · เสียมากสุด −8.9%');
    expect(RS7_STUDY_HOW).toContain('กำไรเกือบทั้งหมดมาจากช่วง 22 ม.ค.–ก.ย. 2026');
    expect(RS7_STUDY_HOW).toContain('ไม่อัปเดตรายวัน');
  });
  it('เส้น = จุดเข้า × 0.93 ปัดลง 2 ตำแหน่ง · ไม่สื่อว่าได้ผล', () => {
    expect([rs7LimitPrice(18), rs7LimitPrice(100), rs7LimitPrice(5.38), rs7LimitPrice(67.75)]).toEqual([16.74, 93, 5, 63]);
    expect(RS7_LIMIT_LABEL).toBe('จำกัดขาดทุน −7% ≈');
    expect([RS7_LIMIT_NOTE, ...RS7_STUDY_HOW].join(' ')).not.toContain('ทดสอบแล้ว');
  });
});
