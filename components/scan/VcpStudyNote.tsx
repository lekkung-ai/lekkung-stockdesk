'use client';

// ผลย้อนหลังของ VCP (ค่าคงที่ใน lib/vcpStudy) · ไม่ใช่ช่องผลตามไฟตลาด (คนละวิธีวัดกับ Report Card)
import { VCP_STUDY_HOW, VCP_STUDY_TEXT } from '@/lib/vcpStudy';
import StudyNote from './StudyNote';

export default function VcpStudyNote() {
  return <StudyNote id="vcp" text={VCP_STUDY_TEXT} how={VCP_STUDY_HOW} />;
}
