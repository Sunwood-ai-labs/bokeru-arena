export type SeatId = 'mc' | 'a' | 'b';

export type VoiceName = 'Charon' | 'Puck' | 'Kore' | 'Fenrir' | 'Zephyr';

export const AVAILABLE_VOICES: readonly VoiceName[] = [
  'Charon',
  'Puck',
  'Kore',
  'Fenrir',
  'Zephyr',
] as const;

export const VOICE_LABELS: Record<VoiceName, { ja: string; style: string }> = {
  Charon: { ja: 'Charon（低音・鋭利）', style: '冷静＆鋭いツッコミ向き' },
  Puck: { ja: 'Puck（軽快・ハイテンション）', style: '勢い＆変化球ボケ向き' },
  Kore: { ja: 'Kore（明瞭・クール）', style: '淡々シュール＆毒舌ボケ向き' },
  Fenrir: { ja: 'Fenrir（豪快・パワフル）', style: '力業＆絶叫ボケ向き' },
  Zephyr: { ja: 'Zephyr（爽やか・軽妙）', style: 'テンポ重視＆軽快進行向き' },
};

export interface CastMemberConfig {
  id: SeatId;
  name: string;
  roleTitle: string;
  voice: VoiceName;
  persona: string;
}

export interface CastConfig {
  mc: CastMemberConfig;
  a: CastMemberConfig;
  b: CastMemberConfig;
}

export const DEFAULT_CAST_CONFIG: CastConfig = {
  mc: {
    id: 'mc',
    name: 'MC クロノ',
    roleTitle: '黄金スタジオ司会',
    voice: 'Charon',
    persona: '冷静かつキレのあるツッコミで番組をテンポよく回す名司会。ボケの間の取り方や声のトーンまで拾って的確に採点する。',
  },
  a: {
    id: 'a',
    name: '紅蓮のパッカー',
    roleTitle: '回答者A・勢い変化球',
    voice: 'Puck',
    persona: '勢いとスピード感、予想外の角度からの変化球ボケでスタジオを沸かせる若手実力派。',
  },
  b: {
    id: 'b',
    name: '蒼氷のコレオ',
    roleTitle: '回答者B・淡々シュール',
    voice: 'Kore',
    persona: '淡々としたトーンでシュールな一言や鋭い毒舌ボケを刺す頭脳派。相手のボケに絶妙な被せボケも仕掛ける。',
  },
};

export type MatchDurationSec = 60 | 90 | 120;

export type SeatConnectionStatus = 'idle' | 'connecting' | 'connected' | 'error';

export type BattlePhase =
  | 'IDLE'
  | 'CONNECTING'
  | 'MC_INTRO'
  | 'BUZZER_A'
  | 'ANSWER_A'
  | 'JUDGE_A'
  | 'BUZZER_B'
  | 'ANSWER_B'
  | 'JUDGE_B'
  | 'FINALE_MC'
  | 'FINISHED';

export interface TopicItem {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  source: 'preset' | 'upload' | 'ai';
}

export interface BattleLogEntry {
  id: string;
  timestamp: string;
  seat: SeatId | 'system';
  speakerName: string;
  text: string;
  score?: number;
  isKamiBoke?: boolean;
}

export interface ActiveTelop {
  seat: 'a' | 'b';
  speakerName: string;
  text: string;
}

export interface ScoringWindowState {
  active: boolean;
  targetSeat: 'a' | 'b' | null;
  aiBaseScore: number; // 0 until MC judges, then 6..10
  userBoosts: number;
  displayedLamps: number; // 0..10 animated
  awardedKamiBoke: boolean;
}

export interface KamiBokeFlashState {
  visible: boolean;
  seat: 'a' | 'b' | null;
  speakerName: string;
  bokeText: string;
  key: number;
}

export interface ArenaClientStartPayload {
  type: 'start';
  cast: CastConfig;
  topicTitle: string;
  topicImageBase64: string;
  topicImageMimeType: string;
  durationSec: MatchDurationSec;
}

export interface ArenaClientTopicPayload {
  type: 'updateTopic';
  topicTitle: string;
  topicImageBase64: string;
  topicImageMimeType: string;
}

export interface ArenaClientPlaybackDonePayload {
  type: 'playbackDone';
  turnId: number;
}

export interface ArenaClientFinalePayload {
  type: 'triggerFinale';
  scoreA: number;
  scoreB: number;
  remainingSec: number;
}

export interface ArenaClientStopPayload {
  type: 'stop';
}

export type ArenaClientMessage =
  | ArenaClientStartPayload
  | ArenaClientTopicPayload
  | ArenaClientPlaybackDonePayload
  | ArenaClientFinalePayload
  | ArenaClientStopPayload;

export type ArenaServerMessage =
  | { type: 'seatStatus'; seat: SeatId; status: SeatConnectionStatus; error?: string }
  | { type: 'phase'; phase: BattlePhase; floorSeat: SeatId | null; turnId: number; targetSeat?: 'a' | 'b' }
  | { type: 'audio'; seat: SeatId; data: string; turnId: number }
  | { type: 'transcript'; seat: SeatId; text: string; isFinal: boolean; turnId: number }
  | { type: 'judgeScore'; targetSeat: 'a' | 'b'; score: number; commentary: string; turnId: number }
  | { type: 'bridgePulse'; fromSeat: SeatId; toSeats: SeatId[] }
  | { type: 'showEnded'; reason: string }
  | { type: 'error'; message: string; seat?: SeatId };
