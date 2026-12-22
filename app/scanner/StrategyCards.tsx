// แถว "กลยุทธ์" ของ /scanner: ปุ่มเป็นการ์ดเล็ก 3 บรรทัด (เลขในรายชื่อ / จุดเข้าวันนี้ / ผลย้อนหลัง) + ตาราง "ที่มาของเลข"
import type { ReactNode } from 'react';
import { STRATEGY_LABEL, STRATEGY_ORDER, type StrategyKey } from '@/lib/quantScanner';
import type { QsReportCard, QuantScannerData } from '@/lib/quantScannerData';
import { fmtRcRange, isSmallN } from '@/lib/reportCardMeta';
import { fmt, signed } from '@/lib/scanDesk';
import { ANY, strategyStocks, type ScannerView } from '@/lib/scannerView';
import { cardNumbers, type CardNumbers } from '@/lib/strategyCards';
import { NO_ENTRY } from './parts';

interface Props { data: QuantScannerData; v: ScannerView; saved: ReadonlySet<string> }
const numbers = ({ data, v, saved }: Props, k: StrategyKey) => cardNumbers(data.rows, v, k, saved, data.files[k], data.withDiff.includes(k));
const rcTitle = (rc: QsReportCard | undefined) => (rc ? `วัดช่วง ${fmtRcRange(rc.from, rc.to) ?? '—'} · n=${rc.n.toLocaleString('en-US')}` : 'ยังไม่มีผลย้อนหลัง');

export function StrategyCards({ onPick, ...p }: Props & { onPick: (k: NonNullable<ScannerView['strategy']>) => void }) {
  const any = strategyStocks(p.data.rows, p.v, ANY, p.saved);
  return (
    <div className="@container w-full">
      <div className="grid grid-cols-2 gap-2 @xl:grid-cols-4 @4xl:grid-cols-[0.8fr_1fr_0.95fr_1fr_1.1fr_1.2fr_1fr]" data-testid="qs-strategy">
        <Card id={ANY} on={p.v.strategy === ANY} n={any.length} name="ทั้งหมด" title="ผ่านอย่างน้อย 1 กลยุทธ์" onPick={onPick}>
          <Entry today={any.filter(r => r.tab === 'today').length} near={any.filter(r => r.tab === 'near').length} fresh={null} />
        </Card>
        {STRATEGY_ORDER.map(k => {
          const c = numbers(p, k), rc = p.data.reportCard[k];
          return (
            <Card key={k} id={k} on={p.v.strategy === k} n={c.shown} of={p.data.files[k].total} name={STRATEGY_LABEL[k]} onPick={onPick}
              title={[...c.lost.map(x => `${x.label} ${x.n}`), rcTitle(rc)].join(' · ')}>
              <Entry {...c} />
              <Bits items={rc ? [`10 วัน ชนะ ${fmt(rc.winPct, 0)}%`, `เฉลี่ย ${signed(rc.avgPct)}`, isSmallN(rc.n) && 'ตัวอย่างน้อย'] : ['ยังไม่มีผลย้อนหลัง']} />
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function Entry({ today, near, fresh }: Pick<CardNumbers, 'today' | 'near' | 'fresh'>) {
  return (
    <Bits items={[today == null ? NO_ENTRY : `เข้าได้วันนี้ ${today}`, near != null && `ใกล้จุดเข้า ${near}`, fresh != null && `ใหม่ ${fresh}`]} />
  );
}

/** คำสั้น ๆ เรียงต่อกัน · ที่ไม่พอ = ขึ้นบรรทัดใหม่ทั้งคำ */
function Bits({ items }: { items: (string | false)[] }) {
  return <span className="flex flex-wrap gap-x-2">{items.filter(Boolean).map(x => <span key={String(x)} className="whitespace-nowrap">{x}</span>)}</span>;
}

function Card({ id, on, n, of, name, title, onPick, children }: {
  id: NonNullable<ScannerView['strategy']>; on: boolean; n: number; of?: number; name: string; title?: string;
  onPick: (k: NonNullable<ScannerView['strategy']>) => void; children: ReactNode;
}) {
  return (
    <button type="button" aria-pressed={on} onClick={() => onPick(id)} data-key={id} data-n={n} title={title}
      className={`flex min-h-11 min-w-0 flex-col rounded-lg border px-2 py-1 text-left text-label leading-[18px] transition-colors ${on ? 'border-ink bg-ink text-[#0d0f15]' : `hover:bg-white/5 ${n === 0 ? 'border-white/10 text-white/55' : 'border-white/20 text-white/70'}`}`}>
      <span className="flex flex-wrap items-baseline gap-x-1.5">
        <b className={`text-body font-semibold leading-5 ${on || n === 0 ? '' : 'text-white'}`}>{name}</b>
        <span className="whitespace-nowrap"><b className="text-body font-semibold leading-5">{n}</b>{of != null && ` จาก ${of}`}</span>
      </span>
      {children}
    </button>
  );
}

/** ที่มาของเลขบนการ์ดทุกใบ: ในไฟล์สแกนกี่ตัว หายเพราะอะไร (รวมกันลงตัว) + ช่วงที่วัดผลย้อนหลัง */
export function CardSources(p: Props) {
  return (
    <div className="space-y-2.5 text-label leading-5 text-meta" data-testid="qs-sources">
      {STRATEGY_ORDER.map(k => {
        const c = numbers(p, k), rc = p.data.reportCard[k];
        return (
          <div key={k} data-source={k}>
            <b className="text-body font-semibold text-ink">{STRATEGY_LABEL[k]}</b> ในไฟล์สแกน {p.data.files[k].total} ตัว
            {c.lost.map(x => <span key={x.label}> − {x.label} <b className="text-white/85" data-lost>{x.n}</b></span>)}
            {' '}= แสดง <b className="text-white/85">{c.shown}</b>
            <div>ผลหลัง 10 วัน: {rcTitle(rc)}{rc && isSmallN(rc.n) && ' (ตัวอย่างน้อย)'}{rc?.kind === 'event' && ' · นับเฉพาะวัน ⭐'}</div>
          </div>
        );
      })}
    </div>
  );
}
