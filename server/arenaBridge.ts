import { Modality, type LiveServerMessage, type Session } from '@google/genai';
import type { WebSocket } from 'ws';
import { downsampleBase64Pcm24kTo16k } from '../src/lib/audioPcm';
import {
  deriveFallbackAiScore,
  determineWinner,
  getNextBattlePhase,
  parseScoreFromMcTranscript,
} from '../src/lib/directorEngine';
import type {
  ArenaClientMessage,
  ArenaServerMessage,
  BattlePhase,
  CastConfig,
  SeatId,
} from '../src/lib/types';
import { createGeminiLiveClient, formatGeminiError } from './geminiClient';

const LIVE_MODEL = 'gemini-3.8-live';
const STAGGER_MS = 250;
const BUZZER_BEAT_MS = 650;
const JUDGE_LAMP_REVEAL_MS = 1850;
const SILENCE_TIMEOUT_MS = 3800;
const PLAYBACK_GRACE_MS = 2200;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildSystemInstruction(seat: SeatId, cast: CastConfig): string {
  const member = cast[seat];
  const baseRules = [
    'あなたはオリジナル黄金スタジオ大喜利バトル番組『BOKERU ARENA（ボケルアリーナ）』の出演者です。',
    '既存のテレビ番組名や特定番組の専用用語は一切使わないでください。満点10点は必ず「神ボケ！」と呼びます。',
    '日本語で自然な話し言葉・テレビ収録の臨場感あふれるトーンで話してください。',
    '【最重要ルール】番組ディレクターからのテキスト指示が来たときだけ声を出して喋ってください。他の出演者の音声が流れている間は、それをよく聞いて声のトーンや内容を記憶するだけで、自分からは絶対に喋り出さないでください。',
  ];

  if (seat === 'mc') {
    return [
      ...baseRules,
      `あなたの役名: ${member.name}（${member.roleTitle}）`,
      `キャラクター: ${member.persona}`,
      `回答者Aは「${cast.a.name}」、回答者Bは「${cast.b.name}」です。`,
      'お題発表はテンポ良く1〜2文（4〜6秒）で盛り上げ、回答者を指名してください。',
      '回答者のボケを聞いた直後のツッコミ＆採点は、写真の内容とボケの声色・間に鋭くツッコミを入れ、必ず最後に「6点」「7点」「8点」「9点」「10点、神ボケ！」のいずれかをハッキリ宣言してください（全体で5〜7秒以内）。',
    ].join('\n');
  }

  const rival = seat === 'a' ? cast.b.name : cast.a.name;
  const seatLabel = seat === 'a' ? '回答者A' : '回答者B';
  return [
    ...baseRules,
    `あなたの役名: ${member.name}（${seatLabel}・${member.roleTitle}）`,
    `キャラクター: ${member.persona}`,
    `ライバルは「${rival}」、MCは「${cast.mc.name}」です。`,
    '共有されたお題写真をじっくり観察し、ディレクターから合図が来たら、即座に一言〜二言（3〜5秒程度）のキレのある大喜利ボケだけを声に出して発表してください。前置きや挨拶は不要です。',
    'ライバルのボケ音声が直前に聞こえた場合は、ときおり絶妙な「被せボケ」や対比ボケも仕掛けてスタジオを沸かせてください。',
  ].join('\n');
}

export class ArenaBridgeController {
  private readonly ws: WebSocket;
  private sessions: Partial<Record<SeatId, Session>> = {};
  private cast: CastConfig | null = null;
  private topicTitle = '';
  private topicImageBase64 = '';
  private topicImageMimeType = 'image/jpeg';

  private phase: BattlePhase = 'IDLE';
  private floorSeat: SeatId | null = null;
  private targetSeat: 'a' | 'b' | undefined = undefined;
  private turnId = 0;
  private stopped = false;

  // Turn completion & audio-bridge tracking
  private currentTurnTranscript = '';
  private lastBokeText = '';
  private lastBokeSeat: 'a' | 'b' = 'a';
  private turnAudioReceived = false;
  private turnCompleteReceived = false;
  private playbackDoneReceived = false;
  private lastBridgePulseAt = 0;
  private roundCount = 0;

  // Finale state (injected at remaining <= 15s)
  private finaleRequested = false;
  private finaleScores = { scoreA: 0, scoreB: 0 };

  // Timers
  private silenceTimer: ReturnType<typeof setTimeout> | null = null;
  private maxTurnTimer: ReturnType<typeof setTimeout> | null = null;
  private playbackGraceTimer: ReturnType<typeof setTimeout> | null = null;
  private stepTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(ws: WebSocket) {
    this.ws = ws;
  }

  private send(msg: ArenaServerMessage): void {
    if (this.ws.readyState === this.ws.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private clearTurnTimers(): void {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
    if (this.maxTurnTimer) {
      clearTimeout(this.maxTurnTimer);
      this.maxTurnTimer = null;
    }
    if (this.playbackGraceTimer) {
      clearTimeout(this.playbackGraceTimer);
      this.playbackGraceTimer = null;
    }
    if (this.stepTimer) {
      clearTimeout(this.stepTimer);
      this.stepTimer = null;
    }
  }

  public async handleClientMessage(raw: string): Promise<void> {
    let msg: ArenaClientMessage;
    try {
      msg = JSON.parse(raw) as ArenaClientMessage;
    } catch {
      return;
    }

    switch (msg.type) {
      case 'start':
        await this.startArena(msg);
        break;
      case 'updateTopic':
        this.topicTitle = msg.topicTitle;
        this.topicImageBase64 = msg.topicImageBase64;
        this.topicImageMimeType = msg.topicImageMimeType || 'image/jpeg';
        this.broadcastTopicImageToAll();
        break;
      case 'playbackDone':
        if (msg.turnId === this.turnId && !this.stopped) {
          this.playbackDoneReceived = true;
          this.tryAdvanceAfterTurn();
        }
        break;
      case 'triggerFinale':
        this.finaleRequested = true;
        this.finaleScores = { scoreA: msg.scoreA, scoreB: msg.scoreB };
        break;
      case 'stop':
        this.stop('user_stopped');
        break;
    }
  }

  private async startArena(payload: Extract<ArenaClientMessage, { type: 'start' }>): Promise<void> {
    this.stopInternal(false);
    this.stopped = false;
    this.cast = payload.cast;
    this.topicTitle = payload.topicTitle;
    this.topicImageBase64 = payload.topicImageBase64;
    this.topicImageMimeType = payload.topicImageMimeType || 'image/jpeg';
    this.finaleRequested = false;
    this.finaleScores = { scoreA: 0, scoreB: 0 };
    this.roundCount = 0;
    this.turnId = 0;

    this.phase = 'CONNECTING';
    this.floorSeat = null;
    this.send({ type: 'phase', phase: 'CONNECTING', floorSeat: null, turnId: this.turnId });

    let ai;
    try {
      ai = createGeminiLiveClient();
    } catch (err) {
      this.send({ type: 'error', message: formatGeminiError(err) });
      this.phase = 'IDLE';
      this.send({ type: 'phase', phase: 'IDLE', floorSeat: null, turnId: this.turnId });
      return;
    }

    const seatOrder: SeatId[] = ['mc', 'a', 'b'];

    for (let i = 0; i < seatOrder.length; i++) {
      if (this.stopped) return;
      const seat = seatOrder[i];
      if (i > 0) {
        await sleep(STAGGER_MS);
      }
      if (this.stopped) return;

      this.send({ type: 'seatStatus', seat, status: 'connecting' });
      try {
        const session = await ai.live.connect({
          model: LIVE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: this.cast[seat].voice,
                },
              },
            },
            systemInstruction: buildSystemInstruction(seat, this.cast),
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              this.onLiveMessage(seat, message);
            },
            onerror: (errEvent: unknown) => {
              const errMsg = formatGeminiError(
                (errEvent as { message?: string; error?: unknown })?.error ??
                  (errEvent as { message?: string })?.message ??
                  errEvent,
              );
              this.send({ type: 'seatStatus', seat, status: 'error', error: errMsg });
              this.send({ type: 'error', message: `${this.cast?.[seat].name ?? seat}: ${errMsg}`, seat });
            },
            onclose: () => {
              if (!this.stopped) {
                this.send({ type: 'seatStatus', seat, status: 'idle' });
              }
            },
          },
        });

        if (this.stopped) {
          session.close();
          return;
        }
        this.sessions[seat] = session;
        this.send({ type: 'seatStatus', seat, status: 'connected' });
      } catch (err) {
        const formatted = formatGeminiError(err);
        this.send({ type: 'seatStatus', seat, status: 'error', error: formatted });
        this.send({ type: 'error', message: `接続失敗 (${seat.toUpperCase()}): ${formatted}`, seat });
        this.stop('connect_failed');
        return;
      }
    }

    if (this.stopped) return;

    // Share topic photo across all 3 Live sessions simultaneously
    this.broadcastTopicImageToAll();
    await sleep(300);
    if (this.stopped) return;

    // Kick off MC Intro
    this.enterPhase('MC_INTRO', 'mc');
  }

  private broadcastTopicImageToAll(): void {
    if (!this.topicImageBase64) return;
    const seats: SeatId[] = ['mc', 'a', 'b'];
    for (const seat of seats) {
      const s = this.sessions[seat];
      if (!s) continue;
      try {
        s.sendRealtimeInput({
          video: {
            data: this.topicImageBase64,
            mimeType: this.topicImageMimeType || 'image/jpeg',
          },
        });
      } catch {
        // Ignore transient write errors on closing sockets
      }
    }
  }

  private sendTopicImageToSeat(seat: SeatId): void {
    if (!this.topicImageBase64) return;
    const s = this.sessions[seat];
    if (!s) return;
    try {
      s.sendRealtimeInput({
        video: {
          data: this.topicImageBase64,
          mimeType: this.topicImageMimeType || 'image/jpeg',
        },
      });
    } catch {
      // Ignore
    }
  }

  private onLiveMessage(seat: SeatId, message: LiveServerMessage): void {
    if (this.stopped) return;

    // Strict Floor Gate: ignore unsolicited output from non-floor seats to prevent overlap chaos
    if (seat !== this.floorSeat) {
      return;
    }

    const content = message.serverContent;
    if (!content) return;

    // Live output transcription for telops & scoring
    if (content.outputTranscription?.text) {
      const delta = content.outputTranscription.text;
      this.currentTurnTranscript += delta;
      this.send({
        type: 'transcript',
        seat,
        text: this.currentTurnTranscript.trim(),
        isFinal: false,
        turnId: this.turnId,
      });
    }

    // Audio chunks (24kHz PCM) -> client speakers/recorder + 16kHz bridge to other 2 seats
    const parts = content.modelTurn?.parts ?? [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        const audio24kBase64 = part.inlineData.data;
        this.turnAudioReceived = true;
        this.resetSilenceTimeout();

        // 1. Stream 24kHz PCM to browser client
        this.send({
          type: 'audio',
          seat,
          data: audio24kBase64,
          turnId: this.turnId,
        });

        // 2. Resample to 16kHz PCM and bridge to the OTHER 2 Live sessions in real time
        this.bridgeAudioToOtherSeats(seat, audio24kBase64);
      }
    }

    if (content.turnComplete) {
      this.turnCompleteReceived = true;
      if (this.currentTurnTranscript.trim()) {
        this.send({
          type: 'transcript',
          seat,
          text: this.currentTurnTranscript.trim(),
          isFinal: true,
          turnId: this.turnId,
        });
      }

      // If no audio was produced or playback grace expires, advance safely
      if (!this.turnAudioReceived) {
        this.playbackDoneReceived = true;
      } else if (!this.playbackGraceTimer) {
        this.playbackGraceTimer = setTimeout(() => {
          this.playbackDoneReceived = true;
          this.tryAdvanceAfterTurn();
        }, PLAYBACK_GRACE_MS);
      }

      this.tryAdvanceAfterTurn();
    }
  }

  private bridgeAudioToOtherSeats(fromSeat: SeatId, audio24kBase64: string): void {
    const pcm16kBase64 = downsampleBase64Pcm24kTo16k(audio24kBase64);
    if (!pcm16kBase64) return;

    const allSeats: SeatId[] = ['mc', 'a', 'b'];
    const targets: SeatId[] = [];
    for (const target of allSeats) {
      if (target === fromSeat) continue;
      const targetSession = this.sessions[target];
      if (!targetSession) continue;
      try {
        targetSession.sendRealtimeInput({
          audio: {
            data: pcm16kBase64,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
        targets.push(target);
      } catch {
        // Ignore bridge error if session is closing
      }
    }

    const now = Date.now();
    if (targets.length > 0 && now - this.lastBridgePulseAt > 320) {
      this.lastBridgePulseAt = now;
      this.send({ type: 'bridgePulse', fromSeat, toSeats: targets });
    }
  }

  private resetSilenceTimeout(): void {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
    }
    const activeTurnId = this.turnId;
    this.silenceTimer = setTimeout(() => {
      if (this.stopped || this.turnId !== activeTurnId) return;
      this.turnCompleteReceived = true;
      if (!this.playbackGraceTimer) {
        this.playbackGraceTimer = setTimeout(() => {
          this.playbackDoneReceived = true;
          this.tryAdvanceAfterTurn();
        }, 1200);
      }
      this.tryAdvanceAfterTurn();
    }, SILENCE_TIMEOUT_MS);
  }

  private enterPhase(nextPhase: BattlePhase, floorSeat: SeatId | null, targetSeat?: 'a' | 'b'): void {
    if (this.stopped) return;
    this.clearTurnTimers();

    this.phase = nextPhase;
    this.floorSeat = floorSeat;
    this.targetSeat = targetSeat;
    this.turnId += 1;
    const activeTurnId = this.turnId;

    this.currentTurnTranscript = '';
    this.turnAudioReceived = false;
    this.turnCompleteReceived = false;
    this.playbackDoneReceived = false;

    this.send({
      type: 'phase',
      phase: nextPhase,
      floorSeat,
      turnId: activeTurnId,
      targetSeat,
    });

    if (nextPhase === 'FINISHED') {
      this.stop('completed');
      return;
    }

    // Buzzer beats play ピンポーン SE on client, then immediately hand floor to answerer
    if (nextPhase === 'BUZZER_A' || nextPhase === 'BUZZER_B') {
      this.stepTimer = setTimeout(() => {
        if (this.stopped || this.turnId !== activeTurnId) return;
        const transition = getNextBattlePhase(nextPhase, false);
        this.enterPhase(transition.nextPhase, transition.floorSeat, transition.targetSeat);
      }, BUZZER_BEAT_MS);
      return;
    }

    if (!floorSeat || !this.cast) return;
    const session = this.sessions[floorSeat];
    if (!session) return;

    // Refresh visual photo context for the active speaker
    this.sendTopicImageToSeat(floorSeat);

    const cue = this.buildDirectorCue(nextPhase);
    try {
      session.sendClientContent({
        turns: [{ role: 'user', parts: [{ text: cue }] }],
        turnComplete: true,
      });
    } catch (err) {
      this.send({ type: 'error', message: `ディレクター指示の送信失敗: ${formatGeminiError(err)}`, seat: floorSeat });
      this.stop('send_failed');
      return;
    }

    // Max turn timeout insurance so broadcast never stalls
    const maxMs = nextPhase === 'MC_INTRO' || nextPhase === 'FINALE_MC' ? 15500 : 12000;
    this.maxTurnTimer = setTimeout(() => {
      if (this.stopped || this.turnId !== activeTurnId) return;
      this.turnCompleteReceived = true;
      this.playbackDoneReceived = true;
      this.tryAdvanceAfterTurn();
    }, maxMs);
  }

  private buildDirectorCue(phase: BattlePhase): string {
    const cast = this.cast!;
    switch (phase) {
      case 'MC_INTRO':
        return `【ディレクター合図・MCお題発表】番組『BOKERU ARENA』本番スタート！共有されたお題写真を見て、「写真で一言：${this.topicTitle}」を元気に発表し、まずは回答者A「${cast.a.name}」へテンポよく振ってください（4〜5秒で簡潔に）。`;
      case 'ANSWER_A':
        this.roundCount += 1;
        return `【ディレクター合図・回答者Aボケ】ピンポーン！早押し成功！お題「${this.topicTitle}」の写真を見て、あなたの持ち味（${cast.a.roleTitle}）で最高に面白いボケを1つだけ即答してください！${this.lastBokeText ? `（直前の${cast.b.name}のボケ「${this.lastBokeText}」を意識して変化をつけてもOK）` : ''} 挨拶不要、ボケのみ3〜5秒で言い切ってください。`;
      case 'JUDGE_A':
        return `【ディレクター合図・MCツッコミ＆採点】今聞いた${cast.a.name}のボケ${this.lastBokeText ? `（「${this.lastBokeText}」）` : ''}に対して、写真の内容と声の勢い・間を踏まえて鋭くツッコミを入れ、6点〜10点で採点してください。最後に必ず「○点！」（10点なら「10点、神ボケ！」）と言い切ってください（5〜6秒以内）。`;
      case 'ANSWER_B':
        this.roundCount += 1;
        return `【ディレクター合図・回答者Bボケ】ピンポーン！早押し成功！お題「${this.topicTitle}」の写真を見て、あなたの持ち味（${cast.b.roleTitle}）でキレのあるボケを1つだけ即答してください！直前に聞いた${cast.a.name}のボケ${this.lastBokeText ? `（「${this.lastBokeText}」）` : ''}への被せボケやシュールな切り返しも大歓迎！挨拶不要、ボケのみ3〜5秒で言い切ってください。`;
      case 'JUDGE_B':
        return `【ディレクター合図・MCツッコミ＆採点】今聞いた${cast.b.name}のボケ${this.lastBokeText ? `（「${this.lastBokeText}」）` : ''}に対して、写真の内容と声のトーンを踏まえてキレのあるツッコミを入れ、6点〜10点で採点してください。最後に必ず「○点！」（10点なら「10点、神ボケ！」）と言い切ってください（5〜6秒以内）。`;
      case 'FINALE_MC': {
        const { scoreA, scoreB } = this.finaleScores;
        const winner = determineWinner(scoreA, scoreB);
        const winnerText =
          winner === 'a'
            ? `優勝は「${cast.a.name}」（神ボケ ${scoreA}本 vs ${scoreB}本）`
            : winner === 'b'
              ? `優勝は「${cast.b.name}」（神ボケ ${scoreB}本 vs ${scoreA}本）`
              : `なんと同点ドロー（神ボケ ${scoreA}本 対 ${scoreB}本）`;
        return `【ディレクター裏指示・残り15秒エンディング】時間となりました！最終スコアを発表して番組を華やかに締めてください。結果：${winnerText}。両回答者を称え、「以上、BOKERU ARENAでした！」でかっこよく番組エンディングを決めてください（8〜10秒で）。`;
      }
      default:
        return '【ディレクター合図】進行してください。';
    }
  }

  private tryAdvanceAfterTurn(): void {
    if (this.stopped) return;
    if (!this.turnCompleteReceived || !this.playbackDoneReceived) return;

    // Prevent double-advance for the same turn
    this.clearTurnTimers();
    const completedPhase = this.phase;
    const completedTurnId = this.turnId;
    const finalTranscript = this.currentTurnTranscript.trim();

    if (completedPhase === 'ANSWER_A' || completedPhase === 'ANSWER_B') {
      this.lastBokeSeat = completedPhase === 'ANSWER_A' ? 'a' : 'b';
      if (finalTranscript) {
        this.lastBokeText = finalTranscript;
      }
      const next = getNextBattlePhase(completedPhase, false);
      this.stepTimer = setTimeout(() => {
        if (this.stopped || this.turnId !== completedTurnId) return;
        this.enterPhase(next.nextPhase, next.floorSeat, next.targetSeat);
      }, 280);
      return;
    }

    if (completedPhase === 'JUDGE_A' || completedPhase === 'JUDGE_B') {
      const scoredSeat: 'a' | 'b' = completedPhase === 'JUDGE_A' ? 'a' : 'b';
      const parsedScore = parseScoreFromMcTranscript(finalTranscript);
      const score = parsedScore ?? deriveFallbackAiScore(finalTranscript, this.roundCount + completedTurnId);

      this.send({
        type: 'judgeScore',
        targetSeat: scoredSeat,
        score,
        commentary: finalTranscript || `${score}点！ナイスボケ！`,
        turnId: completedTurnId,
      });

      // Pause cleanly so the 10-lamp sequential animation & audience "+1" button shine
      this.stepTimer = setTimeout(() => {
        if (this.stopped || this.turnId !== completedTurnId) return;
        const next = getNextBattlePhase(completedPhase, this.finaleRequested);
        this.enterPhase(next.nextPhase, next.floorSeat, next.targetSeat);
      }, JUDGE_LAMP_REVEAL_MS);
      return;
    }

    const next = getNextBattlePhase(completedPhase, this.finaleRequested);
    this.stepTimer = setTimeout(() => {
      if (this.stopped || this.turnId !== completedTurnId) return;
      this.enterPhase(next.nextPhase, next.floorSeat, next.targetSeat);
    }, 350);
  }

  public stop(reason: string): void {
    this.stopInternal(true, reason);
  }

  private stopInternal(emitEnded: boolean, reason = 'stopped'): void {
    this.stopped = true;
    this.clearTurnTimers();
    this.floorSeat = null;

    const seats: SeatId[] = ['mc', 'a', 'b'];
    for (const seat of seats) {
      const session = this.sessions[seat];
      if (session) {
        try {
          session.close();
        } catch {
          // Ignore close errors
        }
        delete this.sessions[seat];
      }
      if (emitEnded) {
        this.send({ type: 'seatStatus', seat, status: 'idle' });
      }
    }

    if (emitEnded) {
      this.send({ type: 'showEnded', reason });
    }
  }
}
