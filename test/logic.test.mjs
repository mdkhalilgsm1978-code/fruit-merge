import { test } from 'node:test';
import assert from 'node:assert';
import { FRUITS, mergeResult, comboBonus, coinsForScore, pickSpawnTier,
  dailyChallenge, dateKey, daysBetween, loadSave, storeSave, noteDailyProgress,
  defaultSave, SAVE_KEY, LEVEL_COUNT, levelConfig, levelDropsNeeded,
  starsForTime, dailyTasks, ensureTodayTasks, taskProgressValue,
  CHECKIN_REWARDS, checkinState, claimCheckin, freeCoinsLeft,
  grantFreeCoins, FREE_COINS_DAILY_CAP } from '../src/game-logic.js';

test('fruit chain: 11 fruits, sizes strictly increase', () => {
  assert.equal(FRUITS.length, 11);
  assert.equal(FRUITS[0].name, 'Litchi');
  assert.equal(FRUITS[10].name, 'Watermelon');
  for (let i = 1; i < 11; i++) assert.ok(FRUITS[i].r > FRUITS[i - 1].r);
});
test('merge: same tier -> next tier + rebalanced score; watermelon final', () => {
  assert.deepEqual(mergeResult(0), { tier: 1, score: 4 });
  assert.deepEqual(mergeResult(9), { tier: 10, score: 90 });
  assert.equal(mergeResult(10), null);
});
test('combo bonus and coins (rebalanced)', () => {
  assert.equal(comboBonus(1), 0);
  assert.equal(comboBonus(3), 4);
  assert.equal(coinsForScore(0), 0);
  assert.equal(coinsForScore(1234), 49);
});
test('spawn tiers only 0..5 in classic', () => {
  for (let i = 0; i < 500; i++) {
    const t = pickSpawnTier();
    assert.ok(t >= 0 && t <= 5);
  }
});
test('levels: 50, L1 20s lemon, L2 25s orange, targets/times sane', () => {
  assert.equal(LEVEL_COUNT, 50);
  const l1 = levelConfig(1), l2 = levelConfig(2);
  assert.equal(l1.target, 2); assert.equal(l1.time, 20);
  assert.equal(l2.target, 3); assert.equal(l2.time, 25);
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const c = levelConfig(n);
    assert.ok(c.target >= 2 && c.target <= 10, `L${n} target`);
    assert.ok(c.time >= 20 && c.time <= 125, `L${n} time ${c.time}`);
    assert.ok(c.prefill.length >= 2, `L${n} prefill`);
    assert.ok(c.prefill.every(t => t < c.target), `L${n} prefill below target`);
    assert.equal(c.weights.length, Math.min(5, c.target - 1) + 1);
  }
  // watermelon levels exist with generous time
  const wm = Array.from({ length: 50 }, (_, i) => levelConfig(i + 1))
    .filter(c => c.target === 10);
  assert.ok(wm.length >= 5);
  assert.ok(wm[0].time >= 90);
});
test('levels achievable: drops needed fits in time at 1 drop / 1.2s', () => {
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const c = levelConfig(n);
    const drops = levelDropsNeeded(c);
    assert.ok(drops * 1.2 <= c.time,
      `L${n}: ${drops} drops in ${c.time}s (target ${FRUITS[c.target].name})`);
  }
});
test('stars by time left', () => {
  assert.equal(starsForTime(20, 50), 3);
  assert.equal(starsForTime(10, 50), 2);
  assert.equal(starsForTime(3, 50), 1);
});
test('daily tasks: 3 distinct, deterministic per date', () => {
  const a = dailyTasks('2026-12-26'), b = dailyTasks('2026-12-26');
  assert.deepEqual(a, b);
  assert.equal(a.length, 3);
  assert.equal(new Set(a.map(t => t.id)).size, 3);
  for (const t of a) { assert.ok(t.target > 0); assert.ok(t.reward > 0); assert.ok(t.label); }
});
test('task progress rolls over daily, claim state resets', () => {
  const save = defaultSave();
  ensureTodayTasks(save, '2026-12-26');
  save.tasks.progress.merges = 99;
  save.tasks.claimed = ['merges'];
  ensureTodayTasks(save, '2026-12-26');
  assert.equal(save.tasks.progress.merges, 99);
  ensureTodayTasks(save, '2026-12-27');
  assert.equal(save.tasks.progress.merges, 0);
  assert.deepEqual(save.tasks.claimed, []);
  assert.equal(taskProgressValue({ powerups: 2 }, { id: 'powerup' }), 2);
});
test('check-in: day1, streak, missed day resets, day7 power-up, once/day', () => {
  const save = defaultSave();
  let st = checkinState(save, '2026-12-26');
  assert.deepEqual([st.available, st.day, st.reward], [true, 1, CHECKIN_REWARDS[0]]);
  const got = claimCheckin(save, '2026-12-26');
  assert.equal(got.reward, 50);
  assert.equal(save.coins, 170);
  assert.equal(claimCheckin(save, '2026-12-26'), null);      // once per day
  st = checkinState(save, '2026-12-27');
  assert.deepEqual([st.available, st.day], [true, 2]);       // streak continues
  claimCheckin(save, '2026-12-27');
  st = checkinState(save, '2026-12-29');                     // missed 28th
  assert.deepEqual([st.available, st.day], [true, 1]);       // reset
  // walk to day 7
  save.checkin = { claimedKey: '2026-12-28', day: 6 };
  const before = save.powerups.bomb;
  const g7 = claimCheckin(save, '2026-12-29');
  assert.equal(g7.day, 7);
  assert.equal(g7.reward, 300);
  assert.equal(save.powerups.bomb, before + 1);
  st = checkinState(save, '2026-12-30');
  assert.equal(st.day, 1);                                   // new cycle
});
test('free coins: cap 5/day, resets next day', () => {
  const save = defaultSave();
  assert.equal(freeCoinsLeft(save, '2026-12-26'), FREE_COINS_DAILY_CAP);
  for (let i = 0; i < FREE_COINS_DAILY_CAP; i++)
    assert.equal(grantFreeCoins(save, '2026-12-26'), 100);
  assert.equal(grantFreeCoins(save, '2026-12-26'), 0);
  assert.equal(freeCoinsLeft(save, '2026-12-26'), 0);
  assert.equal(freeCoinsLeft(save, '2026-12-27'), FREE_COINS_DAILY_CAP);
  assert.equal(grantFreeCoins(save, '2026-12-27'), 100);
});
test('daily challenge deterministic, new scoring targets', () => {
  const a = dailyChallenge('2026-12-26'), b = dailyChallenge('2026-12-26');
  assert.deepEqual(a, b);
  if (a.type === 'score') assert.ok(a.target >= 300 && a.target <= 700);
});
test('daysBetween', () => {
  assert.equal(daysBetween('2026-12-26', '2026-12-27'), 1);
  assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
  assert.equal(daysBetween('2026-12-26', '2026-12-26'), 0);
});
test('save round-trip + v1.0.0 migration resets inflated best, keeps coins', () => {
  const mem = new Map();
  const storage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  // Tanvir's v1.0.0 save shape
  mem.set(SAVE_KEY, JSON.stringify({
    best: 85740, coins: 1127, games: 3, merges: 500, bestTier: 10,
    powerups: { remove: 1, shake: 0, bomb: 0 },
    settings: { music: true, sfx: true, haptics: true },
    daily: { key: '2026-12-26', progress: 1300, done: true, claimed: true },
  }));
  const s = loadSave(storage);
  assert.equal(s.best, 0);                 // inflated best reset
  assert.equal(s.coins, 1127);             // coins preserved
  assert.equal(s.powerups.remove, 1);
  assert.equal(s.bestTier, 10);
  assert.equal(s.levels.unlocked, 1);      // new fields defaulted
  assert.equal(s.version, 2);
  s.best = 999; storeSave(storage, s);
  const s2 = loadSave(storage);
  assert.equal(s2.best, 999);              // no second reset
  mem.set(SAVE_KEY, 'not json');
  assert.equal(loadSave(storage).best, 0);
});
test('dateKey format', () => {
  assert.match(dateKey(new Date(2026, 11, 26)), /^2026-12-26$/);
});
