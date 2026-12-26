// Fruit Merge: Bazaar King v1.1.0 — levels (timed target), classic mode,
// daily tasks, daily check-in, rewarded free coins, AI art sprites/background.
import { FRUITS, MERGE_SCORE, POWERUPS, REVIVE_COIN_COST, FREE_COINS_AMOUNT,
  EXTRA_TIME_SECONDS, LEVEL_COUNT, levelConfig, starsForTime,
  mergeResult, comboBonus, coinsForScore, pickSpawnTier, dateKey,
  loadSave, storeSave, ensureTodayTasks, taskProgressValue,
  CHECKIN_REWARDS, checkinState, claimCheckin, freeCoinsLeft,
  grantFreeCoins } from './game-logic.js';
import { drawFruit, fruitSpriteUrl } from './fruits.js';
import { audio } from './audio.js';
import { initAds, adsOnScreen, showRewarded, rewardedReady,
  noteGameFinished, maybeShowInterstitial, onAdsChange, bannerStatus } from './ads.js';

const $ = id => document.getElementById(id);
const W = 420;
let H = 740;
const BOX = { left: 18, right: 402, floor: 648, danger: 200, dropY: 162 };
const GRAV = 1900;

const save = loadSave(localStorage);
let todayTasks = ensureTodayTasks(save, dateKey());

let screen = 'home';           // home|levels|tasks|game|pause|gameover|levelwin|levelfail
let modal = null;              // settings|howto|evolution|getPower|checkin
let mode = 'classic';          // classic | level
let level = null;              // levelConfig for current level run
let timeLeft = 0, lastWholeSecond = -1, extraTimeUsed = false, levelDone = false;
let winDelay = -1;
let fruits = [], particles = [], popups = [];
let score = 0, runBestTier = 0, combo = 0, comboTimer = 0;
let currentTier = pickSpawnTier(), nextTier = pickSpawnTier();
let dropX = W / 2, dropCooldown = 0, dangerTimer = 0, revived = false;
let targeting = null;
let shakeT = 0, elapsed = 0, nextId = 1, gameCounted = false;
let audioStarted = false, checkinPopupShown = false;

const canvas = $('game'), ctx = canvas.getContext('2d');
const bgImg = new Image(); bgImg.src = 'assets/bg-bazaar.jpg';

function resize() {
  const stage = $('stage');
  const sw = stage.clientWidth || window.innerWidth;
  const sh = stage.clientHeight || window.innerHeight;
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  canvas.width = Math.round(sw * dpr);
  canvas.height = Math.round(sh * dpr);
  H = Math.max(660, Math.min(1000, Math.round(W * sh / sw)));
  BOX.floor = H - 94;
  BOX.danger = 202;
  BOX.dropY = 164;
  for (const f of fruits) {
    f.x = Math.max(BOX.left + f.r, Math.min(BOX.right - f.r, f.x));
    f.y = Math.min(BOX.floor - f.r, f.y);
  }
}
window.addEventListener('resize', resize);

function persist() { storeSave(localStorage, save); }
function article(name) { return /^[AEIOU]/.test(name) ? 'an' : 'a'; }
function haptic(ms = 18) {
  if (!save.settings.haptics) return;
  try {
    const Haptics = window.Capacitor?.Plugins?.Haptics;
    if (Haptics?.impact) Haptics.impact({ style: 'LIGHT' });
    else if (navigator.vibrate) navigator.vibrate(ms);
  } catch {}
}
let toastTimer = null;
function toast(msg, ms = 2400) {
  const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
}
function ensureAudio() {
  if (!audioStarted) { audioStarted = true; audio.configure(save.settings); audio.init(); }
  audio.startMusic();
}

/* ---------------- daily tasks tracking ---------------- */
function bumpTask(id, amount = 1, isMax = false) {
  todayTasks = ensureTodayTasks(save, dateKey());
  const p = save.tasks.progress;
  if (isMax) { if (amount <= (p[id] || 0)) return; p[id] = amount; }
  else p[id] = (p[id] || 0) + amount;
  persist(); refreshBadges();
}
function claimableTasks() {
  todayTasks = ensureTodayTasks(save, dateKey());
  return todayTasks.filter(t =>
    taskProgressValue(save.tasks.progress, t) >= t.target &&
    !save.tasks.claimed.includes(t.id));
}
function refreshBadges() {
  $('tasksBadge').classList.toggle('hidden', claimableTasks().length === 0);
  $('checkinBadge').classList.toggle('hidden', !checkinState(save, dateKey()).available);
}

/* ---------------- screens ---------------- */
const OVERLAYS = ['home', 'levels', 'tasks', 'pause', 'settings', 'howto',
  'evolution', 'getPower', 'checkin', 'gameover', 'levelwin', 'levelfail'];
function show(id) {
  for (const o of OVERLAYS) $(o).classList.toggle('hidden', o !== id);
  $('hud').classList.toggle('hidden',
    !(screen === 'game' || screen === 'pause' || screen === 'levelwin' || screen === 'levelfail'));
}
function goHome() {
  screen = 'home'; modal = null; targeting = null;
  refreshHome(); show('home'); adsOnScreen('home');
}
function openScreen(id) {
  screen = id; modal = null;
  if (id === 'levels') buildLevels();
  if (id === 'tasks') buildTasks();
  show(id); adsOnScreen(id);
}
function openModal(id) {
  modal = id; show(id);
  adsOnScreen(id === 'getPower' ? 'game' : id);
}
function closeModal() {
  modal = null;
  if (screen === 'game') { show(null); adsOnScreen('game'); }
  else if (screen === 'pause') { show('pause'); adsOnScreen('pause'); }
  else if (['gameover', 'levelwin', 'levelfail', 'levels', 'tasks'].includes(screen)) {
    show(screen); adsOnScreen(screen);
  } else goHome();
}
function refreshFreeCoinsBtns() {
  const left = freeCoinsLeft(save, dateKey());
  for (const id of ['freeCoinsBtn', 'freeCoinsBtn2']) {
    const b = $(id);
    b.disabled = left <= 0;
    b.textContent = left > 0
      ? `▶ Free Coins +${FREE_COINS_AMOUNT} · ${left} left`
      : 'Free Coins done today';
  }
}
function refreshHome() {
  $('coinsHome').textContent = save.coins;
  $('homeBest').textContent =
    `⭐ Level ${Math.min(save.levels.unlocked, LEVEL_COUNT)}/${LEVEL_COUNT}` +
    ` · 🏆 ${save.best.toLocaleString()} · ${FRUITS[save.bestTier].name}`;
  refreshFreeCoinsBtns(); refreshBadges();
}
function refreshHud() {
  $('score').textContent = score.toLocaleString();
  const bestLabel = $('bestBox').querySelector('small');
  if (mode === 'level' && level) {
    bestLabel.textContent = 'LEVEL';
    $('best').textContent = level.n;
  } else {
    bestLabel.textContent = 'BEST';
    $('best').textContent = Math.max(save.best, score).toLocaleString();
  }
  $('coinsHud').textContent = save.coins;
  $('cntRemove').textContent = save.powerups.remove;
  $('cntShake').textContent = save.powerups.shake;
  $('cntBomb').textContent = save.powerups.bomb;
  for (const k of ['remove', 'shake', 'bomb'])
    $('pow' + k[0].toUpperCase() + k.slice(1)).classList.toggle('armed', targeting === k);
  if (mode === 'level' && level) {
    $('timerBar').classList.remove('hidden');
    const secs = Math.max(0, Math.ceil(timeLeft));
    $('timerText').textContent = `⏱ ${secs}`;
    $('timerFill').style.width =
      Math.max(0, Math.min(100, 100 * timeLeft / level.time)) + '%';
    $('timerBar').classList.toggle('low', timeLeft <= 5.5 && !levelDone);
    $('targetText').textContent = `Make: ${FRUITS[level.target].name}`;
  } else $('timerBar').classList.add('hidden');
  drawNext();
}
function drawNext() {
  const c = $('nextCanvas'), g = c.getContext('2d');
  g.clearRect(0, 0, 96, 96);
  const r = FRUITS[nextTier].r;
  drawFruit(g, 48, 50, nextTier, 0, Math.min(1.9, 40 / r));
}

/* ---------------- level select / tasks / check-in ---------------- */
function buildLevels() {
  $('coinsLevels').textContent = save.coins;
  const grid = $('levelGrid');
  grid.innerHTML = '';
  for (let n = 1; n <= LEVEL_COUNT; n++) {
    const cfg = levelConfig(n);
    const locked = n > save.levels.unlocked;
    const stars = save.levels.stars[n] || 0;
    const b = document.createElement('button');
    b.className = 'levelBtn' + (locked ? ' locked' : '') +
      (n === save.levels.unlocked ? ' current' : '');
    b.innerHTML = `<span class="lvNum">${locked ? '🔒' : n}</span>` +
      `<img src="${fruitSpriteUrl(cfg.target)}" alt="${FRUITS[cfg.target].name}">` +
      `<span class="lvTime">⏱ ${cfg.time}s</span>` +
      `<span class="lvStars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>`;
    b.addEventListener('click', () => {
      ensureAudio();
      if (locked) { toast(`🔒 Finish Level ${n - 1} first!`); return; }
      audio.play('button'); startLevel(n);
    });
    grid.appendChild(b);
  }
}
function buildTasks() {
  $('coinsTasks').textContent = save.coins;
  todayTasks = ensureTodayTasks(save, dateKey());
  const list = $('taskList');
  list.innerHTML = '';
  for (const t of todayTasks) {
    const prog = Math.min(taskProgressValue(save.tasks.progress, t), t.target);
    const claimed = save.tasks.claimed.includes(t.id);
    const card = document.createElement('div');
    card.className = 'taskCard';
    card.innerHTML =
      `<div class="taskTop"><span class="taskLabel">${t.label}</span>` +
      `<span class="taskReward">+${t.reward} coins</span></div>` +
      `<div class="taskTrack"><div class="taskFill" style="width:${100 * prog / t.target}%"></div></div>` +
      `<div class="taskBottom"><span class="taskProg">${prog} / ${t.target}</span></div>`;
    const btn = document.createElement('button');
    btn.className = 'claimBtn';
    btn.textContent = claimed ? '✓ Claimed' : prog >= t.target ? 'Claim' : 'In progress';
    btn.disabled = claimed || prog < t.target;
    btn.addEventListener('click', () => {
      ensureAudio();
      if (save.tasks.claimed.includes(t.id)) return;
      save.tasks.claimed.push(t.id);
      save.coins += t.reward; persist();
      audio.play('coin'); haptic(35);
      toast(`📋 Task done! +${t.reward} coins 🎉`);
      buildTasks(); refreshBadges(); refreshFreeCoinsBtns();
    });
    card.querySelector('.taskBottom').appendChild(btn);
    list.appendChild(card);
  }
  refreshFreeCoinsBtns();
}
function buildCheckin() {
  const st = checkinState(save, dateKey());
  const grid = $('checkinGrid');
  grid.innerHTML = '';
  CHECKIN_REWARDS.forEach((amt, i) => {
    const day = i + 1;
    const done = !st.available ? day <= save.checkin.day
      : day < st.day;
    const cell = document.createElement('div');
    cell.className = 'checkDay' + (done ? ' done' : '') +
      (st.available && day === st.day ? ' today' : '');
    cell.innerHTML = `<b>DAY ${day}</b><span class="amt">${done ? '✓' : amt}</span>` +
      `<small>${day === 7 ? 'coins + Bomb' : 'coins'}</small>`;
    grid.appendChild(cell);
  });
  const btn = $('claimCheckin');
  btn.disabled = !st.available;
  btn.textContent = st.available
    ? `Claim Day ${st.day} · +${st.reward} coins` : '✓ Claimed today — come back tomorrow';
}

/* ---------------- game flow ---------------- */
function spawnWeights() {
  return mode === 'level' && level ? level.weights : undefined;
}
function resetRun() {
  fruits = []; particles = []; popups = [];
  score = 0; runBestTier = 0; combo = 0; comboTimer = 0;
  currentTier = pickSpawnTier(Math.random, spawnWeights());
  nextTier = pickSpawnTier(Math.random, spawnWeights());
  dropX = W / 2; dropCooldown = 0; dangerTimer = 0; revived = false;
  targeting = null; gameCounted = false; levelDone = false; winDelay = -1;
  extraTimeUsed = false; lastWholeSecond = -1;
  screen = 'game'; modal = null;
}
function startClassic() {
  ensureAudio();
  mode = 'classic'; level = null;
  resetRun();
  show(null); refreshHud(); adsOnScreen('game');
}
function startLevel(n) {
  ensureAudio();
  mode = 'level'; level = levelConfig(n);
  timeLeft = level.time;
  resetRun();
  // Prefill helpful fruits along the crate floor, biggest in the middle,
  // same tiers kept apart so they don't auto-merge before play starts.
  const tiers = level.prefill.slice();
  const order = tiers.map((t, i) => ({ t, i }))
    .sort((a, b) => b.t - a.t);
  const slots = [0.5, 0.16, 0.84, 0.33, 0.67, 0.5];
  order.forEach(({ t }, k) => {
    const r = FRUITS[t].r;
    const x = Math.max(BOX.left + r, Math.min(BOX.right - r,
      BOX.left + (BOX.right - BOX.left) * slots[k % slots.length]));
    const f = addFruit(x, BOX.floor - r - (k === 5 ? r * 1.6 : 0), t);
    f.mergeCd = 0.8; f.scale = 1;
  });
  show(null); refreshHud(); adsOnScreen('game');
  toast(`⏱ Level ${level.n}: make ${article(FRUITS[level.target].name)} ${FRUITS[level.target].name} in ${level.time}s!`, 3200);
}
function addFruit(x, y, tier, vx = 0, vy = 0) {
  const f = { id: nextId++, x, y, vx, vy, tier, r: FRUITS[tier].r,
    angle: (Math.random() - 0.5) * 0.6, va: 0, age: 0, scale: 0.45, mergeCd: 0.12 };
  fruits.push(f);
  if (tier > runBestTier) runBestTier = tier;
  return f;
}
function dropFruit() {
  if (screen !== 'game' || modal || targeting || dropCooldown > 0 || levelDone) return;
  const r = FRUITS[currentTier].r;
  const x = Math.max(BOX.left + r, Math.min(BOX.right - r, dropX));
  addFruit(x, BOX.dropY, currentTier, 0, 60);
  audio.play('drop'); haptic(10);
  bumpTask('drops');
  currentTier = nextTier;
  nextTier = pickSpawnTier(Math.random, spawnWeights());
  dropCooldown = 0.5;
  refreshHud();
}
function noteProgress() {
  if (mode === 'classic') {
    if (score > save.best) save.best = score;
    bumpTask('classic', score, true);
  }
  persist(); refreshHud();
}
function finishRunCounted() {
  save.games++;
  if (!gameCounted) { gameCounted = true; noteGameFinished(); }
}
function gameOver() {   // classic overflow
  screen = 'gameover';
  const earned = coinsForScore(score);
  const isBest = score >= save.best && score > 0;
  if (score > save.best) save.best = score;
  if (runBestTier > save.bestTier) save.bestTier = runBestTier;
  save.coins += earned;
  finishRunCounted(); persist();
  audio.play('gameover'); haptic(60);
  $('finalScore').textContent = score.toLocaleString();
  $('finalInfo').innerHTML =
    `${isBest ? '🏆 <b>New best score!</b><br>' : `Best: ${save.best.toLocaleString()}<br>`}` +
    `Biggest fruit: <b>${FRUITS[runBestTier].name}</b> · Coins earned: <b>+${earned}</b>`;
  refreshReviveBtn();
  show('gameover'); adsOnScreen('gameover');
}
function winLevel() {
  screen = 'levelwin';
  const stars = starsForTime(timeLeft, level.time);
  const firstClear = !(save.levels.stars[level.n] > 0);
  const earned = firstClear ? level.coins + stars * 10 : 10;
  if (stars > (save.levels.stars[level.n] || 0)) save.levels.stars[level.n] = stars;
  if (level.n >= save.levels.unlocked && level.n < LEVEL_COUNT)
    save.levels.unlocked = level.n + 1;
  if (runBestTier > save.bestTier) save.bestTier = runBestTier;
  save.coins += earned;
  bumpTask('levels');
  finishRunCounted(); persist();
  audio.play('win'); haptic(60);
  $('winTitle').textContent = `LEVEL ${level.n} COMPLETE!`;
  $('winStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  $('winFruit').src = fruitSpriteUrl(level.target);
  $('winInfo').innerHTML =
    `You made ${article(FRUITS[level.target].name)} <b>${FRUITS[level.target].name}</b> with ` +
    `<b>${Math.ceil(timeLeft)}s</b> left!<br>Coins earned: <b>+${earned}</b>`;
  $('nextLevelBtn').textContent = level.n >= LEVEL_COUNT
    ? '🏆 All levels done!' : `▶ Next Level ${level.n + 1}`;
  $('nextLevelBtn').disabled = level.n >= LEVEL_COUNT;
  show('levelwin'); adsOnScreen('levelwin'); refreshBadges();
}
function failLevel(reason) {
  screen = 'levelfail';
  finishRunCounted(); persist();
  audio.play('gameover'); haptic(60);
  $('failTitle').textContent = reason === 'time' ? '⏱ TIME UP!' : 'CRATE FULL!';
  $('failFruit').src = fruitSpriteUrl(level.target);
  $('failInfo').innerHTML =
    `Level ${level.n}: make ${article(FRUITS[level.target].name)} <b>${FRUITS[level.target].name}</b> ` +
    `in <b>${level.time}s</b>.<br>Biggest you made: <b>${FRUITS[runBestTier].name}</b>`;
  refreshExtraTimeBtn();
  show('levelfail'); adsOnScreen('levelfail');
}
function refreshExtraTimeBtn() {
  const b = $('extraTimeBtn');
  if (extraTimeUsed) { b.disabled = true; b.textContent = 'Extra time used'; return; }
  b.disabled = !rewardedReady();
  b.textContent = rewardedReady()
    ? `▶ Watch ad · +${EXTRA_TIME_SECONDS} seconds`
    : '▶ Ad not ready yet';
}
function refreshReviveBtn() {
  const b = $('reviveBtn');
  if (revived) { b.disabled = true; b.textContent = 'Revive used'; return; }
  b.disabled = false;
  b.textContent = rewardedReady()
    ? '▶ Watch ad · Revive & clear top'
    : `♥ Revive · ${REVIVE_COIN_COST} coins`;
}
function clearTop() {
  const before = fruits.length;
  fruits = fruits.filter(f => f.y - f.r > BOX.danger + 110);
  if (fruits.length === before)
    fruits = fruits.slice().sort((a, b) => b.y - a.y).slice(6);
  dangerTimer = 0;
}
function doRevive() {
  revived = true;
  clearTop();
  screen = 'game'; modal = null;
  show(null); refreshHud(); adsOnScreen('game');
  toast('♥ Revived! The top of the crate is clear.');
}

/* ---------------- physics ---------------- */
function step(dt) {
  elapsed += dt;
  if (dropCooldown > 0) dropCooldown -= dt;
  if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) combo = 0; }
  if (shakeT > 0) shakeT -= dt;
  if (mode === 'level' && !levelDone) {
    timeLeft -= dt;
    const whole = Math.ceil(timeLeft);
    if (whole !== lastWholeSecond) {
      lastWholeSecond = whole;
      if (whole <= 5 && whole > 0) audio.play('select');
      refreshHud();
    }
    if (timeLeft <= 0) { timeLeft = 0; refreshHud(); failLevel('time'); return; }
  }
  if (winDelay > 0) {
    winDelay -= dt;
    if (winDelay <= 0) { winLevel(); return; }
  }
  const sub = 3, h = dt / sub;
  for (let s = 0; s < sub; s++) {
    for (const f of fruits) {
      f.age += h; if (f.mergeCd > 0) f.mergeCd -= h;
      f.scale += (1 - f.scale) * Math.min(1, h * 14);
      f.vy += GRAV * h;
      f.x += f.vx * h; f.y += f.vy * h; f.angle += f.va * h;
      f.vx *= 0.999; f.va *= 0.985;
      if (f.x < BOX.left + f.r) { f.x = BOX.left + f.r; f.vx = Math.abs(f.vx) * 0.35; f.va += f.vy * 0.0006; }
      if (f.x > BOX.right - f.r) { f.x = BOX.right - f.r; f.vx = -Math.abs(f.vx) * 0.35; f.va -= f.vy * 0.0006; }
      if (f.y > BOX.floor - f.r) {
        f.y = BOX.floor - f.r;
        if (f.vy > 60) f.vy = -f.vy * 0.16; else f.vy = 0;
        f.vx *= 0.86; f.va = f.va * 0.7 + (f.vx / Math.max(f.r, 1)) * 0.3;
      }
    }
    collide(h);
    if (screen !== 'game') return;
  }
  let danger = false;
  for (const f of fruits) {
    if (f.age > 1.1 && f.y - f.r < BOX.danger && Math.hypot(f.vx, f.vy) < 170) {
      danger = true; break;
    }
  }
  if (danger && !levelDone) {
    dangerTimer += dt;
    if (dangerTimer > 2.2 && screen === 'game') {
      if (mode === 'level') failLevel('overflow'); else gameOver();
      return;
    }
  } else dangerTimer = Math.max(0, dangerTimer - dt * 2.2);
  for (const p of particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt;
  }
  particles = particles.filter(p => p.life > 0);
  for (const p of popups) { p.life -= dt; p.y -= 46 * dt; }
  popups = popups.filter(p => p.life > 0);
}
function collide(h) {
  for (let i = 0; i < fruits.length; i++) {
    for (let j = i + 1; j < fruits.length; j++) {
      const a = fruits[i], b = fruits[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const min = a.r + b.r, d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, overlap = min - d;
      if (a.tier === b.tier && a.mergeCd <= 0 && b.mergeCd <= 0) {
        mergeFruits(a, b);
        return collide(h);
      }
      const total = a.r * a.r + b.r * b.r;
      const pushA = overlap * (b.r * b.r / total), pushB = overlap * (a.r * a.r / total);
      a.x -= nx * pushA; a.y -= ny * pushA;
      b.x += nx * pushB; b.y += ny * pushB;
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const vn = rvx * nx + rvy * ny;
      if (vn < 0) {
        const rest = vn < -160 ? 0.22 : 0.02;
        const imp = -(1 + rest) * vn / 2;
        a.vx -= imp * nx; a.vy -= imp * ny;
        b.vx += imp * nx; b.vy += imp * ny;
        const tx = -ny, ty = nx, vt = rvx * tx + rvy * ty;
        a.vx += vt * tx * 0.06; a.vy += vt * ty * 0.06;
        b.vx -= vt * tx * 0.06; b.vy -= vt * ty * 0.06;
        a.va -= vt * 0.0012; b.va += vt * 0.0012;
      }
    }
  }
}
function mergeFruits(a, b) {
  const res = mergeResult(a.tier);
  fruits = fruits.filter(f => f !== a && f !== b);
  const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
  if (!res) return;
  const nf = addFruit(x, y, res.tier, (a.vx + b.vx) / 2, Math.min(a.vy, b.vy) - 40);
  nf.mergeCd = 0.1;
  combo = comboTimer > 0 ? combo + 1 : 1;
  comboTimer = 1.4;
  const gained = res.score + comboBonus(combo);
  score += gained; save.merges++;
  bumpTask('merges');
  bumpTask('bigtier', res.tier, true);
  bumpTask('combo', combo, true);
  popups.push({ x, y: y - nf.r - 6, text: `+${gained}`, life: 0.95, big: res.tier >= 7 });
  if (combo >= 2)
    popups.push({ x: W / 2, y: BOX.danger + 84, text: `COMBO ×${combo}!`,
      life: 1.0, big: true, combo: true });
  const col = FRUITS[res.tier];
  for (let i = 0; i < 16 + res.tier * 2; i++) {
    const ang = Math.random() * Math.PI * 2, sp = 90 + Math.random() * 260;
    particles.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 90,
      life: 0.45 + Math.random() * 0.4, r: 2.5 + Math.random() * 4,
      col: [col.body, col.light, '#ffd166', '#ffffff'][i % 4] });
  }
  audio.play(combo >= 3 ? 'combo' : 'merge');
  haptic(res.tier >= 7 ? 45 : 20);
  if (res.tier === FRUITS.length - 1) {
    audio.play('win');
    toast('👑 WATERMELON! You made the Bazaar King!', 3600);
  }
  if (mode === 'level' && !levelDone && res.tier >= level.target) {
    levelDone = true;
    winDelay = 0.7;                    // let the player see the target fruit
    audio.play('win');
  }
  noteProgress();
}

/* ---------------- drawing ---------------- */
function drawBackground() {
  if (bgImg.complete && bgImg.naturalWidth > 0) {
    // cover-fit the AI bazaar art
    const scale = Math.max(W / bgImg.naturalWidth, H / bgImg.naturalHeight);
    const dw = bgImg.naturalWidth * scale, dh = bgImg.naturalHeight * scale;
    ctx.drawImage(bgImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#fff7dd'); g.addColorStop(1, '#ffe0a3');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (screen === 'home' || screen === 'levels' || screen === 'tasks') return;
  // soft cream wash over the crate so fruits stay readable on the art
  const wash = ctx.createLinearGradient(0, 110, 0, BOX.floor);
  wash.addColorStop(0, 'rgba(255,246,220,0)');
  wash.addColorStop(0.18, 'rgba(255,246,220,.72)');
  wash.addColorStop(1, 'rgba(255,246,220,.72)');
  ctx.fillStyle = wash;
  ctx.fillRect(BOX.left - 14, 110, BOX.right - BOX.left + 28, BOX.floor - 110);
  // wooden crate
  const wood = ctx.createLinearGradient(0, BOX.floor, 0, H);
  wood.addColorStop(0, '#b5772e'); wood.addColorStop(1, '#8a5518');
  ctx.fillStyle = wood;
  ctx.fillRect(BOX.left - 12, BOX.floor, BOX.right - BOX.left + 24, H - BOX.floor);
  ctx.fillStyle = 'rgba(0,0,0,.16)';
  for (let y = BOX.floor + 26; y < H; y += 30) ctx.fillRect(BOX.left - 12, y, BOX.right - BOX.left + 24, 4);
  ctx.fillStyle = '#96601f';
  ctx.fillRect(BOX.left - 14, BOX.danger - 6, 12, BOX.floor - BOX.danger + 8);
  ctx.fillRect(BOX.right + 2, BOX.danger - 6, 12, BOX.floor - BOX.danger + 8);
  ctx.fillStyle = 'rgba(255,255,255,.14)';
  ctx.fillRect(BOX.left - 12, BOX.danger - 6, 4, BOX.floor - BOX.danger + 8);
  ctx.fillRect(BOX.right + 4, BOX.danger - 6, 4, BOX.floor - BOX.danger + 8);
  // danger line
  const warn = dangerTimer > 0.05;
  ctx.save();
  ctx.strokeStyle = warn
    ? (Math.sin(elapsed * 14) > 0 ? '#dc2626' : '#f87171')
    : 'rgba(220,38,38,.45)';
  ctx.lineWidth = warn ? 4 : 2.5;
  ctx.setLineDash([12, 9]);
  ctx.beginPath(); ctx.moveTo(BOX.left, BOX.danger); ctx.lineTo(BOX.right, BOX.danger); ctx.stroke();
  ctx.restore();
  if (warn && screen === 'game') {
    ctx.fillStyle = '#dc2626'; ctx.font = '900 21px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText(`⚠ ${(2.2 - dangerTimer).toFixed(1)}`, W / 2, BOX.danger - 12);
  }
}
function draw() {
  const scale = canvas.width / W;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.save();
  if (shakeT > 0) ctx.translate((Math.random() - 0.5) * 10 * shakeT, (Math.random() - 0.5) * 8 * shakeT);
  drawBackground();
  if (screen === 'home' || screen === 'levels' || screen === 'tasks') {
    ctx.restore(); return;
  }
  if (screen === 'game' && !modal && !levelDone) {
    const r = FRUITS[currentTier].r;
    const x = Math.max(BOX.left + r, Math.min(BOX.right - r, dropX));
    if (dropCooldown <= 0 && !targeting) {
      ctx.save();
      ctx.strokeStyle = 'rgba(120,72,10,.4)'; ctx.lineWidth = 2.5; ctx.setLineDash([3, 9]);
      ctx.beginPath(); ctx.moveTo(x, BOX.dropY + r + 4); ctx.lineTo(x, BOX.floor); ctx.stroke();
      ctx.restore();
      drawFruit(ctx, x, BOX.dropY, currentTier, Math.sin(elapsed * 2.2) * 0.08);
    }
  }
  const sorted = fruits.slice().sort((a, b) => a.r - b.r);
  for (const f of sorted) {
    ctx.save();
    ctx.fillStyle = 'rgba(90,50,0,.16)';
    ctx.beginPath();
    ctx.ellipse(f.x, Math.min(BOX.floor - 3, f.y + f.r * 0.92), f.r * 0.8, f.r * 0.2, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.restore();
    drawFruit(ctx, f.x, f.y, f.tier, f.angle, f.scale);
  }
  for (const p of particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2.2));
    ctx.fillStyle = p.col;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const p of popups) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.8));
    ctx.font = `900 ${p.combo ? 34 : p.big ? 30 : 23}px system-ui`;
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(90,40,0,.85)';
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.combo ? '#ffd166' : '#ffffff';
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
let lastT = performance.now();
function loop(now) {
  const dt = Math.min(0.033, (now - lastT) / 1000);
  lastT = now;
  if (screen === 'game' && !modal) step(dt);
  else elapsed += dt;
  draw();
  requestAnimationFrame(loop);
}

/* ---------------- input ---------------- */
function stagePos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: (e.clientX - rect.left) / rect.width * W,
           y: (e.clientY - rect.top) / rect.height * H };
}
let pointerDown = false;
canvas.addEventListener('pointerdown', e => {
  ensureAudio();
  if (screen !== 'game' || modal) return;
  const p = stagePos(e);
  if (targeting) { useTargetedPower(p); return; }
  pointerDown = true; dropX = p.x;
});
canvas.addEventListener('pointermove', e => {
  if (screen !== 'game' || modal || targeting) return;
  dropX = stagePos(e).x;
});
canvas.addEventListener('pointerup', e => {
  if (!pointerDown) return;
  pointerDown = false;
  if (screen !== 'game' || modal || targeting) return;
  dropX = stagePos(e).x;
  dropFruit();
});
canvas.addEventListener('pointercancel', () => { pointerDown = false; });

/* ---------------- power-ups ---------------- */
let pendingPower = null;
function tapPower(kind) {
  ensureAudio(); audio.play('select');
  if (screen !== 'game' || modal) return;
  if (targeting === kind) { setTargeting(null); return; }
  if (save.powerups[kind] > 0) {
    if (kind === 'shake') useShake();
    else setTargeting(kind);
  } else {
    pendingPower = kind;
    $('getPowerTitle').textContent = POWERUPS[kind].name.toUpperCase() + ' POWER-UP';
    $('getPowerText').textContent = kind === 'remove'
      ? 'Remove any one fruit from the crate.'
      : kind === 'shake' ? 'Shake the crate to settle the fruits.'
      : 'Blast away fruits around a point.';
    $('buyPower').textContent = `Buy · ${POWERUPS[kind].cost} coins`;
    $('buyPower').disabled = save.coins < POWERUPS[kind].cost;
    refreshAdPowerBtn();
    openModal('getPower');
  }
}
function refreshAdPowerBtn() {
  const b = $('adPower');
  b.disabled = !rewardedReady();
  b.textContent = rewardedReady() ? '▶ Watch ad · +1 free' : '▶ Ad not ready yet';
}
function setTargeting(kind) {
  targeting = kind;
  const hint = $('targetHint');
  if (kind) {
    hint.textContent = kind === 'remove' ? '✂ Tap a fruit to remove it' : '✹ Tap where to blast';
    hint.classList.remove('hidden');
  } else hint.classList.add('hidden');
  refreshHud();
}
function useShake() {
  save.powerups.shake--; persist(); bumpTask('powerups');
  for (const f of fruits) {
    f.vx += (Math.random() - 0.5) * 520;
    f.vy -= 180 + Math.random() * 260;
    f.va += (Math.random() - 0.5) * 6;
  }
  shakeT = 0.55; audio.play('shake'); haptic(50);
  toast('≋ Crate shaken!');
  refreshHud();
}
function useTargetedPower(p) {
  const kind = targeting;
  setTargeting(null);
  if (kind === 'remove') {
    let bestF = null, bestD = 1e9;
    for (const f of fruits) {
      const d = Math.hypot(f.x - p.x, f.y - p.y);
      if (d < f.r + 26 && d < bestD) { bestD = d; bestF = f; }
    }
    if (!bestF) { toast('No fruit there — power-up kept.'); return; }
    save.powerups.remove--; persist(); bumpTask('powerups');
    burst(bestF.x, bestF.y, FRUITS[bestF.tier]);
    fruits = fruits.filter(f => f !== bestF);
    audio.play('powerup'); haptic(35);
  } else if (kind === 'bomb') {
    save.powerups.bomb--; persist(); bumpTask('powerups');
    const hit = fruits.filter(f => Math.hypot(f.x - p.x, f.y - p.y) < 105 + f.r * 0.4);
    for (const f of hit) burst(f.x, f.y, FRUITS[f.tier]);
    fruits = fruits.filter(f => !hit.includes(f));
    score += hit.length * 2;
    shakeT = 0.6; audio.play('bomb'); haptic(70);
    toast(hit.length ? `✹ Blasted ${hit.length} fruit${hit.length > 1 ? 's' : ''}!` : '✹ Nothing in the blast.');
    noteProgress();
  }
  refreshHud();
}
function burst(x, y, col) {
  for (let i = 0; i < 20; i++) {
    const ang = Math.random() * Math.PI * 2, sp = 110 + Math.random() * 300;
    particles.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 80,
      life: 0.5 + Math.random() * 0.4, r: 3 + Math.random() * 4.5,
      col: [col.body, col.light, '#ffd166'][i % 3] });
  }
}

/* ---------------- rewarded coins ---------------- */
async function watchForFreeCoins() {
  ensureAudio(); audio.play('button');
  if (freeCoinsLeft(save, dateKey()) <= 0) {
    toast('Free coins done for today — come back tomorrow!'); return;
  }
  if (!rewardedReady()) {
    toast('Ad not ready yet — try again in a moment.'); return;
  }
  const ok = await showRewarded();   // grant ONLY on completed reward
  if (ok) {
    const got = grantFreeCoins(save, dateKey());
    persist(); audio.play('coin'); haptic(35);
    toast(`🪙 +${got} free coins! (${freeCoinsLeft(save, dateKey())} left today)`);
  } else toast('Ad not completed — no coins granted.');
  refreshHome();
  if (screen === 'tasks') buildTasks();
}

/* ---------------- wiring ---------------- */
function on(id, fn) { $(id).addEventListener('click', () => { ensureAudio(); fn(); }); }
on('playBtn', () => { audio.play('button'); openScreen('levels'); });
on('classicBtn', () => { audio.play('button'); startClassic(); });
on('tasksBtn', () => { audio.play('button'); openScreen('tasks'); });
on('checkinBtn', () => { audio.play('button'); buildCheckin(); openModal('checkin'); });
on('freeCoinsBtn', watchForFreeCoins);
on('freeCoinsBtn2', watchForFreeCoins);
on('claimCheckin', () => {
  const got = claimCheckin(save, dateKey());
  if (!got) return;
  persist(); audio.play('coin'); haptic(45);
  toast(`📅 Day ${got.day} check-in: +${got.reward} coins` +
    (got.powerup ? ' + Bomb power-up' : '') + ' 🎉', 3400);
  buildCheckin(); refreshHome();
});
on('howBtn', () => { audio.play('button'); openModal('howto'); });
on('evoBtn', () => { audio.play('button'); buildEvolution(); openModal('evolution'); });
on('homeSettings', () => { audio.play('button'); refreshSettings(); openModal('settings'); });
for (const b of document.querySelectorAll('.backHome'))
  b.addEventListener('click', () => { ensureAudio(); audio.play('button'); goHome(); });
on('pauseBtn', () => {
  if (screen !== 'game') return;
  audio.play('button'); screen = 'pause'; show('pause'); adsOnScreen('pause');
});
on('resumeBtn', () => { audio.play('button'); screen = 'game'; show(null); adsOnScreen('game'); });
on('restartBtn', () => {
  audio.play('button');
  if (mode === 'level') startLevel(level.n); else startClassic();
});
on('pauseSettings', () => { audio.play('button'); refreshSettings(); openModal('settings'); });
on('pauseHome', () => { audio.play('button'); goHome(); });
on('settingsDone', () => { audio.play('button'); closeModal(); });
on('againBtn', async () => {
  audio.play('button');
  await maybeShowInterstitial();
  startClassic();
});
on('overHome', async () => {
  audio.play('button');
  await maybeShowInterstitial();
  goHome();
});
on('nextLevelBtn', async () => {
  audio.play('button');
  await maybeShowInterstitial();
  if (level.n < LEVEL_COUNT) startLevel(level.n + 1);
});
on('replayLevelBtn', async () => {
  audio.play('button');
  await maybeShowInterstitial();
  startLevel(level.n);
});
on('winHome', async () => {
  audio.play('button');
  await maybeShowInterstitial();
  goHome();
});
on('retryLevelBtn', async () => {
  audio.play('button');
  await maybeShowInterstitial();
  startLevel(level.n);
});
on('failHome', async () => {
  audio.play('button');
  await maybeShowInterstitial();
  goHome();
});
on('extraTimeBtn', async () => {
  audio.play('button');
  if (extraTimeUsed) return;
  if (!rewardedReady()) { toast('Ad not ready yet.'); refreshExtraTimeBtn(); return; }
  const ok = await showRewarded();   // grant ONLY on completed reward
  if (ok) {
    extraTimeUsed = true;
    timeLeft = EXTRA_TIME_SECONDS;
    lastWholeSecond = -1;
    clearTop();
    screen = 'game'; modal = null;
    show(null); refreshHud(); adsOnScreen('game');
    toast(`⏱ +${EXTRA_TIME_SECONDS} seconds — go go go!`);
  } else { toast('Ad not completed — no extra time.'); refreshExtraTimeBtn(); }
});
on('reviveBtn', async () => {
  audio.play('button');
  if (revived) return;
  if (rewardedReady()) {
    const ok = await showRewarded();
    if (ok) doRevive();
    else { toast('Ad not completed — no revive.'); refreshReviveBtn(); }
  } else if (save.coins >= REVIVE_COIN_COST) {
    save.coins -= REVIVE_COIN_COST; persist(); doRevive();
  } else toast(`Need ${REVIVE_COIN_COST} coins or a ready ad to revive.`);
});
on('powRemove', () => tapPower('remove'));
on('powShake', () => tapPower('shake'));
on('powBomb', () => tapPower('bomb'));
on('buyPower', () => {
  const kind = pendingPower; if (!kind) return;
  if (save.coins < POWERUPS[kind].cost) return;
  save.coins -= POWERUPS[kind].cost; save.powerups[kind]++; persist();
  audio.play('coin'); closeModal(); refreshHud();
  toast(`${POWERUPS[kind].name} +1`);
});
on('adPower', async () => {
  const kind = pendingPower; if (!kind) return;
  const ok = await showRewarded();
  if (ok) {
    save.powerups[kind]++; persist();
    audio.play('powerup'); closeModal(); refreshHud();
    toast(`${POWERUPS[kind].name} +1`);
  } else { toast('Ad not completed — nothing granted.'); refreshAdPowerBtn(); }
});
for (const b of document.querySelectorAll('.closeModal'))
  b.addEventListener('click', () => { ensureAudio(); audio.play('button'); closeModal(); });

function refreshSettings() {
  $('setMusic').textContent = `🎵 Music: ${save.settings.music ? 'ON' : 'OFF'}`;
  $('setSfx').textContent = `🔊 Sound FX: ${save.settings.sfx ? 'ON' : 'OFF'}`;
  $('setHaptics').textContent = `📳 Vibration: ${save.settings.haptics ? 'ON' : 'OFF'}`;
  $('bannerStatus').textContent = bannerStatus();
}
on('setMusic', () => {
  save.settings.music = !save.settings.music; persist();
  audio.configure(save.settings); refreshSettings(); audio.play('select');
});
on('setSfx', () => {
  save.settings.sfx = !save.settings.sfx; persist();
  audio.configure(save.settings); refreshSettings(); audio.play('select');
});
on('setHaptics', () => {
  save.settings.haptics = !save.settings.haptics; persist();
  refreshSettings(); haptic(40);
});

function buildEvolution() {
  const grid = $('evoGrid');
  if (grid.childElementCount) return;
  FRUITS.forEach((f, i) => {
    const cell = document.createElement('div'); cell.className = 'evoCell';
    const img = document.createElement('img');
    img.src = fruitSpriteUrl(i); img.alt = f.name;
    const b = document.createElement('b'); b.textContent = `${i + 1}. ${f.name}`;
    const s = document.createElement('small');
    s.textContent = i === 0 ? 'drop fruit' : `merge bonus +${MERGE_SCORE[i]}`;
    cell.append(img, b, s); grid.appendChild(cell);
  });
}

/* ---------------- lifecycle ---------------- */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    audio.silence('bg');
    if (screen === 'game' && !modal) { screen = 'pause'; show('pause'); }
  } else audio.unsilence('bg');
});
try {
  const App = window.Capacitor?.Plugins?.App;
  if (App?.addListener) App.addListener('backButton', () => {
    if (modal) closeModal();
    else if (screen === 'game') { screen = 'pause'; show('pause'); }
    else if (screen !== 'home') goHome();
  });
} catch {}
onAdsChange(() => {
  if (screen === 'gameover') refreshReviveBtn();
  if (screen === 'levelfail') refreshExtraTimeBtn();
  if (modal === 'getPower') refreshAdPowerBtn();
  if (modal === 'settings') refreshSettings();
  refreshFreeCoinsBtns();
});

/* ---------------- boot (ads init in startup path) ---------------- */
resize();
persist();                       // save v1.1.0 migration (best-score reset)
refreshHome();
show('home');
initAds();               // <-- startup-path ads initialization
adsOnScreen('home');
requestAnimationFrame(loop);
setTimeout(() => {               // daily check-in auto-popup, once per session
  if (!checkinPopupShown && screen === 'home' && !modal &&
      checkinState(save, dateKey()).available) {
    checkinPopupShown = true;
    buildCheckin(); openModal('checkin');
  }
}, 700);

// Debug hooks for screenshot verification (harmless in production).
window.__fm = {
  get state() { return { screen, mode, score, fruits: fruits.length, dangerTimer,
    currentTier, nextTier, revived, coins: save.coins, H, BOX: { ...BOX },
    level: level ? level.n : null, timeLeft, levelDone,
    unlocked: save.levels.unlocked }; },
  startClassic, startLevel, goHome,
  openLevels() { openScreen('levels'); },
  openTasks() { openScreen('tasks'); },
  openCheckin() { buildCheckin(); openModal('checkin'); },
  dropAt(x) { dropX = x; dropCooldown = 0; dropFruit(); },
  spawn(x, y, tier) { return addFruit(x, y, tier); },
  setTiers(c, n) { currentTier = c; nextTier = n; refreshHud(); },
  setTimeLeft(s) { timeLeft = s; refreshHud(); },
  forceGameOver() { dangerTimer = 99; if (screen === 'game') gameOver(); },
  openPause() { if (screen === 'game') { screen = 'pause'; show('pause'); } },
  openSettings() { refreshSettings(); openModal('settings'); },
  openEvolution() { buildEvolution(); openModal('evolution'); },
};
