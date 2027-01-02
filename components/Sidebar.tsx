'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useState, useSyncExternalStore } from 'react';
import {
  Globe, Map, ScanLine, ListFilter, BarChart2,
  Layers, Newspaper, Activity, Fuel,
  X, FileText, Package, CalendarDays, Calculator, BookOpen, Award, FileBarChart, Settings, RotateCw,
  Scale, Coins, CircleDollarSign, ListOrdered, CandlestickChart,
  ClipboardList, FlaskConical, GitCompare, Trophy, Crosshair, ChevronDown,
} from 'lucide-react';
import type { NavCounts } from '@/lib/navCounts';
import { readStore, writeStore } from '@/lib/safeStorage';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  count?: keyof NavCounts; // ตัวเลขจริงมาจาก server ผ่าน prop counts
  exact?: boolean;
  // Highlight for any path under this prefix (e.g. both /set-index/set50 and /set-index/set100)
  activePrefix?: string;
  external?: boolean;
  // หัวข้อที่พับได้: ชื่อ = ลิงก์ไปหน้าหลัก, ลูกศร = กาง/พับเมนูย่อย
  group?: { id: string; children: NavItem[] };
}

interface NavGroup {
  section: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    section: 'ภาพรวม',
    items: [
      { label: 'Overview', href: '/', icon: Globe },
      { label: 'Market Breadth', href: '/breadth', icon: BarChart2 },
      {
        label: 'Sector', href: '/sector', icon: Map,
        group: {
          id: 'sector',
          children: [
            { label: 'Sector Map', href: '/sector', icon: Map },
            { label: 'Sector Flow', href: '/sector-flow', icon: RotateCw },
          ],
        },
      },
      { label: 'SET50 / SET100', href: '/set-index/set100', icon: ListOrdered, activePrefix: '/set-index/' },
      { label: 'Macro & Commodities', href: '/macro', icon: Fuel },
      {
        label: 'Top Movers', href: '/top-movers', icon: Activity, exact: true,
        group: {
          id: 'top-movers',
          children: [
            { label: 'Big Lot', href: '/top-movers/biglot', icon: Package },
            { label: 'รายงาน 59-2', href: '/top-movers/r59', icon: FileText },
            { label: 'รายงาน 246-2', href: '/top-movers/r246', icon: FileText },
          ],
        },
      },
      { label: 'Fund Flow (NVDR)', href: '/nvdr', icon: Activity },
      {
        label: 'ข่าว & บทวิเคราะห์', href: '/news', icon: Newspaper,
        group: {
          id: 'news',
          children: [
            { label: 'มุมมองโบรก', href: '/analysts', icon: Scale },
            { label: 'ประกาศงบ', href: '/earnings', icon: FileBarChart },
            { label: 'ปฏิทินหลักทรัพย์', href: '/calendar', icon: CalendarDays },
          ],
        },
      },
      { label: 'เครื่องคำนวณ Warrant', href: '/calculator', icon: Calculator },
      { label: 'Knowledge Base', href: '/knowledge', icon: BookOpen },
      { label: 'เทียบหุ้น', href: '/compare', icon: GitCompare },
      { label: 'Report Card', href: '/report-card', icon: Award },
      { label: 'Backtest', href: '/backtest', icon: FlaskConical },
      { label: 'Survivor', href: '/survivor.html', icon: CandlestickChart, external: true },
    ],
  },
  {
    section: 'Scanner',
    items: [
      { label: 'แผนพรุ่งนี้', href: '/daily-report', icon: ClipboardList },
      { label: 'Quant Scanner', href: '/scanner', icon: ScanLine },
      { label: 'Lekkung Stock Scanner', href: '/scan-desk', icon: ListFilter },
      { label: 'RS Leaders', href: '/rs-leaders', icon: Trophy },
      { label: 'Martin Luk', href: '/luk', icon: Crosshair },
      { label: 'Market Stage', href: '/market-stage', icon: Layers, count: 'uptrend' },
    ],
  },
  {
    section: 'Valuation',
    items: [
      { label: 'PE / PBV Relative', href: '/valuation/pe-pbv', icon: Scale },
      { label: 'DCF', href: '/valuation/dcf', icon: Coins },
      { label: 'DDM', href: '/valuation/ddm', icon: CircleDollarSign },
    ],
  },
];

const GROUPS = NAV_GROUPS.flatMap(g => g.items).flatMap(i => (i.group ? [{ ...i.group, href: i.href }] : []));

const underPath = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + '/');

// หน้านี้ (หน้าหลักของกลุ่ม เมนูย่อย รวมหน้าลึก) อยู่ในกลุ่มไหนบ้าง
const groupsAt = (pathname: string): Record<string, boolean> =>
  Object.fromEntries(GROUPS.filter(g => [g, ...g.children].some(c => underPath(pathname, c.href))).map(g => [g.id, true]));

const storeKey = (id: string) => `sidebarGroup:${id}`;
const noSubscribe = () => () => {};

interface SidebarProps {
  open: boolean;
  desktopOpen: boolean;
  onClose: () => void;
  counts: NavCounts;
}

export default function Sidebar({ open, desktopOpen, onClose, counts }: SidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // ค่าที่จำไว้: ฝั่ง server และตอน hydrate เป็น "พับ" เสมอ แล้วค่อยอ่านของจริง
  const stored = useSyncExternalStore(
    noSubscribe,
    () => GROUPS.filter(g => readStore(storeKey(g.id)) === '1').map(g => g.id).join(),
    () => '',
  ).split(',');
  // ค่าในรอบที่เปิดอยู่ (ชนะค่าที่จำไว้): เข้าหน้าในกลุ่มไหน กลุ่มนั้นกางเอง
  const [session, setSession] = useState(() => ({ path: pathname, open: groupsAt(pathname) }));
  if (session.path !== pathname) {
    setSession({ path: pathname, open: { ...session.open, ...groupsAt(pathname) } });
  }
  const isOpen = (id: string) => session.open[id] ?? stored.includes(id);
  const setGroupOpen = (id: string, value: boolean) => {
    writeStore(storeKey(id), value ? '1' : '0');
    setSession(s => ({ ...s, open: { ...s.open, [id]: value } }));
  };

  function isActive(item: NavItem): boolean {
    if (item.activePrefix) return pathname.startsWith(item.activePrefix);
    const [hrefPath, hrefQs] = item.href.split('?');
    const matchesPath = item.exact
      ? pathname === hrefPath
      : (hrefPath === '/' ? pathname === '/' : underPath(pathname, hrefPath));
    if (!matchesPath) return false;
    if (!hrefQs) return true;
    const hrefParams = new URLSearchParams(hrefQs);
    for (const [key, val] of hrefParams.entries()) {
      if (searchParams.get(key) !== val) return false;
    }
    return true;
  }

  // Labels/section headers hide whenever the sidebar is collapsed for the
  // current context — mobile drawer closed (open=false) or desktop
  // collapsed (desktopOpen=false).
  const labelCls = `${open ? 'block' : 'hidden'} ${desktopOpen ? 'md:block' : 'md:hidden'}`;
  // แถวเมนู: มือถือสูง ≥ 44px
  const rowCls = 'flex items-center gap-2 rounded-lg transition-colors min-h-[44px] md:min-h-0 py-2.5 md:py-[6px]';
  const activeCls = 'bg-white/10 text-white font-medium';
  const idleCls = 'text-white/45 hover:text-white/75 hover:bg-white/[0.05]';
  const justifyCls = `${open ? 'justify-start' : 'justify-center'} md:justify-start`;

  function renderLink(item: NavItem, cls: string, onClick: () => void = onClose) {
    const Icon = item.icon;
    const label = item.count !== undefined ? `${item.label} (${counts[item.count]})` : item.label;
    const props = {
      href: item.href,
      onClick,
      title: label,
      className: `${rowCls} ${cls}`,
      children: (
        <>
          <Icon size={14} className="flex-shrink-0" />
          <span className={`truncate text-[13px] whitespace-nowrap ${labelCls}`}>{label}</span>
        </>
      ),
    };
    const key = item.href + item.label;
    return item.external ? <a key={key} {...props} /> : <Link key={key} {...props} />;
  }

  const renderItem = (item: NavItem, child = false) =>
    renderLink(item, [
      justifyCls,
      child ? `${open ? 'pl-7 pr-2' : 'px-2'} md:pl-7 md:pr-2` : 'px-2',
      isActive(item) ? activeCls : idleCls,
    ].join(' '));

  function renderGroup(item: NavItem, { id, children }: NonNullable<NavItem['group']>) {
    const expanded = isOpen(id);
    const inGroup = id in groupsAt(pathname);
    // ถ้ากางอยู่และมีเมนูย่อยชี้หน้าเดียวกัน (Sector Map) ให้แถบ active อยู่ที่เมนูย่อย
    const selfActive = pathname === item.href && !(expanded && children.some(c => c.href === item.href));
    const headCls = selfActive
      ? (inGroup && !expanded ? 'bg-white/10 text-[#8b9cff] font-medium' : activeCls)
      : inGroup ? 'text-[#8b9cff] font-medium hover:bg-white/[0.05]' : idleCls;
    const panelId = `nav-group-${id}`;
    return (
      <div key={id}>
        <div className="flex items-stretch gap-0.5">
          {renderLink(item, `flex-1 min-w-0 px-2 ${justifyCls} ${headCls}`, () => {
            setGroupOpen(id, true);
            onClose();
          })}
          <button
            type="button"
            onClick={() => setGroupOpen(id, !expanded)}
            aria-expanded={expanded}
            aria-controls={panelId}
            aria-label={`${expanded ? 'พับ' : 'กาง'}เมนูย่อย ${item.label}`}
            className={`flex-shrink-0 items-center justify-center rounded-lg w-11 min-h-[44px] md:w-8 md:min-h-0 transition-colors ${idleCls} ${open ? 'flex' : 'hidden'} ${desktopOpen ? 'md:flex' : 'md:hidden'}`}
          >
            <ChevronDown size={14} className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
          </button>
        </div>
        <div id={panelId} hidden={!expanded} className="mt-0.5 space-y-0.5">
          {children.map(c => renderItem(c, true))}
        </div>
      </div>
    );
  }

  return (
    <aside
      className={[
        'fixed md:static inset-y-0 left-0 z-30 overflow-hidden',
        'w-[75vw] max-w-[280px] flex-shrink-0 flex flex-col',
        desktopOpen ? 'md:w-[220px]' : 'md:w-0',
        'bg-[#0b0d12] border-r border-white/[0.07]',
        desktopOpen ? '' : 'md:border-r-0',
        'transition-all duration-200 ease-in-out',
        open ? 'translate-x-0' : '-translate-x-full md:translate-x-0',
      ].join(' ')}
    >
      {/* Logo row */}
      <div
        className="min-h-14 flex items-center justify-between px-3 md:px-4 border-b border-white/[0.07] flex-shrink-0"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <span className={`font-bold text-[15px] text-white tracking-tight whitespace-nowrap ${labelCls}`}>
          StockDesk
        </span>
        <span className={`font-bold text-[13px] text-white tracking-tight ${open ? 'hidden' : 'block'} md:hidden`}>
          SD
        </span>
        <button
          onClick={onClose}
          className="md:hidden p-2 rounded text-white/30 hover:text-white/70 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
        >
          <X size={15} />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-1 md:px-2 space-y-4">
        {NAV_GROUPS.map(group => (
          <div key={group.section}>
            <p className={`px-2 mb-1 text-[12px] font-semibold uppercase tracking-widest text-white/25 whitespace-nowrap ${labelCls}`}>
              {group.section}
            </p>
            <div className="space-y-0.5">
              {group.items.map(item => (item.group ? renderGroup(item, item.group) : renderItem(item)))}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-1 md:p-2 border-t border-white/[0.07] flex-shrink-0">
        <Link
          href="/settings"
          title="Settings"
          onClick={onClose}
          className={`${rowCls} px-2 text-[13px] ${pathname === '/settings' ? activeCls : idleCls} ${justifyCls}`}
        >
          <Settings size={13} className="flex-shrink-0" />
          <span className={`whitespace-nowrap ${labelCls}`}>Settings</span>
        </Link>
      </div>
    </aside>
  );
}
