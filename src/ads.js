// Fruit Merge: Bazaar King — Unity Ads ONLY. No other ad network.
// Music/SFX silenced for every video ad, resumed after.
// Banner: home/menu screens, retry on no-fill. Rewarded: revive + power-ups,
// granted ONLY on SDK COMPLETED, next preloaded after each show.
// Interstitial: game-over restart/home, frequency-capped. Web: safe no-op.
//
// >>> PARENT: after creating the Unity project, paste the real Android
// >>> Game ID into UNITY_GAME_ID below (the ONLY place it lives).
import { audio } from './audio.js';

export const UNITY_GAME_ID = '800559862'; // Fruit Merge: Bazaar King (Unity project 2bbd57a1-449a-46a7-91df-2bcc3d66797f)
const TEST_MODE = false;
export const PLACEMENTS = {
  banner: 'BP_Banner_Android',
  rewarded: 'BP_Rewarded_Android',
  interstitial: 'BP_Interstitial_Android',
};
const BANNER_SCREENS = new Set(['home', 'settings', 'evolution', 'howto', 'gameover']);
const INTERSTITIAL_MIN_GAP_MS = 90000;
const INTERSTITIAL_EVERY_GAMES = 2;

let plugin = null, native = false, initialized = false, initPromise = null, attempts = 0;
let ready = { rewarded: false, interstitial: false };
let bannerWanted = false, bannerState = 'idle', bannerRetryTimer = null;
let gamesFinished = 0, lastInterstitialAt = 0, rewardedThisGame = false;
const listeners = [];

const idReady = () => /^\d+$/.test(UNITY_GAME_ID);
function detect() {
  try {
    const c = window.Capacitor; if (!c) return null;
    const isN = typeof c.isNativePlatform === 'function'
      ? c.isNativePlatform() : (c.platform && c.platform !== 'web');
    if (!isN) return null;
    if (typeof c.isPluginAvailable === 'function' && !c.isPluginAvailable('UnityAds')) return null;
    return (c.Plugins && c.Plugins.UnityAds) || null;
  } catch { return null; }
}
function refresh() {
  try {
    const c = window.Capacitor;
    native = !!c && (typeof c.isNativePlatform === 'function'
      ? c.isNativePlatform() : (c.platform && c.platform !== 'web'));
  } catch {}
  plugin = detect();
  return native;
}
function emit() { listeners.slice().forEach(f => { try { f(); } catch {} }); }
async function showVideoAd(placementId) {
  audio.silenceForAd();
  try { return await plugin.showAd({ placementId }); }
  finally { audio.resumeAfterAd(); }
}
function preload(k) {
  if (!native || !initialized || !plugin) return;
  plugin.loadAd({ placementId: PLACEMENTS[k] })
    .then(() => { ready[k] = true; emit(); })
    .catch(() => {
      ready[k] = false; emit();
      setTimeout(() => { if (native && initialized && !ready[k]) preload(k); }, 15000);
    });
}
let wired = false;
function wire() {
  if (wired || !plugin || !plugin.addListener) return; wired = true;
  plugin.addListener('initialized', () => onInit());
  plugin.addListener('adLoaded', d => {
    if (!d) return;
    if (d.placementId === PLACEMENTS.rewarded) ready.rewarded = true;
    if (d.placementId === PLACEMENTS.interstitial) ready.interstitial = true;
    emit();
  });
  plugin.addListener('bannerLoaded', () => { bannerState = 'shown'; clearTimeout(bannerRetryTimer); emit(); });
  plugin.addListener('bannerShown', () => { bannerState = 'shown'; emit(); });
  plugin.addListener('bannerFailedToLoad', () => { bannerState = 'failed'; scheduleBannerRetry(); emit(); });
  plugin.addListener('adFailedToLoad', d => {
    if (!d) return;
    if (d.placementId === PLACEMENTS.rewarded) ready.rewarded = false;
    if (d.placementId === PLACEMENTS.interstitial) ready.interstitial = false;
    emit();
  });
}
function scheduleBannerRetry() {
  clearTimeout(bannerRetryTimer);
  bannerRetryTimer = setTimeout(() => {
    if (bannerWanted && initialized && bannerState !== 'shown') applyBanner();
  }, 15000);
}
function applyBanner() {
  if (!native || !plugin || !idReady()) return;
  if (bannerWanted && initialized && bannerState !== 'shown' && bannerState !== 'loading') {
    bannerState = 'loading'; emit();
    plugin.showBanner({ placementId: PLACEMENTS.banner })
      .then(() => { if (bannerState === 'loading') bannerState = 'shown'; emit(); })
      .catch(() => { bannerState = 'failed'; scheduleBannerRetry(); emit(); });
  } else if (!bannerWanted && (bannerState === 'shown' || bannerState === 'loading')) {
    bannerState = 'hidden'; clearTimeout(bannerRetryTimer);
    try { plugin.hideBanner(); } catch {}
    emit();
  }
}
function onInit() {
  if (initialized) return; initialized = true; attempts = 0;
  preload('rewarded'); preload('interstitial'); applyBanner(); emit();
}
export function initAds() {
  refresh();
  if (!idReady()) {
    console.warn('[FruitMerge] Unity Game ID not set yet — ads safely disabled');
    return Promise.resolve(false);
  }
  if (!native) return Promise.resolve(false);
  if (!plugin) {
    if (attempts < 5) { attempts++; setTimeout(() => { initPromise = null; initAds(); }, 5000 * attempts); }
    return Promise.resolve(false);
  }
  if (initialized) return Promise.resolve(true);
  if (initPromise) return initPromise;
  wire();
  let p;
  try { p = plugin.initialize({ gameId: UNITY_GAME_ID, testMode: TEST_MODE }); }
  catch (e) { p = Promise.reject(e); }
  const timed = Promise.race([Promise.resolve(p),
    new Promise((_, rej) => setTimeout(() => rej(new Error('init timeout')), 15000))]);
  initPromise = timed.then(() => { initPromise = null; onInit(); return true; })
    .catch(err => {
      console.warn('[FruitMerge] Unity Ads init failed', err);
      initPromise = null; attempts++;
      setTimeout(() => { if (!initialized) initAds(); },
        Math.min(60000, 5000 * Math.pow(2, attempts - 1)));
      return false;
    });
  return initPromise;
}
export function adsOnScreen(name) {
  bannerWanted = BANNER_SCREENS.has(name);
  refresh(); applyBanner();
  if (native && !initialized && !initPromise) initAds();
}
export function onAdsChange(fn) { if (typeof fn === 'function') listeners.push(fn); }
export function rewardedReady() { return !!(native && initialized && ready.rewarded); }
export function adsConfigured() { return idReady(); }
// Returns true ONLY when the SDK reports the reward completed.
export async function showRewarded() {
  if (!rewardedReady()) return false;
  ready.rewarded = false; emit();
  try {
    const r = await showVideoAd(PLACEMENTS.rewarded);
    const done = !!(r && r.completed);
    if (done) rewardedThisGame = true;
    preload('rewarded');
    return done;
  } catch { preload('rewarded'); return false; }
}
export function noteGameFinished() { rewardedThisGame = false; return ++gamesFinished; }
export async function maybeShowInterstitial() {
  if (!native || !initialized || !ready.interstitial) return false;
  if (gamesFinished < INTERSTITIAL_EVERY_GAMES || gamesFinished % INTERSTITIAL_EVERY_GAMES !== 0) return false;
  if (rewardedThisGame || Date.now() - lastInterstitialAt < INTERSTITIAL_MIN_GAP_MS) return false;
  ready.interstitial = false; emit();
  try {
    const r = await showVideoAd(PLACEMENTS.interstitial);
    lastInterstitialAt = Date.now(); preload('interstitial');
    return !!(r && r.completed);
  } catch { preload('interstitial'); return false; }
}
