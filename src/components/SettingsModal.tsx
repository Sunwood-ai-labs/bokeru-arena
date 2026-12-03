import { RotateCcw, X } from 'lucide-react';
import {
  AVAILABLE_VOICES,
  DEFAULT_CAST_CONFIG,
  VOICE_LABELS,
  type CastConfig,
  type MatchDurationSec,
  type SeatId,
  type VoiceName,
} from '../lib/types';

interface SettingsModalProps {
  open: boolean;
  durationSec: MatchDurationSec;
  cast: CastConfig;
  isLive: boolean;
  onChangeDuration: (sec: MatchDurationSec) => void;
  onChangeCast: (cast: CastConfig) => void;
  onClose: () => void;
}

const DURATIONS: readonly MatchDurationSec[] = [60, 90, 120];
const SEAT_META: Array<{ id: SeatId; title: string; accent: string }> = [
  { id: 'mc', title: 'MC（司会・ツッコミ・採点）', accent: 'text-[#F5C518]' },
  { id: 'a', title: '回答者 A（左ブース・紅蓮）', accent: 'text-[#FB7185]' },
  { id: 'b', title: '回答者 B（右ブース・蒼氷）', accent: 'text-[#38BDF8]' },
];

export function SettingsModal({
  open,
  durationSec,
  cast,
  isLive,
  onChangeDuration,
  onChangeCast,
  onClose,
}: SettingsModalProps) {
  if (!open) return null;

  const updateMember = (seat: SeatId, patch: Partial<CastConfig[SeatId]>) => {
    onChangeCast({
      ...cast,
      [seat]: {
        ...cast[seat],
        ...patch,
      },
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[#F5C518]/40 bg-[#14111A] shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <h2 id="settings-modal-title" className="text-base font-black text-[#F5C518]">
            番組ルール・キャスト＆ボイス設定
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="設定モーダルを閉じる"
            className="rounded-lg p-1.5 text-[#FAF5E8]/65 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="studio-scroll overflow-y-auto px-5 py-3.5 space-y-3.5">
          {isLive && (
            <p className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-1.5 text-xs font-bold text-amber-200">
              ※ 放送中の変更は次の「番組スタート」から反映されます。
            </p>
          )}

          {/* Match Duration Selection */}
          <div className="space-y-1.5">
            <span className="block text-xs font-bold text-[#FAF5E8]/75">
              1試合の制限時間（残り15秒でMCへエンディング指示を自動注入）
            </span>
            <div className="grid grid-cols-3 gap-2">
              {DURATIONS.map((sec) => {
                const selected = durationSec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onChangeDuration(sec)}
                    aria-pressed={selected}
                    className={`rounded-lg border py-2 text-sm font-black font-mono tabular-nums transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#F5C518] bg-[#F5C518] text-[#120F17]'
                        : 'border-white/15 bg-[#1D1924] text-[#FAF5E8] hover:border-[#F5C518]/50'
                    }`}
                  >
                    {sec}秒
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3-Cast Voice & Persona Config */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#FAF5E8]/75">
                出演者＆ボイス設定（5ボイスから選択）
              </span>
              <button
                type="button"
                onClick={() => onChangeCast(DEFAULT_CAST_CONFIG)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#F5C518] hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>初期設定に戻す</span>
              </button>
            </div>

            {SEAT_META.map(({ id, title, accent }) => {
              const member = cast[id];
              return (
                <div
                  key={id}
                  className="rounded-xl border border-white/10 bg-[#1B1723] px-3.5 py-2.5 space-y-2"
                >
                  <div className={`text-xs font-black ${accent}`}>{title}</div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="space-y-0.5 block">
                      <span className="text-[11px] font-bold text-[#FAF5E8]/60">出演者名</span>
                      <input
                        type="text"
                        value={member.name}
                        onChange={(e) => updateMember(id, { name: e.target.value })}
                        className="w-full rounded-lg border border-white/15 bg-[#100D15] px-2.5 py-1 text-sm font-bold text-[#FAF5E8] focus:border-[#F5C518] focus:outline-none"
                      />
                    </label>

                    <label className="space-y-0.5 block">
                      <span className="text-[11px] font-bold text-[#FAF5E8]/60">Gemini Live ボイス</span>
                      <select
                        value={member.voice}
                        onChange={(e) => updateMember(id, { voice: e.target.value as VoiceName })}
                        className="w-full rounded-lg border border-white/15 bg-[#100D15] px-2.5 py-1 text-sm font-bold text-[#FAF5E8] focus:border-[#F5C518] focus:outline-none cursor-pointer"
                      >
                        {AVAILABLE_VOICES.map((v) => (
                          <option key={v} value={v}>
                            {VOICE_LABELS[v].ja}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <label className="space-y-0.5 block">
                    <span className="text-[11px] font-bold text-[#FAF5E8]/60">
                      キャラ・芸風プロンプト
                    </span>
                    <input
                      type="text"
                      value={member.persona}
                      onChange={(e) => updateMember(id, { persona: e.target.value })}
                      className="w-full rounded-lg border border-white/15 bg-[#100D15] px-2.5 py-1 text-xs text-[#FAF5E8]/90 focus:border-[#F5C518] focus:outline-none"
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-end border-t border-white/10 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#F5C518] px-5 py-2 text-sm font-black text-[#120F17] hover:bg-[#FDE047] transition-colors cursor-pointer"
          >
            設定を適用して閉じる
          </button>
        </div>
      </div>
    </div>
  );
}
