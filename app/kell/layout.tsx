import type { Metadata } from 'next';
import MarketLightBarServer from '@/components/MarketLightBarServer';

export const metadata: Metadata = { title: 'Oliver Kell EMAC' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <MarketLightBarServer />
      {children}
    </>
  );
}
