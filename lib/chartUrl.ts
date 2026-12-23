/** URL ของกราฟแท่งเทียน — StockChart และการโหลดล่วงหน้าต้องใช้ตัวเดียวกัน (cache ของเบราว์เซอร์) */
export const chartUrl = (ticker: string, soft: boolean): string =>
  `/api/chart/${encodeURIComponent(ticker)}?market=SET${soft ? '&soft=1' : ''}`;
