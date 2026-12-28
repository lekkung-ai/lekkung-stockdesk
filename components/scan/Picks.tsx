// แถวเลือก (ชื่อ + จำนวน แถวเดียว) + บรรทัดอธิบายใต้แถว + ที่มาของเลข · เลขบนปุ่ม = จำนวนที่จะเห็นเมื่อกด
import { useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { fmtRcRange, isSmallN, RS7_MEASURE_NOTE } from '@/lib/reportCardMeta';
import { lightKeyOf, type LightKey } from '@/lib/reportCardLight';
import { fitCount, type PickItem } from '@/lib/scanList';
import type { PickInfo, ScanPageData, ScanStock } from '@/lib/scanPages';
import { rcView } from '@/lib/scanRc';
import { hasPick, isNewFor, MULTI, pickCount, type ScanView } from '@/lib/scannerView';
import { useDated } from './day';
import { LINK, MENU_PANEL, Pop } from './parts';
import { isTableId } from '@/lib/formulaTable';
import { PAGE_HREF, RC_HREF } from './links';
import Rs7StudyNote from './Rs7StudyNote';
import VcpStudyNote from './VcpStudyNote';

export const rcText = (rc: PickInfo['rc']) => (rc ? `วัดช่วง ${fmtRcRange(rc.from, rc.to) ?? '—'} จาก ${rc.n.toLocaleString('en-US')} ครั้ง${isSmallN(rc.n) ? ' (ตัวอย่างน้อย)' : ''}${rc.kind === 'event' ? ` · ${RS7_MEASURE_NOTE}` : ''}` : 'ยังไม่มีผลย้อนหลัง');

/** ผลย้อนหลังตามไฟตลาด + ผลรวม + ป้ายเตือน (ห้ามตัดป้ายเตือน) */
export function RcText({ p, light }: { p: PickInfo; light: LightKey | null }) {
  const x = rcView(p.rc, p.byLight, light, p.rcExtra);
  return (
    <span title={p.rc ? rcText(p.rc) : undefined} data-testid="qs-rc">
      <span className="text-white/90" data-rc="main">{x.main}</span>
      {x.badges.map(b => <span key={b} className="ml-1.5 inline-block rounded border border-amber-400/50 px-1 text-amber-300" data-rc="badge">{b}</span>)}
      {x.sub && <span data-rc="sub"> · {x.sub}</span>}
    </span>
  );
}

const pill = (on: boolean, none: boolean) => `min-h-11 flex-none whitespace-nowrap rounded-full border px-3.5 text-body transition-colors ${on ? 'border-ink bg-ink font-semibold text-[#0d0f15]' : `hover:bg-white/5 ${none ? 'border-white/10 text-white/55' : 'border-white/20 text-white/85'}`}`;
const GAP = 6, ARROW = 16;

interface PicksProps { items: PickItem[]; fixed: number | null; pool: ScanStock[]; sel: string; menuName: string; open: boolean; onToggle: () => void; onPick: (key: string) => void }

export function PickRow({ items, fixed, pool, sel, menuName, open, onToggle, onPick }: PicksProps) {
  const box = useRef<HTMLDivElement>(null), ruler = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<number | null>(null);
  const count = (i: PickItem) => (i.ok ? pickCount(pool, i.key) : null);
  const labels = items.map(i => `${i.label} ${count(i) ?? 'ดึงไม่สำเร็จ'}`).join('|');
  useLayoutEffect(() => {
    const el = box.current, r = ruler.current;
    if (!el || !r) return;
    const measure = () => {
      const w = [...r.children].map(c => (c as HTMLElement).offsetWidth), menuW = w.pop()!;
      const at = items.findIndex(i => i.key === sel);
      const menu = (n: number) => (at >= n ? w[at] + ARROW : menuW);
      const width = (n: number) => w.slice(0, n).reduce((a, x) => a + x, 0) + GAP * (n - 1) + (n < w.length ? GAP + menu(n) : 0);
      let n = fixed ?? fitCount(w, el.clientWidth, menu, GAP);
      // ยังล้น (ชื่อที่เลือกจากเมนูยาว บนมือถือ) → ย้ายปุ่มเข้าเมนูจนเหลือ "ทั้งหมด" · ยังล้นอีก ปุ่มเมนูย่อชื่อเอง
      // ที่ว่างนับถึงขอบจอ (ล้นเข้าแค่ขอบว่างของหน้า = จอไม่เลื่อน คงแบบเดิม)
      const page = document.getElementById('app-scroll');
      const room = page ? page.getBoundingClientRect().left + page.clientWidth - el.getBoundingClientRect().left : el.clientWidth;
      while (n > 1 && width(n) > room) n--;
      setFit(n);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    document.fonts?.ready.then(measure);
    return () => watch.disconnect();
  }, [labels, fixed, sel, items]);

  const shown = fit ?? fixed ?? items.length, rest = items.slice(shown), picked = rest.find(i => i.key === sel);
  const text = (i: PickItem) => <>{i.label} <span className={i.ok ? 'ml-0.5 opacity-70' : 'ml-0.5 text-amber-400'}>{count(i) ?? 'ดึงไม่สำเร็จ'}</span></>;
  // ปุ่มเมนูที่แสดงชื่อที่เลือก: ที่ไม่พอ = ย่อชื่อด้วย … จำนวนเห็นเสมอ
  const menuText = (i: PickItem) => (
    <span className="flex min-w-0 items-center justify-center gap-1">
      <span className="truncate">{i.label}</span>{' '}<span className={`flex-none ${i.ok ? 'ml-0.5 opacity-70' : 'ml-0.5 text-amber-400'}`}>{count(i) ?? 'ดึงไม่สำเร็จ'}</span>{' '}<span className="flex-none">▾</span>
    </span>
  );
  const button = (i: PickItem, cls: string) => {
    const n = count(i), on = sel === i.key;
    return (
      <button key={i.key} type="button" aria-pressed={on} disabled={!i.ok && !on} onClick={() => onPick(i.key)} data-key={i.key} data-n={n ?? undefined} className={cls}>{text(i)}</button>
    );
  };
  return (
    <div ref={box} className="relative flex min-w-0 gap-1.5" data-testid="qs-picks">
      <div ref={ruler} aria-hidden="true" className="invisible absolute left-0 top-0 flex h-0 gap-1.5 overflow-hidden">
        {items.map(i => <span key={i.key} className={`${pill(false, false)} font-semibold`}>{text(i)}</span>)}
        <span className={pill(false, false)}>{menuName} ▾</span>
      </div>
      {items.slice(0, shown).map(i => button(i, pill(sel === i.key, count(i) === 0)))}
      {rest.length > 0 && (
        <Pop name="more" open={open} onToggle={onToggle} testId="qs-more-btn" label={picked ? menuText(picked) : `${menuName} ▾`} cls={`${pill(!!picked, false).replace('flex-none', 'max-w-full min-w-0')}`} className={shown === 1 ? 'min-w-0 !shrink' : ''} panelCls={`${MENU_PANEL} right-0 flex w-64 flex-col p-2 max-md:w-auto`}>
          {rest.map(i => button(i, `flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-left text-body ${sel === i.key ? 'bg-white/[0.14] font-semibold' : 'hover:bg-white/[0.06]'}`))}
        </Pop>
      )}
    </div>
  );
}

/** ลิงก์ Report Card ต่อท้ายผลย้อนหลัง · สูตรที่ยังไม่มีหน้า = ไม่มีลิงก์ */
function RcLink({ href, all = false }: { href: string | undefined; all?: boolean }) {
  return href ? <> · <Link href={href} className={`${LINK} -my-[13px] inline-block py-[13px]`} data-testid="qs-rc-link">Report Card{all && ' ทั้งหมด'} →</Link></> : null;
}

export function About({ data, pool, v }: { data: ScanPageData; pool: ScanStock[]; v: ScanView }) {
  const d = useDated(), light = lightKeyOf(data.light?.nPass), scanner = data.page === 'scanner';
  const p = data.picks.find(x => x.key === v.sel);
  const fresh = pool.filter(r => hasPick(r, v.sel) && isNewFor(r, v.sel)).length;
  const freshText = <>{d('ใหม่วันนี้')} {p && !p.hasFresh ? '—' : `${fresh} ตัว`}</>;
  return (
    <p className="text-label leading-[18px] text-meta" data-testid="qs-about">
      {v.sel === MULTI ? <>ติดตั้งแต่ 2 สูตร (eFin + Growth นับเป็น 1) · {freshText} · เลือกสูตรเพื่อดูผลย้อนหลัง<RcLink href="/report-card" all /></>
        : !p ? <>{scanner ? 'ผ่านอย่างน้อย 1 กลยุทธ์' : 'ติดอย่างน้อย 1 สูตร'} · {freshText} · เลือก{scanner ? 'กลยุทธ์' : 'สูตร'}เพื่อดูผลย้อนหลัง<RcLink href="/report-card" all /></>
          : <>{d(p.about)}{p.key === 'vcp' && <> · <Link href="/vcp-review" className={`${LINK} -my-[13px] inline-block py-[13px]`} data-testid="qs-vcp-review">ตรวจรูปแบบ VCP →</Link></>}{PAGE_HREF[p.key] && !isTableId(p.key) && p.key !== 'vcp' && <> · <Link href={PAGE_HREF[p.key]} className={`${LINK} -my-[13px] inline-block py-[13px]`} data-testid="qs-full-table">ดูตารางเต็ม →</Link></>} · {isTableId(p.key) && data.tables ? null : <>{freshText} · </>}{p.key === 'vcp' ? <VcpStudyNote /> : p.key === 'rs7' ? <Rs7StudyNote light={light} rc={p.rc} /> : <RcText p={p} light={light} />}<RcLink href={RC_HREF[p.key]} /></>}
    </p>
  );
}

/** ที่มาของเลขบนปุ่ม: ในไฟล์สแกนกี่ตัว หายเพราะอะไร (รวมกันลงตัว) + ช่วงที่วัดผลย้อนหลัง */
export function Sources({ data, pool, v }: { data: ScanPageData; pool: ScanStock[]; v: ScanView }) {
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
            {' '}= แสดง <b className="text-white/85">{shown}</b> · {p.key === 'vcp' ? <VcpStudyNote /> : <>ผล 10 วัน: {p.rc || !p.rcExtra?.since ? rcText(p.rc) : rcView(null, null, null, { since: p.rcExtra.since, nextDay: null }).main}</>}
          </li>
        );
      })}
    </ul>
  );
}
