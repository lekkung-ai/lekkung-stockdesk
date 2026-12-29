import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'แผนพรุ่งนี้' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
