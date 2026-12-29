import { loadLuk, loadLukEarnings } from '@/lib/lukData';
import { knowledgeHref } from '@/lib/knowledge/rsKb';
import { loadRcEvents } from '@/lib/rcEventsData';
import LukClient from './LukClient';

// static ○: อ่าน luk.json + ปฏิทินงบ + ผล Report Card ตอน build แล้วส่งเฉพาะที่หน้าใช้
export default function LukPage() {
  const data = loadLuk();
  const stop = loadRcEvents()?.luk.long?.all.r_stop;
  return (
    <LukClient
      data={data}
      knowledge={knowledgeHref('luk')}
      earnings={loadLukEarnings(data)}
      firstTest={stop?.n && stop.avg != null ? { n: stop.n, avg: stop.avg } : null}
    />
  );
}
