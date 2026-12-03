import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base64ToInt16,
  computeRmsLevel,
  downsampleBase64Pcm24kTo16k,
  float32ToInt16,
  int16ToBase64,
  int16ToFloat32,
  resample24kTo16k,
} from './audioPcm';

test('resample24kTo16k reduces sample count by exact 2/3 ratio', () => {
  const pcm24k = new Int16Array(2400); // 100ms at 24kHz
  for (let i = 0; i < pcm24k.length; i++) {
    pcm24k[i] = Math.round(Math.sin((2 * Math.PI * 440 * i) / 24000) * 16000);
  }
  const pcm16k = resample24kTo16k(pcm24k);
  assert.equal(pcm16k.length, 1600); // 100ms at 16kHz
  assert.ok(computeRmsLevel(pcm16k) > 0.25);
});

test('int16ToBase64 and base64ToInt16 round-trip accurately', () => {
  const input = new Int16Array([-32768, -1234, 0, 5678, 32767]);
  const b64 = int16ToBase64(input);
  const decoded = base64ToInt16(b64);
  assert.deepEqual(Array.from(decoded), Array.from(input));
});

test('downsampleBase64Pcm24kTo16k preserves non-empty bridged audio', () => {
  const pcm24k = new Int16Array(480);
  pcm24k.fill(8000);
  const b64 = int16ToBase64(pcm24k);
  const bridged = downsampleBase64Pcm24kTo16k(b64);
  const decoded = base64ToInt16(bridged);
  assert.equal(decoded.length, 320);
  assert.equal(decoded[0], 8000);
});

test('float32ToInt16 and int16ToFloat32 stay within normalized range', () => {
  const floats = new Float32Array([-1, -0.5, 0, 0.5, 1]);
  const ints = float32ToInt16(floats);
  const back = int16ToFloat32(ints);
  assert.ok(Math.abs(back[0] - -1) < 0.001);
  assert.ok(Math.abs(back[4] - 1) < 0.001);
});
