// ไทม์ไลน์รายหุ้น: รวมข้อมูลที่ StockDesk เก็บอยู่แล้วเป็นเหตุการณ์เรียงตามวัน (ไม่ดึงแหล่งใหม่ ไม่คิดสัญญาณใหม่)
// ใช้โดย scripts/build-history-summary.mjs → public/generated/timeline/<T>.json → components/StockTimeline
// แหล่ง: data/history/<วัน>/*.json (สแกน, top mover, 59-2, 246-2) · market_stage_transitions.json (Stage ยืนยัน)
//        public/data/history/<วัน>/{news,biglot}.json · capital_events.json · earnings_feed.json
// เหตุการณ์ 1 แถว: { d: วัน, k: หมวด, t: ข้อความ, s?: รายละเอียด, n?: รหัสข่าว SET, m?: XR/XW, e?: วันสุดท้ายของรอบสแกน, p?: ราคาปิดวันนั้น, x?: up|down }

/** หลุดครบเท่านี้วันสแกน = จบรอบ (ค่าเดียวกับ SETUP_GAP_DAYS ใน scripts/scan_setups.py และ lib/firstSeen.ts) */
export const GAP = 5;
/** สูตรฐาน VCP เปลี่ยนวันนี้ (ค่าเดียวกับ build-history-summary.mjs) */
const VCP_FROM = '2026-12-11';
/** Top Gainer / Loser ที่มูลค่าซื้อขายต่ำกว่านี้ (บาท) ไม่แสดง — หุ้นแทบไม่มีคนเทรด ราคาขยับช่องเดียวก็ติดอันดับ */
export const MOVE_MIN_VALUE = 1e6;
const TICKER = /^[A-Z0-9][A-Z0-9&.\-]{0,14}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const arr = v => (Array.isArray(v) ? v.filter(r => r && typeof r === 'object') : []);
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const txt = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const dayOf = v => (typeof v === 'string' && DAY.test(v.slice(0, 10)) ? v.slice(0, 10) : null);
/** '1,234.50' → 1234.5 · '–' / ว่าง → null */
const parseNum = v => { const s = txt(String(v ?? '')).replace(/,/g, ''); return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null; };
const fmt = (v, d = 2) => v.toLocaleString('en-US', { maximumFractionDigits: d });
const pct = v => `${v > 0 ? '+' : ''}${v.toFixed(2)}%`;
const share = r => (r < 0.0001 ? 'ไม่ถึง 0.01%' : `${(r * 100).toFixed(2)}%`);
const fields = raw => (Array.isArray(raw?.fields) && Array.isArray(raw.rows) ? raw.rows.filter(Array.isArray).map(r => Object.fromEntries(raw.fields.map((f, i) => [f, r[i]]))) : []);

/** ไฟล์สแกนต่อวัน → ticker ที่ติด · key = ป้าย */
export const SCANS = [
  ['SEPA', 'sepa.json', r => arr(r).map(x => x.Ticker)],
  ['VCP', 'sepa.json', r => arr(r).filter(x => num(x.VCP_T) >= 2 && x.VCP_Contracting === true).map(x => x.Ticker), VCP_FROM],
  ['Kell', 'oliver_kell.json', r => arr(r).map(x => x.Ticker)],
  ['Breakout', 'breakout.json', r => arr(r).map(x => x.Ticker)],
  ['Lekkung Growth', 'lekkung.json', r => arr(r).map(x => x.Ticker)],
  ['CAN SLIM', 'oneil.json', r => arr(r).map(x => x.Ticker)],
  ['Daytrade', 'lekkung_daytrade.json', r => arr(r?.data).map(x => x.Ticker)],
  ['PPBP', 'ppbp.json', r => arr(r).map(x => x.Ticker)],
  ['RS-7', 'rs7_hits.json', r => fields(r).map(x => x.ticker)],
  ['Martin Luk', 'luk_hits.json', r => fields(r).map(x => x.symbol)],
];

/** วันที่ติด → รอบ { start, end, hits, out } · out = จำนวนวันสแกนที่หลุดหลังวันสุดท้าย */
export function runsOf(hitDays, calendar, gap = GAP) {
  const pos = new Map(calendar.map((d, i) => [d, i]));
  const out = [];
  for (const d of [...new Set(hitDays)].filter(x => pos.has(x)).sort()) {
    const last = out[out.length - 1];
    if (last && pos.get(d) - pos.get(last.end) - 1 < gap) { last.end = d; last.hits++; } else out.push({ start: d, end: d, hits: 1 });
  }
  return out.map(r => ({ ...r, out: calendar.length - 1 - pos.get(r.end) }));
}

// 'SEC News : สรุปแบบ 59' ซ้ำกับแถว 59-2 / 246-2 ที่แตกรายคนแล้ว
const ROUTINE = /^SEC News\s*:\s*สรุปแบบ|มูลค่าสินทรัพย์สุทธิ|มูลค่าหน่วยลงทุน|วันหยุด|Net Asset Value|\bNAV\b/i;
// ลำดับมีผล: ตัวแรกที่ตรงชนะ
const NEWS_KINDS = [
  ['earn', /\(F45\)/],
  ['other', /^(?:\(แก้ไข\)\s*)?(?:งบการเงิน|คำอธิบายและ(?:การ)?วิเคราะห์)/], // ออกพร้อม F45 ฉบับเดียวกัน → ไม่ให้งบ 1 ไตรมาสขึ้น 3 แถว
  ['capital', /เพิ่มทุน|ลดทุน|ใบสำคัญแสดงสิทธิ|จัดสรรหุ้น|หุ้นกู้แปลงสภาพ|General Mandate|(?<![A-Za-z])(?:RO|PP|XR|XW)(?![A-Za-z])|ซื้อหุ้น(?:ของบริษัท)?คืน|F53-/],
  ['mark', /เครื่องหมาย|เพิกถอน(?!คำสั่ง|มติ)|หยุดพักการซื้อขาย|ห้ามซื้อหรือขาย|Trading Alert|มาตรการกำกับการซื้อขาย|Cash Balance/i],
  ['mgmt', /(?:ลาออก|แต่งตั้ง|เปลี่ยนแปลง|พ้นจาก|ถึงแก่กรรม).*(?:กรรมการ|ผู้บริหาร|ผู้จัดการ|ประธาน|CEO|CFO)|(?:กรรมการ|ผู้บริหาร|ผู้จัดการ|ประธาน).*ลาออก/],
  ['div', /ปันผล/],
  ['deal', /(?:ได้มา|จำหน่ายไป).*(?:สินทรัพย์|ทรัพย์สิน|หุ้น|ธุรกิจ)|เข้าซื้อ|ร่วมทุน|จัดตั้งบริษัท|ลงนาม|สัญญา|คำเสนอซื้อ|ชี้แจง/],
];
/** หัวข้อข่าว SET → หมวด · null = ข่าวประจำที่ไม่ต้องแสดง */
export function newsKind(title) {
  if (ROUTINE.test(title)) return null;
  return NEWS_KINDS.find(([, re]) => re.test(title))?.[0] ?? 'other';
}
const newsId = link => (typeof link === 'string' ? link.match(/[?&]id=(\d+)/)?.[1] ?? null : null);

/** 'บริษัท ... (ABC)' / 'ABC' → ABC (กฎเดียวกับ secTicker ใน lib/secRows.ts) */
const secTicker = s => txt(s).match(/\(([A-Z][A-Z0-9&.-]{0,11})\)$/)?.[1] ?? (/^[A-Z][A-Z0-9&.-]{0,11}$/.test(txt(s)) ? txt(s) : null);

/** แถวเดียวกันที่ถูกรายงานซ้ำข้ามวัน → เก็บวันแรกที่เห็น · แถวซ้ำในวันเดียวกัน = คนละรายการ (เหมือน dedupeSecRows) */
function firstSeenRows(days, keyOf) {
  const seen = new Set(), out = [];
  for (const [d, raw] of days) {
    const n = new Map();
    for (const r of arr(raw?.rows)) {
      const base = keyOf(r), i = n.get(base) ?? 0;
      n.set(base, i + 1);
      if (seen.has(`${base}#${i}`)) continue;
      seen.add(`${base}#${i}`);
      out.push([d, r]);
    }
  }
  return out;
}

/**
 * read(วัน, ไฟล์) = data/history · readPublic(วัน, ไฟล์) = public/data/history (ไม่มีไฟล์ → undefined)
 * → Map(ticker → { first, last, price, events ใหม่→เก่า })
 */
export function buildTimelines({ dataDirs, publicDirs, read, readPublic, transitions, capital, earnings }) {
  const calendar = (Array.isArray(transitions?.dates) ? transitions.dates : []).filter(d => DAY.test(d)).sort();
  const latest = calendar[calendar.length - 1] ?? null;
  const events = new Map();
  const add = (t, e) => { if (typeof t === 'string' && TICKER.test(t) && e.d) { const l = events.get(t); if (l) l.push(e); else events.set(t, [e]); } };

  // ราคาปิดต่อวัน (ราคาดิบ) จาก market_stage.json
  const close = new Map();
  const scanDays = SCANS.map(() => ({ days: [], hits: new Map() }));
  for (const d of calendar) {
    for (const r of arr(read(d, 'market_stage.json'))) {
      if (num(r.Price) > 0 && typeof r.Ticker === 'string') {
        if (!close.has(r.Ticker)) close.set(r.Ticker, new Map());
        close.get(r.Ticker).set(d, r.Price);
      }
    }
    const files = new Map();
    SCANS.forEach(([, file, pick, from], i) => {
      if (from && d < from) return;
      if (!files.has(file)) files.set(file, read(d, file));
      const raw = files.get(file);
      if (raw == null) return; // ไม่มีไฟล์ = สแกนไม่ได้รัน ไม่ใช่ "หลุด"
      scanDays[i].days.push(d);
      for (const t of new Set(pick(raw))) {
        if (!scanDays[i].hits.has(t)) scanDays[i].hits.set(t, []);
        scanDays[i].hits.get(t).push(d);
      }
    });
    const tm = read(d, 'topmover_ranking.json');
    if (tm?.date === d) {
      for (const m of Object.values(tm.markets ?? {})) {
        for (const [list, label, x] of [['topGainer', 'Top Gainer', 'up'], ['topLoser', 'Top Loser', 'down']]) {
          arr(m?.[list]).forEach((r, i) => num(r.percentChange) != null && num(r.totalValue) >= MOVE_MIN_VALUE && add(r.symbol, {
            d, k: 'move', x, t: `${label} อันดับ ${i + 1} · ${pct(r.percentChange)}`,
            s: `มูลค่าซื้อขาย ${fmt(r.totalValue / 1e6)} ลบ.`,
          }));
        }
      }
    }
  }
  SCANS.forEach(([label], i) => {
    const { days, hits } = scanDays[i];
    for (const [t, hd] of hits) {
      for (const r of runsOf(hd, days)) {
        const state = r.out === 0 ? 'ยังติดอยู่' : r.out < GAP ? `หลุดมา ${r.out} วัน` : 'จบรอบแล้ว';
        add(t, {
          d: r.start, e: r.end, k: 'scan',
          t: r.start === days[0] ? `${label} ติดอยู่แล้วตั้งแต่วันแรกที่เก็บข้อมูล` : `เริ่มติด ${label}`,
          s: `ติด ${r.hits} วัน · ${state}`,
        });
      }
    }
  });

  const UP = /^(?:S\.)?Bull$/;
  // Stage ยืนยัน · รอบแรก = ก่อนเริ่มเก็บข้อมูล ไม่ใช่การเปลี่ยน
  for (const r of arr(transitions?.tickers)) {
    const runs = Array.isArray(r.confirmedRuns) ? r.confirmedRuns : [];
    for (let i = 1; i < runs.length; i++) {
      const [to, d] = runs[i], from = runs[i - 1][0];
      if (from === to || (UP.test(from) && UP.test(to))) continue; // Bull ↔ S.Bull สลับบ่อย ไม่ใช่การเปลี่ยนเทรนด์
      add(r.ticker, { d, k: 'stage', t: `Stage ${from} → ${to}`, x: /Warning|Distribution|Bear/.test(to) ? 'down' : 'up' });
    }
  }

  // 59-2: รวมตามวัน + คน + วิธี (ผู้บริหารคนเดียวมักซื้อหลายไม้)
  const K59 = ['ชื่อบริษัท', 'ชื่อผู้บริหาร', 'ประเภทหลักทรัพย์', 'วันที่ได้มา/จำหน่าย', 'จำนวน', 'ราคา', 'วิธีการได้มา/จำหน่าย'];
  const dayNum = v => txt(v).split('/').map(Number).join('/'); // 06/11/2569 = 6/11/2569
  const g59 = new Map();
  const rows59 = firstSeenRows(dataDirs.map(d => [d, read(d, 'r59.json')]), r => K59.map(k => (k === 'ชื่อบริษัท' ? secTicker(r[k]) : k === 'จำนวน' || k === 'ราคา' ? parseNum(r[k]) ?? txt(r[k]) : k.startsWith('วันที่') ? dayNum(r[k]) : txt(r[k]))).join('|'));
  for (const [d, r] of rows59) {
    const t = secTicker(r['ชื่อบริษัท']), qty = parseNum(r['จำนวน']); // '20,000Revoked by Reporter' → null = ยกเลิกแล้ว ไม่แสดง
    if (!t || qty == null) continue;
    const who = txt(r['ชื่อผู้บริหาร']), how = txt(r['วิธีการได้มา/จำหน่าย']), type = txt(r['ประเภทหลักทรัพย์']);
    const key = [d, t, who, how, type].join('|');
    const g = g59.get(key) ?? { d, t, who, how, type, qty: 0, cost: 0, priced: 0 };
    const price = parseNum(r['ราคา']);
    g.qty += qty;
    if (price > 0) { g.cost += price * qty; g.priced += qty; }
    g59.set(key, g);
  }
  for (const g of g59.values()) {
    const avg = g.priced > 0 ? g.cost / g.priced : null;
    add(g.t, {
      d: g.d, k: 'insider', t: `ผู้บริหาร${g.how} ${fmt(g.qty, 0)} หน่วย${avg ? ` @ ${fmt(avg)}` : ''}`,
      s: [g.who, g.type !== 'หุ้นสามัญ' ? g.type : '', avg ? `~${fmt(g.cost / 1e6)} ลบ.` : ''].filter(Boolean).join(' · '),
      ...(g.how === 'ซื้อ' ? { x: 'up' } : g.how === 'ขาย' ? { x: 'down' } : {}),
    });
  }

  // 246-2
  const rows246 = firstSeenRows(dataDirs.map(d => [d, read(d, 'r246.json')]), r => [secTicker(r['หลักทรัพย์']), txt(r['ชื่อผู้ได้มา/จำหน่าย']), txt(r['วิธีการ']), dayNum(r['วันที่ได้มา/จำหน่าย']), parseNum(r['%ได้มา/จำหน่าย'])].join('|'));
  for (const [d, r] of rows246) {
    const how = txt(r['วิธีการ']);
    const before = parseNum(r['% ก่อนได้มา/จำหน่าย']), after = parseNum(r['% หลังได้มา/จำหน่าย']);
    add(secTicker(r['หลักทรัพย์']), {
      d, k: 'insider', t: `ผู้ถือหุ้นใหญ่${how}${before != null && after != null ? ` ${fmt(before)}% → ${fmt(after)}%` : ''}`,
      s: txt(r['ชื่อผู้ได้มา/จำหน่าย']), ...(how === 'ได้มา' ? { x: 'up' } : how === 'จำหน่าย' ? { x: 'down' } : {}),
    });
  }

  // งบ: ตัวเลขจาก earnings_feed แทนหัวข้อข่าว F45 ฉบับเดียวกัน
  const used = new Set();
  for (const a of arr(earnings?.announcements)) {
    const d = dayOf(a.announceDate), id = newsId(a.f45Url), np = num(a.netProfit);
    if (!d || np == null) continue;
    if (id) used.add(id);
    const yoy = num(a.netProfitYoY);
    add(a.ticker, {
      d, k: 'earn', t: `งบ ${txt(a.quarter)} ${np < 0 ? 'ขาดทุน' : 'กำไร'} ${fmt(Math.abs(np) / 1e6)} ลบ.${a.isCorrection ? ' (ฉบับแก้ไข)' : ''}`,
      s: yoy != null ? `${pct(yoy)} YoY` : undefined, ...(id ? { n: id } : {}), ...(yoy ? { x: yoy > 0 ? 'up' : 'down' } : {}),
    });
  }

  // เพิ่มทุน: XR / XW / หุ้นเข้าเทรด / ผลขาย RO (board = มติ → ใช้หัวข้อข่าว SET)
  for (const c of arr(capital?.events)) {
    const d = dayOf(c.date), id = newsId(c.origin?.link);
    if (!d || c.kind === 'board') continue;
    const at = num(c.price) != null ? ` @ ${fmt(c.price, 4)}` : '';
    const ratio = txt(c.ratio?.text);
    const more = num(c.shares?.new) > 0 && num(c.shares?.old) > 0 ? `หุ้นใหม่ ${fmt(c.shares.new, 0)} หุ้น = ${share(c.shares.new / c.shares.old)} ของหุ้นเดิม` : undefined;
    const t = c.kind === 'listing' ? `หุ้นเพิ่มทุนเข้าเทรด${c.source_type ? ` (${txt(c.source_type)})` : ''}${at}`
      : c.kind === 'ro_result' ? `ผลขาย RO${at}${num(c.take_up_pct) != null ? ` · ขายได้ ${fmt(c.take_up_pct)}%` : ''}`
        : c.kind === 'XR' || c.kind === 'XW' ? `${c.kind}${ratio ? ` ${ratio}` : ''}${at}` : null;
    if (!t) continue;
    if (id) used.add(`${c.ticker}|${id}`);
    add(c.ticker, { d, k: 'capital', t, s: more, ...(id ? { n: id } : {}), ...(c.kind === 'XR' || c.kind === 'XW' ? { m: c.kind } : {}) });
  }

  // ข่าว SET ทุกวันที่เก็บไว้ + บิ๊กล็อต
  const seenNews = new Set();
  for (const day of publicDirs) {
    const raw = readPublic(day, 'news.json');
    for (const it of arr(Array.isArray(raw) ? raw : raw?.items)) {
      if (!txt(it.source).startsWith('SET')) continue;
      const title = txt(it.title), id = newsId(it.link), t = txt(it.tickerHint);
      const d = num(it.ts) ? new Date(it.ts + 7 * 3600000).toISOString().slice(0, 10) : dayOf(it.pubDate);
      const key = `${t}|${id ?? title}`;
      if (!t || !d || !title || seenNews.has(key) || used.has(id) || used.has(key)) continue;
      const k = newsKind(title);
      if (!k) continue;
      seenNews.add(key);
      add(t, { d, k, t: title, ...(id ? { n: id } : {}) });
    }
    const big = readPublic(day, 'biglot.json');
    const bd = dayOf(big?.date);
    if (bd === day) for (const r of arr(big.rows)) {
      if (num(r.value) > 0) add(r.symbol, { d: bd, k: 'biglot', t: `บิ๊กล็อต ${fmt(r.value)} ลบ. @ ${fmt(num(r.avgPrice) ?? 0)}`, s: `${fmt(num(r.transactions) ?? 0, 0)} รายการ` });
    }
  }

  const out = new Map();
  for (const [t, list] of events) {
    const px = close.get(t);
    for (const e of list) { const p = px?.get(e.d); if (p != null) e.p = p; if (e.s === undefined) delete e.s; }
    list.sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
    out.set(t, { from: calendar[0] ?? null, as_of: latest, price: px?.get(latest) ?? null, events: list });
  }
  return out;
}
