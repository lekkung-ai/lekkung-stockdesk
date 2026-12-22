import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'โต๊ะคัดหุ้น' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
