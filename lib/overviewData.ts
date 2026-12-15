// overview.json (data_engine tools/scanner/build_overview.py) → ข้อมูลหน้า Overview v2
//
// ไฟล์มาจาก pipeline ทุกเย็น: ส่วนไหนคำนวณพัง = null + errors[] · data_engine เพิ่มฟิลด์ได้ทีหลัง
// → อ่านแบบ unknown แล้วตรวจทีละฟิลด์ (readOverview) ห้าม cast ตรง ๆ: type ของ JSON ที่ import
// เปลี่ยนตามไฟล์จริงทุกคืน ถ้าผูก type ไว้แน่น tsc ใน pipeline (ด่าน type-check ก่อน push) จะล้มทั้งคืน

export type LightColor = 'red' | 'yellow' | 'green';

export interface OvCheck {
  key: string;
  pass: boolean;
  value: Record<string, unknown>;
  hint: string | null;
}

export interface OvLight {
  color: LightColor;
  nPass: number | null;
  setChg: number | null;
  checks: OvCheck[];
  sentence: string | null;
  action: string | null;
  sizeLabel: string | null;
}

export interface OvVolume {
  valueBn: number | null;
  avg50Bn: number | null;
  ratio: number | null;
}

export interface OvChip {
  t: string;
  chg: number | null;
  leader: boolean;
}

export interface OvGroup {
  g: string;
  market: string | null;
  n: number;
  med: number | null;
  medVsSet: number | null;
  up: number;
  down: number;
  med5VsSet: number | null;
  status: 'strength' | 'weakness' | null;
  top4: OvChip[];
  bot4: OvChip[];
}

export interface OvNear {
  g: string;
  side: 'strength' | 'weakness';
  medVsSet: number | null;
  share: number | null;
  missing: string | null;
  need: number | null;
}

export interface OvGroups {
  criteriaText: string | null;
  rows: OvGroup[];
  near: OvNear[];
  skipped: { g: string; n: number }[];
}

export interface OvPP {
  date: string | null;
  price: number | null;
  discountPct: number | null;
}

export interface OvLeader {
  t: string;
  grp: string | null;
  stage: string | null;
  rs: number | null;
  chg: number | null;
  distHigh: number | null;
  ema10Dist: number | null;
  tag: 'up' | 'rest' | 'below_ema10' | null;
  pp: OvPP | null;
}

export interface OvLeaders {
  total: number;
  criteriaText: string | null;
  rows: OvLeader[];
}

export type ScannerKey = 'sepa' | 'kell' | 'breakout' | 'dual' | 'stage2';

export interface OverviewData {
  asOf: string | null;
  light: OvLight | null;
  volume: OvVolume | null;
  groups: OvGroups | null;
  leaders: OvLeaders | null;
  /** Δ เทียบวันทำการก่อนหน้า · ไม่มีค่า = null */
  scannerDelta: Partial<Record<ScannerKey, number | null>>;
  /** จำนวนวันนี้ (scanner_delta[key][0]) · stage2 = Stage ยืนยัน (build_overview) · ไม่มีค่า = null */
  scannerCount: Partial<Record<ScannerKey, number | null>>;
}

// ── ตัวช่วยอ่านค่าแบบปลอดภัย
type Obj = Record<string, unknown>;
const obj = (x: unknown): Obj | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Obj) : null);
const arr = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const str = (x: unknown): string | null => (typeof x === 'string' && x.trim() !== '' ? x : null);

const fmtNum = (x: unknown): string | null => {
  const n = num(x);
  return n == null ? null : String(n);
};

function readLight(x: unknown): OvLight | null {
  const o = obj(x);
  const color = str(o?.color);
  if (!o || (color !== 'red' && color !== 'yellow' && color !== 'green')) return null;
  const checks: OvCheck[] = [];
  for (const c of arr(o.checks)) {
    const co = obj(c);
    const key = str(co?.key);
    if (!co || !key) continue;
    checks.push({ key, pass: co.pass === true, value: obj(co.value) ?? {}, hint: str(co.hint) });
  }
  return {
    color,
    nPass: num(o.n_pass),
    setChg: num(o.set_chg),
    checks,
    sentence: str(o.sentence),
    action: str(o.action),
    sizeLabel: str(obj(o.size_pct)?.label),
  };
}

function readVolume(x: unknown): OvVolume | null {
  const o = obj(x);
  if (!o) return null;
  return { valueBn: num(o.value_bn), avg50Bn: num(o.avg50_bn), ratio: num(o.ratio) };
}

function readChips(x: unknown): OvChip[] {
  const out: OvChip[] = [];
  for (const c of arr(x)) {
    const co = obj(c);
    const t = str(co?.t);
    if (co && t) out.push({ t, chg: num(co.chg), leader: co.leader === true });
  }
  return out;
}

/** บรรทัดเกณฑ์ของการ์ดกลุ่ม — ตัวเลขมาจาก groups.filter / criteria ในไฟล์ (ไม่ hard-code) */
function groupCriteriaText(filter: Obj | null, crit: Obj | null): string | null {
  if (!filter || !crit) return null;
  const val = fmtNum(filter.member_val20_min_mb);
  const minN = fmtNum(filter.min_members);
  const vs = fmtNum(crit.vs_set_min);
  const share = num(crit.share_min);
  if (val == null || minN == null || vs == null || share == null) return null;
  const vol = filter.member_need_volume === true ? ' และมีซื้อขายวันนั้น' : '';
  const sh = Math.round(share * 100);
  return `จัดกลุ่มตาม subsector (mai ตาม sector) · ตัดกองทุน/REIT · สมาชิกต้องมีมูลค่าเฉลี่ย 20 วัน ≥ ${val} ลบ.${vol} · กลุ่มต้องเหลือ ≥ ${minN} ตัว · ` +
    `Strength = ค่ากลางเทียบ SET ≥ +${vs} และขึ้น ≥ ${sh}% ของกลุ่ม · Weakness = ≤ −${vs} และลง ≥ ${sh}% · ไม่เติมให้ครบ`;
}

function readGroups(x: unknown): OvGroups | null {
  const o = obj(x);
  if (!o) return null;
  const rows: OvGroup[] = [];
  for (const r of arr(o.rows)) {
    const ro = obj(r);
    const g = str(ro?.g);
    if (!ro || !g) continue;
    const st = ro.status === 'strength' || ro.status === 'weakness' ? ro.status : null;
    rows.push({
      g, market: str(ro.market), n: num(ro.n) ?? 0, med: num(ro.med), medVsSet: num(ro.med_vs_set),
      up: num(ro.up) ?? 0, down: num(ro.down) ?? 0, med5VsSet: num(ro.med5_vs_set), status: st,
      top4: readChips(ro.top4), bot4: readChips(ro.bot4),
    });
  }
  const near: OvNear[] = [];
  for (const r of arr(o.near)) {
    const ro = obj(r);
    const g = str(ro?.g);
    if (!ro || !g || (ro.side !== 'strength' && ro.side !== 'weakness')) continue;
    near.push({ g, side: ro.side, medVsSet: num(ro.med_vs_set), share: num(ro.share), missing: str(ro.missing), need: num(ro.need) });
  }
  const skipped: { g: string; n: number }[] = [];
  for (const r of arr(o.skipped)) {
    const ro = obj(r);
    const g = str(ro?.g);
    if (ro && g) skipped.push({ g, n: num(ro.n) ?? 0 });
  }
  return { criteriaText: groupCriteriaText(obj(o.filter), obj(o.criteria)), rows, near, skipped };
}

function leaderCriteriaText(c: Obj | null): string | null {
  if (!c) return null;
  const stages = arr(c.stages).filter((s): s is string => typeof s === 'string');
  const rs = fmtNum(c.rs_min), adtv = fmtNum(c.adtv50_min_mb), price = fmtNum(c.price_min), hi = fmtNum(c.max_below_high_pct);
  if (!stages.length || rs == null || adtv == null || price == null || hi == null) return null;
  return `Stage ${stages.join(' / ')} · RS ≥ ${rs} · มูลค่าเฉลี่ย 50 วัน ≥ ${adtv} ลบ. · ราคา ≥ ${price} บาท · ห่าง high 52 สัปดาห์ ≤ ${hi}% · ` +
    'ตัดกองทุน/REIT · เรียง RS มาก→น้อย แล้วใกล้ high ก่อน';
}

function readLeaders(x: unknown): OvLeaders | null {
  const o = obj(x);
  if (!o) return null;
  const rows: OvLeader[] = [];
  for (const r of arr(o.rows)) {
    const ro = obj(r);
    const t = str(ro?.t);
    if (!ro || !t) continue;
    const tag = ro.tag === 'up' || ro.tag === 'rest' || ro.tag === 'below_ema10' ? ro.tag : null;
    const ppo = obj(ro.pp);
    rows.push({
      t, grp: str(ro.grp), stage: str(ro.stage), rs: num(ro.rs), chg: num(ro.chg), distHigh: num(ro.dist_high),
      ema10Dist: num(ro.ema10_dist), tag,
      pp: ppo ? { date: str(ppo.date), price: num(ppo.price), discountPct: num(ppo.discount_pct) } : null,
    });
  }
  return { total: num(o.total) ?? rows.length, criteriaText: leaderCriteriaText(obj(o.criteria)), rows };
}

const SCANNER_KEYS: ScannerKey[] = ['sepa', 'kell', 'breakout', 'dual', 'stage2'];

/** อ่าน overview.json แบบไม่เชื่อ shape · ไฟล์เสีย/ว่าง → ทุกส่วน null (หน้าแสดง "ยังไม่มีข้อมูล…") */
export function readOverview(raw: unknown): OverviewData {
  const o = obj(raw);
  const delta: Partial<Record<ScannerKey, number | null>> = {};
  const count: Partial<Record<ScannerKey, number | null>> = {};
  const sd = obj(o?.scanner_delta);
  for (const k of SCANNER_KEYS) {
    const v = arr(sd?.[k]);
    count[k] = num(v[0]);
    delta[k] = num(v[1]);
  }
  if (!o) return { asOf: null, light: null, volume: null, groups: null, leaders: null, scannerDelta: delta, scannerCount: count };
  return {
    asOf: str(o.as_of),
    light: readLight(o.light),
    volume: readVolume(o.volume),
    groups: readGroups(o.groups),
    leaders: readLeaders(o.leaders),
    scannerDelta: delta,
    scannerCount: count,
  };
}

const THAI_MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/** '2026-11-27' → '27 พ.ย.' · ไม่ใช่วันที่ → null */
export function thaiShortDate(iso: string | null): string | null {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
  if (!m) return null;
  return `${Number(m[3])} ${THAI_MONTHS_SHORT[Number(m[2]) - 1] ?? ''}`.trim();
}

/** +1.23% / −0.45% (ลบใช้เครื่องหมายลบจริง) */
export function signedPct(x: number | null, digits = 2): string {
  if (x == null) return '—';
  const s = Math.abs(x).toFixed(digits);
  return `${x > 0 ? '+' : x < 0 ? '−' : ''}${s}%`;
}

/** บรรทัดรองของการ์ด Volume จาก ratio (มูลค่า universe วันนี้ ÷ เฉลี่ย 50 วันก่อนหน้า) */
export function volumeRatioText(ratio: number | null): string | null {
  if (ratio == null || ratio <= 0) return null;
  const diff = Math.round((ratio - 1) * 100);
  const word = diff < 0 ? `ต่ำกว่าเฉลี่ย 50 วัน ${Math.abs(diff)}%` : diff > 0 ? `สูงกว่าเฉลี่ย 50 วัน ${diff}%` : 'เท่ากับเฉลี่ย 50 วัน';
  return `${word} (${ratio.toFixed(2)}×)`;
}
