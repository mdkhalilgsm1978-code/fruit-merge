import { test } from 'node:test';
import assert from 'node:assert';
import { FRUITS, mergeResult, comboBonus, coinsForScore, pickSpawnTier,
  dailyChallenge, dateKey, loadSave, storeSave, noteDailyProgress,
  defaultSave, SAVE_KEY } from '../src/game-logic.js';

test('fruit chain: 11 fruits, sizes strictly increase', () => {
  assert.equal(FRUITS.length, 11);
  assert.equal(FRUITS[0].name, 'Litchi');
  assert.equal(FRUITS[10].name, 'Watermelon');
  for (let i = 1; i < 11; i++) assert.ok(FRUITS[i].r > FRUITS[i - 1].r);
});
test('merge: same tier -> next tier + score; watermelon is final', () => {
  assert.deepEqual(mergeResult(0), { tier: 1, score: 20 });
  assert.deepEqual(mergeResult(9), { tier: 10, score: 600 });
  assert.equal(mergeResult(10), null);
});
test('combo bonus and coins', () => {
  assert.equal(comboBonus(1), 0);
  assert.equal(comboBonus(3), 30);
  assert.equal(coinsForScore(0), 0);
  assert.equal(coinsForScore(1234), 12);
});
test('spawn tiers only 0..4', () => {
  for (let i = 0; i < 500; i++) {
    const t = pickSpawnTier();
    assert.ok(t >= 0 && t <= 4);
  }
});
test('daily challenge deterministic per date, resets next day', () => {
  const a = dailyChallenge('2026-12-26'), b = dailyChallenge('2026-12-26');
  assert.deepEqual(a, b);
  const c = dailyChallenge('2026-12-27');
  assert.equal(c.key, '2026-12-27');
  assert.ok(['score', 'fruit'].includes(a.type));
  if (a.type === 'score') assert.ok(a.target >= 800 && a.target <= 2000);
  else assert.ok(a.target >= 6 && a.target <= 9);
});
test('daily progress completes exactly once', () => {
  const save = defaultSave();
  const ch = { key: '2026-12-26', type: 'score', target: 1000, label: 'x' };
  assert.equal(noteDailyProgress(save, ch, 400, 3), false);
  assert.equal(noteDailyProgress(save, ch, 1200, 5), true);
  assert.equal(noteDailyProgress(save, ch, 1500, 6), false);
  assert.equal(save.daily.progress, 1500);
});
test('save round-trip + defaults merged for old saves', () => {
  const mem = new Map();
  const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const s = loadSave(storage);
  assert.equal(s.coins, 120);
  s.best = 999; s.powerups.bomb = 3; storeSave(storage, s);
  const s2 = loadSave(storage);
  assert.equal(s2.best, 999); assert.equal(s2.powerups.bomb, 3);
  mem.set(SAVE_KEY, JSON.stringify({ best: 5 }));   // old/partial save
  const s3 = loadSave(storage);
  assert.equal(s3.best, 5); assert.equal(s3.settings.music, true);
  assert.equal(s3.powerups.remove, 1);
  mem.set(SAVE_KEY, 'not json');
  assert.equal(loadSave(storage).best, 0);
});
test('dateKey format', () => {
  assert.match(dateKey(new Date(2026, 11, 26)), /^2026-12-26$/);
});
