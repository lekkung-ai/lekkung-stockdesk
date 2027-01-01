// ช่องราคา SET ตั้งแต่ 16 พ.ย. 2569 (ชุดเดียวกับ strategy.config.tick_table ของ luk.json — เทสต์ตรวจว่าตรงกัน)
// [ราคาต่ำกว่า, ช่อง] · null = ไม่มีเพดาน
export const SET_TICKS: readonly (readonly [number | null, number])[] = [[2, 0.01], [10, 0.02], [25, 0.05], [50, 0.1], [100, 0.25], [200, 0.5], [400, 1], [null, 2]];

/** ปัดลงให้ตรงช่องราคาที่ตั้งคำสั่งได้ */
export function floorToSetTick(price: number): number {
  const p = Math.round(price * 1e4), size = Math.round(SET_TICKS.find(([limit]) => limit == null || price < limit)![1] * 1e4);
  return (Math.floor(p / size) * size) / 1e4;
}
