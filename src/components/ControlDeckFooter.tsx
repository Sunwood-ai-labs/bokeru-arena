import {
  Download,
  Flame,
  ImagePlus,
  Play,
  Shuffle,
  Sparkles,
  Square,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useRef } from 'react';
import type { RecordedArtifact } from '../lib/studioRecorder';

interface ControlDeckFooterProps {
  isLive: boolean;
  isConnecting: boolean;
  isGeneratingTopic: boolean;
  canLaughBoost: boolean;
  volume: number;
  autoRecord: boolean;
  isRecording: boolean;
  supportedFormat: 'mp4' | 'webm';
  recordedArtifact: RecordedArtifact | null;
  onStartShow: () => void;
  onStopShow: () => void;
  onNextPresetTopic: () => void;
  onUploadImage: (file: File) => void;
  onGenerateAiTopic: () => void;
  onLaughBoost: () => void;
  onVolumeChange: (val: number) => void;
  onToggleAutoRecord: () => void;
  onDownloadRecording: () => void;
}

export function ControlDeckFooter({
  isLive,
  isConnecting,
  isGeneratingTopic,
  canLaughBoost,
  volume,
  autoRecord,
  isRecording,
  supportedFormat,
  recordedArtifact,
  onStartShow,
  onStopShow,
  onNextPresetTopic,
  onUploadImage,
  onGenerateAiTopic,
  onLaughBoost,
  onVolumeChange,
  onToggleAutoRecord,
  onDownloadRecording,
}: ControlDeckFooterProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formatUpper = supportedFormat.toUpperCase();

  return (
    <footer className="h-16 shrink-0 border-t border-[#F5C518]/25 bg-[#120F17]/95 px-4 flex items-center justify-between gap-3">
      {/* Left: Start / Stop + Topic Controls */}
      <div className="flex items-center gap-2 shrink-0">
        {!isLive ? (
          <button
            type="button"
            onClick={onStartShow}
            disabled={isConnecting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F5C518] px-4 py-2 text-sm font-black text-[#120F17] hover:bg-[#FDE047] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>{isConnecting ? '接続中…' : '番組スタート'}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onStopShow}
            className="inline-flex items-center gap-2 rounded-lg bg-[#E11D48] px-4 py-2 text-sm font-black text-white hover:bg-[#F43F5E] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
          >
            <Square className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>番組終了</span>
          </button>
        )}

        <div className="h-6 w-px bg-white/12 mx-1 hidden sm:block" aria-hidden="true" />

        <button
          type="button"
          onClick={onNextPresetTopic}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#1B1722] px-3 py-2 text-xs font-bold text-[#FAF5E8] hover:border-[#F5C518]/70 hover:text-[#F5C518] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>お題切替</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label="お題画像をアップロード"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onUploadImage(file);
              e.target.value = '';
            }
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#1B1722] px-3 py-2 text-xs font-bold text-[#FAF5E8] hover:border-[#F5C518]/70 hover:text-[#F5C518] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden md:inline">画像アップロード</span>
          <span className="md:hidden">画像</span>
        </button>

        <button
          type="button"
          onClick={onGenerateAiTopic}
          disabled={isGeneratingTopic}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5C518]/45 bg-[#231D10] px-3 py-2 text-xs font-bold text-[#FDE047] hover:bg-[#312812] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isGeneratingTopic ? '生成中…' : 'AIお題生成'}</span>
        </button>
      </div>

      {/* Center: Audience Interactive "爆笑! +1" Button */}
      <button
        type="button"
        onClick={onLaughBoost}
        disabled={!canLaughBoost}
        className="inline-flex items-center gap-2 rounded-lg border-2 border-[#FEF08A] bg-gradient-to-b from-[#FACC15] to-[#D97706] px-5 py-2 text-sm font-black text-[#1A1000] shadow-[0_0_20px_rgba(250,204,21,0.35)] hover:brightness-110 active:scale-95 disabled:opacity-40 disabled:shadow-none transition-all whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Flame className="h-4 w-4 fill-current" aria-hidden="true" />
        <span>爆笑! +1</span>
      </button>

      {/* Right: Volume + Auto MP4 Record Toggle + Download */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="hidden lg:flex items-center gap-2">
          <button
            type="button"
            onClick={() => onVolumeChange(volume > 0 ? 0 : 0.85)}
            aria-label={volume > 0 ? 'ミュートする' : 'ミュート解除'}
            className="text-[#FAF5E8]/75 hover:text-[#F5C518] cursor-pointer"
          >
            {volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            aria-label="マスター音量"
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="w-20 accent-[#F5C518] cursor-pointer"
          />
          <span className="font-mono tabular-nums text-[11px] text-[#FAF5E8]/60 w-8 text-right">
            {Math.round(volume * 100)}%
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleAutoRecord}
          aria-pressed={autoRecord}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            autoRecord
              ? 'border-[#F43F5E]/60 bg-[#2A111A] text-[#FDA4AF]'
              : 'border-white/15 bg-[#1B1722] text-[#FAF5E8]/60'
          }`}
        >
          <Video className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {isRecording
              ? `録画中 (${formatUpper})`
              : `自動${formatUpper}録画 ${autoRecord ? 'ON' : 'OFF'}`}
          </span>
        </button>

        <button
          type="button"
          onClick={onDownloadRecording}
          disabled={!recordedArtifact}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5C518]/45 bg-[#1B1722] px-3 py-2 text-xs font-bold text-[#FDE047] hover:bg-[#2A2213] disabled:opacity-35 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {recordedArtifact
              ? `${recordedArtifact.extension.toUpperCase()}保存`
              : `${formatUpper}保存`}
          </span>
        </button>
      </div>
    </footer>
  );
}
