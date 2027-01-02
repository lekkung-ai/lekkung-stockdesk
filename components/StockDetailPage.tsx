'use client';

// หน้าหุ้นรายตัว /stock/[ticker] — layout v3 (2027-01-02)
// หัวหน้า → เมนูลัดติดบน → สรุป → กราฟ → ไทม์ไลน์+ข่าว+บทวิเคราะห์ → เทคนิค → มูลค่า → งบการเงิน → บริษัท → เทียบกลุ่ม → ผู้ถือหุ้น/สิทธิ/Macro
// กติกา: ตัวเลขหนึ่งตัวมีบ้านหลักที่เดียว การ์ดสรุปดึงไปโชว์ซ้ำได้อีกครั้งเดียว · รายละเอียดยาวพับไว้ใน StockFold
// ขนาดตัวอักษร: หัวข้อ 20 / 17 · เนื้อหา 15–16 · รองลงมา 14 (เล็กสุด) · เขียว/แดงเฉพาะดี/แย่
// (class เฉพาะหน้านี้ ไม่แตะ token ทั้งแอปใน globals.css)

import { useState, useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, AlertTriangle } from 'lucide-react';
import { bangkokDateKey } from '@/lib/utils';
import StockChart from './StockChart';
import RsLineChart from './RsLineChart';
import AiAssistant from './AiAssistant';
import PeerComparisonTable from './PeerComparisonTable';
import FairValueCompare, { useFairValue } from './FairValueCompare';
import MacroFactorCard from './MacroFactorCard';
import StockTimeline from './StockTimeline';
import { BUCKET_LABEL, BUCKET_BADGE_STYLE } from '@/lib/earningsBucket';
import type { CalendarRow } from '@/app/api/corporate-action/route';
import { latestQuarterProfit, type Statements } from '@/lib/statements';
import type { CompanyProfile } from '@/lib/companyProfile';
import CompanyProfileCard from '@/components/CompanyProfileCard';
import type { Basis } from '@/lib/valuationHistory';
import StockValuationHistory, { DividendYears, useValuationHistory } from '@/components/StockValuationHistory';
import StockFold from '@/components/StockFold';
import StockSectionNav from '@/components/StockSectionNav';
import SafeSection from '@/components/SafeSection';
import StockFinancials from '@/components/StockFinancials';
import StockTechnicals from '@/components/StockTechnicals';
import type { F45Data } from '@/app/api/f45/[ticker]/route';
import type { ShareholderData } from '@/app/api/shareholder/[ticker]/route';
import NewsFlagBadges from '@/components/NewsFlagBadges';
import NewListingBadgeView from '@/components/NewListingBadgeView';
import { thaiDateLabel, type ListingStatus } from '@/lib/listingStatus';
import { isNewline, type DetailKind, type DetailPart } from '@/lib/checklistDisplay';
import { sepaChecklistItems, type SepaChecklistRow } from '@/lib/sepaChecklist';
import { kellStatusLabel, KELL_LEADER_TITLE } from '@/lib/kellLeader';
import { kellChecklistItems, type KellChecklistRow } from '@/lib/kellChecklist';
import type { MacroFactor } from '@/lib/macroFactors';
import type { PeerGroup } from '@/lib/peerGroup';
import type { ValuationSnapshot } from '@/lib/valuation';
import { getScanGeneratedAt } from '@/lib/scanGeneratedAt';
import { StrategyPlanCard, ScanHistoryCard, MoneyFlowCard, type PlanCheck } from './StockInsightCards';
import type { StockInsights } from '@/lib/stockInsights';
import { techSummary, fundSummary, type SummaryLine } from '@/lib/stockSummary';
import { pendingLabel, shownStage, type StagePending } from '@/lib/stageConfirm';

// ── Prop types (all from server component) ─────────────────────────────────
interface StageEntry {
  Ticker: string;
  Stage: string;
  Price: number;
  EMA50: number | null;  // null = ข้อมูลไม่ถึง 50 / 200 วัน (เช่นหุ้นจดทะเบียนใหม่)
  EMA200: number | null;
  Bar_Count: number;
  'ADTV(MB)': number | null;
  /** Stage ที่รอยืนยัน (แบบ D) · Stage / Bar_Count ข้างบนเป็นค่ายืนยันแล้ว */
  pending?: StagePending | null;
}
interface SepaEntry {
  Ticker: string;
  Price: number;
  RS_Rating: number;
  SMA_50: number;
  SMA_200: number;
  '52W_High': number;
  '%_From_High': number;
}
interface KellEntry {
  Ticker: string;
  Signal: string;
  Price: number;
  EMA10: number;
  'Dist_EMA10_%': number;
  'ADTV(MB)': number;
  Status: string;
}
interface BreakoutEntry {
  Ticker: string;
  Price: number;
  Box_Low: number;
  'Box_High(Break)': number;
  To_Break: number;
  'ADTV(MB)': number;
  Box_Width: number;
  SMA150_Chg: number;
}
interface CombinedEntry {
  ticker: string;
  price: number;
  stage: string | null;
  rs_score: number;
  combo_score: number;
  sepa: boolean;
  kell: boolean;
  breakout: boolean;
  // ADTV ต่ำกว่า floor (10 ลบ./วัน) ในสแกนที่ผ่าน (sepa/kell) — combo_score
  // นับรวมตามปกติ (confluence คนละแกนกับ liquidity) field นี้แค่ให้ badge
  // "ADTV ต่ำ" ติด optional กัน JSON เก่า
  Low_Liquidity?: boolean;
}
interface SectorInfo { sector: string; subsector: string; }
interface NewsItem {
  title: string;
  link: string;
  pubDate: string;
  ts: number;
  source: string;
  sentiment: 'pos' | 'neg' | 'neu';
}
interface ResearchItem {
  title: string;
  link: string;
  pubDate: string;
  ts: number;
  source: string;
  broker: string | null;
  targetPrice: number | null;
  rating: string | null;
  companyName?: string | null;
  fileUrl?: string | null;
}

interface SecData {
  headers: string[];
  rows: Record<string, string>[];
}
interface FundamentalData {
  pe: number | null;
  pb: number | null;
  roe: number | null;
  eps: number | null;
  de: number | null;
  deMissing: boolean;
  divYield: number | null;
  marketCap: string;
  payoutRatio: number | null;
}

interface Props {
  ticker: string;
  stageEntry: StageEntry | null;
  sepaEntry: SepaEntry | null;
  kellEntry: KellEntry | null;
  breakoutEntry: BreakoutEntry | null;
  combinedEntry: CombinedEntry | null;
  sectorInfo: SectorInfo | null;
  isPpbp?: boolean;
  listingStatus?: ListingStatus | null;
  /** sepa_checklist.json แถวของหุ้นนี้ (null = ไม่มีในไฟล์ / ไฟล์ยังไม่มี) */
  sepaChecklist?: SepaChecklistRow | null;
  /** อ่าน sepa_checklist.json ได้ไหม — false = ไฟล์ยังไม่มี → การ์ด SEPA แบบเดิมทุกอย่าง */
  sepaChecklistLoaded?: boolean;
  /** kell_checklist.json แถวของหุ้นนี้ (null = ไม่มีในไฟล์ / ไฟล์ยังไม่มี) */
  kellChecklist?: KellChecklistRow | null;
  /** อ่าน kell_checklist.json ได้ไหม — false = ไฟล์ยังไม่มี → การ์ด Kell แบบเดิมทุกอย่าง */
  kellChecklistLoaded?: boolean;
  isFund?: boolean;
  /** อันดับ RS ในกลุ่มเดียวกับตารางเทียบกลุ่ม (null = คำนวณไม่ได้ → ไม่โชว์อันดับ) */
  rsRank?: { rank: number; n: number; group: string } | null;
  /** การ์ด จุดเข้า / ประวัติในสแกน / แรงเงิน & กลุ่ม (ตัดเฉพาะหุ้นนี้ฝั่ง server · ไม่ส่ง → ไม่โชว์การ์ด) */
  insights?: StockInsights | null;
  /** server รู้ว่าหุ้นนี้มีไฟล์ RS line ไหม (lib/rsLineManifest) · false = กราฟไม่ขอไฟล์ · ไม่ส่ง = ขอไฟล์เหมือนเดิม */
  hasRsLine?: boolean | null;
  /** มีไฟล์ไทม์ไลน์ของหุ้นนี้ (lib/timelineManifest) · ไม่มี = ซ่อนส่วนนี้ */
  hasTimeline?: boolean;
  // ── ตัดจากไฟล์ทั้งก้อนฝั่ง server (ห้าม import combined / market_stage / weinstein / macro ในหน้านี้) ──
  /** แถวของตาราง "เทียบกลุ่ม" */
  peerGroup: PeerGroup;
  /** P/E · P/BV ของหุ้นและของกลุ่มเทียบ (ราคาเหมาะสม) */
  valuation: ValuationSnapshot;
  /** ปัจจัยมหภาคที่กระทบหุ้นนี้ (ว่าง = ไม่มีแท็บ Macro) */
  macroFactors: MacroFactor[];
  /** วันทำการที่มีข้อมูลราคา ถ้าเป็นหุ้นจดทะเบียนใหม่ (ป้าย IPO) · ไม่ใช่ = null */
  newListingDays: number | null;
}

// ── type scale / colors (หน้านี้เท่านั้น) ─────────────────────────────────────
const META = 'text-[#a3aabb]'; // 2026-11-20: สว่างขึ้นจาก #848ca0 (อ่านง่ายขึ้น) — ใช้เฉพาะไฟล์นี้
const INK2 = 'text-[#b4bac8]';
const INK = 'text-[#eceef3]';
const UP_TXT = 'text-[#1D9E75]';
const DOWN_TXT = 'text-[#E24B4A]';
const CARD = '@container bg-[#13161e] border border-white/[0.07] rounded-xl';
const TILE = 'bg-white/[0.035] rounded-lg px-3 py-2.5 min-w-0';

/** สีตัวอักษรของ stage ในการ์ดสรุป — เขียว/แดงเฉพาะขาขึ้น/ขาลงชัดเจน */
function stageTextCls(stage: string | null): string {
  if (stage === 'S.Bull' || stage === 'Bull') return UP_TXT;
  if (stage === 'Bear') return DOWN_TXT;
  return INK;
}

function fmtMoney(n: number | null): string {
  if (n == null) return '—';
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2)} ล้านล้าน`;
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2)} พันล้าน`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(1)} ล้าน`;
  return `${sign}${abs.toLocaleString('th-TH')}`;
}
function signedPct(v: number, digits = 1): string {
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(digits)}%`;
}
function thDate(iso: string): string {
  return new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' });
}
function thShortDateTime(iso: string | number): string {
  return new Date(iso).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });
}

// ── small building blocks ───────────────────────────────────────────────────
function Chip({ children, tone = 'neutral', className = '', title }: { children: ReactNode; tone?: 'neutral' | 'good' | 'bad' | 'warn' | 'info' | 'purple' | 'amber'; className?: string; title?: string }) {
  const cls = {
    neutral: `bg-white/[0.05] ${INK2} border-white/[0.08]`,
    good: 'bg-[#1D9E75]/12 text-[#1D9E75] border-[#1D9E75]/30',
    bad: 'bg-[#E24B4A]/12 text-[#E24B4A] border-[#E24B4A]/30',
    warn: 'bg-[#EF9F27]/12 text-[#EF9F27] border-[#EF9F27]/30',
    info: 'bg-[#378ADD]/12 text-[#378ADD] border-[#378ADD]/30',
    purple: 'bg-[#7F77DD]/15 text-[#7F77DD] border-[#7F77DD]/30',
    amber: 'bg-amber-500/12 text-amber-400 border-amber-500/30',
  }[tone];
  return (
    <span title={title} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[14px] font-medium whitespace-nowrap ${cls} ${className}`}>
      {children}
    </span>
  );
}

function SectionHeading({ children, color, right }: { children: ReactNode; color: string; right?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 mb-3">
      <h2 className={`flex items-center gap-2.5 text-[20px] font-semibold ${INK}`}>
        <span className="inline-block h-4 w-[3px] rounded" style={{ background: color }} />
        {children}
      </h2>
      {right}
    </div>
  );
}

function SubHeading({ children, right, first = false }: { children: ReactNode; right?: ReactNode; first?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 flex-wrap mb-2 ${first ? '' : 'mt-5'}`}>
      <h3 className={`text-[16px] font-semibold ${INK}`}>{children}</h3>
      {right}
    </div>
  );
}

function Tile({ label, value, sub, valueCls = INK, subCls = META, testId }: { label: string; value: ReactNode; sub?: ReactNode; valueCls?: string; subCls?: string; testId?: string }) {
  return (
    <div className={TILE} data-testid={testId}>
      <div className={`text-[14px] font-medium ${META}`}>{label}</div>
      <div className={`text-[18px] font-semibold leading-snug mt-0.5 break-words ${valueCls}`}>{value}</div>
      {sub != null && <div className={`text-[14px] mt-0.5 break-words ${subCls}`}>{sub}</div>}
    </div>
  );
}

function Verdict({ line }: { line: SummaryLine | null }) {
  if (!line) return null;
  const cls = line.tone === 'good'
    ? 'bg-[#1D9E75]/10 text-[#9fe3c8]'
    : line.tone === 'bad'
      ? 'bg-[#E24B4A]/10 text-[#f5b5b4]'
      : `bg-white/[0.04] ${INK2}`;
  return <div className={`text-[14px] px-3 py-2 rounded-lg mb-3 ${cls}`} data-testid="summary-verdict" data-tone={line.tone}>{line.text}</div>;
}

// ── SEPA checklist (เดิม: sepa.json 5 ข้อ — ใช้เมื่อไม่มี sepa_checklist.json) ──────
function SepaChecklist({ entry }: { entry: SepaEntry }) {
  const fromHigh = entry['%_From_High'];
  const items = [
    { label: 'Price > SMA 50', pass: entry.Price > entry.SMA_50, detail: `${entry.Price.toFixed(2)} > ${entry.SMA_50.toFixed(2)}` },
    { label: 'Price > SMA 200', pass: entry.Price > entry.SMA_200, detail: `${entry.Price.toFixed(2)} > ${entry.SMA_200.toFixed(2)}` },
    { label: 'SMA50 > SMA200 (Uptrend)', pass: entry.SMA_50 > entry.SMA_200, detail: `${entry.SMA_50.toFixed(2)} > ${entry.SMA_200.toFixed(2)}` },
    { label: 'RS Rating ≥ 70', pass: entry.RS_Rating >= 70, detail: String(entry.RS_Rating) },
    { label: '% From 52W High ≤ 25%', pass: Math.abs(fromHigh) <= 25, detail: `${fromHigh > 0 ? '+' : ''}${fromHigh.toFixed(1)}%` },
  ];
  return (
    <div>
      {items.map(item => <CheckRow key={item.label} pass={item.pass} label={item.label} detail={item.detail} />)}
    </div>
  );
}

const DETAIL_CLS: Record<DetailKind, string> = {
  price: 'text-[#7dd3fc] font-semibold', // สีฟ้า = ราคาปัจจุบันเท่านั้น
  val: '',
  op: '',
  opfail: `${DOWN_TXT} font-bold`,
  fail: `${DOWN_TXT} font-bold`,
  note: 'text-[#9aa1b2]',
};

function CheckRow({ pass, num, label, detail, parts }: { pass: boolean; num?: number; label: string; detail?: string; parts?: DetailPart[] }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 border-b border-white/[0.05] last:border-0" data-pass={pass ? 'true' : 'false'}>
      <div className="flex items-start gap-2.5 min-w-0">
        <span className={`mt-[3px] grid h-[18px] w-[18px] flex-none place-items-center rounded-full text-[14px] font-bold ${pass ? 'bg-[#1D9E75]/15 text-[#1D9E75]' : 'bg-[#E24B4A]/15 text-[#E24B4A]'}`}>
          {pass ? '✓' : '✗'}
        </span>
        <span className={`text-[15px] ${INK} leading-[1.6]`}>
          {num != null && <span className="text-[#6f778a] font-medium mr-1">{num}.</span>}
          {label}
        </span>
      </div>
      <span className={`text-[14px] leading-[1.6] flex-shrink-0 text-right tabular-nums text-[#c3c8d4] ${parts?.some(p => isNewline(p)) ? 'whitespace-pre-line' : ''}`}>
        {parts
          ? parts.map((p, i) => (isNewline(p) ? <br key={i} /> : <span key={i} className={DETAIL_CLS[p.kind]}>{p.text}</span>))
          : detail}
      </span>
    </div>
  );
}

// ── SEPA 8 ข้อ (sepa_checklist.json) ─────────────────────────────────────────
function SepaChecklist8({ row }: { row: SepaChecklistRow }) {
  return (
    <div data-testid="sepa-checklist-8">
      {sepaChecklistItems(row).map(item => (
        <CheckRow key={item.n} pass={item.pass} num={item.n} label={item.label} parts={item.parts} />
      ))}
    </div>
  );
}

// ── Oliver Kell 7 ข้อ (kell_checklist.json) — style แถวเดียวกับ SEPA 8 ข้อ ─────────
function KellChecklist7({ row }: { row: KellChecklistRow }) {
  return (
    <div data-testid="kell-checklist-7">
      {kellChecklistItems(row).map(item => (
        <CheckRow key={item.n} pass={item.pass} num={item.n} label={item.label} parts={item.parts} />
      ))}
    </div>
  );
}

// ── Listing status banner (delisted / renamed · active / unknown → nothing) ──
function ListingStatusBanner({ status }: { status: ListingStatus | null }) {
  if (status?.status === 'delisted') {
    const date = thaiDateLabel(status.date);
    return (
      <div
        className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#E24B4A]/10 border border-[#E24B4A]/30 text-[14px] text-[#E24B4A]"
        data-testid="listing-status-banner"
        data-status="delisted"
      >
        <AlertTriangle size={14} className="flex-shrink-0" />
        <span>
          {status.stillTrading ? (
            <span className="font-bold">ตลาดประกาศเพิกถอนแล้ว · ยังเปิดซื้อขายชั่วคราว</span>
          ) : (
            <>
              <span className="font-bold">{date ? `ตลาดประกาศเพิกถอนเมื่อ ${date}` : 'ตลาดประกาศเพิกถอนแล้ว'}</span> · ข้อมูลด้านล่างเป็นข้อมูลล่าสุดที่มี
            </>
          )}
        </span>
      </div>
    );
  }
  if (status?.status === 'renamed' && status.newTicker) {
    const date = thaiDateLabel(status.date);
    return (
      <div
        className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#378ADD]/10 border border-[#378ADD]/30 text-[14px] text-[#378ADD]"
        data-testid="listing-status-banner"
        data-status="renamed"
        title={date ? `พบครั้งแรก ${date}` : undefined}
      >
        <AlertTriangle size={14} className="flex-shrink-0" />
        <span>
          เปลี่ยนชื่อเป็น{' '}
          <Link href={`/stock/${encodeURIComponent(status.newTicker)}`} className="font-bold underline underline-offset-2 hover:text-white">
            {status.newTicker}
          </Link>
        </span>
      </div>
    );
  }
  return null;
}

type TabKey = 'holders' | 'calendar' | 'sec' | 'macro';

// ── Main component ──────────────────────────────────────────────────────────
export default function StockDetailPage({
  ticker,
  stageEntry,
  sepaEntry,
  kellEntry,
  breakoutEntry,
  combinedEntry,
  sectorInfo,
  isPpbp = false,
  listingStatus = null,
  sepaChecklist = null,
  sepaChecklistLoaded = false,
  kellChecklist = null,
  kellChecklistLoaded = false,
  isFund = false,
  rsRank = null,
  insights = null,
  hasRsLine = null,
  hasTimeline = false,
  peerGroup,
  valuation,
  macroFactors,
  newListingDays,
}: Props) {
  const router = useRouter();

  // ป้ายผ่าน/ไม่ผ่านเชื่อ sepa.json เสมอ · sepa_checklist ไม่ตรง (เช่นไฟล์คนละรอบ) → เตือนใน console เท่านั้น
  useEffect(() => {
    if (sepaChecklist && sepaChecklist.All_Pass !== !!sepaEntry) {
      console.warn(`[SEPA] ${ticker}: sepa_checklist All_Pass=${sepaChecklist.All_Pass} but sepa.json ${sepaEntry ? 'has' : 'does not have'} it - showing sepa.json's verdict`);
    }
  }, [ticker, sepaChecklist, sepaEntry]);
  // ป้าย Kell เชื่อ oliver_kell.json เสมอ · kell_checklist ไม่ตรง → เตือนใน console เท่านั้น
  useEffect(() => {
    if (kellChecklist && kellChecklist.All_Pass !== !!kellEntry) {
      console.warn(`[Kell] ${ticker}: kell_checklist All_Pass=${kellChecklist.All_Pass} but oliver_kell.json ${kellEntry ? 'has' : 'does not have'} it - showing oliver_kell.json's verdict`);
    }
  }, [ticker, kellChecklist, kellEntry]);
  const [chartHeight, setChartHeight] = useState(350);
  const [quote, setQuote] = useState<{ price: number; change1d: number; shortName: string } | null>(null);
  const [quoteAt, setQuoteAt] = useState<number | null>(null);
  const [fundamental, setFundamental] = useState<FundamentalData | null>(null);
  const [news, setNews] = useState<NewsItem[] | null>(null);
  const [newsIsGeneral, setNewsIsGeneral] = useState(false);
  const [research, setResearch] = useState<ResearchItem[] | null>(null);
  const [sec59, setSec59] = useState<SecData | null>(null);
  const [sec246, setSec246] = useState<SecData | null>(null);
  const [upcomingCA, setUpcomingCA] = useState<CalendarRow[]>([]);
  const [statements, setStatements] = useState<Statements | null>(null);
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [basis, setBasis] = useState<Basis[] | null>(null);
  const [f45, setF45] = useState<F45Data | null>(null);
  const [shareholders, setShareholders] = useState<ShareholderData | null>(null);
  const [shareholdersFailed, setShareholdersFailed] = useState(false);
  const [fullCA, setFullCA] = useState<CalendarRow[] | null>(null);
  const [tab, setTab] = useState<TabKey>('holders');

  // Suppress unused warning for breakoutEntry (used as existence check)
  void breakoutEntry;

  useEffect(() => {
    const update = () => setChartHeight(window.innerWidth < 768 ? 250 : 350);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    fetch(`/api/quote/${encodeURIComponent(ticker)}?soft=1`)
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data?.price != null) { setQuote(data); setQuoteAt(Date.now()); } })
      .catch(() => {});
  }, [ticker]);

  useEffect(() => {
    fetch(`/api/fundamental/${encodeURIComponent(ticker)}?soft=1`)
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data && !data.error && !data.noData) setFundamental(data); })
      .catch(() => {});
  }, [ticker]);

  useEffect(() => {
    fetch(`/api/news/${encodeURIComponent(ticker)}`)
      .then(r => r.json())
      .then(data => {
        setNews(data.news ?? []);
        setNewsIsGeneral(data.isGeneral ?? false);
      })
      .catch(() => setNews([]));
  }, [ticker]);

  useEffect(() => {
    fetch(`/api/research/${encodeURIComponent(ticker)}`)
      .then(r => r.json())
      .then(data => setResearch(data.research ?? []))
      .catch(() => setResearch([]));
  }, [ticker]);

  useEffect(() => {
    const t = encodeURIComponent(ticker);
    fetch(`/api/sec-report?type=59&ticker=${t}`)
      .then(r => r.json())
      .then(d => setSec59(d))
      .catch(() => setSec59({ headers: [], rows: [] }));
    fetch(`/api/sec-report?type=246&ticker=${t}`)
      .then(r => r.json())
      .then(d => setSec246(d))
      .catch(() => setSec246({ headers: [], rows: [] }));
  }, [ticker]);

  useEffect(() => {
    const from = bangkokDateKey(); // today .. +7 days, Asia/Bangkok
    const to = bangkokDateKey(Date.now() + 7 * 86400000);
    fetch(`/api/corporate-action?symbol=${encodeURIComponent(ticker)}&from=${from}&to=${to}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => setUpcomingCA(data?.rows ?? []))
      .catch(() => setUpcomingCA([]));
  }, [ticker]);

  useEffect(() => {
    // ?soft=1: "ไม่มีข้อมูล" เป็นคำตอบปกติ (กองทุน / หุ้นเปลี่ยนชื่อ) ไม่ใช่ 404 ที่ browser ฟ้อง console — เหมือน endpoint อื่นของหน้านี้
    fetch(`/api/financial-history/${encodeURIComponent(ticker)}?soft=1&v=5`)
      .then(r => r.ok ? r.json() : null)
      .then(data => { setStatements(data?.statements?.annual && data.statements.quarterly ? data.statements : null); setProfile(data?.profile ?? null); setBasis(Array.isArray(data?.basis) ? data.basis : null); })
      .catch(() => { setStatements(null); setProfile(null); setBasis(null); });
  }, [ticker]);

  useEffect(() => {
    fetch(`/api/f45/${encodeURIComponent(ticker)}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => { setF45(data ?? null); })
      .catch(() => { setF45(null); });
  }, [ticker]);

  useEffect(() => {
    fetch(`/api/shareholder/${encodeURIComponent(ticker)}?soft=1`)
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        const ok = data && !data.noData ? (data as ShareholderData) : null;
        setShareholders(ok);
        setShareholdersFailed(!ok);
      })
      .catch(() => { setShareholders(null); setShareholdersFailed(true); });
  }, [ticker]);

  useEffect(() => {
    fetch(`/api/corporate-action?symbol=${encodeURIComponent(ticker)}&from=2024-01-01&to=2027-12-31`)
      .then(r => r.ok ? r.json() : null)
      .then(data => setFullCA(data?.rows ?? []))
      .catch(() => setFullCA([]));
  }, [ticker]);

  const hasAnyScan = !!(stageEntry ?? sepaEntry ?? kellEntry ?? combinedEntry);
  const stage = stageEntry?.Stage ?? shownStage(combinedEntry); // stageEntry = Stage ยืนยันแล้ว (page.tsx)
  const rs = combinedEntry?.rs_score ?? null;
  const isFinancials = sectorInfo?.sector === 'Financials';

  const livePrice = quote?.price ?? combinedEntry?.price ?? null;
  const fv = useFairValue(ticker, livePrice, valuation);
  const past = useValuationHistory(ticker, basis);

  // ── ตัวเลขการ์ดสรุป (ใช้แหล่งเดียวกับส่วนรายละเอียด) ──
  const sepaPassCount = sepaChecklist ? sepaChecklist.Pass_Count : sepaEntry ? 8 : null;
  const fromHigh = sepaChecklist && sepaChecklist['52W_High'] > 0
    ? { pct: (sepaChecklist.Price / sepaChecklist['52W_High'] - 1) * 100, high: sepaChecklist['52W_High'] }
    : sepaEntry ? { pct: sepaEntry['%_From_High'], high: sepaEntry['52W_High'] } : null;
  const adtv = stageEntry?.['ADTV(MB)'] ?? null;
  const scanAt = getScanGeneratedAt('market_stage');
  const flowCard = insights ? <MoneyFlowCard data={insights.moneyFlow} scanAt={scanAt} /> : null;
  const techLine = hasAnyScan
    ? techSummary({ sepaPassCount, sepaPass: !!sepaEntry, kellPass: !!kellEntry, kellPassCount: kellChecklist?.Pass_Count ?? null, stage })
    : null;
  const f45Found = f45?.found ? f45 : null;
  // กำไรไตรมาสล่าสุด: F45 มาก่อน · ไม่มีรายงาน F45 → งบรายไตรมาสของ Yahoo (ป้ายบอกงวดเสมอ)
  const qp = latestQuarterProfit(statements);
  const profitQ = f45Found?.netProfit != null
    ? { label: f45Found.quarter ? `กำไร ${f45Found.quarter}` : 'กำไรไตรมาสล่าสุด', value: f45Found.netProfit, yoy: f45Found.netProfitYoY ?? null }
    : qp && statements?.currency === 'THB' ? { label: `กำไรไตรมาส ${qp.label}`, value: qp.value, yoy: qp.yoy } : null;
  // ปันผล: รวมที่ขึ้น XD ใน 12 เดือนล่าสุด ÷ ราคา (ชุดเดียวกับตารางปันผลในส่วนงบ) · Yahoo ไม่มีประวัติปันผล → ปันผลของปีงบล่าสุด
  const fyDps = fv.ddmInputs?.dps ?? null;
  const has12 = !!past?.years.length;
  const dps = has12 ? past!.div12.total : fyDps;
  const divYield = dps != null && dps > 0 && livePrice ? (dps / livePrice) * 100 : has12 ? null : fundamental?.divYield ?? null;
  const divSub = has12 && dps === 0 ? 'ไม่มี XD ใน 12 เดือน' : dps != null && dps > 0 ? `${Number(dps.toFixed(4))} บาท · ${has12 ? 'XD ใน 12 เดือน' : 'ปีงบล่าสุด'}` : undefined;
  const fundLine = fundSummary({ fairUpsidePct: fv.loading ? null : fv.medianUpside, fairDiverged: fv.diverged, profitYoYPct: profitQ?.yoy ?? null, pastBelowPct: past?.pe?.s.below ?? null });
  const grp = fv.group;
  const groupLabel = grp ? (grp.level === 'sector' ? `sector ${grp.sector}` : grp.sector) : null;

  // ── แท็บ: ซ่อนแท็บที่โหลดเสร็จแล้วไม่มีข้อมูล · ตัวเลขข้างชื่อ = จำนวนรายการเมื่อโหลดเสร็จ (ข่าว/บทวิเคราะห์อยู่ในไทม์ไลน์) ──
  const macroCount = macroFactors.length;
  const secRows = (sec59?.rows.length ?? 0) + (sec246?.rows.length ?? 0);
  const tabs: { key: TabKey; label: string; count: number | null; visible: boolean }[] = [
    { key: 'holders', label: 'ผู้ถือหุ้นใหญ่', count: null, visible: !shareholdersFailed },
    { key: 'calendar', label: 'ปฏิทินหลักทรัพย์', count: fullCA ? fullCA.length : null, visible: fullCA === null || fullCA.length > 0 },
    { key: 'sec', label: '59-2 / 246-2', count: sec59 && sec246 ? secRows : null, visible: sec59 === null || sec246 === null || secRows > 0 },
    { key: 'macro', label: 'Macro', count: null, visible: macroCount > 0 },
  ];
  const visibleTabs = tabs.filter(t => t.visible);
  const activeTab: TabKey | null = visibleTabs.some(t => t.key === tab) ? tab : visibleTabs[0]?.key ?? null;

  const changeAbs = quote && quote.change1d !== -100 ? quote.price - quote.price / (1 + quote.change1d / 100) : null;
  const changeCls = quote ? (quote.change1d > 0 ? UP_TXT : quote.change1d < 0 ? DOWN_TXT : META) : META;

  // ── ตัวเลขที่ไม่มีที่อื่นในหน้า (P/E ROE ปันผล อยู่ในสรุป · D/E อยู่ในงบดุล) ──
  const moreNumbers: { label: string; value: string }[] = fundamental ? [
    ...(fundamental.marketCap ? [{ label: 'มูลค่าบริษัท', value: fundamental.marketCap }] : []),
    ...(fundamental.eps != null ? [{ label: 'กำไรต่อหุ้น 12 เดือน', value: `${fundamental.eps.toFixed(2)} บาท` }] : []),
    ...(fundamental.payoutRatio != null ? [{ label: 'จ่ายปันผลจากกำไร', value: `${fundamental.payoutRatio.toFixed(1)}%` }] : []),
    ...(!past?.pb && fundamental.pb != null ? [{ label: 'P/BV', value: `${fundamental.pb.toFixed(2)} เท่า` }] : []),
    ...(!statements && !isFinancials && fundamental.de != null ? [{ label: 'หนี้มีดอกเบี้ย/ทุน', value: `${(fundamental.de / 100).toFixed(2)} เท่า` }] : []),
  ] : [];

  // ── เช็กลิสต์ที่พับไว้ในการ์ดกลยุทธ์ (ป้ายผ่าน/ไม่ผ่านเชื่อ sepa.json / oliver_kell.json เหมือนเดิม) ──
  const kellStatus = kellEntry ? kellStatusLabel(kellEntry.Status, rs) : null;
  const checks: PlanCheck[] = hasAnyScan ? [
    {
      key: 'sepa', label: 'SEPA',
      result: sepaEntry ? <Chip tone="good">ผ่าน 8/8</Chip> : <Chip tone="bad">ไม่ผ่าน{sepaChecklist ? ` ${sepaChecklist.Pass_Count}/8` : ''}</Chip>,
      node: sepaChecklist ? <SepaChecklist8 row={sepaChecklist} /> : sepaEntry ? <SepaChecklist entry={sepaEntry} />
        : <p className={`text-[15px] ${META} py-2`}>{sepaChecklistLoaded && !isFund ? 'ข้อมูลราคาไม่พอคำนวณ' : 'ไม่ผ่าน SEPA Trend Template'}</p>,
    },
    {
      key: 'kell', label: 'Oliver Kell',
      result: kellEntry ? <Chip tone="info">ผ่าน · {kellEntry.Signal}</Chip> : <Chip>ไม่ผ่าน{kellChecklist ? ` ${kellChecklist.Pass_Count}/7` : ''}</Chip>,
      node: (
        <>
          {kellChecklist ? <KellChecklist7 row={kellChecklist} /> : !kellEntry && <p className={`text-[15px] ${META} py-2`}>{kellChecklistLoaded && !isFund ? 'ข้อมูลราคาไม่พอคำนวณ' : 'ไม่ผ่าน Oliver Kell EMAC'}</p>}
          {kellStatus && <p className={`pt-2 text-[15px] ${INK2}`} title={kellStatus.leader ? KELL_LEADER_TITLE : undefined}>สถานะ: {kellStatus.text}</p>}
        </>
      ),
    },
  ] : [];
  // งบล่าสุดที่บริษัทแจ้ง SET (F45) — มีเฉพาะเมื่อมีรายงาน · ไม่มี = ตารางงบด้านล่างบอกแทน
  const f45Block = f45Found ? (
    <div className="@container mb-5" data-testid="f45">
            <SubHeading
              first
              right={f45Found.bucket ? (
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[14px] font-bold ${BUCKET_BADGE_STYLE[f45Found.bucket]}`}>
                  {BUCKET_LABEL[f45Found.bucket]}
                </span>
              ) : undefined}
            >
              งบล่าสุด (F45){f45Found.quarter ? ` · ${f45Found.quarter}` : ''}
            </SubHeading>
              <>
                <div className="grid grid-cols-2 @lg:grid-cols-3 gap-2">
                  <Tile
                    label="กำไร (ขาดทุน) สุทธิ"
                    value={f45Found.netProfit != null ? <>{fmtMoney(f45Found.netProfit)} <span className={`text-[14px] font-normal ${META}`}>บาท</span></> : '—'}
                    sub={f45Found.netProfitYoY != null ? `${signedPct(f45Found.netProfitYoY)} YoY` : undefined}
                    subCls={f45Found.netProfitYoY == null ? META : f45Found.netProfitYoY >= 0 ? UP_TXT : DOWN_TXT}
                  />
                  <Tile
                    label="กำไรต่อหุ้น (EPS)"
                    value={f45Found.eps != null ? <>{f45Found.eps.toFixed(2)} <span className={`text-[14px] font-normal ${META}`}>บาท</span></> : '—'}
                    sub={f45Found.epsYoY != null ? `${signedPct(f45Found.epsYoY)} YoY` : undefined}
                    subCls={f45Found.epsYoY == null ? META : f45Found.epsYoY >= 0 ? UP_TXT : DOWN_TXT}
                  />
                  <Tile label="รายงานผู้สอบบัญชี" value={<span className="text-[14px]">{f45Found.auditorOpinion ?? '—'}</span>} />
                </div>
                {f45Found.reason && (
                  <div className={`mt-2 ${TILE}`}>
                    <div className={`text-[14px] ${META} mb-0.5`}>สาเหตุ</div>
                    <div className={`text-[14px] ${INK2} leading-relaxed`}>{f45Found.reason}</div>
                  </div>
                )}
                <p className={`text-[14px] ${META} mt-2`}>
                  {f45Found.quarter ?? ''}{f45Found.periodEnd ? `${f45Found.quarter ? ' · ' : ''}สิ้นสุด ${f45Found.periodEnd}` : ''}
                  {(f45Found.quarter || f45Found.periodEnd) ? ' · ' : ''}ที่มา: SET (ผ่าน Settrade) · อัปเดตทุก 6 ชม.
                  {f45Found.newsUrl && (
                    <> · <a href={f45Found.newsUrl} target="_blank" rel="noopener noreferrer" className="text-[#8b9cff] hover:text-[#b4bfff]">ดูข่าวเต็ม</a></>
                  )}
                  {f45Found.mdaUrl && (
                    <> · <a href={f45Found.mdaUrl} target="_blank" rel="noopener noreferrer" className="text-[#8b9cff] hover:text-[#b4bfff]">MD&A</a></>
                  )}
                </p>
              </>
    </div>
  ) : null;
  const secLink = 'inline-flex min-h-11 items-center text-[15px] text-[#a5b2ff] hover:text-white';
  const finFooter = (
    <>
      {past && <DividendYears years={past.years} />}
      <a href={`https://market.sec.or.th/public/idisc/th/viewmore/fs-full?searchSymbol=${encodeURIComponent(ticker)}`} target="_blank" rel="noopener noreferrer" className={secLink}>งบฉบับเต็มที่ ก.ล.ต. ↗</a>
    </>
  );

  return (
    <div className="@container p-4 md:p-6 space-y-7 text-[14px] tabular-nums" data-testid="stock-detail-v2">

      {/* ── ① Header ── */}
      <div className="space-y-3">
        <button
          onClick={() => router.back()}
          className={`flex items-center gap-1.5 min-h-11 text-[15px] ${META} hover:text-[#b4bac8] transition-colors`}
        >
          <ArrowLeft size={13} />
          กลับ
        </button>

        <ListingStatusBanner status={listingStatus} />

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-baseline gap-3 flex-wrap">
              <h1 className={`text-[28px] font-bold leading-none ${INK}`}>{ticker}</h1>
              {quote?.shortName && <span className={`text-[14px] ${INK2}`}>{quote.shortName}</span>}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap mt-2.5" data-testid="header-badges">
              {sectorInfo && <Chip>{sectorInfo.sector}{sectorInfo.subsector && sectorInfo.subsector !== sectorInfo.sector ? ` · ${sectorInfo.subsector}` : ''}</Chip>}
              {/* Stage / SEPA / Kell / RS อยู่ในการ์ดสรุปถัดลงไปแล้ว → ป้ายหัวหน้าเหลือเฉพาะสิ่งที่สรุปไม่ได้บอก */}
              {isPpbp && <Chip tone="purple">PPBP 🔥</Chip>}
              {combinedEntry?.breakout && <Chip tone="warn">Breakout</Chip>}
              {combinedEntry?.Low_Liquidity && (
                <Chip tone="amber" title="ADTV ต่ำกว่า floor (10 ลบ./วัน) ในสแกนที่ผ่าน — ผ่านเกณฑ์เทรนด์/สัญญาณ แต่เข้า-ออกยาก">ADTV ต่ำ</Chip>
              )}
              {isPpbp && !hasAnyScan && <span className={`text-[14px] ${META}`}>หุ้นนี้ยังไม่อยู่ในชุดสแกน</span>}
              <NewListingBadgeView days={newListingDays} />
              <NewsFlagBadges ticker={ticker} large />
            </div>
          </div>
          <div className="sm:text-right">
            <div
              className={`text-[28px] font-bold leading-tight ${INK}`}
              title={quote ? 'ราคา Yahoo Finance · ล่าช้าราว 15 นาที' : 'ราคาปิด ณ วันสแกน (ดึงราคาสดไม่ได้)'}
              data-testid="header-price"
            >
              {quote ? quote.price.toFixed(2) : (combinedEntry?.price.toFixed(2) ?? '—')}
            </div>
            {quote && (
              <div className={`text-[14px] font-semibold ${changeCls}`}>
                {changeAbs != null && <>{changeAbs > 0 ? '+' : changeAbs < 0 ? '−' : ''}{Math.abs(changeAbs).toFixed(2)} </>}
                ({signedPct(quote.change1d, 2)})
              </div>
            )}
            <div className={`text-[14px] ${META}`}>
              {quote && quoteAt
                ? `ล่าช้าราว 15 นาที · ดึงเมื่อ ${thShortDateTime(quoteAt)}`
                : combinedEntry ? `ราคาปิด ณ วันสแกน${scanAt ? ` ${thShortDateTime(scanAt)}` : ''}` : null}
            </div>
          </div>
        </div>
      </div>

      {/* ── Upcoming corporate action warning ── */}
      {upcomingCA.length > 0 && (
        <div className="space-y-1.5 -mt-3">
          {upcomingCA.map((ca, i) => (
            <div
              key={`${ca.caType}-${ca.xDate}-${i}`}
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#EF9F27]/10 border border-[#EF9F27]/25 text-[14px] text-[#EF9F27]"
            >
              <AlertTriangle size={14} className="flex-shrink-0" />
              <span>
                <span className="font-bold">⚠️ {ca.caType}</span> วันที่ {thDate(ca.xDate)}
                {ca.detail ? ` · ${ca.detail}` : ''}
              </span>
            </div>
          ))}
        </div>
      )}

      <StockSectionNav items={[
        { id: 'sec-sum', label: 'สรุป' }, { id: 'sec-chart', label: 'กราฟ' }, { id: 'sec-time', label: 'ไทม์ไลน์ + ข่าว' }, { id: 'sec-tech', label: 'เทคนิค' },
        { id: 'sec-value', label: 'มูลค่า' }, { id: 'sec-fin', label: 'งบการเงิน' }, ...(profile ? [{ id: 'sec-co', label: 'บริษัท' }] : []),
        ...(sectorInfo && peerGroup.peers.length ? [{ id: 'sec-peer', label: 'เทียบกลุ่ม' }] : []), ...(activeTab ? [{ id: 'sec-more', label: visibleTabs.map(t => t.label)[0] }] : []),
      ]} />

      {/* ── การ์ดสรุป เทคนิค | พื้นฐาน ── */}
      <div id="sec-sum" className="scroll-mt-16 grid grid-cols-1 @4xl:grid-cols-2 gap-4">
        <div className={`${CARD} p-4`} data-testid="summary-card" data-kind="tech">
          <div className="flex items-center justify-between gap-3 mb-3">
            <span className="text-[16px] font-semibold text-[#93c5fd]">เทคนิค</span>
            {scanAt && <span className={`text-[14px] ${META}`}>สแกน {thShortDateTime(scanAt)}</span>}
          </div>
          {!hasAnyScan ? (
            <p className={`text-[14px] ${META} py-6 text-center`}>หุ้นนี้ยังไม่อยู่ในชุดสแกน — ไม่มีข้อมูล SEPA / Stage / Kell</p>
          ) : (
            <>
              <Verdict line={techLine} />
              <div className="grid grid-cols-2 gap-2">
                <Tile
                  label="Stage"
                  value={stage ?? '—'}
                  valueCls={stageTextCls(stage)}
                  sub={stageEntry ? (stageEntry.Stage === 'IPO' ? 'ข้อมูลยังไม่พอคำนวณ'
                    : stageEntry.pending ? `มา ${stageEntry.Bar_Count} วัน · ${pendingLabel(stageEntry.pending)}` : `มา ${stageEntry.Bar_Count} วัน`) : undefined}
                  testId="sum-stage"
                />
                <Tile
                  label="RS"
                  value={rs ?? '—'}
                  sub={rsRank ? `อันดับ ${rsRank.rank} จาก ${rsRank.n} ใน ${rsRank.group}` : undefined}
                  testId="sum-rs"
                />
                <Tile
                  label="จากจุดสูง 52 สัปดาห์"
                  value={fromHigh ? signedPct(fromHigh.pct) : '—'}
                  sub={fromHigh ? `สูงสุด ${fromHigh.high.toFixed(2)} (ปรับปันผล)` : undefined}
                  testId="sum-52w"
                />
                <Tile
                  label="ซื้อขายเฉลี่ย/วัน"
                  value={adtv != null ? adtv.toLocaleString('en-US', { maximumFractionDigits: adtv >= 100 ? 0 : 1 }) : '—'}
                  sub={adtv != null ? 'ล้านบาท · เฉลี่ย 50 วัน' : undefined}
                  testId="sum-adtv"
                />
              </div>
            </>
          )}
        </div>

        <div className={`${CARD} p-4`} data-testid="summary-card" data-kind="fund">
          <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
            <span className="text-[14px] font-semibold text-[#d8b4fe]">พื้นฐาน</span>
            <span className={`text-[14px] ${META}`}>
              {[f45Found?.quarter ? `งบ ${f45Found.quarter}` : null, groupLabel && grp ? `เทียบ ${groupLabel} ${Math.max(grp.nPe, grp.nPb)} ตัว` : null].filter(Boolean).join(' · ')}
            </span>
          </div>
          <Verdict line={fundLine} />
          <div className="grid grid-cols-2 gap-2">
            <Tile
              label="P/E"
              value={fundamental?.pe != null ? fundamental.pe.toFixed(1) : '—'}
              sub={[grp?.secPe != null ? `กลุ่ม ${grp.secPe.toFixed(1)}` : null, past?.pe ? `อดีต ${past.pe.s.median.toFixed(1)}` : null].filter(Boolean).join(' · ') || undefined}
              testId="sum-pe"
            />
            <Tile
              label={profitQ?.label ?? 'กำไรไตรมาสล่าสุด'}
              value={profitQ ? `${(profitQ.value / 1e6).toLocaleString('en-US', { maximumFractionDigits: Math.abs(profitQ.value) < 1e8 ? 1 : 0 })} ลบ.` : '—'}
              sub={profitQ?.yoy != null ? `${signedPct(profitQ.yoy)} จากปีก่อน` : undefined}
              subCls={profitQ?.yoy == null ? META : profitQ.yoy >= 0 ? UP_TXT : DOWN_TXT}
              testId="sum-profit"
            />
            <Tile label="ROE" value={fundamental?.roe != null ? `${fundamental.roe.toFixed(1)}%` : '—'} sub={fundamental?.roe != null ? '12 เดือนล่าสุด' : undefined} testId="sum-roe" />
            <Tile
              label="ปันผล"
              value={divYield != null ? `${divYield.toFixed(1)}%` : '—'}
              sub={divSub}
              testId="sum-div"
            />
          </div>
        </div>
      </div>

      {/* ── กราฟ ── */}
      <div id="sec-chart" className="scroll-mt-16 space-y-4">
        <StockChart ticker={ticker} height={chartHeight} isPpbp={isPpbp} soft roomy />
        <RsLineChart ticker={ticker} hasFile={hasRsLine} />
      </div>

      {/* ── ไทม์ไลน์ + ข่าว + บทวิเคราะห์ (ใต้กราฟ: เห็นราคาแล้วดูต่อว่าเกิดอะไรขึ้น) ── */}
      <section id="sec-time" className="scroll-mt-16" data-testid="detail-timeline">
        <SectionHeading
          color="#EF9F27"
          right={<Link href={`/news?tab=search&q=${encodeURIComponent(ticker)}`} prefetch={false} className={secLink}>ค้นข่าวย้อนหลัง →</Link>}
        >
          ไทม์ไลน์ ข่าว และบทวิเคราะห์
        </SectionHeading>
        <div className={`${CARD} p-4`}>
          <SafeSection key={ticker}><StockTimeline ticker={ticker} calendar={fullCA} hasFile={hasTimeline} news={news} generalNews={newsIsGeneral} research={research} /></SafeSection>
        </div>
      </section>

      {/* ── เทคนิคและแรงเงิน ── */}
      <section id="sec-tech" className="scroll-mt-16" data-testid="detail-tech">
        <SectionHeading color="#60a5fa">เทคนิคและแรงเงิน</SectionHeading>
        <div className="grid grid-cols-1 @4xl:grid-cols-2 gap-4 items-start">
          {hasAnyScan || insights ? (
            <StrategyPlanCard plan={insights?.strategyPlan ?? null} vcp={insights?.vcpBase ?? null} livePrice={quote?.price ?? null} isFund={isFund} checks={checks}>
              {insights?.history && (
                <StockFold label="ประวัติในสแกนและผลที่ผ่านมา" testId="fold-history" className="mt-2 border-t border-white/[0.06]"><ScanHistoryCard data={insights.history} /></StockFold>
              )}
            </StrategyPlanCard>
          ) : (
            <div className={`${CARD} p-4`}><p className={`text-[15px] ${META} py-6 text-center`}>หุ้นนี้ยังไม่อยู่ในชุดสแกน ไม่มีข้อมูล SEPA / Stage / Kell</p></div>
          )}
          <div className="min-w-0 space-y-4">
            <SafeSection key={ticker}><StockTechnicals ticker={ticker} /></SafeSection>
            {flowCard}
          </div>
        </div>
      </section>

      {/* ── มูลค่า ── */}
      <section id="sec-value" className="scroll-mt-16" data-testid="detail-fund">
        <SectionHeading color="#fbbf24">มูลค่า</SectionHeading>
        <div className="grid grid-cols-1 @4xl:grid-cols-2 gap-4 items-start">
          <div className="min-w-0">
            <SafeSection key={`vh-${ticker}`}>
              <StockValuationHistory ticker={ticker} data={past} hasBasis={!!basis?.length}>
                {moreNumbers.length > 0 && (
                  <div className="mt-4 grid grid-cols-2 gap-2 @lg:grid-cols-3" data-testid="key-numbers">
                    {moreNumbers.map(n => <Tile key={n.label} label={n.label} value={n.value} />)}
                  </div>
                )}
              </StockValuationHistory>
            </SafeSection>
          </div>
          <div className={`${CARD} p-4`}><FairValueCompare fv={fv} /></div>
        </div>
      </section>

      {/* ── งบการเงิน ── */}
      <section id="sec-fin" className="scroll-mt-16">
        <SectionHeading color="#c084fc">งบการเงิน</SectionHeading>
        {statements && (statements.annual.periods.length > 0 || statements.quarterly.periods.length > 0) ? (
          <SafeSection key={`fin-${ticker}`}><StockFinancials data={statements} hideDe={isFinancials} top={f45Block}>{finFooter}</StockFinancials></SafeSection>
        ) : (
          <div className={`${CARD} p-4`}>{f45Block ?? <p className={`text-[15px] ${META}`}>ยังไม่มีงบของหุ้นนี้</p>}{finFooter}</div>
        )}
      </section>

      {/* ── บริษัท ── */}
      {profile && (
        <section id="sec-co" className="scroll-mt-16">
          <SectionHeading color="#34d399">บริษัท</SectionHeading>
          <SafeSection key={`co-${ticker}`}><CompanyProfileCard ticker={ticker} data={profile} sector={sectorInfo?.sector ?? null} subsector={sectorInfo?.subsector ?? null} /></SafeSection>
        </section>
      )}

      {/* ── เทียบกลุ่มย่อย ── */}
      <div id="sec-peer" className="scroll-mt-16">
      <PeerComparisonTable
        key={ticker}
        ticker={ticker}
        sector={sectorInfo?.sector ?? null}
        subsector={sectorInfo?.subsector ?? null}
        group={peerGroup}
      />
      </div>

      {/* ── แท็บ: ผู้ถือหุ้น สิทธิ รายงาน ก.ล.ต. Macro ── */}
      {activeTab && (
        <section id="sec-more" className="scroll-mt-16">
          <SectionHeading color="#8b9cff">{visibleTabs.map(t => t.label).join(' · ')}</SectionHeading>
          <div className={`${CARD} px-4 pb-3`}>
            <div className="flex gap-0.5 border-b border-white/[0.07] overflow-x-auto" role="tablist" data-testid="stock-tabs">
              {visibleTabs.map(t => (
                <button
                  key={t.key}
                  role="tab"
                  aria-selected={activeTab === t.key}
                  data-tab={t.key}
                  onClick={() => setTab(t.key)}
                  className={`whitespace-nowrap min-h-11 px-3.5 text-[15px] border-b-2 -mb-px transition-colors ${activeTab === t.key ? `${INK} border-[#8b9cff]` : `${META} border-transparent hover:text-[#b4bac8]`}`}
                >
                  {t.label}
                  {t.count != null && <span className={`ml-1.5 text-[14px] ${META}`}>{t.count}</span>}
                </button>
              ))}
            </div>

            <div className="pt-3" role="tabpanel" data-testid={`tab-panel-${activeTab}`}>
              {/* ปฏิทินหลักทรัพย์ */}
              {activeTab === 'calendar' && (
                fullCA === null ? (
                  <p className={`text-[14px] ${META} text-center py-6 animate-pulse`}>กำลังโหลด...</p>
                ) : (
                  <>
                    <p className={`text-[14px] ${META} mb-1`}>ปฏิทินสิทธิประโยชน์หุ้น {ticker} (Corporate Action Calendar)</p>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead>
                          <tr className="border-b border-white/[0.06]">
                            <th className={`px-3 py-2.5 text-[14px] font-medium ${META} whitespace-nowrap`}>วันที่ขึ้นเครื่องหมาย (X-Date)</th>
                            <th className={`px-3 py-2.5 text-[14px] font-medium ${META} whitespace-nowrap`}>เครื่องหมาย</th>
                            <th className={`px-3 py-2.5 text-[14px] font-medium ${META}`}>รายละเอียด</th>
                            <th className={`px-3 py-2.5 text-[14px] font-medium ${META} whitespace-nowrap text-right`}>วันจ่ายเงิน / ประชุม</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.03]">
                          {fullCA.map((ca, i) => {
                            const badgeCls =
                              ca.caType === 'XD' ? 'bg-[#1D9E75]/20 text-[#1D9E75] border border-[#1D9E75]/40' :
                              ca.caType === 'XM' ? 'bg-[#378ADD]/20 text-[#378ADD] border border-[#378ADD]/40' :
                              ca.caType === 'XR' ? 'bg-[#EF9F27]/20 text-[#EF9F27] border border-[#EF9F27]/40' :
                              ca.caType === 'XW' ? 'bg-[#7F77DD]/20 text-[#7F77DD] border border-[#7F77DD]/40' :
                              'bg-white/10 text-white/70 border border-white/20';
                            return (
                              <tr key={`${ca.caType}-${ca.xDate}-${i}`} className="hover:bg-white/[0.02] transition-colors">
                                <td className={`px-3 py-2.5 text-[14px] font-semibold ${INK} whitespace-nowrap`}>{thDate(ca.xDate)}</td>
                                <td className="px-3 py-2.5 whitespace-nowrap">
                                  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[14px] font-bold ${badgeCls}`}>{ca.caType}</span>
                                </td>
                                <td className={`px-3 py-2.5 text-[14px] ${INK2} leading-relaxed`}>{ca.detail || '—'}</td>
                                <td className={`px-3 py-2.5 text-[14px] ${META} whitespace-nowrap text-right`}>{ca.payDate ? thDate(ca.payDate) : '—'}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )
              )}

              {/* ผู้ถือหุ้นรายใหญ่ */}
              {activeTab === 'holders' && (
                shareholders === null ? (
                  <p className={`text-[14px] ${META} text-center py-6 animate-pulse`}>กำลังโหลดผู้ถือหุ้นรายใหญ่...</p>
                ) : (
                  <div className="space-y-3">
                    {shareholders.bookCloseDate && (
                      <p className={`text-[14px] ${META}`}>
                        ผู้ถือหุ้นรายใหญ่ (Major Shareholders) · ข้อมูล ณ วันปิดสมุดทะเบียน: <span className={`${INK} font-medium`}>{thDate(shareholders.bookCloseDate)}</span>
                      </p>
                    )}
                    <div className="grid grid-cols-2 @2xl:grid-cols-4 gap-2">
                      <Tile
                        label="วันปิดสมุดทะเบียนล่าสุด"
                        value={<span className="text-[14px]">{shareholders.bookCloseDate ? thDate(shareholders.bookCloseDate) : '—'}</span>}
                        sub={shareholders.caType ? `ประเภท: ${shareholders.caType}` : undefined}
                      />
                      <Tile label="จำนวนผู้ถือหุ้นทั้งหมด" value={shareholders.totalShareholder != null ? `${shareholders.totalShareholder.toLocaleString()} ราย` : '—'} />
                      <Tile
                        label="Free Float (ผู้ถือหุ้นรายย่อย)"
                        value={shareholders.freeFloat?.percentFreeFloat != null ? `${shareholders.freeFloat.percentFreeFloat.toFixed(2)}%` : '—'}
                        sub={shareholders.freeFloat?.numberOfHolder != null ? `${shareholders.freeFloat.numberOfHolder.toLocaleString()} ราย` : undefined}
                      />
                      <Tile label="Scriptless (หุ้นไร้ใบ)" value={shareholders.percentScriptless != null ? `${shareholders.percentScriptless.toFixed(1)}%` : '—'} />
                    </div>
                    {shareholders.majorShareholders.length === 0 ? (
                      <p className={`text-[14px] ${META} text-center py-4`}>ไม่พบข้อมูลผู้ถือหุ้นรายใหญ่</p>
                    ) : (
                      <div className="overflow-x-auto rounded-lg border border-white/[0.06]">
                        <table className="w-full text-left">
                          <thead>
                            <tr className="border-b border-white/[0.06] bg-white/[0.02]">
                              <th className={`px-3 py-2.5 text-[14px] font-medium ${META} w-14 text-center`}>ลำดับ</th>
                              <th className={`px-3 py-2.5 text-[14px] font-medium ${META}`}>ชื่อผู้ถือหุ้น</th>
                              <th className={`px-3 py-2.5 text-[14px] font-medium ${META} text-right`}>จำนวนหุ้น</th>
                              <th className={`px-3 py-2.5 text-[14px] font-medium ${META} text-right w-24`}>สัดส่วน (%)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.03]">
                            {shareholders.majorShareholders.map(item => (
                              <tr key={item.sequence} className="hover:bg-white/[0.02] transition-colors">
                                <td className={`px-3 py-2 text-[14px] ${META} text-center font-medium`}>{item.sequence}</td>
                                <td className={`px-3 py-2 text-[14px] font-medium ${INK}`}>
                                  <span className="inline-flex items-center gap-2 flex-wrap">
                                    <span>{item.name}</span>
                                    {item.isThaiNVDR && (
                                      <span className="px-1.5 py-0.5 rounded text-[14px] font-bold bg-[#7F77DD]/20 text-[#7F77DD] border border-[#7F77DD]/30">NVDR</span>
                                    )}
                                  </span>
                                </td>
                                <td className={`px-3 py-2 text-[14px] ${INK2} text-right whitespace-nowrap`}>{item.numberOfShare.toLocaleString()}</td>
                                <td className="px-3 py-2 text-[14px] text-[#60A5FA] font-semibold text-right">{item.percentOfShare.toFixed(2)}%</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )
              )}

              {/* 59-2 / 246-2 */}
              {activeTab === 'sec' && (
                sec59 === null && sec246 === null ? (
                  <p className={`text-[14px] ${META} text-center py-6 animate-pulse`}>กำลังโหลด...</p>
                ) : (
                  <div className="space-y-5">
                    {sec59 && sec59.rows.length > 0 && (
                      <SecReportTable title="รายงาน 59-2 · การเปลี่ยนแปลงการถือหลักทรัพย์ของผู้บริหาร" data={sec59} />
                    )}
                    {sec246 && sec246.rows.length > 0 && (
                      <SecReportTable title="รายงาน 246-2 · ผู้ถือหุ้นรายใหญ่ (ประวัติได้มา/จำหน่ายหุ้น 3 ปีย้อนหลัง)" data={sec246} />
                    )}
                    {(sec59 === null || sec246 === null) && (
                      <p className={`text-[14px] ${META} text-center py-2 animate-pulse`}>กำลังโหลด...</p>
                    )}
                  </div>
                )
              )}

              {/* Macro (component เดิม · การ์ดของตัวเอง) */}
              {activeTab === 'macro' && <MacroFactorCard items={macroFactors} />}
            </div>
          </div>
        </section>
      )}

      <AiAssistant ticker={ticker} />

    </div>
  );
}

function SecReportTable({ title, data }: { title: string; data: { headers: string[]; rows: Record<string, string>[] } }) {
  return (
    <div>
      <h3 className={`text-[14px] font-semibold ${INK}`}>{title}</h3>
      <p className={`text-[14px] ${META} mt-0.5 mb-1`}>ที่มา: สำนักงาน ก.ล.ต.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-white/[0.06]">
              {data.headers.map(h => (
                <th key={h} className={`px-3 py-2.5 text-[14px] font-medium ${META} whitespace-nowrap`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.03]">
            {data.rows.map((row, i) => (
              <tr key={i} className="hover:bg-white/[0.02] transition-colors">
                {data.headers.map(h => (
                  <td key={h} className={`px-3 py-2.5 text-[14px] ${INK2} whitespace-nowrap`}>{row[h] ?? '—'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
