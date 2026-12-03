import { ImageOff, RotateCcw, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { determineWinner } from '../lib/directorEngine';
import type { ActiveTelop, BattlePhase, CastConfig, KamiBokeFlashState, TopicItem } from '../lib/types';

interface TopicStageProps {
  topic: TopicItem;
  phase: BattlePhase;
  activeTelop: ActiveTelop | null;
  kamiBokeFlash: KamiBokeFlashState;
  scoreA: number;
  scoreB: number;
  cast: CastConfig;
  isGeneratingTopic: boolean;
  onRestartMatch: () => void;
}

export function TopicStage({
  topic,
  phase,
  activeTelop,
  kamiBokeFlash,
  scoreA,
  scoreB,
  cast,
  isGeneratingTopic,
  onRestartMatch,
}: TopicStageProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [topic.imageUrl]);

  const winner = determineWinner(scoreA, scoreB);
  const winnerLabel =
    winner === 'a'
      ? `優勝：${cast.a.name}`
      : winner === 'b'
        ? `優勝：${cast.b.name}`
        : '激闘ドロー！';

  return (
    <section
      aria-label="お題写真ステージ"
      className="relative flex-1 min-h-0 overflow-hidden rounded-xl border-2 border-[#F5C518]/75 bg-[#09080A] shadow-[0_0_32px_rgba(245,197,24,0.14)]"
    >
      {/* Main Topic Image with ambient blurred fill (eliminates black letterbox bars while preserving full framing) */}
      {!imgError ? (
        <div className="relative h-full w-full overflow-hidden bg-[#09080A]">
          <img
            src={topic.imageUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full scale-110 object-cover opacity-35 blur-2xl"
          />
          <img
            src={topic.imageUrl}
            alt={topic.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="relative h-full w-full object-contain"
          />
        </div>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#1A1622] to-[#0B090F] p-6 text-center">
          <ImageOff className="h-10 w-10 text-[#F5C518]/70" aria-hidden="true" />
          <p className="text-base font-bold text-[#FAF5E8]">{topic.title}</p>
        </div>
      )}

      {/* Top Topic Title Scrim */}
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/88 via-black/55 to-transparent px-4 pt-3 pb-7">
        <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#F5C518]/90">
          <span>{topic.subtitle}</span>
          <span aria-hidden="true">·</span>
          <span>
            {topic.source === 'preset'
              ? 'プリセットお題'
              : topic.source === 'ai'
                ? 'AI生成お題'
                : 'アップロード画像'}
          </span>
        </div>
        <h1 className="mt-0.5 text-center text-base md:text-lg xl:text-xl font-black text-[#FAF5E8] telop-outline leading-snug text-balance">
          {topic.title}
        </h1>
      </div>

      {/* AI Topic Generation Loading Curtain */}
      {isGeneratingTopic && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/75 backdrop-blur-xs">
          <div className="h-10 w-10 rounded-full border-3 border-[#F5C518] border-t-transparent animate-spin" />
          <p className="text-sm font-bold text-[#FEF08A]">
            Gemini がシュールなお題シーンを生成中…
          </p>
        </div>
      )}

      {/* Bold Japanese TV Flip-Card Answer Telop at bottom of photo */}
      {activeTelop && activeTelop.text && !kamiBokeFlash.visible && phase !== 'FINISHED' && (
        <div
          data-testid="answer-telop"
          className="pointer-events-none absolute inset-x-4 bottom-3 z-10"
        >
          <div
            className={`mx-auto max-w-3xl rounded-lg border-3 bg-[#FFFDF5]/96 px-4 py-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.85)] ${
              activeTelop.seat === 'a' ? 'border-[#F43F5E]' : 'border-[#0EA5E9]'
            }`}
          >
            <div className="flex items-center justify-between text-xs font-black">
              <span
                className={
                  activeTelop.seat === 'a' ? 'text-[#E11D48]' : 'text-[#0284C7]'
                }
              >
                {activeTelop.speakerName} の回答
              </span>
              <span className="text-zinc-500">FLIP TELOP</span>
            </div>
            <p className="mt-0.5 font-[var(--font-display)] text-lg md:text-xl xl:text-2xl leading-snug text-[#111116] line-clamp-2">
              {activeTelop.text}
            </p>
          </div>
        </div>
      )}

      {/* 10/10 神ボケ!! Gold Flash Celebration Overlay */}
      {kamiBokeFlash.visible && (
        <div
          key={kamiBokeFlash.key}
          data-testid="kamiboke-flash"
          className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_center,rgba(250,204,21,0.85)_0%,rgba(202,138,4,0.48)_45%,rgba(0,0,0,0.72)_100%)] animate-kamiboke"
        >
          <div className="font-[var(--font-display)] text-6xl md:text-7xl xl:text-8xl tracking-tight text-[#FEF08A] kami-flash-text">
            神ボケ!!
          </div>
          <p className="mt-2 text-lg md:text-xl font-black text-white telop-outline">
            {kamiBokeFlash.speakerName} — 満点 10 / 10 達成!
          </p>
          {kamiBokeFlash.bokeText && (
            <p className="mt-1 max-w-xl truncate px-6 text-sm font-bold text-[#FEF9C3] telop-outline">
              「{kamiBokeFlash.bokeText}」
            </p>
          )}
        </div>
      )}

      {/* Match Finished Result Banner */}
      {phase === 'FINISHED' && (
        <div
          data-testid="match-finished-banner"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/78 px-6 text-center backdrop-blur-xs"
        >
          <Trophy className="h-12 w-12 text-[#F5C518]" aria-hidden="true" />
          <p className="text-xs font-bold tracking-widest text-[#FDE047]">
            BOKERU ARENA — FINAL RESULT
          </p>
          <h2 className="font-[var(--font-display)] text-3xl md:text-4xl text-[#FAF5E8]">
            {winnerLabel}
          </h2>
          <div className="flex items-center gap-6 font-mono tabular-nums text-lg font-bold">
            <span className="text-[#FB7185]">
              {cast.a.name}: {scoreA}本
            </span>
            <span className="text-[#FAF5E8]/40">vs</span>
            <span className="text-[#38BDF8]">
              {cast.b.name}: {scoreB}本
            </span>
          </div>
          <button
            type="button"
            onClick={onRestartMatch}
            className="mt-2 inline-flex items-center gap-2 rounded-lg bg-[#F5C518] px-5 py-2.5 text-sm font-black text-[#120F17] hover:bg-[#FDE047] transition-colors cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>もう一試合スタート</span>
          </button>
        </div>
      )}
    </section>
  );
}
