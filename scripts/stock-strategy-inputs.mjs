// แถวของแต่ละหุ้นจากไฟล์สแกน สำหรับการ์ด "แผนตามกลยุทธ์" ของ /stock (เลือกฟิลด์อย่างเดียว ไม่มีกฎ)
// ใช้โดย scripts/build-history-summary.mjs และเทสต์เทียบกับ /scanner (lib/stockStrategyPlanData.test.ts)
// scan(name) = เนื้อหาของ data/scans/<name>.json ที่ parse แล้ว · ไม่มี = null

const rows = x => (Array.isArray(x) ? x : x && Array.isArray(x.data) ? x.data : []).filter(r => r && typeof r === 'object');
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const pick = (r, keys) => Object.fromEntries(keys.filter(k => k in r).map(k => [k, r[k]]));
const byTicker = (x, key, keys) => {
  const m = new Map();
  for (const r of rows(x)) if (typeof r[key] === 'string') m.set(r[key], pick(r, keys));
  return m;
};

export function buildStockInputs(scan) {
  const combinedRaw = scan('combined');
  const combined = byTicker(combinedRaw, 'ticker', ['ticker', 'price', 'stage', 'rs_score', 'Is_Fund']);
  const marketStage = byTicker(scan('market_stage'), 'Ticker', ['Ticker', 'ADTV(MB)', 'Stage_Confirmed']); // Stage_Confirmed → Stage ที่กรอง / แสดง (แบบ D)
  const sepa = byTicker(scan('sepa'), 'Ticker', [
    'Ticker', 'VCP_Pivot', 'VCP_ToPivot', 'VCP_T', 'VCP_Contracting', 'VCP_Stop', 'RS_Rating', '%_From_High',
    // ช่องฐาน VCP ใต้แถว VCP ในหน้า /stock
    'VCP_Footprint', 'VCP_Weeks', 'VCP_MaxDepth', 'VCP_FinalDepth', 'VCP_VolRatio',
  ]);
  const oneil = byTicker(scan('oneil'), 'Ticker', ['Ticker', 'NetProfit_Growth_QoQY', 'Profit_Growth_YoY', 'ROE_Display']);
  const kell = byTicker(scan('oliver_kell'), 'Ticker', ['Ticker', 'Signal', 'EMA10', 'Dist_EMA10_%']);
  const rs7Raw = scan('rs7');
  const rs7 = byTicker(rs7Raw && Array.isArray(rs7Raw.stocks) ? rs7Raw.stocks : [], 'ticker', ['ticker', 'patterns', 'pivot', 'to_pivot']);
  const breakout = byTicker(scan('breakout'), 'Ticker', ['Ticker', 'Price', 'Box_High(Break)', 'Box_High_Real', 'To_Break', 'Box_Width']);
  const lekkung = byTicker(scan('lekkung'), 'Ticker', ['Ticker']);
  const ppbp = byTicker(scan('ppbp'), 'Ticker', ['Ticker']);
  const tickers = {};
  for (const [t, c] of combined) {
    const one = (m, k) => (m.has(t) ? { [k]: m.get(t) } : {});
    tickers[t] = {
      combined: c, ...one(marketStage, 'marketStage'), ...one(sepa, 'sepa'), ...one(oneil, 'oneil'), ...one(kell, 'kell'),
      ...one(rs7, 'rs7'), ...one(breakout, 'breakout'), ...one(lekkung, 'lekkung'), ...one(ppbp, 'ppbp'),
    };
  }
  // สูตรคัดหุ้นที่มาจากไฟล์รายชื่อ (TradingView + Lekkung Daytrade) → lib/scanDesk อ่านต่อ
  const tv = scan('tv_scans');
  const daytrade = scan('lekkung_daytrade');
  const gen = scan('generated_at');
  return {
    scan_generated_at: isObj(gen) && typeof gen.sepa === 'string' ? gen.sepa : null,
    data_generated_at: isObj(combinedRaw) && typeof combinedRaw.generated_at === 'string' ? combinedRaw.generated_at : null,
    tv: isObj(tv) && isObj(tv.scans) && isObj(tv.stocks) ? {
      trade_date: tv.trade_date, dates: [], stocks: {},
      scans: Object.fromEntries(Object.entries(tv.scans).filter(([, s]) => isObj(s)).map(([id, s]) => [id, pick(s, ['label', 'ok', 'tickers'])])),
    } : null,
    daytrade: isObj(daytrade) && Array.isArray(daytrade.data)
      ? { generated_at: daytrade.generated_at, data: rows(daytrade).map(r => pick(r, ['Ticker'])) } : null,
    tickers,
  };
}
