// Fruit Merge: Bazaar King — pure game logic (unit-testable, no DOM).
export const FRUITS = [
  { name: 'Litchi',     r: 16, body: '#e5484d', dark: '#b02a30', light: '#ff8a7a' },
  { name: 'Strawberry', r: 21, body: '#f43f5e', dark: '#be123c', light: '#fda4af' },
  { name: 'Lemon',      r: 26, body: '#facc15', dark: '#ca8a04', light: '#fef08a' },
  { name: 'Orange',     r: 32, body: '#fb923c', dark: '#ea580c', light: '#fed7aa' },
  { name: 'Apple',      r: 38, body: '#dc2626', dark: '#991b1b', light: '#fca5a5' },
  { name: 'Guava',      r: 45, body: '#a3c14a', dark: '#6b8e23', light: '#d9e8a3' },
  { name: 'Mango',      r: 53, body: '#f59e0b', dark: '#d97706', light: '#fde68a' },
  { name: 'Pineapple',  r: 61, body: '#eab308', dark: '#a16207', light: '#fef9c3' },
  { name: 'Coconut',    r: 70, body: '#92600f', dark: '#5f3d08', light: '#c98f3d' },
  { name: 'Jackfruit',  r: 80, body: '#84a81c', dark: '#4d6b0d', light: '#c4e06a' },
  { name: 'Watermelon', r: 92, body: '#16a34a', dark: '#14532d', light: '#86efac' },
];
export const MERGE_SCORE = [10, 20, 40, 70, 110, 160, 220, 290, 370, 460, 600];
export const SPAWN_TIERS = 5;                       // drop only Litchi..Apple
export const SPAWN_WEIGHTS = [30, 28, 22, 13, 7];
export const POWERUPS = {
  remove: { name: 'Remove', cost: 50 },
  shake:  { name: 'Shake',  cost: 40 },
  bomb:   { name: 'Bomb',   cost: 80 },
};
export const REVIVE_COIN_COST = 100;
export const DAILY_BONUS_COINS = 150;

export function mergeResult(tier) {
  if (tier < 0 || tier >= FRUITS.length - 1) return null; // watermelon = final
  return { tier: tier + 1, score: MERGE_SCORE[tier + 1] };
}
export function comboBonus(combo) { return combo >= 2 ? (combo - 1) * 15 : 0; }
export function coinsForScore(score) { return Math.floor(score / 100); }

export function pickSpawnTier(rand = Math.random) {
  const total = SPAWN_WEIGHTS.reduce((a, b) => a + b, 0);
  let x = rand() * total;
  for (let i = 0; i < SPAWN_WEIGHTS.length; i++) { x -= SPAWN_WEIGHTS[i]; if (x < 0) return i; }
  return 0;
}

// Deterministic daily challenge from the local date string YYYY-MM-DD.
export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function seedFrom(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return ((h >>> 0) % 10000) / 10000; };
}
export function dailyChallenge(key = dateKey()) {
  const rnd = seedFrom('fruit-merge-' + key);
  if (rnd() < 0.5) {
    const target = 800 + Math.floor(rnd() * 13) * 100;      // 800..2000
    return { key, type: 'score', target, label: `Score ${target.toLocaleString()} in one game` };
  }
  const tier = 6 + Math.floor(rnd() * 4);                    // Mango..Jackfruit
  return { key, type: 'fruit', target: tier, label: `Create a ${FRUITS[tier].name}` };
}

export const SAVE_KEY = 'fruit-merge-save-v1';
export function defaultSave() {
  return {
    best: 0, coins: 120, games: 0, merges: 0, bestTier: 0,
    powerups: { remove: 1, shake: 1, bomb: 1 },
    settings: { music: true, sfx: true, haptics: true },
    daily: { key: '', progress: 0, done: false, claimed: false },
  };
}
export function loadSave(storage) {
  const base = defaultSave();
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return base;
    const s = JSON.parse(raw);
    return {
      ...base, ...s,
      powerups: { ...base.powerups, ...(s.powerups || {}) },
      settings: { ...base.settings, ...(s.settings || {}) },
      daily: { ...base.daily, ...(s.daily || {}) },
    };
  } catch { return base; }
}
export function storeSave(storage, save) {
  try { storage.setItem(SAVE_KEY, JSON.stringify(save)); } catch {}
}
// Returns true the moment the daily challenge becomes complete.
export function noteDailyProgress(save, challenge, runScore, runBestTier) {
  if (save.daily.key !== challenge.key) save.daily = { key: challenge.key, progress: 0, done: false, claimed: false };
  const value = challenge.type === 'score' ? runScore : runBestTier;
  if (value > save.daily.progress) save.daily.progress = value;
  if (!save.daily.done && save.daily.progress >= challenge.target) { save.daily.done = true; return true; }
  return false;
}
