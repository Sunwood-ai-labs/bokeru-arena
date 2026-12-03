import { base64ToInt16, int16ToFloat32 } from './audioPcm';
import type { SeatId } from './types';

export type PcmTapCallback = (leftChannel: Float32Array<ArrayBuffer>, sampleRate: number) => void;

interface SeatAudioChannel {
  gain: GainNode;
  analyser: AnalyserNode;
  nextStartTime: number;
  activeSources: Set<AudioBufferSourceNode>;
  lastTurnId: number;
  freqData: Uint8Array<ArrayBuffer>;
}

/**
 * Web Audio mixer for BOKERU ARENA:
 * - Plays 24kHz PCM voice streams from MC / A / B gaplessly with zero mic permissions required.
 * - Synthesizes crisp Japanese TV comedy SEs (ピンポーン, 10-lamp step chime, 爆笑+1, 和太鼓＆神ボケファンファーレ, 終了ゴング).
 * - Mixes all voices + SEs into both speakers and a dedicated MediaStream + optional PCM tap for authentic MP4 recording.
 */
export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private seGain: GainNode | null = null;
  private recordDest: MediaStreamAudioDestinationNode | null = null;
  private pcmTapNode: ScriptProcessorNode | null = null;
  private pcmTapCallback: PcmTapCallback | null = null;
  private channels: Record<SeatId, SeatAudioChannel> | null = null;
  private volume = 0.85;
  private turnEndTimers = new Map<number, ReturnType<typeof setTimeout>>();

  public ensureInitialized(): AudioContext {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ sampleRate: 48000 });
    this.ctx = ctx;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.volume;
    this.masterGain = masterGain;

    const seGain = ctx.createGain();
    seGain.gain.value = 0.72;
    seGain.connect(masterGain);
    this.seGain = seGain;

    // Route master to speakers AND recording destination
    masterGain.connect(ctx.destination);
    const recordDest = ctx.createMediaStreamDestination();
    masterGain.connect(recordDest);
    this.recordDest = recordDest;

    // Silent PCM tap node for WebCodecs AAC encoding (only forwards samples when callback attached)
    const tapNode = ctx.createScriptProcessor(2048, 1, 1);
    const silentSink = ctx.createGain();
    silentSink.gain.value = 0;
    masterGain.connect(tapNode);
    tapNode.connect(silentSink);
    silentSink.connect(ctx.destination);
    tapNode.onaudioprocess = (event) => {
      if (!this.pcmTapCallback) return;
      const input = event.inputBuffer.getChannelData(0);
      // Copy buffer because Web Audio reuses inputBuffer memory
      const copy = new Float32Array(new ArrayBuffer(input.length * 4));
      copy.set(input);
      this.pcmTapCallback(copy, ctx.sampleRate);
    };
    this.pcmTapNode = tapNode;

    const createChannel = (): SeatAudioChannel => {
      const gain = ctx.createGain();
      gain.gain.value = 1.0;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      gain.connect(analyser);
      analyser.connect(masterGain);
      return {
        gain,
        analyser,
        nextStartTime: 0,
        activeSources: new Set(),
        lastTurnId: -1,
        freqData: new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount)),
      };
    };

    this.channels = {
      mc: createChannel(),
      a: createChannel(),
      b: createChannel(),
    };

    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    return ctx;
  }

  public setVolume(val: number): void {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public getRecordAudioStream(): MediaStream | null {
    this.ensureInitialized();
    return this.recordDest?.stream ?? null;
  }

  public getSampleRate(): number {
    return this.ensureInitialized().sampleRate;
  }

  public setPcmTap(cb: PcmTapCallback | null): void {
    if (cb) {
      this.ensureInitialized();
    }
    this.pcmTapCallback = cb;
  }

  public enqueuePcm24k(
    seat: SeatId,
    base64Pcm24k: string,
    turnId: number,
    onPlaybackIdle?: (completedTurnId: number) => void,
  ): void {
    const ctx = this.ensureInitialized();
    if (!this.channels) return;
    const ch = this.channels[seat];

    const int16 = base64ToInt16(base64Pcm24k);
    if (int16.length === 0) return;

    const float32 = int16ToFloat32(int16);
    const buffer = ctx.createBuffer(1, float32.length, 24000);
    buffer.getChannelData(0).set(float32);

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ch.gain);

    const now = ctx.currentTime;
    if (ch.lastTurnId !== turnId || ch.nextStartTime < now) {
      ch.nextStartTime = now + 0.02;
      ch.lastTurnId = turnId;
    }

    const startTime = ch.nextStartTime;
    ch.nextStartTime = startTime + buffer.duration;
    ch.activeSources.add(src);

    // Clear any pending idle callback for this turn since more audio arrived
    const existingTimer = this.turnEndTimers.get(turnId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.turnEndTimers.delete(turnId);
    }

    src.onended = () => {
      ch.activeSources.delete(src);
      if (ch.activeSources.size === 0 && onPlaybackIdle) {
        const t = setTimeout(() => {
          if (ch.activeSources.size === 0) {
            onPlaybackIdle(turnId);
          }
          this.turnEndTimers.delete(turnId);
        }, 180);
        this.turnEndTimers.set(turnId, t);
      }
    };

    src.start(startTime);
  }

  public stopAllVoices(): void {
    if (!this.channels) return;
    for (const timer of this.turnEndTimers.values()) {
      clearTimeout(timer);
    }
    this.turnEndTimers.clear();

    const seats: SeatId[] = ['mc', 'a', 'b'];
    for (const seat of seats) {
      const ch = this.channels[seat];
      for (const src of ch.activeSources) {
        try {
          src.stop();
        } catch {
          // Already stopped
        }
      }
      ch.activeSources.clear();
      ch.nextStartTime = 0;
    }
  }

  public getSeatWaveformBars(seat: SeatId, barCount = 14): number[] {
    if (!this.channels) {
      return new Array(barCount).fill(0.06);
    }
    const ch = this.channels[seat];
    ch.analyser.getByteFrequencyData(ch.freqData);

    const bars: number[] = [];
    const usableBins = Math.min(ch.freqData.length, 42);
    const step = Math.max(1, Math.floor(usableBins / barCount));
    for (let i = 0; i < barCount; i++) {
      let sum = 0;
      for (let j = 0; j < step; j++) {
        sum += ch.freqData[Math.min(usableBins - 1, i * step + j)];
      }
      const norm = sum / (step * 255);
      bars.push(Math.max(0.06, Math.min(1, norm * 1.45)));
    }
    return bars;
  }

  // --- Synthesized Studio Sound Effects (Zero external audio dependencies) ---

  /** Crisp Japanese TV quiz/ogiri buzzer "ピンポーン!" */
  public playBuzzerSe(): void {
    const ctx = this.ensureInitialized();
    if (!this.seGain) return;
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, dur: number, vol: number) => {
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      harmonic.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      harmonic.frequency.setValueAtTime(freq * 2, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(vol, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      harmonic.connect(gain);
      gain.connect(this.seGain!);

      osc.start(start);
      harmonic.start(start);
      osc.stop(start + dur + 0.02);
      harmonic.stop(start + dur + 0.02);
    };

    playTone(1318.5, now, 0.24, 0.32); // E6 ("ピン")
    playTone(1046.5, now + 0.14, 0.42, 0.36); // C6 ("ポーン")
  }

  /** Rising studio scoring lamp step chime (1..10) */
  public playLampStepSe(lampIndex: number): void {
    const ctx = this.ensureInitialized();
    if (!this.seGain) return;
    const scale = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77, 1046.5, 1174.66, 1318.51];
    const freq = scale[Math.max(0, Math.min(scale.length - 1, lampIndex - 1))];
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.24, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.seGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  /** Audience "爆笑! +1" pop boost chime */
  public playLaughBoostSe(): void {
    const ctx = this.ensureInitialized();
    if (!this.seGain) return;
    const now = ctx.currentTime;

    [880, 1108.73, 1318.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.035);
      gain.gain.setValueAtTime(0.001, now + idx * 0.035);
      gain.gain.exponentialRampToValueAtTime(0.2, now + idx * 0.035 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.035 + 0.16);
      osc.connect(gain);
      gain.connect(this.seGain!);
      osc.start(now + idx * 0.035);
      osc.stop(now + idx * 0.035 + 0.18);
    });
  }

  /** 10/10 "神ボケ!!" Taiko Drum Boom + Golden Studio Fanfare */
  public playKamiBokeFanfareSe(): void {
    const ctx = this.ensureInitialized();
    if (!this.seGain) return;
    const now = ctx.currentTime;

    // 1. Deep resonant 和太鼓 (Taiko boom)
    const taikoOsc = ctx.createOscillator();
    const taikoGain = ctx.createGain();
    taikoOsc.type = 'sine';
    taikoOsc.frequency.setValueAtTime(145, now);
    taikoOsc.frequency.exponentialRampToValueAtTime(46, now + 0.32);
    taikoGain.gain.setValueAtTime(0.75, now);
    taikoGain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    taikoOsc.connect(taikoGain);
    taikoGain.connect(this.seGain);
    taikoOsc.start(now);
    taikoOsc.stop(now + 0.65);

    // Taiko skin slap noise burst
    const noiseLen = Math.floor(ctx.sampleRate * 0.14);
    const noiseBuf = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (noiseLen * 0.25));
    }
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 420;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.45;
    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.seGain);
    noiseSrc.start(now);

    // 2. Golden brass fanfare arpeggio + chord (C5 -> E5 -> G5 -> C6)
    const brassNotes = [
      { freq: 523.25, offset: 0.08, dur: 0.9 },
      { freq: 659.25, offset: 0.16, dur: 0.85 },
      { freq: 783.99, offset: 0.24, dur: 0.85 },
      { freq: 1046.5, offset: 0.34, dur: 1.15 },
      { freq: 1318.5, offset: 0.36, dur: 1.1 },
    ];

    for (const note of brassNotes) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(note.freq, now + note.offset);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now + note.offset);
      filter.frequency.exponentialRampToValueAtTime(900, now + note.offset + note.dur);

      gain.gain.setValueAtTime(0.001, now + note.offset);
      gain.gain.linearRampToValueAtTime(0.16, now + note.offset + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.001, now + note.offset + note.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.seGain);
      osc.start(now + note.offset);
      osc.stop(now + note.offset + note.dur + 0.05);
    }
  }

  /** Broadcast finale gong + closing triad */
  public playFinaleGongSe(): void {
    const ctx = this.ensureInitialized();
    if (!this.seGain) return;
    const now = ctx.currentTime;

    [110, 164.81, 220, 329.63, 440].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.22 / (idx + 1), now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
      osc.connect(gain);
      gain.connect(this.seGain!);
      osc.start(now);
      osc.stop(now + 1.85);
    });
  }

  public dispose(): void {
    this.stopAllVoices();
    this.pcmTapCallback = null;
    if (this.pcmTapNode) {
      try {
        this.pcmTapNode.disconnect();
      } catch {
        // Ignore
      }
      this.pcmTapNode = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
