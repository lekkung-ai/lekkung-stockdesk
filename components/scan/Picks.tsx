// ปุ่มเลือกของ 2 หน้า: การ์ดกลยุทธ์ + สถานะ + ที่มาของเลข (/scanner) · ปุ่มสูตร (/scan-desk) · เลขบนปุ่ม = จำนวนที่จะเห็นเมื่อกด
import type { ReactNode } from 'react';
import { fmtRcRange, isSmallN, RS7_MEASURE_NOTE } from '@/lib/reportCardMeta';
import type { PickInfo, ScanPageData, ScanStock } from '@/lib/scanPages';
import { ANY, isNewFor, MULTI, pickCount, stateCounts, type ScanView, type StateKey } from '@/lib/scannerView';
import { NO_PLAN_ENTRY, signalNote } from '@/lib/strategyPage';
import { lightKeyOf, type LightKey } from '@/lib/reportCardLight';
import { rcView } from '@/lib/scanRc';
import { useDated } from './day';

interface Props { data: ScanPageData; pool: ScanStock[]; v: ScanView; onPick: (key: string) => void }

export const rcText = (rc: PickInfo['rc']) => (rc ? `วัดช่วง ${fmtRcRange(rc.from, rc.to) ?? '—'} จาก ${rc.n.toLocaleString('en-US')} ครั้ง${isSmallN(rc.n) ? ' (ตัวอย่างน้อย)' : ''}${rc.kind === 'event' ? ` · ${RS7_MEASURE_NOTE}` : ''}` : 'ยังไม่มีผลย้อนหลัง');
/** ผลย้อนหลังตามไฟตลาด (บรรทัดหลัก) + ผลรวม (บรรทัดรอง) + ป้ายเตือน */
export function RcBlock({ p, light, className = '' }: { p: PickInfo; light: LightKey | null; className?: string }) {
  const x = rcView(p.rc, p.byLight, light);
  return (
    <span className={`block ${className}`} title={p.rc ? rcText(p.rc) : undefined} data-testid="qs-rc">
      <span className="block text-white/90" data-rc="main">{x.main}</span>
      {x.sub && <span className="mr-1 text-meta" data-rc="sub">{x.sub}</span>}
      {x.badges.map(b => <span key={b} className="mr-1 inline-block rounded border border-amber-400/50 px-1 text-amber-300" data-rc="badge">{b}</span>)}
    </span>
  );
}

function Card({ id, n, on, name, count, children, onPick, more }: { id: string; n: number; on: boolean; name: string; /** ต่อท้ายชื่อในบรรทัดเดียวกัน (ที่ไม่พอจึงตัดบรรทัด) */ count: ReactNode; children: ReactNode; onPick: Props['onPick']; /** คำอธิบายเต็ม (แตะ ⓘ) */ more?: string }) {
  return (
    <div className="relative flex min-w-0">
    <button type="button" aria-pressed={on} onClick={() => onPick(id)} data-key={id} data-n={n}
      className={`flex min-h-11 min-w-0 flex-1 flex-col rounded-xl border px-3 py-1.5 text-left text-label leading-[18px] transition-colors ${on ? 'border-[#8e90ff] bg-[#8e90ff]/15 text-white/85 shadow-[inset_0_0_0_1px_#8e90ff]' : `bg-[#13161e] text-white/70 hover:border-white/35 ${n ? 'border-white/[0.14]' : 'border-white/[0.08]'}`}`}>
      <span className={`flex flex-wrap items-baseline gap-x-1.5 ${more ? 'pr-7' : ''}`}>
        <b className={`text-body font-semibold leading-5 ${n ? 'text-white' : 'text-white/60'}`}>{name}</b>
        {count}
      </span>
      {children}
    </button>
    {more && (
      <details className="group absolute right-0 top-0" data-testid="qs-about">
        <summary aria-label={`คำอธิบาย ${name}`} className="flex h-11 w-11 cursor-pointer list-none items-center justify-center text-body text-[#6fb1f5] [&::-webkit-details-marker]:hidden">ⓘ</summary>
        <p className="absolute right-0 top-full z-20 w-52 rounded-lg border border-white/20 bg-[#1a1e28] p-3 text-label text-ink shadow-2xl">{more}</p>
      </details>
    )}
    </div>
  );
}
const Num = ({ n }: { n: number }) => <b className={`text-section font-semibold leading-6 ${n ? 'text-white' : 'text-white/60'}`}>{n}</b>;

export function StrategyCards({ data, pool, v, onPick }: Props) {
  const d = useDated(), light = lightKeyOf(data.light?.nPass);
  const fresh = (key: string) => pool.filter(r => (key === ANY || r.keys.includes(key)) && isNewFor(r, key)).length;
  return (
    <div className="grid grid-cols-2 gap-2 lg:grid-cols-3 xl:grid-cols-6" data-testid="qs-strategy">
      <Card id={ANY} n={pool.length} on={v.sel === ANY} name="ทั้งหมด" onPick={onPick}
        count={<><span className="whitespace-nowrap"><Num n={pool.length} /> ตัว</span><span className="whitespace-nowrap">{d('ใหม่วันนี้')} {fresh(ANY)}</span></>}>
        <span className="flex-1">ผ่านอย่างน้อย 1 กลยุทธ์</span>
        <span>ผลย้อนหลังดูแยกตามกลยุทธ์</span>
      </Card>
      {data.picks.map(p => {
        const n = pickCount(pool, p.key);
        return (
          <Card key={p.key} id={p.key} n={n} on={v.sel === p.key} name={p.label} onPick={onPick} more={p.about}
            count={<><span className="whitespace-nowrap"><Num n={n} /> จาก {p.total}</span><span className="whitespace-nowrap">{d('ใหม่วันนี้')} {p.hasFresh ? fresh(p.key) : '—'}</span></>}>
            <span className="block flex-1 truncate" title={p.about}>{p.about}</span>
            <RcBlock p={p} light={light} className="leading-4" />
          </Card>
        );
      })}
    </div>
  );
}

const STATES: { key: StateKey; label: string; about: string; num: string }[] = [
  { key: 'all', label: 'ทั้งหมด', about: 'ทุกสถานะ', num: 'text-white' },
  { key: 'today', label: 'เข้าได้วันนี้', about: 'สัญญาณซื้อเกิดวันนี้', num: 'text-[#2fd3b3]' },
  { key: 'near', label: 'ใกล้จุดเข้า', about: 'เตรียมตั้งแจ้งเตือน', num: 'text-[#f0c04f]' },
  { key: 'watch', label: 'เฝ้าดู', about: 'ยังไม่ใช่จังหวะ', num: 'text-white' },
];
export const STATE_LABEL = Object.fromEntries(STATES.map(s => [s.key, s.label])) as Record<StateKey, string>;

/** "วันนี้ต้องทำอะไร" · กลยุทธ์ที่ยังไม่มีจุดเข้า = บอกตรง ๆ แทนปุ่ม */
export function StateRow({ pool, v, states, onState }: { pool: ScanStock[]; v: ScanView; states: boolean; onState: (s: StateKey) => void }) {
  const d = useDated();
  if (!states) {
    return (
      <p className="flex min-h-11 flex-wrap items-center gap-x-2 rounded-xl border border-white/[0.14] px-3.5 py-1.5 text-body text-meta" data-testid="qs-noentry">
        <b className="font-semibold text-ink">กลยุทธ์นี้ยัง{NO_PLAN_ENTRY}</b> ใช้ดูรายชื่อหุ้นที่ผ่านเกณฑ์ · {v.sel === 'sepa' ? 'จุดเข้าของหุ้น SEPA อยู่ที่ VCP' : 'ยังไม่มีจุดเข้าที่ทดสอบแล้ว'}
      </p>
    );
  }
  const c = stateCounts(pool, v.sel);
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-white/[0.14] md:grid-cols-[1fr_1.35fr_1fr_1fr]" role="group" aria-label={d('วันนี้ต้องทำอะไร')} data-testid="qs-states">
      {STATES.map((s, i) => (
        <button key={s.key} type="button" aria-pressed={v.state === s.key} onClick={() => onState(s.key)} data-tab={s.key} data-n={c[s.key]}
          className={`min-h-11 border-white/10 px-3.5 py-1 text-left leading-5 transition-colors ${i % 2 ? 'border-l' : ''} ${i > 1 ? 'border-t md:border-t-0' : ''} ${i ? 'md:border-l' : ''} ${v.state === s.key ? 'bg-white/[0.12]' : 'hover:bg-white/[0.04]'}`}>
          <span className="text-body font-semibold text-ink">{d(s.label)}</span> <b className={`ml-1 text-section font-semibold leading-5 ${s.num}`}>{c[s.key]}</b>
          <span className="block text-label leading-[18px] text-meta">{d(s.key === 'today' ? signalNote(v.sel) : s.about)}</span>
        </button>
      ))}
    </div>
  );
}

/** ที่มาของเลขบนการ์ด: ในไฟล์สแกนกี่ตัว หายเพราะอะไร (รวมกันลงตัว) + ช่วงที่วัดผลย้อนหลัง */
export function Sources({ data, pool, v }: Omit<Props, 'onPick'>) {
  return (
    <ul className="space-y-1.5 text-label leading-5 text-meta" data-testid="qs-sources">
      {data.picks.map(p => {
        const all = data.rows.filter(r => r.keys.includes(p.key)), low = all.filter(r => (r.adtv ?? 0) < v.minAdtv).length, shown = pickCount(pool, p.key), other = all.length - low - shown;
        return (
          <li key={p.key} data-source={p.key}>
            <b className="text-body font-semibold text-ink">{p.label}</b> สแกนเจอ {p.total} ตัว
            {low > 0 && <> − ซื้อขายเฉลี่ยไม่ถึง {v.minAdtv} ลบ. <b data-lost>{low}</b></>}
            {p.excluded > 0 && <> − ราคาต่ำกว่า 2 บาทหรือกองทุน <b data-lost>{p.excluded}</b></>}
            {other > 0 && <> − ตัวกรองอื่นที่เลือก <b data-lost>{other}</b></>}
            {' '}= แสดง <b className="text-white/85">{shown}</b> · ผล 10 วัน: {rcText(p.rc)}
          </li>
        );
      })}
    </ul>
  );
}

const pill = (on: boolean, none: boolean) => `min-h-11 whitespace-nowrap rounded-full border px-3 text-body font-medium transition-colors ${on ? 'border-ink bg-ink text-[#0d0f15]' : `hover:bg-white/5 ${none ? 'border-white/10 text-white/55' : 'border-white/20 text-white/85'}`}`;

export function FormulaPills({ data, pool, v, onPick }: Props) {
  const d = useDated();
  const all = [{ key: ANY, label: 'ทั้งหมด', about: 'ติดอย่างน้อย 1 สูตร', ok: true }, ...data.picks, { key: MULTI, label: 'ติด 2 สูตรขึ้นไป', about: 'eFin กับ Lekkung Growth นับเป็น 1 สูตร', ok: true }];
  return (
    <div className="flex flex-wrap gap-1.5" data-testid="qs-formula">
      {all.map(p => {
        const n = p.ok ? pickCount(pool, p.key) : null, on = v.sel === p.key;
        return (
          <button key={p.key} type="button" aria-pressed={on} disabled={!p.ok && !on} onClick={() => onPick(p.key)} title={d(p.about)} data-key={p.key} data-n={n ?? undefined} className={pill(on, n === 0)}>
            {p.label} <span className={p.ok ? 'opacity-70' : 'text-amber-400'}>{n ?? 'ดึงไม่สำเร็จ'}</span>
          </button>
        );
      })}
    </div>
  );
}
