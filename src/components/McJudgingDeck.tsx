import { Mic2, Radio } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type {
  BattleLogEntry,
  CastMemberConfig,
  SeatConnectionStatus,
  SeatId,
} from '../lib/types';

interface McJudgingDeckProps {
  mc: CastMemberConfig;
  mcStatus: SeatConnectionStatus;
  isMcSpeaking: boolean;
  isMcReceivingBridge: boolean;
  mcWaveformBars: number[];
  displayedLamps: number;
  targetSeat: 'a' | 'b' | null;
  userBoosts: number;
  logs: BattleLogEntry[];
}

const STATUS_LABEL: Record<SeatConnectionStatus, string> = {
  idle: '待機中',
  connecting: '接続中…',
  connected: '接続済',
  error: '接続エラー',
};

function seatTextColor(seat: SeatId | 'system'): string {
  if (seat === 'a') return 'text-[#FB7185]';
  if (seat === 'b') return 'text-[#38BDF8]';
  if (seat === 'mc') return 'text-[#F5C518]';
  return 'text-[#FAF5E8]/55';
}

export function McJudgingDeck({
  mc,
  mcStatus,
  isMcSpeaking,
  isMcReceivingBridge,
  mcWaveformBars,
  displayedLamps,
  targetSeat,
  userBoosts,
  logs,
}: McJudgingDeckProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [logs.length]);

  return (
    <section
      aria-label="MC席・10連ゴールド審査ランプ・直近ログ"
      className={`h-[172px] xl:h-[192px] shrink-0 rounded-xl border bg-[#14111A]/95 p-3 flex flex-col gap-2.5 transition-colors ${
        isMcSpeaking ? 'border-[#F5C518] shadow-[0_0_24px_rgba(245,197,24,0.22)]' : 'border-[#F5C518]/30'
      }`}
    >
      {/* Top Row: 10-Lamp Gold Judging Gauge */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex-1 grid grid-cols-10 gap-1.5" data-testid="judging-lamps" aria-label={`審査ランプ ${displayedLamps} / 10`}>
          {Array.from({ length: 10 }, (_, idx) => {
            const num = idx + 1;
            const lit = num <= displayedLamps;
            const isMax = num === 10 && lit;
            return (
              <div
                key={num}
                className={`h-7 xl:h-8 rounded-md border flex items-center justify-center font-mono tabular-nums text-xs font-bold transition-all duration-150 ${
                  isMax
                    ? 'border-[#FEF9C3] bg-gradient-to-b from-[#FEF08A] to-[#F59E0B] text-[#1A1000] shadow-[0_0_16px_rgba(250,204,21,0.9)] scale-[1.03]'
                    : lit
                      ? 'border-[#FDE047] bg-gradient-to-b from-[#FDE047] to-[#CA8A04] text-[#1A1000] shadow-[0_0_10px_rgba(245,197,24,0.5)]'
                      : 'border-[#F5C518]/20 bg-white/5 text-[#FAF5E8]/35'
                }`}
              >
                {num}
              </div>
            );
          })}
        </div>

        <div className="shrink-0 w-24 text-right leading-tight">
          <div
            data-testid="lamp-score-readout"
            className={`font-mono tabular-nums text-lg font-bold ${
              displayedLamps >= 10 ? 'text-[#FEF08A]' : 'text-[#F5C518]'
            }`}
          >
            {displayedLamps} / 10
          </div>
          <div className="text-[10px] font-bold text-[#FAF5E8]/55 whitespace-nowrap">
            {displayedLamps >= 10
              ? '神ボケ達成!'
              : userBoosts > 0
                ? `観客 +${userBoosts} 加点`
                : targetSeat
                  ? `審査対象: ${targetSeat === 'a' ? 'A' : 'B'}`
                  : '10連審査ランプ'}
          </div>
        </div>
      </div>

      {/* Bottom Split: Left MC Booth | Right Scrollable Broadcast Log */}
      <div className="flex-1 min-h-0 grid grid-cols-[205px_1fr] xl:grid-cols-[235px_1fr] gap-3">
        {/* MC Seat Box */}
        <div
          data-testid="booth-mc"
          className="flex flex-col justify-between rounded-lg border border-white/10 bg-black/40 px-3 py-2 min-h-0"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Mic2 className="h-3.5 w-3.5 text-[#F5C518] shrink-0" aria-hidden="true" />
              <span className="text-xs font-black text-[#F5C518] truncate">{mc.name}</span>
            </div>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#FAF5E8]/65 shrink-0">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  mcStatus === 'connected'
                    ? 'bg-emerald-400'
                    : mcStatus === 'connecting'
                      ? 'bg-amber-400 animate-pulse'
                      : mcStatus === 'error'
                        ? 'bg-rose-500'
                        : 'bg-zinc-600'
                }`}
                aria-hidden="true"
              />
              {STATUS_LABEL[mcStatus]}
            </span>
          </div>

          <div className="flex items-center justify-between text-[11px] text-[#FAF5E8]/55">
            <span className="font-mono">{mc.voice}</span>
            {isMcReceivingBridge ? (
              <span className="inline-flex items-center gap-1 text-[#FDE047] font-bold">
                <Radio className="h-3 w-3" aria-hidden="true" />
                聴取中
              </span>
            ) : isMcSpeaking ? (
              <span className="text-[#F5C518] font-bold">発話中</span>
            ) : (
              <span>司会待機</span>
            )}
          </div>

          {/* MC mini waveform */}
          <div className="flex h-7 items-end gap-1" aria-hidden="true">
            {mcWaveformBars.slice(0, 12).map((level, idx) => (
              <div
                key={idx}
                className={`flex-1 rounded-t-xs transition-[height] duration-75 ${
                  isMcSpeaking ? 'bg-[#F5C518]' : 'bg-[#F5C518]/20'
                }`}
                style={{ height: `${Math.max(12, Math.round(level * 100))}%` }}
              />
            ))}
          </div>
        </div>

        {/* Internal-Scroll Studio Transcript Log */}
        <div
          ref={scrollRef}
          data-testid="battle-log"
          aria-label="直近スタジオログ"
          className="studio-scroll overflow-y-auto rounded-lg border border-white/10 bg-black/40 px-3 py-2 space-y-1.5 min-h-0"
        >
          {logs.length === 0 ? (
            <p className="text-xs text-[#FAF5E8]/45">
              「番組スタート」を押すと、MC・回答者A・回答者Bの3セッションが同時起動して音声大喜利バトルが始まります。
            </p>
          ) : (
            logs.map((entry) => (
              <div key={entry.id} className="text-xs leading-relaxed flex items-baseline gap-2">
                <span className="font-mono text-[10px] text-[#FAF5E8]/35 shrink-0">
                  {entry.timestamp}
                </span>
                <span className={`font-bold shrink-0 ${seatTextColor(entry.seat)}`}>
                  {entry.speakerName}
                </span>
                <span className="text-[#FAF5E8]/90 break-words flex-1">
                  {entry.text}
                  {typeof entry.score === 'number' && (
                    <span className="ml-2 font-mono font-bold text-[#F5C518]">
                      [{entry.score}点{entry.isKamiBoke ? '・神ボケ!!' : ''}]
                    </span>
                  )}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
