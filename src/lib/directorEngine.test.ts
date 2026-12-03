import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHybridScore,
  determineWinner,
  formatCountdown,
  getNextBattlePhase,
  parseScoreFromMcTranscript,
  shouldInjectFinaleDirective,
} from './directorEngine';

test('computeHybridScore caps at 10 and detects KamiBoke threshold', () => {
  assert.deepEqual(computeHybridScore(8, 0), { total: 8, isKamiBoke: false, clampedBase: 8 });
  assert.deepEqual(computeHybridScore(8, 2), { total: 10, isKamiBoke: true, clampedBase: 8 });
  assert.deepEqual(computeHybridScore(9, 5), { total: 10, isKamiBoke: true, clampedBase: 9 });
  assert.deepEqual(computeHybridScore(3, 0), { total: 6, isKamiBoke: false, clampedBase: 6 });
});

test('parseScoreFromMcTranscript handles Arabic, full-width, kanji, and KamiBoke cues', () => {
  assert.equal(parseScoreFromMcTranscript('これはキレがありますね、9点！'), 9);
  assert.equal(parseScoreFromMcTranscript('出た！１０点！文句なしの神ボケです！'), 10);
  assert.equal(parseScoreFromMcTranscript('ちょっと強引かな、七点です'), 7);
  assert.equal(parseScoreFromMcTranscript('[SCORE:8] 面白い切り口！'), 8);
  assert.equal(parseScoreFromMcTranscript('さあ次に行きましょう'), null);
});

test('shouldInjectFinaleDirective triggers strictly at <= 15s once', () => {
  assert.equal(shouldInjectFinaleDirective(16, false, true), false);
  assert.equal(shouldInjectFinaleDirective(15, false, true), true);
  assert.equal(shouldInjectFinaleDirective(12, true, true), false);
  assert.equal(shouldInjectFinaleDirective(10, false, false), false);
});

test('getNextBattlePhase follows strict tempo loop and transitions to FINALE_MC', () => {
  assert.equal(getNextBattlePhase('CONNECTING', false).nextPhase, 'MC_INTRO');
  assert.equal(getNextBattlePhase('MC_INTRO', false).nextPhase, 'BUZZER_A');
  assert.equal(getNextBattlePhase('BUZZER_A', false).nextPhase, 'ANSWER_A');
  assert.equal(getNextBattlePhase('ANSWER_A', false).nextPhase, 'JUDGE_A');
  assert.equal(getNextBattlePhase('JUDGE_A', false).nextPhase, 'BUZZER_B');
  assert.equal(getNextBattlePhase('BUZZER_B', false).nextPhase, 'ANSWER_B');
  assert.equal(getNextBattlePhase('ANSWER_B', false).nextPhase, 'JUDGE_B');
  assert.equal(getNextBattlePhase('JUDGE_B', false).nextPhase, 'BUZZER_A');
  assert.equal(getNextBattlePhase('JUDGE_A', true).nextPhase, 'FINALE_MC');
  assert.equal(getNextBattlePhase('FINALE_MC', true).nextPhase, 'FINISHED');
});

test('determineWinner and formatCountdown behave accurately', () => {
  assert.equal(determineWinner(3, 2), 'a');
  assert.equal(determineWinner(1, 4), 'b');
  assert.equal(determineWinner(2, 2), 'draw');
  assert.equal(formatCountdown(90), '01:30');
  assert.equal(formatCountdown(15), '00:15');
  assert.equal(formatCountdown(0), '00:00');
});
