import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { formatCountdown, getPhaseLabelJa } from './directorEngine';
import type { StudioAudioEngine } from './studioAudio';
import type {
  ActiveTelop,
  BattlePhase,
  CastConfig,
  KamiBokeFlashState,
  SeatConnectionStatus,
  SeatId,
} from './types';

export interface StudioRenderSnapshot {
  topicImage: HTMLImageElement | null;
  topicTitle: string;
  phase: BattlePhase;
  floorSeat: SeatId | null;
  remainingSec: number;
  totalDurationSec: number;
  scoreA: number;
  scoreB: number;
  cast: CastConfig;
  seatStatus: Record<SeatId, SeatConnectionStatus>;
  activeTelop: ActiveTelop | null;
  mcCaption: string;
  displayedLamps: number;
  kamiBokeFlash: KamiBokeFlashState;
  waveforms: Record<SeatId, number[]>;
}

export interface RecordedArtifact {
  blob: Blob;
  url: string;
  extension: 'mp4' | 'webm';
  mimeType: string;
  filename: string;
  engine: 'native-mp4' | 'webcodecs-mp4' | 'fallback-webm';
}

const WIDTH = 1280;
const HEIGHT = 720;
const FPS = 30;

function pickNativeMp4MimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1.4D401F,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a',
    'video/mp4',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return null;
}

function pickWebmFallbackMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'video/webm';
  const candidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return 'video/webm';
}

async function supportsWebCodecsMp4(): Promise<boolean> {
  if (
    typeof VideoEncoder === 'undefined' ||
    typeof AudioEncoder === 'undefined' ||
    typeof VideoFrame === 'undefined' ||
    typeof AudioData === 'undefined'
  ) {
    return false;
  }
  try {
    const vSupport = await VideoEncoder.isConfigSupported({
      codec: 'avc1.42001f',
      width: WIDTH,
      height: HEIGHT,
      bitrate: 3_600_000,
      framerate: FPS,
    });
    const aSupport = await AudioEncoder.isConfigSupported({
      codec: 'mp4a.40.2',
      sampleRate: 48000,
      numberOfChannels: 1,
      bitrate: 128_000,
    });
    return Boolean(vSupport.supported && aSupport.supported);
  } catch {
    return false;
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapJapaneseText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): string[] {
  const lines: string[] = [];
  let current = '';
  for (const ch of text) {
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current.length > 0) {
      lines.push(current);
      current = ch;
      if (lines.length >= maxLines) break;
    } else {
      current = test;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

/**
 * Renders the 1280x720 (16:9) broadcast frame onto the compositor canvas.
 */
export function renderStudioBroadcastFrame(
  ctx: CanvasRenderingContext2D,
  snap: StudioRenderSnapshot,
): void {
  // 1. Studio Obsidian + Gold/Crimson/Blue Spotlight Background
  const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  bg.addColorStop(0, '#100D14');
  bg.addColorStop(1, '#070609');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const goldGlow = ctx.createRadialGradient(WIDTH / 2, 0, 20, WIDTH / 2, 160, 520);
  goldGlow.addColorStop(0, 'rgba(245, 197, 24, 0.22)');
  goldGlow.addColorStop(1, 'rgba(245, 197, 24, 0)');
  ctx.fillStyle = goldGlow;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // 2. Top Broadcast Header Bar (0..64)
  ctx.fillStyle = 'rgba(18, 15, 22, 0.94)';
  ctx.fillRect(0, 0, WIDTH, 64);
  ctx.fillStyle = 'rgba(245, 197, 24, 0.45)';
  ctx.fillRect(0, 63, WIDTH, 1.5);

  ctx.font = '900 24px "Dela Gothic One", "Zen Kaku Gothic New", sans-serif';
  ctx.fillStyle = '#F5C518';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('BOKERU ARENA', 26, 33);

  // Center Scoreboard A vs B
  ctx.textAlign = 'center';
  ctx.font = '700 18px "Zen Kaku Gothic New", sans-serif';
  ctx.fillStyle = '#FB7185';
  ctx.fillText(`${snap.cast.a.name}`, WIDTH / 2 - 140, 24);
  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.fillStyle = '#FFF';
  ctx.fillText(`${snap.scoreA}`, WIDTH / 2 - 58, 34);

  ctx.font = '700 15px "Zen Kaku Gothic New", sans-serif';
  ctx.fillStyle = '#F5C518';
  ctx.fillText('神ボケ VS', WIDTH / 2, 34);

  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.fillStyle = '#FFF';
  ctx.fillText(`${snap.scoreB}`, WIDTH / 2 + 58, 34);
  ctx.font = '700 18px "Zen Kaku Gothic New", sans-serif';
  ctx.fillStyle = '#38BDF8';
  ctx.fillText(`${snap.cast.b.name}`, WIDTH / 2 + 140, 24);

  // Phase & Countdown right side
  ctx.textAlign = 'right';
  ctx.font = '700 15px "Zen Kaku Gothic New", sans-serif';
  ctx.fillStyle = '#FDE047';
  ctx.fillText(getPhaseLabelJa(snap.phase), WIDTH - 122, 33);

  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.fillStyle = snap.remainingSec <= 15 ? '#FB7185' : '#FAF5E8';
  ctx.fillText(formatCountdown(snap.remainingSec), WIDTH - 24, 33);

  // Thin countdown progress line under header
  const pct = snap.totalDurationSec > 0 ? Math.max(0, Math.min(1, snap.remainingSec / snap.totalDurationSec)) : 0;
  ctx.fillStyle = snap.remainingSec <= 15 ? '#F43F5E' : '#F5C518';
  ctx.fillRect(0, 62, WIDTH * pct, 3);

  // 3. Left & Right Contestant Booths
  const drawBooth = (seat: 'a' | 'b', x: number) => {
    const member = snap.cast[seat];
    const isSpeaking = snap.floorSeat === seat;
    const isBuzzer =
      (seat === 'a' && snap.phase === 'BUZZER_A') || (seat === 'b' && snap.phase === 'BUZZER_B');
    const accent = seat === 'a' ? '#F43F5E' : '#0EA5E9';
    const accentSoft = seat === 'a' ? 'rgba(244,63,94,0.22)' : 'rgba(14,165,233,0.22)';
    const score = seat === 'a' ? snap.scoreA : snap.scoreB;

    drawRoundedRect(ctx, x, 84, 214, 610, 14);
    ctx.fillStyle = isSpeaking || isBuzzer ? accentSoft : 'rgba(22, 19, 28, 0.9)';
    ctx.fill();
    ctx.lineWidth = isSpeaking || isBuzzer ? 3 : 1.5;
    ctx.strokeStyle = isSpeaking || isBuzzer ? accent : 'rgba(255,255,255,0.12)';
    ctx.stroke();

    // Seat Header
    ctx.textAlign = 'center';
    ctx.font = '700 14px "Zen Kaku Gothic New", sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText(seat === 'a' ? '回答者 A' : '回答者 B', x + 107, 114);

    ctx.font = '900 20px "Zen Kaku Gothic New", sans-serif';
    ctx.fillStyle = '#FAF5E8';
    ctx.fillText(member.name.slice(0, 10), x + 107, 144);

    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(`VOICE: ${member.voice}`, x + 107, 170);

    // Buzzer Lamp Circle
    ctx.beginPath();
    ctx.arc(x + 107, 250, 42, 0, Math.PI * 2);
    ctx.fillStyle = isBuzzer || isSpeaking ? accent : '#1E1B24';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = isBuzzer || isSpeaking ? '#FDE047' : 'rgba(255,255,255,0.16)';
    ctx.stroke();

    ctx.font = '900 16px "Zen Kaku Gothic New", sans-serif';
    ctx.fillStyle = isBuzzer || isSpeaking ? '#FFF' : '#71717A';
    ctx.fillText(isBuzzer ? '早押し!' : isSpeaking ? '回答中' : '待機中', x + 107, 252);

    // Real-time Waveform Bars
    const bars = snap.waveforms[seat];
    const barAreaX = x + 20;
    const barAreaW = 174;
    const barBaseY = 460;
    const barW = Math.floor(barAreaW / bars.length) - 3;
    bars.forEach((v, idx) => {
      const h = Math.max(8, v * 110);
      ctx.fillStyle = isSpeaking ? accent : 'rgba(255,255,255,0.18)';
      ctx.fillRect(barAreaX + idx * (barW + 3), barBaseY - h, barW, h);
    });

    // KamiBoke Counter
    ctx.font = '700 14px "Zen Kaku Gothic New", sans-serif';
    ctx.fillStyle = '#F5C518';
    ctx.fillText('神ボケ獲得', x + 107, 540);

    ctx.font = '700 62px "JetBrains Mono", monospace';
    ctx.fillStyle = '#FAF5E8';
    ctx.fillText(String(score), x + 107, 608);
  };

  drawBooth('a', 20);
  drawBooth('b', WIDTH - 234);

  // 4. Center Stage Photo Frame (x: 254..1026, y: 84..518)
  const stageX = 254;
  const stageY = 84;
  const stageW = 772;
  const stageH = 434;

  drawRoundedRect(ctx, stageX, stageY, stageW, stageH, 14);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#09080A';
  ctx.fillRect(stageX, stageY, stageW, stageH);

  if (snap.topicImage && snap.topicImage.complete && snap.topicImage.naturalWidth > 0) {
    const imgRatio = snap.topicImage.naturalWidth / snap.topicImage.naturalHeight;
    const boxRatio = stageW / stageH;
    let drawW = stageW;
    let drawH = stageH;
    let drawX = stageX;
    let drawY = stageY;
    if (imgRatio > boxRatio) {
      drawH = stageW / imgRatio;
      drawY = stageY + (stageH - drawH) / 2;
    } else {
      drawW = stageH * imgRatio;
      drawX = stageX + (stageW - drawW) / 2;
    }
    ctx.drawImage(snap.topicImage, drawX, drawY, drawW, drawH);
  }

  // Top Topic Ribbon Scrim
  const topScrim = ctx.createLinearGradient(0, stageY, 0, stageY + 70);
  topScrim.addColorStop(0, 'rgba(0,0,0,0.82)');
  topScrim.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topScrim;
  ctx.fillRect(stageX, stageY, stageW, 70);

  ctx.textAlign = 'center';
  ctx.font = '900 22px "Zen Kaku Gothic New", sans-serif';
  ctx.fillStyle = '#FDE047';
  ctx.fillText(snap.topicTitle, stageX + stageW / 2, stageY + 30);

  // Flip-Card Bold Answer Telop at bottom of photo
  if (snap.activeTelop && snap.activeTelop.text) {
    const telopH = 104;
    const telopY = stageY + stageH - telopH - 12;
    const borderCol = snap.activeTelop.seat === 'a' ? '#F43F5E' : '#0EA5E9';

    drawRoundedRect(ctx, stageX + 20, telopY, stageW - 40, telopH, 10);
    ctx.fillStyle = 'rgba(255, 253, 245, 0.96)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = borderCol;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.font = '700 14px "Zen Kaku Gothic New", sans-serif';
    ctx.fillStyle = borderCol;
    ctx.fillText(`${snap.activeTelop.speakerName} の回答`, stageX + 38, telopY + 24);

    ctx.font = '900 26px "Dela Gothic One", "Zen Kaku Gothic New", sans-serif';
    ctx.fillStyle = '#111116';
    const lines = wrapJapaneseText(ctx, snap.activeTelop.text, stageW - 84, 2);
    lines.forEach((line, idx) => {
      ctx.fillText(line, stageX + 38, telopY + 56 + idx * 32);
    });
  }

  // 10/10 神ボケ!! Gold Flash Overlay
  if (snap.kamiBokeFlash.visible) {
    const radial = ctx.createRadialGradient(
      stageX + stageW / 2,
      stageY + stageH / 2,
      20,
      stageX + stageW / 2,
      stageY + stageH / 2,
      360,
    );
    radial.addColorStop(0, 'rgba(250, 204, 21, 0.85)');
    radial.addColorStop(0.55, 'rgba(234, 179, 8, 0.45)');
    radial.addColorStop(1, 'rgba(0, 0, 0, 0.65)');
    ctx.fillStyle = radial;
    ctx.fillRect(stageX, stageY, stageW, stageH);

    ctx.textAlign = 'center';
    ctx.font = '900 84px "Dela Gothic One", "Zen Kaku Gothic New", sans-serif';
    ctx.strokeStyle = '#422006';
    ctx.lineWidth = 10;
    ctx.strokeText('神ボケ!!', stageX + stageW / 2, stageY + stageH / 2 - 12);
    ctx.fillStyle = '#FEF08A';
    ctx.fillText('神ボケ!!', stageX + stageW / 2, stageY + stageH / 2 - 12);

    ctx.font = '900 24px "Zen Kaku Gothic New", sans-serif';
    ctx.fillStyle = '#FFF';
    ctx.fillText(`${snap.kamiBokeFlash.speakerName} 満点10点獲得!`, stageX + stageW / 2, stageY + stageH / 2 + 54);
  }
  ctx.restore();

  // Gold Frame Border around photo
  drawRoundedRect(ctx, stageX, stageY, stageW, stageH, 14);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#F5C518';
  ctx.stroke();

  // 5. Bottom Center: MC Desk & 10-Lamp Gold Judging Gauge (y: 534..694)
  const mcY = 534;
  drawRoundedRect(ctx, stageX, mcY, stageW, 160, 14);
  ctx.fillStyle = 'rgba(20, 17, 25, 0.94)';
  ctx.fill();
  ctx.lineWidth = snap.floorSeat === 'mc' ? 2.5 : 1.5;
  ctx.strokeStyle = snap.floorSeat === 'mc' ? '#F5C518' : 'rgba(245, 197, 24, 0.35)';
  ctx.stroke();

  // 10-Lamp Gold Gauge Row
  const lampCount = 10;
  const lampGap = 8;
  const lampTotalW = stageW - 40;
  const lampW = (lampTotalW - lampGap * (lampCount - 1)) / lampCount;
  for (let i = 0; i < lampCount; i++) {
    const lit = i < snap.displayedLamps;
    const lx = stageX + 20 + i * (lampW + lampGap);
    const ly = mcY + 16;
    drawRoundedRect(ctx, lx, ly, lampW, 36, 6);
    if (lit) {
      const grad = ctx.createLinearGradient(lx, ly, lx, ly + 36);
      grad.addColorStop(0, i === 9 ? '#FEF08A' : '#FDE047');
      grad.addColorStop(1, i === 9 ? '#F59E0B' : '#CA8A04');
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    }
    ctx.fill();
    ctx.strokeStyle = lit ? '#FEF9C3' : 'rgba(245, 197, 24, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '700 15px "JetBrains Mono", monospace';
    ctx.fillStyle = lit ? '#1A1100' : '#71717A';
    ctx.fillText(String(i + 1), lx + lampW / 2, ly + 19);
  }

  // MC Info + Waveform + Caption
  ctx.textAlign = 'left';
  ctx.font = '900 17px "Zen Kaku Gothic New", sans-serif';
  ctx.fillStyle = '#F5C518';
  ctx.fillText(`MC ${snap.cast.mc.name} (${snap.cast.mc.voice})`, stageX + 22, mcY + 80);

  // MC mini waveform
  const mcBars = snap.waveforms.mc;
  mcBars.slice(0, 12).forEach((v, idx) => {
    const h = Math.max(4, v * 26);
    ctx.fillStyle = snap.floorSeat === 'mc' ? '#F5C518' : 'rgba(245,197,24,0.25)';
    ctx.fillRect(stageX + 280 + idx * 8, mcY + 90 - h, 5, h);
  });

  // Score readout right
  ctx.textAlign = 'right';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.fillStyle = snap.displayedLamps >= 10 ? '#FEF08A' : '#F5C518';
  ctx.fillText(`${snap.displayedLamps} / 10`, stageX + stageW - 22, mcY + 82);

  // MC Live Caption
  ctx.textAlign = 'left';
  ctx.font = '700 18px "Zen Kaku Gothic New", sans-serif';
  ctx.fillStyle = '#FAF5E8';
  const mcLines = wrapJapaneseText(
    ctx,
    snap.mcCaption || '黄金スタジオ『BOKERU ARENA』ライブ収録中…',
    stageW - 44,
    2,
  );
  mcLines.forEach((line, idx) => {
    ctx.fillText(line, stageX + 22, mcY + 114 + idx * 24);
  });
}

/**
 * Self-contained 1280x720@30fps Canvas + Web Audio MP4 Recorder (zero getDisplayMedia!).
 * Priority:
 *   1. Native MediaRecorder video/mp4
 *   2. WebCodecs (H.264 + AAC) + mp4-muxer -> true .mp4
 *   3. MediaRecorder video/webm (labeled explicitly as .webm, never faking .mp4)
 */
export class StudioCanvasRecorder {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private isRecording = false;
  private rafId: number | null = null;
  private frameTimer: ReturnType<typeof setInterval> | null = null;
  private getSnapshot: (() => StudioRenderSnapshot) | null = null;

  // Mode 1 / 3: MediaRecorder
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private activeEngine: RecordedArtifact['engine'] = 'native-mp4';
  private activeMimeType = 'video/mp4';

  // Mode 2: WebCodecs + mp4-muxer
  private muxer: Muxer<ArrayBufferTarget> | null = null;
  private videoEncoder: VideoEncoder | null = null;
  private audioEncoder: AudioEncoder | null = null;
  private frameIndex = 0;
  private audioSamplesWritten = 0;
  private audioEngineRef: StudioAudioEngine | null = null;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('録画用Canvasコンテキストの初期化に失敗しました。');
    }
    this.ctx = ctx;
  }

  public static async detectSupportedFormat(): Promise<'mp4' | 'webm'> {
    if (pickNativeMp4MimeType()) return 'mp4';
    if (await supportsWebCodecsMp4()) return 'mp4';
    return 'webm';
  }

  public getIsRecording(): boolean {
    return this.isRecording;
  }

  public async start(
    audioEngine: StudioAudioEngine,
    getSnapshot: () => StudioRenderSnapshot,
  ): Promise<'mp4' | 'webm'> {
    if (this.isRecording) {
      return this.activeEngine === 'fallback-webm' ? 'webm' : 'mp4';
    }
    this.getSnapshot = getSnapshot;
    this.audioEngineRef = audioEngine;

    // Render initial frame immediately
    renderStudioBroadcastFrame(this.ctx, getSnapshot());

    const nativeMp4Mime = pickNativeMp4MimeType();
    if (nativeMp4Mime) {
      this.startMediaRecorder(audioEngine, nativeMp4Mime, 'native-mp4');
      return 'mp4';
    }

    if (await supportsWebCodecsMp4()) {
      await this.startWebCodecsMp4(audioEngine);
      return 'mp4';
    }

    const webmMime = pickWebmFallbackMimeType();
    this.startMediaRecorder(audioEngine, webmMime, 'fallback-webm');
    return 'webm';
  }

  private startMediaRecorder(
    audioEngine: StudioAudioEngine,
    mimeType: string,
    engine: 'native-mp4' | 'fallback-webm',
  ): void {
    this.activeEngine = engine;
    this.activeMimeType = mimeType;
    this.recordedChunks = [];

    const canvasStream = this.canvas.captureStream(FPS);
    const audioStream = audioEngine.getRecordAudioStream();
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
    if (audioStream) {
      tracks.push(...audioStream.getAudioTracks());
    }
    const combined = new MediaStream(tracks);

    const recorder = new MediaRecorder(combined, {
      mimeType,
      videoBitsPerSecond: 3_800_000,
      audioBitsPerSecond: 128_000,
    });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.recordedChunks.push(ev.data);
      }
    };
    recorder.start(500);
    this.mediaRecorder = recorder;
    this.isRecording = true;

    this.frameTimer = setInterval(() => {
      if (!this.isRecording || !this.getSnapshot) return;
      renderStudioBroadcastFrame(this.ctx, this.getSnapshot());
    }, Math.round(1000 / FPS));
  }

  private async startWebCodecsMp4(audioEngine: StudioAudioEngine): Promise<void> {
    this.activeEngine = 'webcodecs-mp4';
    this.activeMimeType = 'video/mp4';
    this.frameIndex = 0;
    this.audioSamplesWritten = 0;

    const sampleRate = audioEngine.getSampleRate();

    const muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: {
        codec: 'avc',
        width: WIDTH,
        height: HEIGHT,
      },
      audio: {
        codec: 'aac',
        numberOfChannels: 1,
        sampleRate,
      },
      fastStart: 'in-memory',
      firstTimestampBehavior: 'offset',
    });
    this.muxer = muxer;

    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        muxer.addVideoChunk(chunk, meta);
      },
      error: (err) => {
        console.error('VideoEncoder error:', err);
      },
    });
    videoEncoder.configure({
      codec: 'avc1.42001f',
      width: WIDTH,
      height: HEIGHT,
      bitrate: 3_600_000,
      framerate: FPS,
    });
    this.videoEncoder = videoEncoder;

    const audioEncoder = new AudioEncoder({
      output: (chunk, meta) => {
        muxer.addAudioChunk(chunk, meta);
      },
      error: (err) => {
        console.error('AudioEncoder error:', err);
      },
    });
    audioEncoder.configure({
      codec: 'mp4a.40.2',
      sampleRate,
      numberOfChannels: 1,
      bitrate: 128_000,
    });
    this.audioEncoder = audioEncoder;

    audioEngine.setPcmTap((samples, sr) => {
      if (!this.isRecording || !this.audioEncoder || this.audioEncoder.state !== 'configured') {
        return;
      }
      const timestampUs = Math.round((this.audioSamplesWritten / sr) * 1_000_000);
      this.audioSamplesWritten += samples.length;
      try {
        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate: sr,
          numberOfFrames: samples.length,
          numberOfChannels: 1,
          timestamp: timestampUs,
          data: samples,
        });
        this.audioEncoder.encode(audioData);
        audioData.close();
      } catch {
        // Ignore transient AudioData frame drop
      }
    });

    this.isRecording = true;
    this.frameTimer = setInterval(() => {
      if (!this.isRecording || !this.getSnapshot || !this.videoEncoder) return;
      if (this.videoEncoder.state !== 'configured') return;
      if (this.videoEncoder.encodeQueueSize > 8) return; // backpressure guard

      renderStudioBroadcastFrame(this.ctx, this.getSnapshot());
      const timestampUs = Math.round((this.frameIndex / FPS) * 1_000_000);
      const durationUs = Math.round(1_000_000 / FPS);
      const frame = new VideoFrame(this.canvas, {
        timestamp: timestampUs,
        duration: durationUs,
      });
      this.videoEncoder.encode(frame, { keyFrame: this.frameIndex % (FPS * 2) === 0 });
      frame.close();
      this.frameIndex += 1;
    }, Math.round(1000 / FPS));
  }

  public async stop(): Promise<RecordedArtifact | null> {
    if (!this.isRecording) return null;
    this.isRecording = false;

    if (this.frameTimer) {
      clearInterval(this.frameTimer);
      this.frameTimer = null;
    }
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);

    if (this.activeEngine === 'webcodecs-mp4' && this.muxer && this.videoEncoder && this.audioEncoder) {
      this.audioEngineRef?.setPcmTap(null);
      try {
        await this.videoEncoder.flush();
        await this.audioEncoder.flush();
      } catch {
        // Ignore flush issues
      }
      try {
        this.videoEncoder.close();
        this.audioEncoder.close();
      } catch {
        // Ignore close issues
      }
      this.muxer.finalize();
      const buffer = this.muxer.target.buffer;
      this.muxer = null;
      this.videoEncoder = null;
      this.audioEncoder = null;

      if (!buffer || buffer.byteLength === 0) return null;
      const blob = new Blob([buffer], { type: 'video/mp4' });
      return {
        blob,
        url: URL.createObjectURL(blob),
        extension: 'mp4',
        mimeType: 'video/mp4',
        filename: `bokeru-arena-${stamp}.mp4`,
        engine: 'webcodecs-mp4',
      };
    }

    if (this.mediaRecorder) {
      const recorder = this.mediaRecorder;
      this.mediaRecorder = null;
      const blob = await new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(this.recordedChunks, { type: this.activeMimeType }));
        };
        if (recorder.state !== 'inactive') {
          recorder.stop();
        } else {
          resolve(new Blob(this.recordedChunks, { type: this.activeMimeType }));
        }
      });
      if (blob.size === 0) return null;
      const isMp4 = this.activeEngine === 'native-mp4';
      const extension = isMp4 ? 'mp4' : 'webm';
      return {
        blob,
        url: URL.createObjectURL(blob),
        extension,
        mimeType: isMp4 ? 'video/mp4' : 'video/webm',
        filename: `bokeru-arena-${stamp}.${extension}`,
        engine: this.activeEngine,
      };
    }

    return null;
  }
}
