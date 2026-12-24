'use client';

import { useState, useEffect, useMemo, Suspense } from 'react';
import { NewListingContext } from './NewListingContext';
import StorageNotice from './StorageNotice';
import { readStore, writeStore } from '@/lib/safeStorage';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import StaleScanBar from './StaleScanBar';
import type { NavCounts } from '@/lib/navCounts';

const DESKTOP_OPEN_KEY = 'sidebarDesktopOpen';

export default function Shell({ children, navCounts, newListings }: { children: React.ReactNode; navCounts: NavCounts; newListings: [string, number][] }) {
  const newListingMap = useMemo(() => new Map(newListings), [newListings]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopOpen, setDesktopOpen] = useState(true);

  // Restore the user's collapse preference after mount (avoids SSR/localStorage mismatch).
  // If they've never touched the toggle, default tablet widths (iPad - roughly
  // 768-1024px, the md breakpoint but not yet lg) to collapsed so the narrower
  // viewport gets more room for content instead of a full-width nav.
  useEffect(() => {
    const stored = readStore(DESKTOP_OPEN_KEY);
    if (stored !== null) {
      setDesktopOpen(stored === '1');
    } else if (window.innerWidth >= 768 && window.innerWidth < 1024) {
      setDesktopOpen(false);
    }
  }, []);

  const toggleSidebar = () => {
    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    if (isMobile) {
      setMobileOpen(v => !v);
    } else {
      setDesktopOpen(v => {
        const next = !v;
        writeStore(DESKTOP_OPEN_KEY, next ? '1' : '0');
        return next;
      });
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[#0d0f15] text-[#e2e4ec]">
      <Suspense fallback={<div className="hidden md:block w-[220px] flex-shrink-0 bg-[#0b0d12] border-r border-white/[0.07]" />}>
        <Sidebar open={mobileOpen} desktopOpen={desktopOpen} onClose={() => setMobileOpen(false)} counts={navCounts} />
      </Suspense>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/40 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
        <StaleScanBar />
        <TopBar onMenuClick={toggleSidebar} sidebarDesktopOpen={desktopOpen} />
        <main id="app-scroll" className="flex-1 overflow-y-auto">
          <NewListingContext.Provider value={newListingMap}>{children}</NewListingContext.Provider>
        </main>
      </div>
      <StorageNotice />
    </div>
  );
}
