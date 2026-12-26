// Fruit Merge: Bazaar King — pure game logic (unit-testable, no DOM).
export const FRUITS = [
  { name: 'Litchi',     r: 16, body: '#e5484d', dark: '#b02a30', light: '#ff8a7a', sprite: '00-litchi' },
  { name: 'Strawberry', r: 21, body: '#f43f5e', dark: '#be123c', light: '#fda4af', sprite: '01-strawberry' },
  { name: 'Lemon',      r: 26, body: '#facc15', dark: '#ca8a04', light: '#fef08a', sprite: '02-lemon' },
  { name: 'Orange',     r: 32, body: '#fb923c', dark: '#ea580c', light: '#fed7aa', sprite: '03-orange' },
  { name: 'Apple',      r: 38, body: '#dc2626', dark: '#991b1b', light: '#fca5a5', sprite: '04-apple' },
  { name: 'Guava',      r: 45, body: '#a3c14a', dark: '#6b8e23', light: '#d9e8a3', sprite: '05-guava' },
  { name: 'Mango',      r: 53, body: '#f59e0b', dark: '#d97706', light: '#fde68a', sprite: '06-mango' },
  { name: 'Pineapple',  r: 61, body: '#eab308', dark: '#a16207', light: '#fef9c3', sprite: '07-pineapple' },
  { name: 'Coconut',    r: 70, body: '#92600f', dark: '#5f3d08', light: '#c98f3d', sprite: '08-coconut' },
  { name: 'Jackfruit',  r: 80, body: '#84a81c', dark: '#4d6b0d', light: '#c4e06a', sprite: '09-jackfruit' },
  { name: 'Watermelon', r: 92, body: '#16a34a', dark: '#14532d', light: '#86efac', sprite: '10-watermelon' },
];
// v1.1.0 score rebalance (v1.0.0 scores were inflated: best 85,740).
export const MERGE_SCORE = [2, 4, 7, 11, 16, 22, 30, 40, 52, 68, 90];
export const SPAWN_TIERS = 6;                       // classic drops Litchi..Guava
export const SPAWN_WEIGHTS = [26, 25, 21, 14, 9, 5];
export const POWERUPS = {
  remove: { name: 'Remove', cost: 50 },
  shake:  { name: 'Shake',  cost: 40 },
  bomb:   { name: 'Bomb',   cost: 80 },
};
export const REVIVE_COIN_COST = 100;
export const DAILY_BONUS_COINS = 150;
export const FREE_COINS_AMOUNT = 100;
export const FREE_COINS_DAILY_CAP = 5;
export const EXTRA_TIME_SECONDS = 15;

export function mergeResult(tier) {
  if (tier < 0 || tier >= FRUITS.length - 1) return null; // watermelon = final
  return { tier: tier + 1, score: MERGE_SCORE[tier + 1] };
}
export function comboBonus(combo) { return combo >= 2 ? (combo - 1) * 2 : 0; }
export function coinsForScore(score) { return Math.floor(score / 25); }

export function pickSpawnTier(rand = Math.random, weights = SPAWN_WEIGHTS) {
  const total = weights.reduce((a, b) => a + b, 0);
  let x = rand() * total;
  for (let i = 0; i < weights.length; i++) { x -= weights[i]; if (x < 0) return i; }
  return 0;
}

/* ---------------- levels (timed target-fruit mode) ---------------- */
export const LEVEL_COUNT = 50;
const BASE_TIME = { 2: 20, 3: 25, 4: 32, 5: 42, 6: 50, 7: 65, 8: 80, 9: 100, 10: 125 };
// Prefill = helpful fruits already in the crate. Value in litchi units
// (tier t = 2^t). Full prefill holds ~112% of the target's value arranged
// so the player must still merge it together; later rounds remove pieces.
function prefillFor(target, round) {
  const full = [target - 1, target - 2, target - 3, target - 3, target - 4, target - 4]
    .filter(t => t >= 0);
  const remove = Math.min(round, full.length - 2);   // keep at least 2 helpers
  return full.slice(0, full.length - remove);
}
export function levelConfig(n) {
  n = Math.max(1, Math.min(LEVEL_COUNT, Math.floor(n)));
  let target, round = 0;
  if (n <= 5) target = n + 1;                        // L1 Lemon .. L5 Mango
  else { target = 6 + ((n - 6) % 5); round = Math.floor((n - 6) / 5); }
  const time = Math.max(Math.round(BASE_TIME[target] * 0.55),
    BASE_TIME[target] - round * 4);
  const prefill = prefillFor(target, round);
  // Spawn weights biased to tiers that build toward the target.
  const maxSpawn = Math.min(5, target - 1);
  const weights = [];
  for (let t = 0; t <= maxSpawn; t++)
    weights.push(t === maxSpawn ? 26 : t === maxSpawn - 1 ? 24 : 16 - t * 2);
  return { n, target, time, prefill, weights, round,
    coins: 20 + target * 5 };
}
// Drops a player must still make, roughly: material shortfall / avg spawn
// value, at least a few drops to trigger the merge chain.
export function levelDropsNeeded(cfg) {
  const have = cfg.prefill.reduce((a, t) => a + 2 ** t, 0);
  const need = Math.max(0, 2 ** cfg.target - have);
  const totalW = cfg.weights.reduce((a, b) => a + b, 0);
  const avgSpawn = cfg.weights.reduce((a, w, t) => a + w * 2 ** t, 0) / totalW;
  return Math.max(3, Math.ceil(need / avgSpawn) + 3);
}
export function starsForTime(timeLeft, timeTotal) {
  const f = timeTotal > 0 ? timeLeft / timeTotal : 0;
  return f >= 0.4 ? 3 : f >= 0.2 ? 2 : 1;
}

/* ---------------- dates / daily systems ---------------- */
export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function seedFrom(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return ((h >>> 0) % 10000) / 10000; };
}
export function daysBetween(keyA, keyB) {
  const [ay, am, ad] = keyA.split('-').map(Number);
  const [by, bm, bd] = keyB.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}
// Kept for save compatibility; daily challenge UI replaced by daily tasks.
export function dailyChallenge(key = dateKey()) {
  const rnd = seedFrom('fruit-merge-' + key);
  if (rnd() < 0.5) {
    const target = 300 + Math.floor(rnd() * 9) * 50;      // 300..700 (new scoring)
    return { key, type: 'score', target, label: `Score ${target.toLocaleString()} in one game` };
  }
  const tier = 6 + Math.floor(rnd() * 4);
  return { key, type: 'fruit', target: tier, label: `Create a ${FRUITS[tier].name}` };
}

export const TASK_POOL = [
  { id: 'merges',   label: t => `Merge ${t} fruits`,            targets: [20, 30, 40],    reward: 60 },
  { id: 'levels',   label: t => `Finish ${t} levels`,          targets: [2, 3],          reward: 80 },
  { id: 'classic',  label: t => `Score ${t} in Classic`,       targets: [200, 300, 400], reward: 70 },
  { id: 'drops',    label: t => `Drop ${t} fruits`,            targets: [40, 60],        reward: 50 },
  { id: 'powerup',  label: t => `Use ${t} power-up${t > 1 ? 's' : ''}`, targets: [1, 2], reward: 50 },
  { id: 'bigtier',  label: t => `Create a ${FRUITS[t].name}`,  targets: [6, 7, 8],       reward: 90 },
  { id: 'combo',    label: t => `Reach a ×${t} combo`,         targets: [3, 4],          reward: 70 },
];
export function dailyTasks(key = dateKey()) {
  const rnd = seedFrom('fruit-merge-tasks-' + key);
  const pool = TASK_POOL.slice();
  const picked = [];
  while (picked.length < 3 && pool.length) {
    const i = Math.floor(rnd() * pool.length);
    const def = pool.splice(i, 1)[0];
    const target = def.targets[Math.floor(rnd() * def.targets.length)];
    picked.push({ id: def.id, target, reward: def.reward, label: def.label(target) });
  }
  return picked;
}
export function emptyTaskProgress() {
  return { merges: 0, levels: 0, classic: 0, drops: 0, powerups: 0, bigtier: 0, combo: 0 };
}
export function taskProgressValue(progress, task) {
  if (task.id === 'powerup') return progress.powerups;
  return progress[task.id] || 0;
}

export const CHECKIN_REWARDS = [50, 60, 80, 100, 130, 170, 300]; // day 1..7
// Returns {available, day (1..7 to claim), reward} for today.
export function checkinState(save, today = dateKey()) {
  const c = save.checkin;
  if (c.claimedKey === today) return { available: false, day: c.day, reward: 0 };
  let day;
  if (!c.claimedKey) day = 1;
  else if (daysBetween(c.claimedKey, today) === 1) day = c.day >= 7 ? 1 : c.day + 1;
  else day = 1;                                     // missed a day: streak resets
  return { available: true, day, reward: CHECKIN_REWARDS[day - 1] };
}
export function claimCheckin(save, today = dateKey()) {
  const st = checkinState(save, today);
  if (!st.available) return null;
  save.checkin = { claimedKey: today, day: st.day };
  save.coins += st.reward;
  let powerup = null;
  if (st.day === 7) { save.powerups.bomb++; powerup = 'bomb'; }
  return { ...st, powerup };
}
export function freeCoinsLeft(save, today = dateKey()) {
  if (save.freeCoins.key !== today) return FREE_COINS_DAILY_CAP;
  return Math.max(0, FREE_COINS_DAILY_CAP - save.freeCoins.count);
}
export function grantFreeCoins(save, today = dateKey()) {
  if (save.freeCoins.key !== today) save.freeCoins = { key: today, count: 0 };
  if (save.freeCoins.count >= FREE_COINS_DAILY_CAP) return 0;
  save.freeCoins.count++;
  save.coins += FREE_COINS_AMOUNT;
  return FREE_COINS_AMOUNT;
}

/* ---------------- save ---------------- */
export const SAVE_KEY = 'fruit-merge-save-v1';
export function defaultSave() {
  return {
    version: 2, best: 0, coins: 120, games: 0, merges: 0, bestTier: 0,
    powerups: { remove: 1, shake: 1, bomb: 1 },
    settings: { music: true, sfx: true, haptics: true },
    daily: { key: '', progress: 0, done: false, claimed: false },
    levels: { unlocked: 1, stars: {} },
    tasks: { key: '', progress: emptyTaskProgress(), claimed: [] },
    checkin: { claimedKey: '', day: 0 },
    freeCoins: { key: '', count: 0 },
  };
}
export function loadSave(storage) {
  const base = defaultSave();
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return base;
    const s = JSON.parse(raw);
    const out = {
      ...base, ...s,
      powerups: { ...base.powerups, ...(s.powerups || {}) },
      settings: { ...base.settings, ...(s.settings || {}) },
      daily: { ...base.daily, ...(s.daily || {}) },
      levels: { ...base.levels, ...(s.levels || {}),
        stars: { ...((s.levels || {}).stars || {}) } },
      tasks: { ...base.tasks, ...(s.tasks || {}),
        progress: { ...emptyTaskProgress(), ...((s.tasks || {}).progress || {}) },
        claimed: Array.isArray((s.tasks || {}).claimed) ? s.tasks.claimed : [] },
      checkin: { ...base.checkin, ...(s.checkin || {}) },
      freeCoins: { ...base.freeCoins, ...(s.freeCoins || {}) },
    };
    // v1.0.0 -> v1.1.0 migration: scoring rebalanced, old inflated best
    // (e.g. 85,740) would look broken next to new scores. Reset best only;
    // coins, power-ups and everything else are preserved.
    if (!s.version || s.version < 2) { out.best = 0; out.version = 2; }
    return out;
  } catch { return base; }
}
export function storeSave(storage, save) {
  try { storage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {}
}
export function noteDailyProgress(save, challenge, runScore, runBestTier) {
  if (save.daily.key !== challenge.key) save.daily = { key: challenge.key, progress: 0, done: false, claimed: false };
  const value = challenge.type === 'score' ? runScore : runBestTier;
  if (value > save.daily.progress) save.daily.progress = value;
  if (!save.daily.done && save.daily.progress >= challenge.target) { save.daily.done = true; return true; }
  return false;
}
// Roll daily task progress to today if needed. Returns today's tasks.
export function ensureTodayTasks(save, today = dateKey()) {
  if (save.tasks.key !== today)
    save.tasks = { key: today, progress: emptyTaskProgress(), claimed: [] };
  return dailyTasks(today);
}
