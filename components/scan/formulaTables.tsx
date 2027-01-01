'use client';

// คอลัมน์ / ข้อความของสูตรที่มีตารางของตัวเองใน /scan-desk · โครงตารางกลางอยู่ใน FormulaTable · รูปแบบตัวเลขมาจาก lib (ห้ามคัดลอกสูตร)
import type { ReactNode } from 'react';
import FirstDayCell, { FIRST_DAY_TIP } from '@/components/FirstDayCell';
import NewsFlagBadges from '@/components/NewsFlagBadges';
import { formatPE, rsColor } from '@/components/StrategyTable';
import { boxHighText, boxWidthCls, boxWidthText, sma150Cls, sma150Text, TO_BREAK_TIP, toBreakCls, toBreakText, toEdgeText, type BoRow } from '@/lib/breakoutColumns';
import { APPROX_TIP } from '@/lib/breakoutBox';
import { isBreakoutBroke } from '@/lib/breakoutRules';
import { pctFromFirstDay } from '@/lib/firstDay';
import type { TableId } from '@/lib/formulaTable';
import { ema10Text, KELL_CSV_NAMES, KELL_DIST_TIP, kellDistColor, kellDistText, type KellRow } from '@/lib/kellColumns';
import { fromHighText, nearHigh, oneilMcapText, oneilRoeGood, oneilRoeText, price2, profitGood, profitText, type OneilRow } from '@/lib/oneilColumns';
import { fyShort, quarterShort } from '@/lib/growthPeriod';
import { ADTV_TIP, adtvText, ema10Diff, GOOD, lowLiquidity, mcapText, npGood, npPeriodTitle, npText, revGood, revText, roeGood, roeText, type LkRow } from '@/lib/lekkungColumns';
import { analystCls, analystRatingLabel, divText, DT_TIPS, epsGrowthCls, fmt as dtFmt, fmtSigned, mcapMbText, relVolHot, relVolText, techCls, techRatingLabel, volText, type DtRow } from '@/lib/lekkungDaytradeColumns';
import { fmt, signed } from '@/lib/scanDesk';
import { F_PLUS_TIP, fromHighCls, HIGH52_TIP, maCls, SCORE_TIP, scoreColor, scoreTitle, sepaCsv, TREND_TEMPLATE, trendFailed, trendPassed, type SepaRow } from '@/lib/sepaColumns';
import { fmtOrDash, toNum } from '@/lib/sepaTier';
import { ToPivotCell, VcpCell } from './sepaCells';
import type { ScanStock } from '@/lib/scanPages';
import type { SortKey } from '@/lib/scanSort';
import { priceCls, PriceHead, upDown, type LivePrice } from './parts';

/** main = มีทุกจอ · core = ซ่อนบนมือถือ · side = ซ่อนจอ < 1360 · extra = ซ่อนจอ < 1600 · คอลัมน์ที่กำลังเรียงแสดงเสมอ */
export interface Col<R> { key: SortKey; head: ReactNode; title?: string; tier: 'main' | 'core' | 'side' | 'extra'; cell: (s: R, r: ScanStock, l: LivePrice) => ReactNode }
export interface FormulaSpec<R extends { days: number | null; sector: string | null } = { days: number | null; sector: string | null }> {
  cols: Col<R>[];
  /** มือถือ: เรียงด้วยชื่อ / ราคา / % วันนี้ → แสดงคอลัมน์นี้ด้วย (null = หุ้นกับราคาพอ) */
  phoneFallback: SortKey | null;
  /** % วันนี้ของแถวเมื่อไม่มีราคาสด (ใช้เรียง) */
  chg: (s: R) => number | null | undefined;
  /** ข้อความค่าที่กำลังเรียง บรรทัดรองของรายชื่อ */
  second: (k: SortKey, s: R, r: ScanStock) => string | null;
  /** ตัวเลขเพิ่มในแถบ "ตัวเลขอื่น" ของมุมมองทีละตัว (ชื่อซ้ำกับของเดิม = แทนของเดิม) */
  facts: (s: R) => [string, ReactNode | null][];
  /** ป้ายต่อท้ายชื่อหุ้น (ในปุ่ม) */
  tags?: (s: R) => ReactNode;
  /** ใต้ชื่อหุ้น นอกปุ่ม (ป้ายข่าวมีลิงก์ของตัวเอง) */
  below?: (ticker: string, s: R) => ReactNode;
  /** แถว CSV แบบกำหนดเอง (ไม่มี = ทุกคอลัมน์ของแถว) */
  csvRow?: (s: R) => Record<string, unknown>;
  /** ชื่อไฟล์ CSV (ไม่มี = ชื่อไฟล์ของหน้า) · ชื่อคอลัมน์ที่เปลี่ยนใน CSV */
  file?: string;
  csvNames?: Record<string, string>;
}

const two = (a: ReactNode, b: ReactNode) => <div className="leading-tight">{a}<div className="text-label text-meta">{b}</div></div>;
const price = (value: number | null, l: LivePrice, chg: number | null) => two(<span className={priceCls(l)} data-v="price">{fmt(value)}</span>, <span className={upDown(chg)}>{signed(chg)}</span>);
const count: Col<unknown> = { key: 'count', head: 'ติดสูตร', tier: 'side', cell: (_s, r) => r.keys.length };
const days = <R extends { days: number | null }>(title: string): Col<R> => ({ key: 'days', head: 'Days', tier: 'core', title, cell: s => s.days ?? '—' });
const adtvCls = (low: boolean) => (low ? 'font-semibold text-amber-400' : '');
const LOW = 'สภาพคล่องต่ำกว่า 5 ลบ./วัน';

/** ราคาเดียวกับหน้าเดิม: ราคาสดถ้ามี ไม่งั้นราคาปิดใน lekkung.json */
const lkPrice = (s: LkRow, l: LivePrice) => l.real?.price ?? s.Close;
const lekkung: FormulaSpec<LkRow> = {
  phoneFallback: 'np',
  chg: () => null,
  cols: [
    { key: 'chg', head: <PriceHead />, tier: 'main', title: 'เรียงตาม % วันนี้', cell: (s, _r, l) => price(lkPrice(s, l), l, l.chg) },
    count,
    days<LkRow>('วันทำการตั้งแต่เริ่มไม้นี้ · หลุดไม่ถึง 5 วันยังนับต่อ · กดเลขเพื่อดูย้อนหลัง'),
    { key: 'first', head: 'จากวันแรก', tier: 'core', cell: (s, _r, l) => <FirstDayCell first={s.first} pct={pctFromFirstDay(lkPrice(s, l), s.first)} /> },
    { key: 'pe', head: 'P/E', tier: 'core', cell: s => formatPE(s.PE_Ratio) },
    { key: 'roe', head: 'ROE', tier: 'core', cell: s => <span className={roeGood(s) ? GOOD : ''}>{roeText(s)}</span> },
    { key: 'rev', head: 'รายได้โต', tier: 'core', cell: s => two(<span className={revGood(s) ? GOOD : ''}>{revText(s)}</span>, fyShort(s.Rev_Growth_Period_End)) },
    { key: 'np', head: 'กำไรโต', tier: 'core', cell: s => <div title={npPeriodTitle(s)}>{two(<span className={npGood(s) ? GOOD : ''}>{npText(s)}</span>, quarterShort(s.Growth_Quarter_End))}</div> },
    { key: 'high52', head: '52W H/L', tier: 'side', cell: s => <div className="text-label leading-tight"><div className="text-[#E24B4A]">{s['52W_High']?.toFixed(2) || '-'}</div><div className={GOOD}>{s['52W_Low']?.toFixed(2) || '-'}</div></div> },
    { key: 'ema10', head: 'vs EMA10', tier: 'side', cell: s => { const e = ema10Diff(s); return e ? <div className={`text-label leading-tight ${e.up ? GOOD : 'text-[#3B9EFF]'}`}><div>{e.bahtText}</div><div>{e.pctText}</div></div> : <span className="text-meta">—</span>; } },
    { key: 'mcap', head: 'Mkt Cap', tier: 'side', title: 'Market Cap (ล้านบาท)', cell: s => mcapText(s) },
    { key: 'adtv', head: 'ADTV', tier: 'side', title: ADTV_TIP, cell: s => <span className={adtvCls(lowLiquidity(s))} title={lowLiquidity(s) ? LOW : undefined}>{adtvText(s)}{lowLiquidity(s) && ' ⚠️'}</span> },
  ],
  second: (k, s) => k === 'np' ? `กำไรโต ${npText(s)}` : k === 'rev' ? `รายได้โต ${revText(s)}` : k === 'roe' ? `ROE ${roeText(s)}`
    : k === 'pe' ? `P/E ${s.PE_Ratio == null ? '—' : s.PE_Ratio.toFixed(1)}` : k === 'days' ? `Days ${s.days ?? '—'}` : k === 'mcap' ? `Mkt Cap ${mcapText(s)}` : null,
  facts: s => [
    ['ROE', s.ROE != null ? roeText(s) : null],
    [`รายได้โต${fyShort(s.Rev_Growth_Period_End) ? ` (${fyShort(s.Rev_Growth_Period_End)})` : ''}`, s.Revenue_Growth_YoY != null ? revText(s) : null],
    [`กำไรโต${quarterShort(s.Growth_Quarter_End) ? ` (${quarterShort(s.Growth_Quarter_End)})` : ''}`, s.NetProfit_Growth_QoQY != null ? npText(s) : null],
    ['Market Cap', s.Market_Cap ? `${mcapText(s)} ลบ.` : null],
  ],
};

const tech = (s: DtRow) => two(<span className={techCls(s.Tech_Rating)}>{techRatingLabel(s.Tech_Rating) ?? '—'}</span>, s.Tech_Rating != null ? s.Tech_Rating.toFixed(2) : '');
const analyst = (s: DtRow) => <span className={analystCls(s.Analyst_Rating)}>{analystRatingLabel(s.Analyst_Rating) ?? '—'}</span>;
const daytrade: FormulaSpec<DtRow> = {
  phoneFallback: null,
  chg: s => s.Change_Pct,
  cols: [
    { key: 'chg', head: <PriceHead />, tier: 'main', title: 'เรียงตาม % วันนี้', cell: (s, _r, l) => price(l.real?.price ?? s.Close, l, l.real ? l.chg : s.Change_Pct) },
    count,
    days<DtRow>('จำนวนวันทำการติดกันที่อยู่ในสแกนนี้ · กดเลขเพื่อดูย้อนหลัง'),
    { key: 'vol', head: 'Vol', tier: 'core', title: DT_TIPS.vol, cell: volText },
    { key: 'relvol', head: 'Rel Vol', tier: 'core', title: DT_TIPS.relvol, cell: s => <span className={relVolHot(s) ? 'font-semibold text-amber-400' : ''}>{relVolText(s)}</span> },
    { key: 'tech', head: 'Tech Rating', tier: 'core', title: DT_TIPS.tech, cell: tech },
    { key: 'rsi', head: 'RSI(7)', tier: 'extra', title: DT_TIPS.rsi, cell: s => dtFmt(s.RSI7, 1) },
    { key: 'adx', head: 'ADX', tier: 'extra', title: DT_TIPS.adx, cell: s => dtFmt(s.ADX, 1) },
    { key: 'ema200', head: '% เหนือ EMA200', tier: 'core', title: DT_TIPS.ema200, cell: s => fmtSigned(s.Pct_Above_EMA200, 1) },
    { key: 'mcap', head: 'Mkt Cap', tier: 'side', title: DT_TIPS.mcap, cell: mcapMbText },
    { key: 'pe', head: 'P/E', tier: 'side', title: DT_TIPS.pe, cell: s => formatPE(s.PE_Ratio) },
    { key: 'eps', head: 'EPS', tier: 'extra', title: DT_TIPS.eps, cell: s => dtFmt(s.EPS_TTM) },
    { key: 'epsg', head: 'EPS โต', tier: 'side', title: DT_TIPS.epsg, cell: s => <span className={epsGrowthCls(s.EPS_Growth_YoY)}>{fmtSigned(s.EPS_Growth_YoY, 1)}</span> },
    { key: 'div', head: 'Div Yield', tier: 'side', title: DT_TIPS.div, cell: divText },
    { key: 'analyst', head: 'Analyst', tier: 'extra', title: DT_TIPS.analyst, cell: analyst },
    { key: 'adtv', head: 'ADTV', tier: 'side', title: ADTV_TIP, cell: (_s, r) => <span className={adtvCls(r.adtv != null && r.adtv < 5)} title={r.adtv != null && r.adtv < 5 ? LOW : undefined}>{r.adtv?.toFixed(0) ?? '—'}{r.adtv != null && r.adtv < 5 && ' ⚠️'}</span> },
  ],
  second: (k, s) => k === 'vol' ? `Vol ${volText(s)}` : k === 'relvol' ? `Rel Vol ${relVolText(s)}` : k === 'tech' ? `Tech ${techRatingLabel(s.Tech_Rating) ?? '—'}` : k === 'days' ? `Days ${s.days ?? '—'}`
    : k === 'rsi' ? `RSI ${dtFmt(s.RSI7, 1)}` : k === 'adx' ? `ADX ${dtFmt(s.ADX, 1)}` : k === 'ema200' ? `เหนือ EMA200 ${fmtSigned(s.Pct_Above_EMA200, 1)}` : k === 'mcap' ? `Mkt Cap ${mcapMbText(s)}`
    : k === 'pe' ? `P/E ${s.PE_Ratio == null ? '—' : s.PE_Ratio.toFixed(1)}` : k === 'eps' ? `EPS ${dtFmt(s.EPS_TTM)}` : k === 'epsg' ? `EPS โต ${fmtSigned(s.EPS_Growth_YoY, 1)}` : k === 'div' ? `Div ${divText(s)}` : k === 'analyst' ? `Analyst ${analystRatingLabel(s.Analyst_Rating) ?? '—'}` : null,
  facts: s => [
    ['Days ในสแกน', s.days],
    ['Vol (หุ้น)', s.Volume != null ? volText(s) : null],
    ['Rel Vol', s.Rel_Volume != null ? relVolText(s) : null],
    ['Tech Rating', s.Tech_Rating != null ? `${techRatingLabel(s.Tech_Rating)} (${s.Tech_Rating.toFixed(2)})` : null],
    ['Analyst Rating', analystRatingLabel(s.Analyst_Rating) ?? '—'],
    ['RSI(7)', s.RSI7 != null ? dtFmt(s.RSI7, 1) : null],
    ['ADX (14)', s.ADX != null ? dtFmt(s.ADX, 1) : null],
    ['% เหนือ EMA200', s.Pct_Above_EMA200 != null ? fmtSigned(s.Pct_Above_EMA200, 1) : null],
    ['P/E', s.PE_Ratio != null ? formatPE(s.PE_Ratio) : null],
    ['EPS (TTM)', s.EPS_TTM != null ? dtFmt(s.EPS_TTM) : null],
    ['EPS โต', s.EPS_Growth_YoY != null ? fmtSigned(s.EPS_Growth_YoY, 1) : null],
    ['Div Yield', s.Div_Yield != null ? divText(s) : null],
    ['Market Cap', s.Market_Cap != null ? `${mcapMbText(s)} ลบ.` : null],
  ],
};

const breakout: FormulaSpec<BoRow> = {
  phoneFallback: 'tobreak',
  chg: () => null,
  tags: s => isBreakoutBroke(s.box.away) && <span className="rounded bg-[#EAF3DE] px-1.5 text-label font-bold text-[#27500A]">BROKE</span>,
  below: ticker => <NewsFlagBadges ticker={ticker} />,
  cols: [
    { key: 'chg', head: <PriceHead />, tier: 'main', title: 'เรียงตาม % วันนี้', cell: (s, _r, l) => price(l.real?.price ?? s.Price, l, l.chg) },
    count,
    days<BoRow>('วันทำการตั้งแต่เริ่มไม้นี้ · หลุดไม่ถึง 5 วันยังนับต่อ · กดเลขเพื่อดูย้อนหลัง'),
    { key: 'first', head: 'จากวันแรก', tier: 'core', title: FIRST_DAY_TIP, cell: (s, _r, l) => <FirstDayCell first={s.first} pct={pctFromFirstDay(l.real?.price ?? s.Price, s.first)} /> },
    { key: 'breakprice', head: 'Break Price', tier: 'core', title: `ราคาขอบบนกรอบ ตามราคาจริงบนกราฟ · ${APPROX_TIP}`, cell: s => boxHighText(s.box) },
    { key: 'tobreak', head: '% To Break', tier: 'core', title: TO_BREAK_TIP, cell: s => <span className={toBreakCls(s.box.away)}>{toBreakText(s.box.away)}</span> },
    { key: 'boxwidth', head: 'Box Width', tier: 'core', title: 'ความกว้างกรอบราคา', cell: s => <span className={boxWidthCls(s.Box_Width)}>{boxWidthText(s.Box_Width)}</span> },
    { key: 'sma150', head: 'SMA150 Chg', tier: 'side', cell: s => <span className={sma150Cls(s.SMA150_Chg)}>{sma150Text(s.SMA150_Chg)}</span> },
    { key: 'adtv', head: 'ADTV', tier: 'side', title: 'มูลค่าซื้อขายเฉลี่ย 50 วัน (ล้านบาท/วัน)', cell: s => s['ADTV(MB)']?.toFixed(0) ?? '—' },
  ],
  second: (k, s) => k === 'tobreak' ? toEdgeText(s.box.away) : k === 'boxwidth' ? `กรอบกว้าง ${boxWidthText(s.Box_Width)}` : k === 'days' ? `Days ${s.days ?? '—'}`
    : k === 'breakprice' ? `ขอบบน ${boxHighText(s.box)}` : k === 'sma150' ? `SMA150 ${sma150Text(s.SMA150_Chg)}` : null,
  // ขอบบนกรอบ / To Break / Box Width อยู่ใน "ติดเพราะอะไร" แล้ว
  facts: s => [['SMA150 Chg', s.SMA150_Chg != null ? <span className={sma150Cls(s.SMA150_Chg)}>{sma150Text(s.SMA150_Chg)}</span> : null]],
};

const ADTV50 = 'มูลค่าซื้อขายเฉลี่ย 50 วัน (ล้านบาท/วัน)';
const passed: Col<unknown> = { key: 'passed', head: 'ผ่านกลยุทธ์', tier: 'side', cell: (_s, r) => r.keys.length };
const rsCell: Col<unknown> = { key: 'rs', head: 'RS', tier: 'core', cell: (_s, r) => (r.rs == null ? <span className="text-meta">—</span> : <span className="font-semibold" style={{ color: rsColor(r.rs) }}>{r.rs}</span>) };
const adtv50: Col<unknown> = { key: 'adtv', head: 'ADTV', tier: 'side', title: ADTV50, cell: (_s, r) => r.adtv?.toFixed(0) ?? '—' };
/** ค่าที่อยู่ในข้อมูลหุ้นหลัก (ไม่ได้อยู่ในแถวของไฟล์สแกน) */
const common = (k: SortKey, r: ScanStock) => (k === 'rs' ? `RS ${r.rs ?? '—'}` : k === 'adtv' ? `ซื้อขาย ${r.adtv?.toFixed(1) ?? '—'} ลบ.` : k === 'passed' ? `ผ่าน ${r.keys.length} กลยุทธ์` : null);

const kell: FormulaSpec<KellRow> = {
  phoneFallback: 'dist',
  chg: () => null,
  below: ticker => <NewsFlagBadges ticker={ticker} />,
  file: 'kell_emac.csv',
  csvNames: KELL_CSV_NAMES,
  cols: [
    { key: 'signal', head: 'Signal', tier: 'core', cell: s => <span className={`rounded px-1.5 text-label font-semibold ${s.Signal === 'EMAC Buy' ? 'bg-[#EAF3DE] text-[#27500A]' : 'bg-[#E6F1FB] text-[#0C447C]'}`}>{s.Signal}</span> },
    { key: 'chg', head: <PriceHead />, tier: 'main', title: 'เรียงตาม % วันนี้', cell: (s, _r, l) => price(l.real?.price ?? s.Price, l, l.chg) },
    passed,
    days<KellRow>('วันทำการตั้งแต่เริ่มไม้นี้ · หลุดไม่ถึง 5 วันยังนับต่อ · กดเลขเพื่อดูย้อนหลัง'),
    { key: 'first', head: 'จากวันแรก', tier: 'core', title: FIRST_DAY_TIP, cell: (s, _r, l) => <FirstDayCell first={s.first} pct={pctFromFirstDay(l.real?.price ?? s.Price, s.first)} /> },
    { key: 'emaval', head: 'EMA10', tier: 'side', cell: s => ema10Text(s.EMA10) },
    { key: 'dist', head: 'ห่าง EMA10', tier: 'core', title: KELL_DIST_TIP, cell: s => <span className="font-semibold" style={s['Dist_EMA10_%'] == null ? undefined : { color: kellDistColor(s['Dist_EMA10_%']) }}>{kellDistText(s['Dist_EMA10_%'])}</span> },
    rsCell,
    adtv50,
  ],
  second: (k, s, r) => k === 'dist' ? `ห่าง EMA10 ${kellDistText(s['Dist_EMA10_%'])}` : k === 'signal' ? s.Signal : k === 'days' ? `Days ${s.days ?? '—'}` : k === 'emaval' ? `EMA10 ${ema10Text(s.EMA10)}` : common(k, r),
  facts: s => [['Signal', s.Signal]],
};

const oneil: FormulaSpec<OneilRow> = {
  phoneFallback: 'rs',
  chg: () => null,
  file: 'oneil_canslim.csv',
  cols: [
    { key: 'chg', head: <PriceHead />, tier: 'main', title: 'เรียงตาม % วันนี้', cell: (s, _r, l) => price(l.real?.price ?? s.Price, l, l.chg) },
    passed,
    days<OneilRow>('วันทำการตั้งแต่เริ่มไม้นี้ · หลุดไม่ถึง 5 วันยังนับต่อ · กดเลขเพื่อดูย้อนหลัง'),
    { key: 'first', head: 'จากวันแรก', tier: 'core', title: FIRST_DAY_TIP, cell: (s, _r, l) => <FirstDayCell first={s.first} pct={pctFromFirstDay(l.real?.price ?? s.Price, s.first)} /> },
    { key: 'high52', head: '52W H/L', tier: 'side', cell: s => <div className="text-label leading-tight"><div className="text-[#E24B4A]">{price2(s['52W_High'])}</div><div className={GOOD}>{price2(s['52W_Low'])}</div></div> },
    { key: 'from52', head: 'จาก 52W High', tier: 'core', cell: s => <span className={nearHigh(s['%_From_52W_High']) ? GOOD : ''}>{fromHighText(s['%_From_52W_High'])}</span> },
    { key: 'pe', head: 'P/E', tier: 'core', cell: s => formatPE(s.PE_Ratio) },
    { key: 'roe', head: 'ROE', tier: 'core', cell: s => <span className={oneilRoeGood(s.ROE) ? GOOD : ''}>{oneilRoeText(s.ROE)}</span> },
    { key: 'np', head: 'กำไรโต YoY', tier: 'core', cell: s => <span className={profitGood(s.Profit_Growth_YoY) ? GOOD : ''}>{profitText(s.Profit_Growth_YoY)}</span> },
    { key: 'mcap', head: 'Mkt Cap', tier: 'side', title: 'Market Cap (ล้านบาท)', cell: s => oneilMcapText(s.Market_Cap) },
    adtv50,
    rsCell,
  ],
  second: (k, s, r) => k === 'from52' ? `จาก 52W High ${fromHighText(s['%_From_52W_High'])}` : k === 'high52' ? `สูงสุด 52 สัปดาห์ ${price2(s['52W_High'])}` : k === 'pe' ? `P/E ${s.PE_Ratio == null ? '—' : s.PE_Ratio.toFixed(1)}`
    : k === 'roe' ? `ROE ${oneilRoeText(s.ROE)}` : k === 'np' ? `กำไรโต ${profitText(s.Profit_Growth_YoY)}` : k === 'mcap' ? `Mkt Cap ${oneilMcapText(s.Market_Cap)}` : k === 'days' ? `Days ${s.days ?? '—'}` : common(k, r),
  facts: s => [
    ['ROE', s.ROE != null ? oneilRoeText(s.ROE) : null],
    ['กำไรโต YoY', s.Profit_Growth_YoY != null ? profitText(s.Profit_Growth_YoY) : null],
    ['Market Cap', s.Market_Cap ? `${oneilMcapText(s.Market_Cap)} ลบ.` : null],
  ],
};

const score = (s: SepaRow) => <span className="font-semibold" style={{ color: scoreColor(s.score.total) }} title={scoreTitle(s.score)}>{Math.round(s.score.total)}</span>;
const sepa: FormulaSpec<SepaRow> = {
  phoneFallback: 'rs',
  chg: () => null,
  file: 'sepa_trend_template.csv',
  csvRow: sepaCsv,
  tags: s => <>
    {s.Fundamental_Pass === true && <span className="rounded bg-[#7F77DD]/25 px-1 text-label font-bold text-[#b6b0ff]" title={F_PLUS_TIP}>F+</span>}
    {trendPassed(s) < TREND_TEMPLATE.length && <span className="rounded bg-amber-500/20 px-1 text-label font-semibold text-amber-300" title={`ไม่ผ่าน: ${trendFailed(s).join(' · ')}`}>ผ่าน {trendPassed(s)}/{TREND_TEMPLATE.length}</span>}
  </>,
  below: (ticker, s) => <>
    {s.bear && <span className="block w-fit whitespace-nowrap rounded-md border border-[#e76624]/35 bg-[#e76624]/15 px-1.5 text-label font-semibold text-[#fdba74] max-md:whitespace-normal" title={s.bear.title} data-testid="sepa-bear-badge">{s.bear.text}</span>}
    <NewsFlagBadges ticker={ticker} />
  </>,
  cols: [
    { key: 'chg', head: <PriceHead />, tier: 'main', title: 'เรียงตาม % วันนี้', cell: (s, _r, l) => price(l.real?.price ?? s.Price, l, l.chg) },
    passed,
    days<SepaRow>('วันทำการตั้งแต่เริ่มไม้นี้ · หลุดไม่ถึง 5 วันยังนับต่อ · กดเลขเพื่อดูย้อนหลัง'),
    { key: 'first', head: 'จากวันแรก', tier: 'core', title: FIRST_DAY_TIP, cell: (s, _r, l) => <FirstDayCell first={s.first} pct={pctFromFirstDay(l.real?.price ?? s.Price, s.first)} /> },
    { key: 'rs', head: 'RS', tier: 'core', cell: s => <span className="font-semibold" style={{ color: rsColor(s.RS_Rating) }}>{s.RS_Rating}</span> },
    { key: 'from52', head: 'จาก 52W High', tier: 'core', title: HIGH52_TIP, cell: s => <span className={fromHighCls(toNum(s['%_From_High']))}>{fmtOrDash(s['%_From_High'], 1, '%')}</span> },
    { key: 'high52', head: '52W High', tier: 'side', title: HIGH52_TIP, cell: s => fmtOrDash(s['52W_High']) },
    { key: 'sma50', head: 'SMA50', tier: 'side', cell: s => <span className={maCls(s.Price, s.SMA_50)}>{fmtOrDash(s.SMA_50)}</span> },
    { key: 'sma200', head: 'SMA200', tier: 'side', cell: s => <span className={maCls(s.Price, s.SMA_200)}>{fmtOrDash(s.SMA_200)}</span> },
    { key: 'vcp', head: 'VCP', tier: 'core', title: 'รูปแบบ VCP · วอลุ่มแห้ง', cell: s => <VcpCell row={s} /> },
    { key: 'topivot', head: 'ถึง Pivot', tier: 'core', cell: s => <ToPivotCell value={s.VCP_ToPivot} /> },
    { key: 'score', head: 'Score', tier: 'extra', title: SCORE_TIP, cell: score },
    { ...adtv50, cell: (_s, r) => r.adtv?.toFixed(1) ?? '—' },
  ],
  second: (k, s, r) => k === 'from52' ? `จาก 52W High ${fmtOrDash(s['%_From_High'], 1, '%')}` : k === 'topivot' ? `ถึง Pivot ${fmtOrDash(s.VCP_ToPivot, 1, '%')}` : k === 'days' ? `Days ${s.days ?? '—'}`
    : k === 'score' ? `Score ${Math.round(s.score.total)}` : k === 'high52' ? `สูงสุด 52 สัปดาห์ ${fmtOrDash(s['52W_High'])}` : k === 'sma50' ? `SMA50 ${fmtOrDash(s.SMA_50)}` : k === 'sma200' ? `SMA200 ${fmtOrDash(s.SMA_200)}`
    : k === 'vcp' ? `หดตัว ${toNum(s.VCP_T) ?? '—'} ครั้ง` : k === 'rs' ? `RS ${s.RS_Rating}` : common(k, r),
  facts: s => [
    ['Score', score(s)],
    ['SMA50', s.SMA_50 != null ? <span className={maCls(s.Price, s.SMA_50)}>{fmtOrDash(s.SMA_50)}</span> : null],
    ['SMA200', s.SMA_200 != null ? <span className={maCls(s.Price, s.SMA_200)}>{fmtOrDash(s.SMA_200)}</span> : null],
    ['ถึง Pivot', s.VCP_ToPivot != null ? <ToPivotCell value={s.VCP_ToPivot} /> : null],
  ],
};

/** เพิ่มสูตรใหม่: เพิ่ม id ใน lib/formulaTable, ข้อมูลใน lib/scanPagesData, คีย์เรียงใน lib/scanSort และรายการที่นี่ */
export const FORMULA_SPECS = { lekkung, lekkung_daytrade: daytrade, breakout, sepa, kell, oneil } as unknown as Record<TableId, FormulaSpec>;
export const FORMULA_WARN: Partial<Record<TableId, { scanKey: string; label: string }>> = { lekkung: { scanKey: 'lekkung', label: 'Lekkung Growth' }, breakout: { scanKey: 'breakout', label: 'Breakout Setup' }, sepa: { scanKey: 'sepa', label: 'SEPA' }, kell: { scanKey: 'kell', label: 'Oliver Kell' }, oneil: { scanKey: 'oneil', label: 'CAN SLIM' } };
