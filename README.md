# Fruit Merge: Bazaar King

Drop-and-merge physics puzzle. Package `com.tanvir.fruitmerge`, version 1.0.0 (versionCode 1).
Capacitor 6 + Vite, portrait. Original desi fruit-bazaar theme, original synthesized
music/SFX (tools/make_audio.py), original canvas fruit art (src/fruits.js).

## Features
Home (PLAY / Daily Challenge / How to Play / Evolution / Settings / best score),
physics drop-and-merge with combo + particles, next-fruit preview, danger line with
2.5s grace, revive (rewarded ad or 100 coins), pause/restart/home, date-seeded Daily
Challenge (+150 coins), coins + Remove/Shake/Bomb power-ups (coins or rewarded ad,
granted only on completed reward), localStorage save (`fruit-merge-save-v1`),
music/SFX/haptics settings, music silenced for ads/background.

## Ads — Unity Ads ONLY (no other network)
`src/ads.js` holds the ONE config constant:

```js
export const UNITY_GAME_ID = 'TODO_UNITY_GAME_ID'; // <-- paste real Game ID here
```

Until a numeric Game ID is pasted, ads fail safe (disabled, no fake rewards).
Placements (create these exact names in the Unity dashboard, Android):
`BP_Banner_Android` (Banner), `BP_Rewarded_Android` (Rewarded),
`BP_Interstitial_Android` (Interstitial).
`initAds()` is called in the startup path at the bottom of `src/main.js`.
Banner: home/menu screens with 15s no-fill retry. Rewarded: revive + power-ups,
preloaded. Interstitial: Play Again/Home after game over, every 2nd finished game,
90s minimum gap, skipped if a rewarded was watched that game.

## Build
```
npm install ./plugins/unity-ads && npm install
npm run build
npx cap sync android
```
GitHub Actions: `.github/workflows/release.yml` (workflow_dispatch, version input
default 1.0.0; fixed signing keystore in `signing/`, APK published to a GitHub
Release as `FruitMerge-v<version>.apk`). Suggested repo name: `fruit-merge`.

## Tests / verification
`node --test test/logic.test.mjs` (8 tests). Screenshots in `screenshots/`
(home, gameplay with merge, pause, settings, evolution, game over) at 420×740.

## Privacy
`privacy.html` (also copied to `public/privacy.html` → `dist/privacy.html`),
ready to host (e.g. GitHub Pages) for store listings.

Publish gate: Tanvir tests the APK first; publish only after his OK.

## v1.1.0 (2026-12-26)
AI art (logo/background/fruit sprites/icon), 50 timed levels, daily tasks, daily check-in, rewarded free coins, banner watchdog + reserved space, tall-phone canvas fix, score rebalance (old best resets, coins preserved). Unity Game ID 800559862. Publish only after Tanvir tests and OKs.

## v1.1.1 (2026-12-26)
Final publish build: Settings banner-status debug line removed, version bump only. Tanvir approved publishing (itch.io + CrazyGames) and Fruit Merge replaces Sheru Bhai in Tanvir Games reel rotation.
