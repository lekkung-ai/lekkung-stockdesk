'use client';

// RS-7: ผลตามไฟตลาดวันนี้ (ถือ 20 วัน · lib/rs7Study) + บรรทัด "ทุกสภาวะ" จาก Report Card (ถือ 10 วัน)
import { fmt } from '@/lib/scanDesk';
import type { QsReportCard } from '@/lib/quantScannerInputs';
import { signedPctText, type LightKey } from '@/lib/reportCardLight';
import { RS7_STUDY_HOW, rs7StudyText } from '@/lib/rs7Study';
import { BADGE_SMALL } from '@/lib/scanRc';
import StudyNote from './StudyNote';

export default function Rs7StudyNote({ light, rc }: { light: LightKey | null; rc: QsReportCard | null }) {
  const x = rs7StudyText(light);
  return <StudyNote id="rs7" text={x.text} how={RS7_STUDY_HOW} badge={x.small ? BADGE_SMALL : null}
    after={rc && <span data-testid="rs7-rc" title="ผลรวมจาก Report Card · ถือ 10 วัน"> · ทุกสภาวะ ถือ 10 วัน (คนละวิธี): ชนะ {fmt(rc.winPct, 0)}% · {signedPctText(rc.avgPct)}</span>} />;
}
