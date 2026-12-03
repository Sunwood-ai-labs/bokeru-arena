/**
 * Pure PCM audio conversion, downsampling (24kHz -> 16kHz), and RMS metering utilities.
 * Used both on the server (3-way Gemini Live audio bridge) and client (24kHz Web Audio playback).
 */

export function resample24kTo16k(pcm24k: Int16Array): Int16Array {
  if (pcm24k.length === 0) {
    return new Int16Array(0);
  }
  const ratio = 24000 / 16000; // 1.5
  const outLength = Math.floor(pcm24k.length / ratio);
  const out = new Int16Array(outLength);

  for (let i = 0; i < outLength; i++) {
    const srcPos = i * ratio;
    const idx0 = Math.floor(srcPos);
    const idx1 = Math.min(idx0 + 1, pcm24k.length - 1);
    const frac = srcPos - idx0;
    const sample = pcm24k[idx0] * (1 - frac) + pcm24k[idx1] * frac;
    out[i] = Math.max(-32768, Math.min(32767, Math.round(sample)));
  }

  return out;
}

export function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToInt16(base64: string): Int16Array {
  if (!base64) {
    return new Int16Array(0);
  }
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(base64, 'base64');
    const usableBytes = buf.byteLength - (buf.byteLength % 2);
    const out = new Int16Array(usableBytes / 2);
    for (let i = 0; i < out.length; i++) {
      out[i] = buf.readInt16LE(i * 2);
    }
    return out;
  }
  const binary = atob(base64);
  const usableBytes = binary.length - (binary.length % 2);
  const bytes = new Uint8Array(usableBytes);
  for (let i = 0; i < usableBytes; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

export function int16ToFloat32(pcm: Int16Array): Float32Array {
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) {
    out[i] = pcm[i] < 0 ? pcm[i] / 32768 : pcm[i] / 32767;
  }
  return out;
}

export function float32ToInt16(floatData: Float32Array): Int16Array {
  const out = new Int16Array(floatData.length);
  for (let i = 0; i < floatData.length; i++) {
    const clamped = Math.max(-1, Math.min(1, floatData[i]));
    out[i] = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
  }
  return out;
}

export function computeRmsLevel(pcm: Int16Array): number {
  if (pcm.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < pcm.length; i++) {
    const norm = pcm[i] / 32768;
    sumSq += norm * norm;
  }
  return Math.min(1, Math.sqrt(sumSq / pcm.length));
}

export function downsampleBase64Pcm24kTo16k(base64Pcm24k: string): string {
  const pcm24k = base64ToInt16(base64Pcm24k);
  const pcm16k = resample24kTo16k(pcm24k);
  return int16ToBase64(pcm16k);
}
