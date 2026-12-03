import { Radio } from 'lucide-react';
import type { CastMemberConfig, SeatConnectionStatus } from '../lib/types';

interface ContestantBoothProps {
  seat: 'a' | 'b';
  member: CastMemberConfig;
  status: SeatConnectionStatus;
  score: number;
  isSpeaking: boolean;
  isBuzzerLit: boolean;
  isReceivingBridge: boolean;
  waveformBars: number[];
}

const STATUS_TEXT: Record<SeatConnectionStatus, string> = {
  idle: '待機中',
  connecting: '接続中…',
  connected: '接続済',
  error: '接続エラー',
};

export function ContestantBooth({
  seat,
  member,
  status,
  score,
  isSpeaking,
  isBuzzerLit,
  isReceivingBridge,
  waveformBars,
}: ContestantBoothProps) {
  const isA = seat === 'a';
  const active = isSpeaking || isBuzzerLit;

  const borderClass = active
    ? isA
      ? 'border-[#F43F5E] shadow-[0_0_28px_rgba(244,63,94,0.32)]'
      : 'border-[#0EA5E9] shadow-[0_0_28px_rgba(14,165,233,0.32)]'
    : 'border-white/12';

  const bgClass = active
    ? isA
      ? 'bg-gradient-to-b from-[#2A111A]/95 to-[#130E16]/95'
      : 'bg-gradient-to-b from-[#0E2030]/95 to-[#11121A]/95'
    : 'bg-[#14111A]/90';

  const accentText = isA ? 'text-[#FB7185]' : 'text-[#38BDF8]';
  const barColor = isA ? 'bg-[#F43F5E]' : 'bg-[#0EA5E9]';
  const lampBg = active
    ? isA
      ? 'bg-gradient-to-b from-[#FB7185] to-[#E11D48] border-[#FEF08A] text-white shadow-[0_0_24px_rgba(244,63,94,0.65)]'
      : 'bg-gradient-to-b from-[#38BDF8] to-[#0284C7] border-[#FEF08A] text-white shadow-[0_0_24px_rgba(14,165,233,0.65)]'
    : 'bg-[#1D1924] border-white/15 text-[#FAF5E8]/45';

  return (
    <aside
      data-testid={`booth-${seat}`}
      aria-label={`${isA ? '回答者A' : '回答者B'} ${member.name} ブース`}
      className={`flex flex-col justify-between rounded-xl border p-3.5 transition-all duration-200 min-h-0 overflow-hidden ${borderClass} ${bgClass}`}
    >
      {/* Top Identity & Live Connection Telemetry */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className={`font-black tracking-wide ${accentText}`}>
            {isA ? '回答者 A' : '回答者 B'}
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#FAF5E8]/70">
            <span
              className={`h-2 w-2 rounded-full ${
                status === 'connected'
                  ? 'bg-emerald-400'
                  : status === 'connecting'
                    ? 'bg-amber-400 animate-pulse'
                    : status === 'error'
                      ? 'bg-rose-500'
                      : 'bg-zinc-600'
              }`}
              aria-hidden="true"
            />
            <span>{STATUS_TEXT[status]}</span>
          </span>
        </div>

        <h2 className="text-base xl:text-lg font-black text-[#FAF5E8] truncate leading-tight">
          {member.name}
        </h2>

        <div className="flex items-center gap-1.5 text-[11px] text-[#FAF5E8]/55 truncate">
          <span className="font-mono text-[#F5C518]/90">{member.voice}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{member.roleTitle}</span>
        </div>

        <p className="hidden xl:line-clamp-2 text-[11px] leading-relaxed text-[#FAF5E8]/45 pt-0.5">
          {member.persona}
        </p>
      </div>

      {/* Center Buzzer Lamp */}
      <div className="flex flex-col items-center justify-center gap-2 py-2">
        <div
          className={`flex h-20 w-20 xl:h-24 xl:w-24 flex-col items-center justify-center rounded-full border-2 transition-transform duration-150 ${lampBg} ${
            isBuzzerLit ? 'scale-105' : 'scale-100'
          }`}
        >
          <span className="text-xs xl:text-sm font-black tracking-wide">
            {isBuzzerLit ? 'ピンポーン!' : isSpeaking ? 'ボケ回答中' : '早押し待機'}
          </span>
        </div>

        <div className="h-4 flex items-center justify-center text-[11px] font-bold">
          {isReceivingBridge ? (
            <span className="inline-flex items-center gap-1 text-[#FDE047]">
              <Radio className="h-3 w-3" aria-hidden="true" />
              <span>16kHz 聴取中</span>
            </span>
          ) : isSpeaking ? (
            <span className={accentText}>音声ブリッジ送信中</span>
          ) : (
            <span className="text-[#FAF5E8]/35">音声ライン待機</span>
          )}
        </div>
      </div>

      {/* Live Waveform Bars */}
      <div className="space-y-1.5">
        <div
          className="flex h-16 xl:h-20 items-end justify-between gap-1 rounded-lg bg-black/45 px-2.5 py-2 border border-white/8"
          aria-hidden="true"
        >
          {waveformBars.map((level, idx) => (
            <div
              key={idx}
              className={`flex-1 rounded-t-sm transition-[height] duration-75 ${
                isSpeaking ? barColor : 'bg-white/15'
              }`}
              style={{ height: `${Math.max(8, Math.round(level * 100))}%` }}
            />
          ))}
        </div>
      </div>

      {/* Bottom KamiBoke Score Counter */}
      <div className="border-t border-white/10 pt-2.5 flex items-baseline justify-between">
        <span className="text-xs font-bold text-[#F5C518]">神ボケ獲得</span>
        <div className="flex items-baseline gap-1">
          <span className="font-mono tabular-nums text-3xl xl:text-4xl font-bold text-[#FAF5E8] leading-none">
            {score}
          </span>
          <span className="text-xs font-bold text-[#FAF5E8]/55">本</span>
        </div>
      </div>
    </aside>
  );
}
