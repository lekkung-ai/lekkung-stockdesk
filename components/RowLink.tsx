import Link from 'next/link';
import type { MouseEvent, ReactNode } from 'react';

/** ชื่อกลุ่มในตาราง: มีหน้าปลายทาง = ลิงก์ · href null (กองทุน / REIT ไม่มีหน้าของตัวเอง) = ข้อความธรรมดา */
export default function RowLink({ href, className = '', onClick, children }: {
  href: string | null; className?: string; onClick?: (e: MouseEvent) => void; children: ReactNode;
}) {
  if (href == null) return <div className={`${className.replace('hover:underline', '')} inline-block`}>{children}</div>;
  return <Link href={href} className={className} onClick={onClick}>{children}</Link>;
}
