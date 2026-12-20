import { Suspense } from 'react';
import SectorClient from './SectorClient';
import { loadSectorRank } from '@/lib/sectorRankData';

// static (○): อ่านไฟล์ตอน build แล้วส่งตัวเลขอันดับให้ client · แท็บ/ตลาดจำผ่าน ?tab= ?market= (Suspense ตามแบบ /kell)
export default function SectorPage() {
  const { rank, generatedAt, leaderCriteria } = loadSectorRank();
  return (
    <Suspense fallback={null}>
      <SectorClient rank={rank} generatedAt={generatedAt} leaderCriteria={leaderCriteria} />
    </Suspense>
  );
}
