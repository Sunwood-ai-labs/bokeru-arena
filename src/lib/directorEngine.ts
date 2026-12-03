import type { BattlePhase, MatchDurationSec, SeatId } from './types';

export const FINALE_TRIGGER_REMAINING_SEC = 15;
export const KAMI_BOKE_THRESHOLD = 10;
export const MIN_AI_SCORE = 6;
export const MAX_AI_SCORE = 10;

export interface HybridScoreResult {
  total: number;
  isKamiBoke: boolean;
  clampedBase: number;
}

/**
 * Computes the hybrid 10-lamp score combining MC/AI base score (6..10)
 * and real-time audience "+1" boosts, capped at 10 (神ボケ!!).
 */
export function computeHybridScore(aiBaseScore: number, userBoosts: number): HybridScoreResult {
  const clampedBase =
    aiBaseScore <= 0
      ? 0
      : Math.max(MIN_AI_SCORE, Math.min(MAX_AI_SCORE, Math.round(aiBaseScore)));
  const safeBoosts = Math.max(0, Math.floor(userBoosts));
  const total = Math.min(KAMI_BOKE_THRESHOLD, clampedBase + safeBoosts);
  return {
    total,
    isKamiBoke: total >= KAMI_BOKE_THRESHOLD,
    clampedBase,
  };
}

/**
 * Extracts a numeric 6..10 score from the MC's Japanese transcript.
 * Supports patterns like "10点", "１０点", "8ポイント", "神ボケ", "満点", "[SCORE:9]".
 */
export function parseScoreFromMcTranscript(transcript: string): number | null {
  if (!transcript) return null;

  // Normalize full-width digits to ASCII digits
  const normalized = transcript.replace(/[０-９]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0xfee0),
  );

  // Explicit bracketed score tag if present
  const tagMatch = normalized.match(/\[SCORE\s*:\s*(10|[6-9])\]/i);
  if (tagMatch) {
    return Number(tagMatch[1]);
  }

  // Spoken Japanese score patterns (e.g. "9点", "10点満点", "8ポイント")
  const explicitMatch = normalized.match(/(10|[6-9])\s*(?:点|ポイント|ランプ)/);
  if (explicitMatch) {
    return Number(explicitMatch[1]);
  }

  // Japanese kanji numerals + 点
  const kanjiMap: Record<string, number> = {
    十点: 10,
    九点: 9,
    八点: 8,
    七点: 7,
    六点: 6,
  };
  for (const [token, val] of Object.entries(kanjiMap)) {
    if (normalized.includes(token)) {
      return val;
    }
  }

  if (normalized.includes('神ボケ') || normalized.includes('満点')) {
    return 10;
  }

  return null;
}

/**
 * Deterministic fallback score (6..10) when MC transcript omitted an explicit number,
 * weighted so matches naturally stay exciting (7-9 common, occasional 10).
 */
export function deriveFallbackAiScore(transcript: string, turnSeed: number): number {
  let hash = Math.abs(turnSeed * 31 + 7);
  for (let i = 0; i < transcript.length; i++) {
    hash = (hash * 33 + transcript.charCodeAt(i)) % 997;
  }
  const bucket = hash % 10;
  if (bucket <= 0) return 6;
  if (bucket <= 2) return 7;
  if (bucket <= 5) return 8;
  if (bucket <= 8) return 9;
  return 10;
}

/**
 * Checks whether the hidden 15-second finale directive should be injected into MC.
 */
export function shouldInjectFinaleDirective(
  remainingSec: number,
  alreadyInjected: boolean,
  isRunning: boolean,
): boolean {
  return isRunning && !alreadyInjected && remainingSec <= FINALE_TRIGGER_REMAINING_SEC && remainingSec > 0;
}

/**
 * Returns the strict Director turn loop transition:
 * MC_INTRO -> BUZZER_A -> ANSWER_A -> JUDGE_A -> BUZZER_B -> ANSWER_B -> JUDGE_B -> BUZZER_A ...
 * When finaleRequested is true at the end of a JUDGE phase (or MC_INTRO), transitions cleanly to FINALE_MC.
 */
export function getNextBattlePhase(
  currentPhase: BattlePhase,
  finaleRequested: boolean,
): { nextPhase: BattlePhase; floorSeat: SeatId | null; targetSeat?: 'a' | 'b' } {
  if (finaleRequested && (currentPhase === 'JUDGE_A' || currentPhase === 'JUDGE_B' || currentPhase === 'MC_INTRO')) {
    return { nextPhase: 'FINALE_MC', floorSeat: 'mc' };
  }

  switch (currentPhase) {
    case 'CONNECTING':
      return { nextPhase: 'MC_INTRO', floorSeat: 'mc' };
    case 'MC_INTRO':
      return { nextPhase: 'BUZZER_A', floorSeat: null, targetSeat: 'a' };
    case 'BUZZER_A':
      return { nextPhase: 'ANSWER_A', floorSeat: 'a', targetSeat: 'a' };
    case 'ANSWER_A':
      return { nextPhase: 'JUDGE_A', floorSeat: 'mc', targetSeat: 'a' };
    case 'JUDGE_A':
      return { nextPhase: 'BUZZER_B', floorSeat: null, targetSeat: 'b' };
    case 'BUZZER_B':
      return { nextPhase: 'ANSWER_B', floorSeat: 'b', targetSeat: 'b' };
    case 'ANSWER_B':
      return { nextPhase: 'JUDGE_B', floorSeat: 'mc', targetSeat: 'b' };
    case 'JUDGE_B':
      return { nextPhase: 'BUZZER_A', floorSeat: null, targetSeat: 'a' };
    case 'FINALE_MC':
      return { nextPhase: 'FINISHED', floorSeat: null };
    default:
      return { nextPhase: 'IDLE', floorSeat: null };
  }
}

export function determineWinner(scoreA: number, scoreB: number): 'a' | 'b' | 'draw' {
  if (scoreA > scoreB) return 'a';
  if (scoreB > scoreA) return 'b';
  return 'draw';
}

export function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getPhaseLabelJa(phase: BattlePhase): string {
  switch (phase) {
    case 'IDLE':
      return 'スタンバイ';
    case 'CONNECTING':
      return '3席同時接続中';
    case 'MC_INTRO':
      return 'MC お題発表';
    case 'BUZZER_A':
      return '回答者A 早押し!';
    case 'ANSWER_A':
      return '回答者A ボケ中';
    case 'JUDGE_A':
      return 'MC ツッコミ＆採点';
    case 'BUZZER_B':
      return '回答者B 早押し!';
    case 'ANSWER_B':
      return '回答者B ボケ中';
    case 'JUDGE_B':
      return 'MC ツッコミ＆採点';
    case 'FINALE_MC':
      return '最終集計・優勝発表';
    case 'FINISHED':
      return '試合終了';
  }
}

export function isValidMatchDuration(value: number): value is MatchDurationSec {
  return value === 60 || value === 90 || value === 120;
}
