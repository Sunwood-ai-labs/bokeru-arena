import { Settings } from 'lucide-react';
import { formatCountdown, getPhaseLabelJa } from '../lib/directorEngine';
import type { BattlePhase, CastConfig } from '../lib/types';

interface StudioHeaderProps {
  cast: CastConfig;
  scoreA: number;
  scoreB: number;
  phase: BattlePhase;
  remainingSec: number;
  totalDurationSec: number;
  isLive: boolean;
  onOpenSettings: () => void;
}

export function StudioHeader({
  cast,
  scoreA,
  scoreB,
  phase,
  remainingSec,
  totalDurationSec,
  isLive,
  onOpenSettings,
}: StudioHeaderProps) {
  const progressPct =
    totalDurationSec > 0 ? Math.max(0, Math.min(100, (remainingSec / totalDurationSec) * 100)) : 0;
  const isFinalCountdown = isLive && remainingSec <= 15;

  return (
    <header className="relative h-14 shrink-0 border-b border-[#F5C518]/25 bg-[#120F17]/95 px-4 flex items-center justify-between gap-4">
      {/* Zone 1: Brand Wordmark */}
      <div className="flex items-center gap-3 shrink-0">
        <span className="font-[var(--font-display)] text-xl tracking-wide text-[#F5C518] whitespace-nowrap">
          BOKERU ARENA
        </span>
        <span className="hidden xl:inline text-xs font-bold tracking-widest text-[#FAF5E8]/55 whitespace-nowrap">
          ボケルアリーナ
        </span>
      </div>

      {/* Zone 2: Center Scoreboard (A vs B 神ボケ count) */}
      <div
        className="flex items-center gap-4 md:gap-6 shrink-0"
        aria-label="神ボケ獲得スコアボード"
      >
        <div className="flex items-center gap-2.5">
          <span className="text-xs md:text-sm font-bold text-[#FB7185] max-w-[110px] truncate">
            {cast.a.name}
          </span>
          <span
            data-testid="score-a"
            className="font-mono tabular-nums text-2xl font-bold text-[#FAF5E8] min-w-[2ch] text-right"
          >
            {scoreA}
          </span>
        </div>

        <div className="flex flex-col items-center leading-none">
          <span className="text-[10px] font-bold tracking-wider text-[#F5C518]/90 whitespace-nowrap">
            神ボケ
          </span>
          <span className="text-xs font-black text-[#FAF5E8]/45">VS</span>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            data-testid="score-b"
            className="font-mono tabular-nums text-2xl font-bold text-[#FAF5E8] min-w-[2ch] text-left"
          >
            {scoreB}
          </span>
          <span className="text-xs md:text-sm font-bold text-[#38BDF8] max-w-[110px] truncate">
            {cast.b.name}
          </span>
        </div>
      </div>

      {/* Zone 3: Phase + Countdown + Settings */}
      <div className="flex items-center gap-4 shrink-0">
        <div className="flex items-center gap-3 text-right">
          <span
            data-testid="phase-label"
            className="hidden sm:inline text-xs font-bold text-[#FDE047] whitespace-nowrap"
          >
            {getPhaseLabelJa(phase)}
          </span>
          <span aria-hidden="true" className="hidden sm:inline text-[#FAF5E8]/25">
            /
          </span>
          <span
            data-testid="countdown-display"
            className={`font-mono tabular-nums text-xl font-bold tracking-tight whitespace-nowrap ${
              isFinalCountdown ? 'text-[#FB7185]' : 'text-[#FAF5E8]'
            }`}
          >
            {formatCountdown(remainingSec)}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="番組・キャスト設定を開く"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5C518]/30 bg-[#1B1722] px-3 py-1.5 text-xs font-bold text-[#FAF5E8] hover:border-[#F5C518] hover:text-[#F5C518] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5C518]"
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
          <span>設定</span>
        </button>
      </div>

      {/* Bottom Edge Countdown Progress Bar */}
      <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/8 overflow-hidden">
        <div
          className={`h-full transition-[width] duration-300 ease-linear ${
            isFinalCountdown
              ? 'bg-gradient-to-r from-[#F43F5E] to-[#FB7185]'
              : 'bg-gradient-to-r from-[#CA8A04] via-[#F5C518] to-[#FEF08A]'
          }`}
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </header>
  );
}
