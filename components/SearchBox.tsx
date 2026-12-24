'use client';

import { useState, useEffect, useRef, useCallback, useMemo, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Clock, X, CandlestickChart, Flame } from 'lucide-react';
import { newsBySymbol } from '@/lib/mockData';
import { fuzzySearch, loadSearchIndex, typedTicker, type SearchIndex } from '@/lib/searchIndex';
import type { ListingStatus } from '@/lib/listingStatus';

const RECENT_KEY = 'sd_recent';

// Delisted / renamed tickers (badges only — never changes which results show or their order).
// One fetch per page load, on first open; failure → no badges.
let statusPromise: Promise<Record<string, ListingStatus>> | null = null;
function loadListingStatuses(): Promise<Record<string, ListingStatus>> {
  if (!statusPromise) {
    statusPromise = fetch('/api/listing-status')
      .then(r => (r.ok ? r.json() : null))
      .then(d => (d?.statuses ?? {}) as Record<string, ListingStatus>)
      .catch(() => ({}));
  }
  return statusPromise;
}

function ListingStatusTag({ status }: { status: ListingStatus | undefined }) {
  if (status?.status === 'delisted') {
    return <span className="shrink-0 px-1.5 py-px rounded border border-rose-500/40 bg-rose-500/15 text-[10px] font-semibold text-rose-300" data-testid="search-status-tag">{status.stillTrading ? 'ประกาศเพิกถอน' : 'เพิกถอน'}</span>;
  }
  if (status?.status === 'renamed' && status.newTicker) {
    return <span className="shrink-0 px-1.5 py-px rounded border border-sky-500/40 bg-sky-500/15 text-[10px] font-semibold text-sky-300" data-testid="search-status-tag">→ {status.newTicker}</span>;
  }
  return null;
}

// ทางลัดไปหน้า scan (นอกจาก ticker / Survivor) — ต่อท้ายรายการ ticker และ Survivor เสมอ
// ดัชนีคีย์บอร์ด: [tickers…][Survivor ถ้ามี][ทางลัดหน้า…]
const PAGE_SHORTCUTS = [
  {
    href: '/lekkung-daytrade',
    label: 'Lekkung Daytrade Scan',
    desc: 'สแกนโมเมนตัม TradingView',
    keywords: ['LEKKUNG DAYTRADE SCAN', 'LEKKUNG DAYTRADE', 'DAYTRADE', 'DAY TRADE', 'เดย์เทรด', 'เดย์'],
  },
] as const;

const sentBadge = (sent: string) => {
  if (sent === 'pos') return { label: 'Positive', cls: 'bg-[#EAF3DE] text-[#27500A]' };
  if (sent === 'neg') return { label: 'Negative', cls: 'bg-[#FCEBEB] text-[#791F1F]' };
  return { label: 'Neutral', cls: 'bg-white/[0.08] text-white/45' };
};

export default function SearchBox() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [listingStatuses, setListingStatuses] = useState<Record<string, ListingStatus>>({});
  const [index, setIndex] = useState<SearchIndex | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const enterWaiting = useRef(false); // กด Enter ก่อนรายชื่อมาถึง → ทำต่อเมื่อโหลดเสร็จ/ล้ม
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const loadIndex = useCallback(() => {
    setLoadFailed(false);
    loadSearchIndex().then(setIndex, () => setLoadFailed(true));
  }, []);

  useEffect(() => {
    try {
      setRecent(JSON.parse(localStorage.getItem(RECENT_KEY) || '[]').slice(0, 5));
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
        loadIndex();
      }
      if (e.key === 'Escape') {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [loadIndex]);

  useEffect(() => {
    const onClickOut = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClickOut);
    return () => document.removeEventListener('mousedown', onClickOut);
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    loadListingStatuses().then(s => { if (!cancelled) setListingStatuses(s); });
    return () => { cancelled = true; };
  }, [open]);

  const results = useMemo(() => (query.trim() && index ? fuzzySearch(index.tickers, query) : []), [query, index]);
  const topTicker = results[0];
  const topNews = topTicker ? (newsBySymbol[topTicker] ?? []).slice(0, 3) : [];

  const q = query.trim();
  const isSurvivor = q.length >= 3 && (
    'SURVIVOR'.startsWith(q.toUpperCase()) ||
    'ตัวช่วยตัดสินใจ'.startsWith(q)
  );
  const matchedPages = useMemo(
    () => (q.length >= 3 ? PAGE_SHORTCUTS.filter(p => p.keywords.some(k => k.includes(q.toUpperCase()))) : []),
    [q]
  );

  // Reset keyboard selection whenever the candidate list changes, so an old
  // highlight doesn't point at a since-shifted row.
  useEffect(() => {
    setActiveIndex(-1);
    enterWaiting.current = false;
  }, [query]);

  const handleSelect = useCallback(
    (ticker: string) => {
      const updated = [ticker, ...recent.filter(s => s !== ticker)].slice(0, 5);
      setRecent(updated);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(updated));
      } catch { /* ignore */ }
      setQuery('');
      setOpen(false);
      router.push(`/stock/${ticker}`);
    },
    [recent, router]
  );

  const handleSelectPage = useCallback(
    (href: string) => {
      setQuery('');
      setOpen(false);
      router.push(href);
    },
    [router]
  );

  const handleSelectSurvivor = useCallback(() => {
    setQuery('');
    setOpen(false);
    window.location.href = '/survivor.html';
  }, []);

  const openTyped = useCallback(() => {
    const t = typedTicker(query);
    if (isSurvivor) handleSelectSurvivor();
    else if (matchedPages.length > 0) handleSelectPage(matchedPages[0].href);
    else if (t) handleSelect(t);
  }, [query, isSurvivor, matchedPages, handleSelect, handleSelectPage, handleSelectSurvivor]);

  useEffect(() => {
    if (!enterWaiting.current || (!index && !loadFailed)) return;
    enterWaiting.current = false;
    if (!index) openTyped();
    else if (results.length > 0) handleSelect(results.includes(q.toUpperCase()) ? q.toUpperCase() : results[0]);
    else if (isSurvivor) handleSelectSurvivor();
    else if (matchedPages.length > 0) handleSelectPage(matchedPages[0].href);
  }, [index, loadFailed, results, q, isSurvivor, matchedPages, openTyped, handleSelect, handleSelectPage, handleSelectSurvivor]);

  const handleInputKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLInputElement>) => {
      const hasQuery = Boolean(query.trim());
      const totalCount = hasQuery
        ? results.length + (isSurvivor ? 1 : 0) + matchedPages.length
        : recent.length + 1 + PAGE_SHORTCUTS.length;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (totalCount === 0) return;
        setOpen(true);
        setActiveIndex(prev => (prev + 1) % totalCount);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (totalCount === 0) return;
        setOpen(true);
        setActiveIndex(prev => (prev - 1 + totalCount) % totalCount);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        // รายชื่อยังไม่มา: ยกเว้นแถวที่เลือกไว้เอง ให้รอ (กำลังโหลด) หรือไปตามคำที่พิมพ์ (โหลดไม่ได้)
        if (hasQuery && !index && activeIndex < 0) {
          if (loadFailed) openTyped();
          else enterWaiting.current = true;
          return;
        }
        if (totalCount === 0) return;
        if (hasQuery) {
          const survivorIdx = results.length;
          if (activeIndex === survivorIdx && isSurvivor) {
            handleSelectSurvivor();
            return;
          }
          if (activeIndex >= 0 && activeIndex < results.length) {
            handleSelect(results[activeIndex]);
            return;
          }
          const pageIdx = activeIndex - results.length - (isSurvivor ? 1 : 0);
          if (pageIdx >= 0 && pageIdx < matchedPages.length) {
            handleSelectPage(matchedPages[pageIdx].href);
            return;
          }
          const exact = query.trim().toUpperCase();
          if (exact === 'SURVIVOR') {
            handleSelectSurvivor();
            return;
          }
          if (results.includes(exact)) {
            handleSelect(exact);
            return;
          }
          if (results.length > 0) {
            handleSelect(results[0]);
          } else if (isSurvivor) {
            handleSelectSurvivor();
          } else if (matchedPages.length > 0) {
            handleSelectPage(matchedPages[0].href);
          }
        } else {
          const survivorIdx = recent.length;
          if (activeIndex === survivorIdx) {
            handleSelectSurvivor();
            return;
          }
          if (activeIndex >= 0 && activeIndex < recent.length) {
            handleSelect(recent[activeIndex]);
            return;
          }
          const toolIdx = activeIndex - recent.length - 1;
          if (toolIdx >= 0 && toolIdx < PAGE_SHORTCUTS.length) {
            handleSelectPage(PAGE_SHORTCUTS[toolIdx].href);
            return;
          }
          if (recent.length > 0) {
            handleSelect(recent[0]);
          }
        }
      } else if (e.key === 'Escape') {
        setOpen(false);
        inputRef.current?.blur();
      }
    },
    [query, results, recent, activeIndex, isSurvivor, matchedPages, handleSelect, handleSelectPage, handleSelectSurvivor, index, loadFailed, openTyped]
  );

  return (
    <div ref={wrapperRef} className="relative w-full max-w-lg">
      <div
        className={`flex items-center gap-2 px-3 py-2 bg-white/[0.06] border rounded-xl transition-colors ${
          open ? 'border-white/25' : 'border-white/[0.09]'
        }`}
      >
        <Search size={14} className="text-white/35 flex-shrink-0" />
        <input
          ref={inputRef}
          value={query}
          onChange={e => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => { setOpen(true); loadIndex(); }}
          onClick={() => { if (loadFailed) { setOpen(true); loadIndex(); } }}
          onKeyDown={handleInputKeyDown}
          role="combobox"
          aria-expanded={open}
          aria-controls="search-listbox"
          aria-activedescendant={activeIndex >= 0 ? `search-option-${activeIndex}` : undefined}
          placeholder="ค้นหา ticker เช่น KBANK, DELTA..."
          className="flex-1 bg-transparent text-[13px] text-white/90 placeholder:text-white/28 outline-none min-w-0"
        />
        {query && (
          <button onClick={() => setQuery('')} className="text-white/30 hover:text-white/60 flex-shrink-0 transition-colors">
            <X size={13} />
          </button>
        )}
        {/* Keyboard shortcut hint is meaningless on touch devices (no physical
            keyboard) — show only when the primary pointer is fine (mouse/trackpad). */}
        <kbd className="hidden [@media(pointer:fine)]:block text-[10px] text-white/20 font-mono flex-shrink-0 px-1.5 py-0.5 border border-white/[0.1] rounded">
          ⌘K
        </kbd>
      </div>

      {open && (
        <div id="search-listbox" role="listbox" className="absolute top-full mt-2 left-0 right-0 z-50 bg-[#13161e] border border-white/[0.1] rounded-xl shadow-2xl overflow-hidden max-h-[70vh] overflow-y-auto">

          {/* Recent searches & Tools */}
          {!query.trim() && (
            <div className="p-2">
              {recent.length > 0 ? (
                <>
                  <p className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-white/25">
                    ดูล่าสุด
                  </p>
                  {recent.map((sym, i) => {
                    const sec = index?.sectors[sym];
                    return (
                      <button
                        key={sym}
                        id={`search-option-${i}`}
                        role="option"
                        aria-selected={activeIndex === i}
                        onClick={() => handleSelect(sym)}
                        onMouseEnter={() => setActiveIndex(i)}
                        className={`w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left transition-colors ${
                          activeIndex === i ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                        }`}
                      >
                        <Clock size={12} className="text-white/25 flex-shrink-0" />
                        <span className="text-[13px] font-semibold text-white">{sym}</span>
                        {index?.names[sym] && (
                          <span className="text-[12px] text-white/35 truncate">{index.names[sym]}</span>
                        )}
                        {sec && (
                          <span className="text-[11px] text-white/20 ml-auto flex-shrink-0">{sec[0]}</span>
                        )}
                      </button>
                    );
                  })}
                </>
              ) : (
                <p className="px-3 py-3 text-center text-[12px] text-white/25">
                  พิมพ์ ticker เพื่อค้นหา หรือกด ⌘K
                </p>
              )}

              <div className={recent.length > 0 ? 'mt-1 pt-2 border-t border-white/[0.06]' : ''}>
                <p className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-white/25">
                  เครื่องมือ
                </p>
                <button
                  id={`search-option-${recent.length}`}
                  role="option"
                  aria-selected={activeIndex === recent.length}
                  onClick={handleSelectSurvivor}
                  onMouseEnter={() => setActiveIndex(recent.length)}
                  className={`w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left transition-colors ${
                    activeIndex === recent.length ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                  }`}
                >
                  <CandlestickChart size={14} className="text-white/40 flex-shrink-0" />
                  <span className="text-[13px] font-semibold text-white">Survivor</span>
                  <span className="text-[12px] text-white/35 truncate">ตัวช่วยตัดสินใจ วิถี Survivor</span>
                  <span className="text-[11px] text-white/20 ml-auto flex-shrink-0">/survivor.html</span>
                </button>
                {PAGE_SHORTCUTS.map((p, j) => {
                  const idx = recent.length + 1 + j;
                  return (
                    <button
                      key={p.href}
                      id={`search-option-${idx}`}
                      role="option"
                      aria-selected={activeIndex === idx}
                      onClick={() => handleSelectPage(p.href)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left transition-colors ${
                        activeIndex === idx ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                      }`}
                    >
                      <Flame size={14} className="text-white/40 flex-shrink-0" />
                      <span className="text-[13px] font-semibold text-white">{p.label}</span>
                      <span className="text-[12px] text-white/35 truncate">{p.desc}</span>
                      <span className="text-[11px] text-white/20 ml-auto flex-shrink-0">{p.href}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Search results */}
          {query.trim() && (results.length > 0 || isSurvivor || matchedPages.length > 0) && (
            <div className="p-2">
              {results.map((ticker, i) => {
                const sec = index?.sectors[ticker];
                const name = index?.names[ticker];
                return (
                  <button
                    key={ticker}
                    id={`search-option-${i}`}
                    role="option"
                    aria-selected={activeIndex === i}
                    onClick={() => handleSelect(ticker)}
                    onMouseEnter={() => setActiveIndex(i)}
                    className={`w-full flex items-center gap-3 px-2 py-2.5 rounded-lg text-left transition-colors ${
                      activeIndex === i ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-white/[0.07] flex items-center justify-center flex-shrink-0 text-[10px] font-bold text-white/45">
                      {ticker.slice(0, 2)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[13px] font-semibold text-white">{ticker}</span>
                        <ListingStatusTag status={listingStatuses[ticker]} />
                        {name && <span className="text-[11px] text-white/40 truncate">{name}</span>}
                      </div>
                      {sec && (
                        <div className="text-[11px] text-white/25 mt-0.5">
                          {sec[0]}
                          {sec[1] && ` · ${sec[1]}`}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}

              {isSurvivor && (
                <button
                  key="survivor"
                  id={`search-option-${results.length}`}
                  role="option"
                  aria-selected={activeIndex === results.length}
                  onClick={handleSelectSurvivor}
                  onMouseEnter={() => setActiveIndex(results.length)}
                  className={`w-full flex items-center gap-3 px-2 py-2.5 rounded-lg text-left transition-colors ${
                    activeIndex === results.length ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg bg-white/[0.07] flex items-center justify-center flex-shrink-0 text-white/45">
                    <CandlestickChart size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[13px] font-semibold text-white">Survivor</span>
                      <span className="text-[11px] text-white/40 truncate">ตัวช่วยตัดสินใจ วิถี Survivor</span>
                    </div>
                    <div className="text-[11px] text-white/25 mt-0.5">
                      /survivor.html
                    </div>
                  </div>
                </button>
              )}

              {matchedPages.map((p, j) => {
                const idx = results.length + (isSurvivor ? 1 : 0) + j;
                return (
                  <button
                    key={p.href}
                    id={`search-option-${idx}`}
                    role="option"
                    aria-selected={activeIndex === idx}
                    onClick={() => handleSelectPage(p.href)}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`w-full flex items-center gap-3 px-2 py-2.5 rounded-lg text-left transition-colors ${
                      activeIndex === idx ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-white/[0.07] flex items-center justify-center flex-shrink-0 text-white/45">
                      <Flame size={16} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[13px] font-semibold text-white">{p.label}</span>
                        <span className="text-[11px] text-white/40 truncate">{p.desc}</span>
                      </div>
                      <div className="text-[11px] text-white/25 mt-0.5">{p.href}</div>
                    </div>
                  </button>
                );
              })}

              {topNews.length > 0 && (
                <div className="mt-1 pt-2 border-t border-white/[0.06]">
                  <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-widest text-white/25">
                    ข่าวล่าสุด — {topTicker}
                  </p>
                  {topNews.map(news => {
                    const badge = sentBadge(news.sent);
                    return (
                      <div key={news.id} className="px-2 py-2 rounded-lg hover:bg-white/[0.04]">
                        <div className="flex items-start gap-2">
                          <span className={`shrink-0 text-[10px] font-medium px-1.5 py-0.5 rounded ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <p className="text-[12px] text-white/65 leading-snug line-clamp-2">{news.title}</p>
                        </div>
                        <div className="flex gap-2 mt-1 text-[11px] text-white/30">
                          <span>{news.source}</span>
                          <span>·</span>
                          <span>{news.time}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* รายชื่อยังไม่มา / โหลดไม่ได้ */}
          {query.trim() && !index && (
            <p className="px-3 py-6 text-center text-[13px] text-white/25" role="status">
              {loadFailed ? 'โหลดรายชื่อไม่สำเร็จ — กด Enter เพื่อเปิดหน้าหุ้นตามชื่อที่พิมพ์' : 'กำลังโหลดรายชื่อหุ้น…'}
            </p>
          )}

          {/* No results */}
          {query.trim() && index && results.length === 0 && !isSurvivor && matchedPages.length === 0 && (
            <p className="px-3 py-6 text-center text-[12px] text-white/25">
              ไม่พบหุ้น &ldquo;{query}&rdquo; ในระบบ
            </p>
          )}
        </div>
      )}
    </div>
  );
}
