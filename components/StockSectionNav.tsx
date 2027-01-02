'use client';
// เมนูลัดติดด้านบนของหน้าหุ้น · เลื่อนในหน้าโดยไม่เพิ่ม history (ปุ่ม "กลับ" ยังพากลับหน้าเดิม)
export interface NavItem { id: string; label: string }

export default function StockSectionNav({ items }: { items: NavItem[] }) {
  return (
    <nav aria-label="เมนูลัดในหน้า" data-testid="stock-nav" className="sticky top-0 z-10 -mx-4 flex overflow-x-auto border-b border-white/[0.12] bg-[#0d0f15] px-2 [scrollbar-width:none] md:-mx-6 md:px-4 [&::-webkit-scrollbar]:hidden">
      {items.map(i => (
        <a key={i.id} href={`#${i.id}`} onClick={e => { e.preventDefault(); document.getElementById(i.id)?.scrollIntoView({ block: 'start' }); }}
          className="inline-flex min-h-12 items-center whitespace-nowrap px-3 text-[15px] text-[#c3c9d6] hover:text-white">{i.label}</a>
      ))}
    </nav>
  );
}
