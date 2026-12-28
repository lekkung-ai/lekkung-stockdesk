'use client';

// Shared "วันนี้ | ย้อนหลัง" pill toggle - was hand-copied inline on
// app/lekkung/page.tsx before other scan pages adopted the same pattern;
// now a single component so every page's toggle stays visually identical.
export default function ModeToggle({
  mode,
  onChange,
  onHistoryIntent,
  todayLabel = 'วันนี้',
}: {
  todayLabel?: string;
  mode: 'today' | 'history';
  onChange: (mode: 'today' | 'history') => void;
  /** Fired when the pointer/finger/focus reaches the "ย้อนหลัง" button, before the click - lets a page warm up lazily-loaded history data. */
  onHistoryIntent?: () => void;
}) {
  return (
    <div className="flex items-center gap-0.5 bg-[#13161e] border border-white/[0.07] rounded-xl p-0.5">
      <button
        onClick={() => onChange('today')}
        className={`px-3 py-1.5 rounded-lg text-label font-medium transition-colors ${
          mode === 'today' ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white/70'
        }`}
      >
        {todayLabel}
      </button>
      <button
        onClick={() => onChange('history')}
        onPointerEnter={onHistoryIntent}
        onFocus={onHistoryIntent}
        onTouchStart={onHistoryIntent}
        className={`px-3 py-1.5 rounded-lg text-label font-medium transition-colors ${
          mode === 'history' ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white/70'
        }`}
      >
        ย้อนหลัง
      </button>
    </div>
  );
}
