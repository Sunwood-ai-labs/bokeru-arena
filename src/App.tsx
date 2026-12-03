import { AlertTriangle, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ContestantBooth } from './components/ContestantBooth';
import { ControlDeckFooter } from './components/ControlDeckFooter';
import { McJudgingDeck } from './components/McJudgingDeck';
import { SettingsModal } from './components/SettingsModal';
import { StudioHeader } from './components/StudioHeader';
import { TopicStage } from './components/TopicStage';
import {
  computeHybridScore,
  shouldInjectFinaleDirective,
} from './lib/directorEngine';
import { imageUrlToBase64Jpeg, loadHtmlImage, readFileAsDataUrl } from './lib/imageUtils';
import { PRESET_TOPICS } from './lib/presets';
import { StudioAudioEngine } from './lib/studioAudio';
import {
  StudioCanvasRecorder,
  type RecordedArtifact,
  type StudioRenderSnapshot,
} from './lib/studioRecorder';
import {
  DEFAULT_CAST_CONFIG,
  type ActiveTelop,
  type ArenaClientMessage,
  type ArenaServerMessage,
  type BattleLogEntry,
  type BattlePhase,
  type CastConfig,
  type KamiBokeFlashState,
  type MatchDurationSec,
  type ScoringWindowState,
  type SeatConnectionStatus,
  type SeatId,
  type TopicItem,
} from './lib/types';

const INITIAL_SEAT_STATUS: Record<SeatId, SeatConnectionStatus> = {
  mc: 'idle',
  a: 'idle',
  b: 'idle',
};

const INITIAL_WAVEFORMS: Record<SeatId, number[]> = {
  mc: new Array(12).fill(0.08),
  a: new Array(14).fill(0.08),
  b: new Array(14).fill(0.08),
};

const INITIAL_SCORING: ScoringWindowState = {
  active: false,
  targetSeat: null,
  aiBaseScore: 0,
  userBoosts: 0,
  displayedLamps: 0,
  awardedKamiBoke: false,
};

function nowStamp(): string {
  const d = new Date();
  return `${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

export default function App() {
  // Cast & Rule Settings
  const [cast, setCast] = useState<CastConfig>(DEFAULT_CAST_CONFIG);
  const [durationSec, setDurationSec] = useState<MatchDurationSec>(90);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Topics
  const [presetIndex, setPresetIndex] = useState(0);
  const [topic, setTopic] = useState<TopicItem>(PRESET_TOPICS[0]);
  const [isGeneratingTopic, setIsGeneratingTopic] = useState(false);

  // Show Runtime State
  const [phase, setPhase] = useState<BattlePhase>('IDLE');
  const [floorSeat, setFloorSeat] = useState<SeatId | null>(null);
  const [seatStatus, setSeatStatus] = useState<Record<SeatId, SeatConnectionStatus>>(INITIAL_SEAT_STATUS);
  const [bridgeTargets, setBridgeTargets] = useState<SeatId[]>([]);
  const [remainingSec, setRemainingSec] = useState<number>(90);
  const [scoreA, setScoreA] = useState(0);
  const [scoreB, setScoreB] = useState(0);

  // Telops, Judging Lamps, KamiBoke Flash, Logs
  const [activeTelop, setActiveTelop] = useState<ActiveTelop | null>(null);
  const [mcCaption, setMcCaption] = useState('');
  const [scoring, setScoring] = useState<ScoringWindowState>(INITIAL_SCORING);
  const [kamiBokeFlash, setKamiBokeFlash] = useState<KamiBokeFlashState>({
    visible: false,
    seat: null,
    speakerName: '',
    bokeText: '',
    key: 0,
  });
  const [logs, setLogs] = useState<BattleLogEntry[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Audio & Recording State
  const [volume, setVolume] = useState(0.85);
  const [waveforms, setWaveforms] = useState<Record<SeatId, number[]>>(INITIAL_WAVEFORMS);
  const [autoRecord, setAutoRecord] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [supportedFormat, setSupportedFormat] = useState<'mp4' | 'webm'>('mp4');
  const [recordedArtifact, setRecordedArtifact] = useState<RecordedArtifact | null>(null);

  // Refs for real-time engine access without stale closures
  const wsRef = useRef<WebSocket | null>(null);
  const audioRef = useRef<StudioAudioEngine | null>(null);
  const recorderRef = useRef<StudioCanvasRecorder | null>(null);
  const topicImageRef = useRef<HTMLImageElement | null>(null);
  const lampAnimTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bridgeClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finaleInjectedRef = useRef(false);
  const matchEndTimestampRef = useRef<number | null>(null);

  // Snapshot refs for 30fps compositor Canvas & WebSocket handlers
  const latestStateRef = useRef({
    cast,
    topic,
    phase,
    floorSeat,
    seatStatus,
    remainingSec,
    durationSec,
    scoreA,
    scoreB,
    activeTelop,
    mcCaption,
    scoring,
    kamiBokeFlash,
    waveforms,
  });

  latestStateRef.current = {
    cast,
    topic,
    phase,
    floorSeat,
    seatStatus,
    remainingSec,
    durationSec,
    scoreA,
    scoreB,
    activeTelop,
    mcCaption,
    scoring,
    kamiBokeFlash,
    waveforms,
  };

  // Initialize audio engine, recorder, and detect MP4 capability once
  useEffect(() => {
    audioRef.current = new StudioAudioEngine();
    recorderRef.current = new StudioCanvasRecorder();
    void StudioCanvasRecorder.detectSupportedFormat().then((fmt) => setSupportedFormat(fmt));

    return () => {
      if (lampAnimTimerRef.current) clearInterval(lampAnimTimerRef.current);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      if (bridgeClearTimerRef.current) clearTimeout(bridgeClearTimerRef.current);
      wsRef.current?.close();
      audioRef.current?.dispose();
    };
  }, []);

  // Preload current topic image into HTMLImageElement ref for Canvas recording
  useEffect(() => {
    let cancelled = false;
    void loadHtmlImage(topic.imageUrl)
      .then((img) => {
        if (!cancelled) {
          topicImageRef.current = img;
        }
      })
      .catch(() => {
        // Fallback container handles broken image UI
      });
    return () => {
      cancelled = true;
    };
  }, [topic.imageUrl]);

  // Keep remainingSec synced to durationSec when idle
  useEffect(() => {
    if (phase === 'IDLE') {
      setRemainingSec(durationSec);
    }
  }, [durationSec, phase]);

  // Revoke previous blob URL when replaced
  useEffect(() => {
    return () => {
      if (recordedArtifact?.url) {
        URL.revokeObjectURL(recordedArtifact.url);
      }
    };
  }, [recordedArtifact]);

  const appendLog = useCallback(
    (entry: Omit<BattleLogEntry, 'id' | 'timestamp'>) => {
      setLogs((prev) => [
        ...prev.slice(-40),
        {
          ...entry,
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: nowStamp(),
        },
      ]);
    },
    [],
  );

  const sendWs = useCallback((msg: ArenaClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const triggerKamiBoke = useCallback(
    (seat: 'a' | 'b', bokeText: string) => {
      const speakerName = latestStateRef.current.cast[seat].name;
      audioRef.current?.playKamiBokeFanfareSe();

      if (seat === 'a') {
        setScoreA((s) => s + 1);
      } else {
        setScoreB((s) => s + 1);
      }

      setKamiBokeFlash((prev) => ({
        visible: true,
        seat,
        speakerName,
        bokeText,
        key: prev.key + 1,
      }));

      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      flashTimerRef.current = setTimeout(() => {
        setKamiBokeFlash((prev) => ({ ...prev, visible: false }));
      }, 2250);

      appendLog({
        seat: 'system',
        speakerName: 'STUDIO',
        text: `満点10点到達!! ${speakerName} が「神ボケ!!」を獲得!`,
        score: 10,
        isKamiBoke: true,
      });
    },
    [appendLog],
  );

  const animateLampsTo = useCallback(
    (targetCount: number, seat: 'a' | 'b', bokeText: string) => {
      if (lampAnimTimerRef.current) {
        clearInterval(lampAnimTimerRef.current);
        lampAnimTimerRef.current = null;
      }

      const clamped = Math.max(0, Math.min(10, targetCount));
      lampAnimTimerRef.current = setInterval(() => {
        setScoring((prev) => {
          if (prev.displayedLamps >= clamped) {
            if (lampAnimTimerRef.current) {
              clearInterval(lampAnimTimerRef.current);
              lampAnimTimerRef.current = null;
            }
            return prev;
          }

          const nextLamp = prev.displayedLamps + 1;
          audioRef.current?.playLampStepSe(nextLamp);

          const reachedMax = nextLamp >= 10 && !prev.awardedKamiBoke;
          if (reachedMax) {
            queueMicrotask(() => triggerKamiBoke(seat, bokeText));
          }

          return {
            ...prev,
            displayedLamps: nextLamp,
            awardedKamiBoke: prev.awardedKamiBoke || reachedMax,
          };
        });
      }, 85);
    },
    [triggerKamiBoke],
  );

  const finalizeRecording = useCallback(async () => {
    const rec = recorderRef.current;
    if (!rec || !rec.getIsRecording()) return;
    const artifact = await rec.stop();
    setIsRecording(false);
    if (artifact) {
      setRecordedArtifact(artifact);
      appendLog({
        seat: 'system',
        speakerName: 'REC',
        text: `番組録画が完了しました（${artifact.filename}）。下部ボタンから保存できます。`,
      });
    }
  }, [appendLog]);

  const buildRenderSnapshot = useCallback((): StudioRenderSnapshot => {
    const s = latestStateRef.current;
    const audio = audioRef.current;
    return {
      topicImage: topicImageRef.current,
      topicTitle: s.topic.title,
      phase: s.phase,
      floorSeat: s.floorSeat,
      remainingSec: s.remainingSec,
      totalDurationSec: s.durationSec,
      scoreA: s.scoreA,
      scoreB: s.scoreB,
      cast: s.cast,
      seatStatus: s.seatStatus,
      activeTelop: s.activeTelop,
      mcCaption: s.mcCaption,
      displayedLamps: s.scoring.displayedLamps,
      kamiBokeFlash: s.kamiBokeFlash,
      waveforms: {
        mc: audio ? audio.getSeatWaveformBars('mc', 12) : s.waveforms.mc,
        a: audio ? audio.getSeatWaveformBars('a', 14) : s.waveforms.a,
        b: audio ? audio.getSeatWaveformBars('b', 14) : s.waveforms.b,
      },
    };
  }, []);

  const isLive =
    phase !== 'IDLE' && phase !== 'FINISHED' && phase !== 'CONNECTING';
  const isShowRunning = phase !== 'IDLE' && phase !== 'FINISHED';

  // Poll real-time waveform bars for UI booths at ~16fps while show is active
  useEffect(() => {
    if (!isShowRunning) {
      setWaveforms(INITIAL_WAVEFORMS);
      return;
    }
    const id = setInterval(() => {
      const audio = audioRef.current;
      if (!audio) return;
      setWaveforms({
        mc: audio.getSeatWaveformBars('mc', 12),
        a: audio.getSeatWaveformBars('a', 14),
        b: audio.getSeatWaveformBars('b', 14),
      });
    }, 65);
    return () => clearInterval(id);
  }, [isShowRunning]);

  // Countdown timer + hidden remaining-15s finale directive injection into MC
  useEffect(() => {
    if (!isLive) return;

    const timer = setInterval(() => {
      if (!matchEndTimestampRef.current) return;
      const secsLeft = Math.max(0, (matchEndTimestampRef.current - Date.now()) / 1000);
      setRemainingSec(secsLeft);

      if (shouldInjectFinaleDirective(secsLeft, finaleInjectedRef.current, true)) {
        finaleInjectedRef.current = true;
        sendWs({
          type: 'triggerFinale',
          scoreA: latestStateRef.current.scoreA,
          scoreB: latestStateRef.current.scoreB,
          remainingSec: Math.ceil(secsLeft),
        });
        appendLog({
          seat: 'system',
          speakerName: 'DIRECTOR',
          text: '残り15秒！MCへ最終スコア集計・優勝者発表のエンディング指示を裏から注入しました。',
        });
      }
    }, 250);

    return () => clearInterval(timer);
  }, [isLive, sendWs, appendLog]);

  const handleServerMessage = useCallback(
    (msg: ArenaServerMessage) => {
      const currentCast = latestStateRef.current.cast;

      switch (msg.type) {
        case 'seatStatus':
          setSeatStatus((prev) => ({ ...prev, [msg.seat]: msg.status }));
          if (msg.status === 'connected') {
            appendLog({
              seat: 'system',
              speakerName: 'SYSTEM',
              text: `${currentCast[msg.seat].name}（${currentCast[msg.seat].voice}）のGemini Live接続完了`,
            });
          }
          break;

        case 'phase':
          setPhase(msg.phase);
          setFloorSeat(msg.floorSeat);

          if (msg.phase === 'MC_INTRO') {
            // Start match clock right when MC begins
            matchEndTimestampRef.current = Date.now() + latestStateRef.current.durationSec * 1000;
            setRemainingSec(latestStateRef.current.durationSec);
            finaleInjectedRef.current = false;
            setActiveTelop(null);
            setScoring(INITIAL_SCORING);
          } else if (msg.phase === 'BUZZER_A' || msg.phase === 'BUZZER_B') {
            const seat: 'a' | 'b' = msg.phase === 'BUZZER_A' ? 'a' : 'b';
            audioRef.current?.playBuzzerSe();
            if (lampAnimTimerRef.current) {
              clearInterval(lampAnimTimerRef.current);
              lampAnimTimerRef.current = null;
            }
            setActiveTelop({
              seat,
              speakerName: currentCast[seat].name,
              text: '',
            });
            setScoring({
              active: true,
              targetSeat: seat,
              aiBaseScore: 0,
              userBoosts: 0,
              displayedLamps: 0,
              awardedKamiBoke: false,
            });
          } else if (msg.phase === 'FINALE_MC') {
            setActiveTelop(null);
            audioRef.current?.playFinaleGongSe();
          } else if (msg.phase === 'FINISHED') {
            audioRef.current?.playFinaleGongSe();
            void finalizeRecording();
          }
          break;

        case 'audio':
          audioRef.current?.enqueuePcm24k(msg.seat, msg.data, msg.turnId, (doneTurnId) => {
            sendWs({ type: 'playbackDone', turnId: doneTurnId });
          });
          break;

        case 'transcript':
          if (msg.seat === 'a' || msg.seat === 'b') {
            setActiveTelop({
              seat: msg.seat,
              speakerName: currentCast[msg.seat].name,
              text: msg.text,
            });
          } else if (msg.seat === 'mc') {
            setMcCaption(msg.text);
          }

          if (msg.isFinal && msg.text) {
            appendLog({
              seat: msg.seat,
              speakerName: currentCast[msg.seat].name,
              text: msg.text,
            });
          }
          break;

        case 'judgeScore': {
          const bokeText = latestStateRef.current.activeTelop?.text ?? '';
          setMcCaption(msg.commentary);
          setScoring((prev) => {
            const hybrid = computeHybridScore(msg.score, prev.userBoosts);
            queueMicrotask(() => animateLampsTo(hybrid.total, msg.targetSeat, bokeText));
            return {
              ...prev,
              active: true,
              targetSeat: msg.targetSeat,
              aiBaseScore: hybrid.clampedBase,
            };
          });
          appendLog({
            seat: 'mc',
            speakerName: `${currentCast.mc.name} 採点`,
            text: `${currentCast[msg.targetSeat].name} のボケを ${msg.score}点と評価！`,
            score: msg.score,
            isKamiBoke: msg.score >= 10,
          });
          break;
        }

        case 'bridgePulse':
          setBridgeTargets(msg.toSeats);
          if (bridgeClearTimerRef.current) clearTimeout(bridgeClearTimerRef.current);
          bridgeClearTimerRef.current = setTimeout(() => {
            setBridgeTargets([]);
          }, 550);
          break;

        case 'showEnded':
          setFloorSeat(null);
          setBridgeTargets([]);
          if (msg.reason === 'completed') {
            setPhase('FINISHED');
          } else if (latestStateRef.current.phase !== 'FINISHED') {
            setPhase('IDLE');
          }
          void finalizeRecording();
          break;

        case 'error':
          setErrorBanner(msg.message);
          appendLog({
            seat: 'system',
            speakerName: 'ERROR',
            text: msg.message,
          });
          break;
      }
    },
    [animateLampsTo, appendLog, finalizeRecording, sendWs],
  );

  const handleStartShow = useCallback(async () => {
    setErrorBanner(null);
    setScoreA(0);
    setScoreB(0);
    setLogs([]);
    setActiveTelop(null);
    setMcCaption('');
    setScoring(INITIAL_SCORING);
    setRemainingSec(durationSec);
    setSeatStatus(INITIAL_SEAT_STATUS);
    setPhase('CONNECTING');
    setRecordedArtifact(null);
    finaleInjectedRef.current = false;
    matchEndTimestampRef.current = null;

    // Unlock Web Audio immediately inside user click gesture (zero mic permission!)
    const audio = audioRef.current;
    audio?.ensureInitialized();
    audio?.setVolume(volume);

    let encoded: { base64: string; mimeType: string; image: HTMLImageElement };
    try {
      encoded = await imageUrlToBase64Jpeg(topic.imageUrl);
      topicImageRef.current = encoded.image;
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'お題画像の変換に失敗しました。');
      setPhase('IDLE');
      return;
    }

    // Start local Canvas + Audio MP4 recording automatically if enabled
    if (autoRecord && recorderRef.current && audio) {
      try {
        const fmt = await recorderRef.current.start(audio, buildRenderSnapshot);
        setSupportedFormat(fmt);
        setIsRecording(true);
      } catch (err) {
        appendLog({
          seat: 'system',
          speakerName: 'REC',
          text: `自動録画を開始できませんでした: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }

    // Open WebSocket to Express Arena Bridge
    wsRef.current?.close();
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/arena`);
    wsRef.current = ws;

    ws.onopen = () => {
      const startPayload: ArenaClientMessage = {
        type: 'start',
        cast: latestStateRef.current.cast,
        topicTitle: latestStateRef.current.topic.title,
        topicImageBase64: encoded.base64,
        topicImageMimeType: encoded.mimeType,
        durationSec: latestStateRef.current.durationSec,
      };
      ws.send(JSON.stringify(startPayload));
    };

    ws.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.data)) as ArenaServerMessage;
        handleServerMessage(parsed);
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onerror = () => {
      setErrorBanner('スタジオサーバーへのWebSocket接続に失敗しました。');
      setPhase('IDLE');
      void finalizeRecording();
    };

    ws.onclose = () => {
      wsRef.current = null;
    };
  }, [
    appendLog,
    autoRecord,
    buildRenderSnapshot,
    durationSec,
    finalizeRecording,
    handleServerMessage,
    topic.imageUrl,
    volume,
  ]);

  const handleStopShow = useCallback(() => {
    if (lampAnimTimerRef.current) {
      clearInterval(lampAnimTimerRef.current);
      lampAnimTimerRef.current = null;
    }
    sendWs({ type: 'stop' });
    wsRef.current?.close();
    wsRef.current = null;
    audioRef.current?.stopAllVoices();
    setFloorSeat(null);
    setBridgeTargets([]);
    setSeatStatus(INITIAL_SEAT_STATUS);
    setPhase('IDLE');
    setRemainingSec(durationSec);
    void finalizeRecording();
  }, [durationSec, finalizeRecording, sendWs]);

  const applyTopic = useCallback(
    async (newTopic: TopicItem) => {
      setTopic(newTopic);
      try {
        const encoded = await imageUrlToBase64Jpeg(newTopic.imageUrl);
        topicImageRef.current = encoded.image;
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
          sendWs({
            type: 'updateTopic',
            topicTitle: newTopic.title,
            topicImageBase64: encoded.base64,
            topicImageMimeType: encoded.mimeType,
          });
          appendLog({
            seat: 'system',
            speakerName: 'TOPIC',
            text: `お題写真を全3席へリアルタイム共有しました：「${newTopic.title}」`,
          });
        }
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'お題画像の共有に失敗しました。');
      }
    },
    [appendLog, sendWs],
  );

  const handleNextPresetTopic = useCallback(() => {
    const nextIdx = (presetIndex + 1) % PRESET_TOPICS.length;
    setPresetIndex(nextIdx);
    void applyTopic(PRESET_TOPICS[nextIdx]);
  }, [applyTopic, presetIndex]);

  const handleUploadImage = useCallback(
    async (file: File) => {
      setErrorBanner(null);
      try {
        const dataUrl = await readFileAsDataUrl(file);
        const baseName = file.name.replace(/\.[^.]+$/, '') || 'アップロード写真';
        await applyTopic({
          id: `upload-${Date.now()}`,
          title: `写真で一言：「${baseName}」この瞬間に起きたこととは？`,
          subtitle: 'カスタム写真',
          imageUrl: dataUrl,
          source: 'upload',
        });
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : '画像アップロードに失敗しました。');
      }
    },
    [applyTopic],
  );

  const handleGenerateAiTopic = useCallback(async () => {
    setErrorBanner(null);
    setIsGeneratingTopic(true);
    try {
      const res = await fetch('/api/topics/generate', { method: 'POST' });
      const data = (await res.json()) as {
        title?: string;
        subtitle?: string;
        svgDataUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.svgDataUrl || !data.title) {
        throw new Error(data.error || 'AIお題生成に失敗しました。');
      }
      await applyTopic({
        id: `ai-${Date.now()}`,
        title: data.title,
        subtitle: data.subtitle || 'AI生成お題',
        imageUrl: data.svgDataUrl,
        source: 'ai',
      });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'AIお題生成に失敗しました。');
    } finally {
      setIsGeneratingTopic(false);
    }
  }, [applyTopic]);

  const handleLaughBoost = useCallback(() => {
    audioRef.current?.ensureInitialized();
    audioRef.current?.playLaughBoostSe();

    setScoring((prev) => {
      const target: 'a' | 'b' = prev.targetSeat ?? (phase === 'ANSWER_B' || phase === 'JUDGE_B' ? 'b' : 'a');
      const nextBoosts = prev.userBoosts + 1;
      const nextDisplayed = Math.min(10, Math.max(prev.displayedLamps + 1, prev.aiBaseScore + nextBoosts));
      const reachedMax = nextDisplayed >= 10 && !prev.awardedKamiBoke;

      if (reachedMax) {
        const bokeText = latestStateRef.current.activeTelop?.text ?? '';
        queueMicrotask(() => triggerKamiBoke(target, bokeText));
      }

      return {
        ...prev,
        active: true,
        targetSeat: target,
        userBoosts: nextBoosts,
        displayedLamps: nextDisplayed,
        awardedKamiBoke: prev.awardedKamiBoke || reachedMax,
      };
    });
  }, [phase, triggerKamiBoke]);

  const handleVolumeChange = useCallback((val: number) => {
    setVolume(val);
    audioRef.current?.setVolume(val);
  }, []);

  const handleDownloadRecording = useCallback(() => {
    if (!recordedArtifact) return;
    const link = document.createElement('a');
    link.href = recordedArtifact.url;
    link.download = recordedArtifact.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [recordedArtifact]);

  const canLaughBoost =
    scoring.displayedLamps < 10 &&
    (phase === 'ANSWER_A' ||
      phase === 'JUDGE_A' ||
      phase === 'ANSWER_B' ||
      phase === 'JUDGE_B' ||
      phase === 'IDLE');

  return (
    <div
      data-phase={phase}
      className="h-dvh w-screen overflow-hidden flex flex-col studio-spotlight text-[#FAF5E8]"
    >
      {/* Top Compact Studio Header */}
      <StudioHeader
        cast={cast}
        scoreA={scoreA}
        scoreB={scoreB}
        phase={phase}
        remainingSec={remainingSec}
        totalDurationSec={durationSec}
        isLive={isLive}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Center 3-Column Golden Studio Stage (strictly zero page scroll) */}
      <main className="flex-1 min-h-0 grid grid-cols-[200px_1fr_200px] lg:grid-cols-[235px_1fr_235px] xl:grid-cols-[268px_1fr_268px] gap-3 px-4 py-3 overflow-hidden">
        {/* Left: Contestant A Booth (Crimson Glow) */}
        <ContestantBooth
          seat="a"
          member={cast.a}
          status={seatStatus.a}
          score={scoreA}
          isSpeaking={floorSeat === 'a'}
          isBuzzerLit={phase === 'BUZZER_A'}
          isReceivingBridge={bridgeTargets.includes('a')}
          waveformBars={waveforms.a}
        />

        {/* Center: Large Topic Photo + MC Desk & 10-Lamp Judging Gauge */}
        <div className="flex flex-col min-h-0 gap-2.5 overflow-hidden">
          {errorBanner && (
            <div
              role="alert"
              className="shrink-0 flex items-center justify-between gap-2 rounded-lg border border-rose-500/60 bg-rose-950/85 px-3 py-2 text-xs font-bold text-rose-100"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
                <span className="truncate">{errorBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                aria-label="エラーメッセージを閉じる"
                className="text-rose-200 hover:text-white shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <TopicStage
            topic={topic}
            phase={phase}
            activeTelop={activeTelop}
            kamiBokeFlash={kamiBokeFlash}
            scoreA={scoreA}
            scoreB={scoreB}
            cast={cast}
            isGeneratingTopic={isGeneratingTopic}
            onRestartMatch={() => void handleStartShow()}
          />

          <McJudgingDeck
            mc={cast.mc}
            mcStatus={seatStatus.mc}
            isMcSpeaking={floorSeat === 'mc'}
            isMcReceivingBridge={bridgeTargets.includes('mc')}
            mcWaveformBars={waveforms.mc}
            displayedLamps={scoring.displayedLamps}
            targetSeat={scoring.targetSeat}
            userBoosts={scoring.userBoosts}
            logs={logs}
          />
        </div>

        {/* Right: Contestant B Booth (Electric Blue Glow) */}
        <ContestantBooth
          seat="b"
          member={cast.b}
          status={seatStatus.b}
          score={scoreB}
          isSpeaking={floorSeat === 'b'}
          isBuzzerLit={phase === 'BUZZER_B'}
          isReceivingBridge={bridgeTargets.includes('b')}
          waveformBars={waveforms.b}
        />
      </main>

      {/* Bottom Studio Control Deck Footer */}
      <ControlDeckFooter
        isLive={isShowRunning}
        isConnecting={phase === 'CONNECTING'}
        isGeneratingTopic={isGeneratingTopic}
        canLaughBoost={canLaughBoost}
        volume={volume}
        autoRecord={autoRecord}
        isRecording={isRecording}
        supportedFormat={supportedFormat}
        recordedArtifact={recordedArtifact}
        onStartShow={() => void handleStartShow()}
        onStopShow={handleStopShow}
        onNextPresetTopic={handleNextPresetTopic}
        onUploadImage={(file) => void handleUploadImage(file)}
        onGenerateAiTopic={() => void handleGenerateAiTopic()}
        onLaughBoost={handleLaughBoost}
        onVolumeChange={handleVolumeChange}
        onToggleAutoRecord={() => setAutoRecord((prev) => !prev)}
        onDownloadRecording={handleDownloadRecording}
      />

      {/* Character, Voice & Match Duration Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        durationSec={durationSec}
        cast={cast}
        isLive={isShowRunning}
        onChangeDuration={(sec) => {
          setDurationSec(sec);
          if (!isShowRunning) setRemainingSec(sec);
        }}
        onChangeCast={setCast}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
