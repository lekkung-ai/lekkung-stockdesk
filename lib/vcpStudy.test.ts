import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { VCP_STUDY, VCP_STUDY_HOW, VCP_STUDY_TEXT } from './vcpStudy';

describe('ผลย้อนหลัง VCP', () => {
  it('เลขตรงกับข้อความที่แสดง', () => {
    expect(VCP_STUDY).toEqual({ n: 120, days: 94, winPct: 45, avgPct: -0.95, holdDays: 10 });
    expect(VCP_STUDY_TEXT).toBe('ซื้อเมื่อทะลุ pivot: ชนะ 45% · −0.95% ใน 10 วัน · 120 ครั้ง (ศึกษาครั้งเดียว 27 ธ.ค. 69)');
    expect(VCP_STUDY_HOW.join(' ')).toContain('120 ครั้ง จาก 94 วัน');
    expect(VCP_STUDY_HOW).toContain('ข้อมูลเกือบทั้งหมดอยู่ในปี 2026');
    expect(VCP_STUDY_HOW).toContain('ไม่อัปเดตรายวัน');
  });
  it('ไม่มีคำเดิมของชั้น 🎯 เหลือในโค้ดหน้าเว็บ', () => {
    const word = ['พร้อม', 'ยิง'].join('');
    const walk = (dir: string): string[] => readdirSync(dir).flatMap(f => {
      const p = path.join(dir, f);
      return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : [];
    });
    expect(['app', 'components', 'lib'].flatMap(walk).filter(p => readFileSync(p, 'utf8').includes(word))).toEqual([]);
  });
});
