// งบการเงินเต็ม (กำไรขาดทุน / งบดุล / กระแสเงินสด) รายปี + รายไตรมาส จาก Yahoo fundamentals-timeseries (ฟังก์ชันล้วน)
export type StatementId = 'income' | 'balance' | 'cash';
export type PeriodKind = 'annual' | 'quarterly';
export interface StatementSet { periods: string[]; rows: Record<string, (number | null)[]> }
export interface Statements { currency: string | null; annual: StatementSet; quarterly: StatementSet }
export interface RowDef { key: string; label: string; fields: string[]; kind?: 'money' | 'number' | 'percent'; strong?: boolean }

/** fields = ชื่อช่องของ Yahoo เรียงตามที่อยากใช้ · ช่องแรกว่างทั้งแถวจึงใช้ช่องถัดไป (ไม่ผสมสองช่องในแถวเดียว) */
export const ROWS: Record<StatementId, RowDef[]> = {
  income: [
    { key: 'revenue', label: 'รายได้', fields: ['TotalRevenue', 'OperatingRevenue'], strong: true },
    { key: 'nii', label: 'รายได้ดอกเบี้ยสุทธิ', fields: ['NetInterestIncome'] },
    { key: 'cost', label: 'ต้นทุนขาย', fields: ['CostOfRevenue'] },
    { key: 'gross', label: 'กำไรขั้นต้น', fields: ['GrossProfit'], strong: true },
    { key: 'sga', label: 'ค่าใช้จ่ายขายและบริหาร', fields: ['SellingGeneralAndAdministration'] },
    { key: 'operating', label: 'กำไรจากการดำเนินงาน', fields: ['OperatingIncome'] },
    { key: 'ebitda', label: 'EBITDA', fields: ['EBITDA', 'NormalizedEBITDA'] },
    { key: 'interest', label: 'ดอกเบี้ยจ่าย', fields: ['InterestExpense'] },
    { key: 'pretax', label: 'กำไรก่อนภาษี', fields: ['PretaxIncome'] },
    { key: 'tax', label: 'ภาษีเงินได้', fields: ['TaxProvision'] },
    { key: 'net', label: 'กำไรสุทธิ', fields: ['NetIncome', 'NetIncomeCommonStockholders'], strong: true },
    { key: 'eps', label: 'กำไรต่อหุ้น (บาท)', fields: ['BasicEPS', 'DilutedEPS'], kind: 'number' },
    { key: 'grossMargin', label: 'อัตรากำไรขั้นต้น', fields: [], kind: 'percent' },
    { key: 'netMargin', label: 'อัตรากำไรสุทธิ', fields: [], kind: 'percent' },
    { key: 'roe', label: 'ROE', fields: [], kind: 'percent' },
    { key: 'roa', label: 'ROA', fields: [], kind: 'percent' },
  ],
  balance: [
    { key: 'cash', label: 'เงินสด', fields: ['CashAndCashEquivalents', 'CashCashEquivalentsAndShortTermInvestments'] },
    { key: 'receivable', label: 'ลูกหนี้', fields: ['AccountsReceivable', 'Receivables'] },
    { key: 'inventory', label: 'สินค้าคงเหลือ', fields: ['Inventory'] },
    { key: 'currentAssets', label: 'สินทรัพย์หมุนเวียน', fields: ['CurrentAssets'] },
    { key: 'ppe', label: 'ที่ดิน อาคาร อุปกรณ์', fields: ['NetPPE'] },
    { key: 'assets', label: 'สินทรัพย์รวม', fields: ['TotalAssets'], strong: true },
    { key: 'currentLiab', label: 'หนี้สินหมุนเวียน', fields: ['CurrentLiabilities'] },
    { key: 'debt', label: 'หนี้ที่มีดอกเบี้ย', fields: ['TotalDebt'] },
    { key: 'liabilities', label: 'หนี้สินรวม', fields: ['TotalLiabilitiesNetMinorityInterest'], strong: true },
    { key: 'retained', label: 'กำไรสะสม', fields: ['RetainedEarnings'] },
    { key: 'equity', label: 'ส่วนของผู้ถือหุ้นบริษัทใหญ่', fields: ['StockholdersEquity', 'CommonStockEquity'], strong: true },
    { key: 'de', label: 'หนี้สินรวม/ทุน (เท่า)', fields: [], kind: 'number' },
  ],
  cash: [
    { key: 'cfo', label: 'เงินสดจากการดำเนินงาน', fields: ['OperatingCashFlow'], strong: true },
    { key: 'depreciation', label: 'ค่าเสื่อมและตัดจำหน่าย', fields: ['DepreciationAndAmortization', 'DepreciationAmortizationDepletion'] },
    { key: 'workingCapital', label: 'เงินทุนหมุนเวียนเปลี่ยนแปลง', fields: ['ChangeInWorkingCapital'] },
    { key: 'cfi', label: 'เงินสดจากการลงทุน', fields: ['InvestingCashFlow'], strong: true },
    { key: 'capex', label: 'ลงทุนในสินทรัพย์ (Capex)', fields: ['CapitalExpenditure'] },
    { key: 'cff', label: 'เงินสดจากการจัดหาเงิน', fields: ['FinancingCashFlow'], strong: true },
    { key: 'dividend', label: 'จ่ายปันผล', fields: ['CashDividendsPaid', 'CommonStockDividendPaid'] },
    { key: 'fcf', label: 'กระแสเงินสดอิสระ (FCF)', fields: ['FreeCashFlow'], strong: true },
    { key: 'endCash', label: 'เงินสดปลายงวด', fields: ['EndCashPosition'] },
  ],
};
export const ALL_ROWS = Object.values(ROWS).flat();
const FIELDS = [...new Set(ALL_ROWS.flatMap(r => r.fields))];
export const STATEMENT_TYPES = FIELDS.flatMap(f => [`annual${f}`, `quarterly${f}`]);
const MAX: Record<PeriodKind, number> = { annual: 5, quarterly: 6 };

interface Point { asOfDate?: string; currencyCode?: string; reportedValue?: { raw?: number } }
type Results = { meta?: { type?: string[] }; [k: string]: unknown }[];

export function buildStatements(results: Results): Statements {
  let currency: string | null = null;
  const series = new Map<string, Map<string, number>>();
  for (const r of results) {
    const type = r.meta?.type?.[0];
    const arr = type ? r[type] : null;
    if (!type || !Array.isArray(arr)) continue;
    const m = new Map<string, number>();
    for (const p of arr as (Point | null)[]) {
      if (p?.asOfDate && typeof p.reportedValue?.raw === 'number') { m.set(p.asOfDate, p.reportedValue.raw); currency ??= p.currencyCode ?? null; }
    }
    if (m.size) series.set(type, m);
  }
  const build = (kind: PeriodKind): StatementSet => {
    const maps = new Map(ALL_ROWS.map(r => [r.key, r.fields.map(f => series.get(kind + f)).find(Boolean)]));
    // งวดที่มีแค่ช่องเดียวโดด ๆ (Yahoo ใส่มาไม่ครบ) ไม่นับเป็นงวด
    const count = new Map<string, number>();
    for (const m of maps.values()) for (const d of m?.keys() ?? []) count.set(d, (count.get(d) ?? 0) + 1);
    const periods = [...count].filter(([, n]) => n >= 3).map(([d]) => d).sort().reverse().slice(0, MAX[kind]);
    const rows: StatementSet['rows'] = {};
    for (const [key, m] of maps) {
      const v = periods.map(d => m?.get(d) ?? null);
      if (v.some(x => x != null)) rows[key] = v;
    }
    const ratio = (key: string, num?: (number | null)[], den?: (number | null)[], k = 100) => {
      const v = periods.map((_, i) => { const a = num?.[i], b = den?.[i]; return a != null && b != null && b > 0 ? (a / b) * k : null; });
      if (v.some(x => x != null)) rows[key] = v;
    };
    ratio('grossMargin', rows.gross, rows.revenue);
    ratio('netMargin', rows.net, rows.revenue);
    if (kind === 'annual') { ratio('roe', rows.net, rows.equity); ratio('roa', rows.net, rows.assets); } // ไตรมาสเดียวเทียบทั้งปีไม่ได้
    // ทุน = สินทรัพย์ − หนี้สิน (รวมผู้ถือหุ้นส่วนน้อย) เพราะหนี้สินรวมเป็นของทั้งกลุ่มบริษัท
    ratio('de', rows.liabilities, periods.map((_, i) => { const a = rows.assets?.[i], l = rows.liabilities?.[i]; return a != null && l != null ? a - l : null; }), 1);
    return { periods, rows };
  };
  return { currency, annual: build('annual'), quarterly: build('quarterly') };
}

/** ช่องของงวดเดียวกันปีก่อน (ห่าง 350–380 วัน) · ไม่มี = -1 — ไตรมาสต้องเทียบ YoY ไม่ใช่ไตรมาสติดกัน */
export function yearAgoIndex(periods: string[], i: number): number {
  const t = Date.parse(periods[i]);
  return periods.findIndex(p => { const d = (t - Date.parse(p)) / 86400000; return d >= 350 && d <= 380; });
}
export function yoy(set: StatementSet, key: string, i: number): number | null {
  const j = yearAgoIndex(set.periods, i), a = set.rows[key]?.[i], b = j < 0 ? null : set.rows[key]?.[j];
  // ฐานติดลบหรือศูนย์ → เปอร์เซ็นต์ไม่มีความหมาย
  return a == null || b == null || b <= 0 ? null : (a / b - 1) * 100;
}
/** รายไตรมาส 2026-09-30 → "ก.ย. 69" · รายปี → "2568" (ปีบัญชีไม่จบ ธ.ค. → "ก.ย. 2568") */
export function periodLabel(date: string, kind: PeriodKind): string {
  const [y, m] = date.split('-').map(Number);
  const month = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'][m - 1];
  return kind === 'annual' ? (m === 12 ? `${y + 543}` : `${month} ${y + 543}`) : `${month} ${String(y + 543).slice(2)}`;
}

/** กำไรสุทธิไตรมาสล่าสุด — ใช้แทนเมื่อไม่มีรายงาน F45 · ไม่มีข้อมูล → null */
export function latestQuarterProfit(s: Statements | null): { label: string; value: number; yoy: number | null } | null {
  const q = s?.quarterly, v = q?.rows.net?.[0];
  return q && v != null ? { label: periodLabel(q.periods[0], 'quarterly'), value: v, yoy: yoy(q, 'net', 0) } : null;
}
