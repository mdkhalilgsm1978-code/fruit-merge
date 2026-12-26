// Fruit Merge: Bazaar King — main game (canvas physics, screens, power-ups).
import { FRUITS, MERGE_SCORE, POWERUPS, REVIVE_COIN_COST, DAILY_BONUS_COINS,
  mergeResult, comboBonus, coinsForScore, pickSpawnTier, dateKey,
  dailyChallenge, loadSave, storeSave, noteDailyProgress } from './game-logic.js';
import { drawFruit } from './fruits.js';
import { audio } from './audio.js';
import { initAds, adsOnScreen, showRewarded, rewardedReady,
  noteGameFinished, maybeShowInterstitial, onAdsChange } from './ads.js';

const $ = id => document.getElementById(id);
const W = 420, H = 740;
const BOX = { left: 26, right: 394, floor: 648, danger: 184, dropY: 140 };
const GRAV = 1900;

const save = loadSave(localStorage);
const challenge = dailyChallenge(dateKey());
if (save.daily.key !== challenge.key)
  save.daily = { key: challenge.key, progress: 0, done: false, claimed: false };

let screen = 'home';           // home | game | pause | gameover (+ modal overlays)
let modal = null;
let fruits = [], particles = [], popups = [];
let score = 0, runBestTier = 0, combo = 0, comboTimer = 0;
let currentTier = pickSpawnTier(), nextTier = pickSpawnTier();
let dropX = W / 2, dropCooldown = 0, dangerTimer = 0, revived = false;
let targeting = null;          // 'remove' | 'bomb' | null
let shakeT = 0, elapsed = 0, nextId = 1, gameCounted = false;
let audioStarted = false;

const canvas = $('game'), ctx = canvas.getContext('2d');
ctx.scale(2, 2);

function persist() { storeSave(localStorage, save); }
function haptic(ms = 18) {
  if (!save.settings.haptics) return;
  try {
    const H = window.Capacitor?.Plugins?.Haptics;
    if (H?.impact) H.impact({ style: 'LIGHT' });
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

/* ---------------- screens ---------------- */
const OVERLAYS = ['home', 'pause', 'settings', 'howto', 'evolution', 'getPower', 'gameover'];
function show(id) {
  for (const o of OVERLAYS) $(o).classList.toggle('hidden', o !== id);
  $('hud').classList.toggle('hidden', !(screen === 'game' || screen === 'pause'));
}
function goHome() {
  screen = 'home'; modal = null; targeting = null;
  refreshHome(); show('home'); adsOnScreen('home');
}
function openModal(id) {
  modal = id; show(id);
  adsOnScreen(id === 'getPower' ? 'game' : id);
}
function closeModal() {
  modal = null;
  if (screen === 'game') { show(null); adsOnScreen('game'); }
  else if (screen === 'pause') { show('pause'); adsOnScreen('settings'); }
  else if (screen === 'gameover') { show('gameover'); adsOnScreen('gameover'); }
  else goHome();
}
function refreshHome() {
  $('coinsHome').textContent = save.coins;
  $('homeBest').textContent = save.best > 0
    ? `🏆 Best score: ${save.best.toLocaleString()} · Biggest fruit: ${FRUITS[save.bestTier].name}`
    : '👑 Grow the crowned Watermelon!';
  const d = save.daily;
  $('dailyLabel').textContent = challenge.label;
  const pct = Math.min(100, Math.round(100 * d.progress / challenge.target));
  $('dailyFill2').style.width = pct + '%';
  $('dailyState').textContent = d.done ? '✓ DONE' : `${pct}%`;
  $('dailyReward').textContent = d.done
    ? 'Reward collected — new challenge tomorrow!'
    : `Reward: +${DAILY_BONUS_COINS} coins`;
}
function refreshHud() {
  $('score').textContent = score.toLocaleString();
  $('best').textContent = Math.max(save.best, score).toLocaleString();
  $('coinsHud').textContent = save.coins;
  $('cntRemove').textContent = save.powerups.remove;
  $('cntShake').textContent = save.powerups.shake;
  $('cntBomb').textContent = save.powerups.bomb;
  for (const k of ['remove', 'shake', 'bomb'])
    $('pow' + k[0].toUpperCase() + k.slice(1)).classList.toggle('armed', targeting === k);
  const d = save.daily;
  $('dailyBarText').textContent = d.done
    ? '📅 Daily challenge complete ✓'
    : `📅 ${challenge.label}`;
  $('dailyFill').style.width =
    Math.min(100, Math.round(100 * d.progress / challenge.target)) + '%';
  drawNext();
}
function drawNext() {
  const c = $('nextCanvas'), g = c.getContext('2d');
  g.clearRect(0, 0, 96, 96);
  const r = FRUITS[nextTier].r;
  drawFruit(g, 48, 50, nextTier, 0, Math.min(1.9, 40 / r));
}

/* ---------------- game flow ---------------- */
function startGame() {
  ensureAudio();
  fruits = []; particles = []; popups = [];
  score = 0; runBestTier = 0; combo = 0; comboTimer = 0;
  currentTier = pickSpawnTier(); nextTier = pickSpawnTier();
  dropX = W / 2; dropCooldown = 0; dangerTimer = 0; revived = false;
  targeting = null; gameCounted = false; screen = 'game'; modal = null;
  $('dailyBar').classList.remove('hidden');
  $('targetHint').classList.add('hidden');
  show(null); refreshHud(); adsOnScreen('game');
}
function addFruit(x, y, tier, vx = 0, vy = 0) {
  const f = { id: nextId++, x, y, vx, vy, tier, r: FRUITS[tier].r,
    angle: (Math.random() - 0.5) * 0.6, va: 0, age: 0, scale: 0.45, mergeCd: 0.12 };
  fruits.push(f);
  if (tier > runBestTier) { runBestTier = tier; checkDaily(); }
  return f;
}
function dropFruit() {
  if (screen !== 'game' || modal || targeting || dropCooldown > 0) return;
  const r = FRUITS[currentTier].r;
  const x = Math.max(BOX.left + r, Math.min(BOX.right - r, dropX));
  addFruit(x, BOX.dropY, currentTier, 0, 60);
  audio.play('drop'); haptic(10);
  currentTier = nextTier; nextTier = pickSpawnTier();
  dropCooldown = 0.55;
  refreshHud();
}
function checkDaily() {
  if (score > save.best) save.best = score;
  if (noteDailyProgress(save, challenge, score, runBestTier)) {
    if (!save.daily.claimed) {
      save.daily.claimed = true; save.coins += DAILY_BONUS_COINS;
      audio.play('coin');
      toast(`📅 Daily challenge complete! +${DAILY_BONUS_COINS} coins 🎉`, 3400);
    }
  }
  persist(); refreshHud();
}
function gameOver() {
  screen = 'gameover';
  const earned = coinsForScore(score);
  const isBest = score > save.best;
  if (isBest) save.best = score;
  if (runBestTier > save.bestTier) save.bestTier = runBestTier;
  save.coins += earned; save.games++;
  if (!gameCounted) { gameCounted = true; noteGameFinished(); }
  persist();
  audio.play('gameover'); haptic(60);
  $('finalScore').textContent = score.toLocaleString();
  $('finalInfo').innerHTML =
    `${isBest ? '🏆 <b>New best score!</b><br>' : `Best: ${save.best.toLocaleString()}<br>`}` +
    `Biggest fruit: <b>${FRUITS[runBestTier].name}</b> · Coins earned: <b>+${earned}</b>` +
    (save.daily.done ? '<br>📅 Daily challenge complete ✓' : '');
  refreshReviveBtn();
  show('gameover'); adsOnScreen('gameover');
}
function refreshReviveBtn() {
  const b = $('reviveBtn');
  if (revived) { b.disabled = true; b.textContent = 'Revive used'; return; }
  b.disabled = false;
  b.textContent = rewardedReady()
    ? '▶ Watch ad · Revive & clear top'
    : `♥ Revive · ${REVIVE_COIN_COST} coins`;
}
function doRevive() {
  revived = true;
  const before = fruits.length;
  fruits = fruits.filter(f => f.y - f.r > BOX.danger + 110);
  if (fruits.length === before) // fallback: clear the 6 highest fruits
    fruits = fruits.slice().sort((a, b) => b.y - a.y).slice(6);
  dangerTimer = 0; screen = 'game'; modal = null;
  show(null); refreshHud(); adsOnScreen('game');
  toast('♥ Revived! The top of the crate is clear.');
}

/* ---------------- physics ---------------- */
function step(dt) {
  elapsed += dt;
  if (dropCooldown > 0) dropCooldown -= dt;
  if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) combo = 0; }
  if (shakeT > 0) shakeT -= dt;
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
  }
  // danger line
  let danger = false;
  for (const f of fruits) {
    if (f.age > 1.1 && f.y - f.r < BOX.danger && Math.hypot(f.vx, f.vy) < 170) {
      danger = true; break;
    }
  }
  if (danger) {
    dangerTimer += dt;
    if (dangerTimer > 2.5 && screen === 'game') { gameOver(); return; }
  } else dangerTimer = Math.max(0, dangerTimer - dt * 2.2);
  // particles & popups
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
      if (a.tier === b.tier && a.mergeCd <= 0 && b.mergeCd <= 0 && overlap > -2) {
        mergeFruits(a, b);
        return collide(h); // list changed; restart pass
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
  popups.push({ x, y: y - nf.r - 6, text: `+${gained}`, life: 0.95,
    big: res.tier >= 7 });
  if (combo >= 2)
    popups.push({ x: W / 2, y: 150, text: `COMBO ×${combo}!`, life: 1.0, big: true, combo: true });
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
  checkDaily();
}

/* ---------------- drawing ---------------- */
function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#fff7dd'); g.addColorStop(0.55, '#ffeec4'); g.addColorStop(1, '#ffe0a3');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // soft bazaar bunting dots
  ctx.fillStyle = 'rgba(225,29,72,.10)';
  for (let i = 0; i < 9; i++) {
    ctx.beginPath(); ctx.arc(24 + i * 47, 58 + Math.sin(i * 1.4) * 7, 13, 0, Math.PI * 2); ctx.fill();
  }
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
  // crate interior tint
  ctx.fillStyle = 'rgba(190,120,40,.08)';
  ctx.fillRect(BOX.left, BOX.danger, BOX.right - BOX.left, BOX.floor - BOX.danger);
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
    ctx.fillText(`⚠ ${(2.5 - dangerTimer).toFixed(1)}`, W / 2, BOX.danger - 12);
  }
}
function draw() {
  if (screen === 'home') {  // plain backdrop behind the home overlay
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#fff7dd'); g.addColorStop(1, '#ffe0a3');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    return;
  }
  ctx.save();
  if (shakeT > 0) ctx.translate((Math.random() - 0.5) * 10 * shakeT, (Math.random() - 0.5) * 8 * shakeT);
  drawBackground();
  // dropper + guide
  if (screen === 'game' && !modal) {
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
  save.powerups.shake--; persist();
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
    save.powerups.remove--; persist();
    burst(bestF.x, bestF.y, FRUITS[bestF.tier]);
    fruits = fruits.filter(f => f !== bestF);
    audio.play('powerup'); haptic(35);
  } else if (kind === 'bomb') {
    save.powerups.bomb--; persist();
    const hit = fruits.filter(f => Math.hypot(f.x - p.x, f.y - p.y) < 105 + f.r * 0.4);
    for (const f of hit) burst(f.x, f.y, FRUITS[f.tier]);
    fruits = fruits.filter(f => !hit.includes(f));
    score += hit.length * 5;
    shakeT = 0.6; audio.play('bomb'); haptic(70);
    toast(hit.length ? `✹ Blasted ${hit.length} fruit${hit.length > 1 ? 's' : ''}!` : '✹ Nothing in the blast.');
    checkDaily();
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

/* ---------------- wiring ---------------- */
function on(id, fn) { $(id).addEventListener('click', () => { ensureAudio(); fn(); }); }
on('playBtn', () => { audio.play('button'); startGame(); });
on('dailyBtn', () => { audio.play('button'); startGame();
  toast(`📅 ${challenge.label} · +${DAILY_BONUS_COINS} coins`, 3200); });
on('howBtn', () => { audio.play('button'); openModal('howto'); });
on('evoBtn', () => { audio.play('button'); buildEvolution(); openModal('evolution'); });
on('homeSettings', () => { audio.play('button'); refreshSettings(); openModal('settings'); });
on('pauseBtn', () => {
  if (screen !== 'game') return;
  audio.play('button'); screen = 'pause'; show('pause'); adsOnScreen('settings');
});
on('resumeBtn', () => { audio.play('button'); screen = 'game'; show(null); adsOnScreen('game'); });
on('restartBtn', () => { audio.play('button'); startGame(); });
on('pauseSettings', () => { audio.play('button'); refreshSettings(); openModal('settings'); });
on('pauseHome', () => { audio.play('button'); goHome(); });
on('settingsDone', () => { audio.play('button'); closeModal(); });
on('againBtn', async () => {
  audio.play('button');
  await maybeShowInterstitial();
  startGame();
});
on('overHome', async () => {
  audio.play('button');
  await maybeShowInterstitial();
  goHome();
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
  const ok = await showRewarded();   // grant ONLY on completed reward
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
    const c = document.createElement('canvas'); c.width = 150; c.height = 150;
    drawFruit(c.getContext('2d'), 75, 80, i, 0, (30 + i * 3.2) / f.r);
    const b = document.createElement('b'); b.textContent = `${i + 1}. ${f.name}`;
    const s = document.createElement('small');
    s.textContent = i === 0 ? 'drop fruit' : `merge bonus +${MERGE_SCORE[i]}`;
    cell.append(c, b, s); grid.appendChild(cell);
  });
}
function drawHomeFruits() {
  const c = $('homeFruits'), g = c.getContext('2d');
  g.clearRect(0, 0, 760, 190);
  // crate
  g.fillStyle = '#a06824'; g.fillRect(60, 138, 640, 44);
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(60, 152, 640, 5); g.fillRect(60, 168, 640, 5);
  g.fillStyle = '#c98a3d'; g.fillRect(48, 128, 664, 16);
  const tiers = [6, 4, 10, 5, 7];
  const xs = [150, 262, 385, 512, 622];
  tiers.forEach((t, i) => drawFruit(g, xs[i], 128 - FRUITS[t].r * 0.62, t,
    (i - 2) * 0.07, 0.95));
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
  if (modal === 'getPower') refreshAdPowerBtn();
});

/* ---------------- boot (ads init in startup path) ---------------- */
drawHomeFruits();
refreshHome();
show('home');
initAds();               // <-- startup-path ads initialization
adsOnScreen('home');
requestAnimationFrame(loop);

// Debug hooks for screenshot verification (harmless in production).
window.__fm = {
  get state() { return { screen, score, fruits: fruits.length, dangerTimer,
    currentTier, nextTier, revived, coins: save.coins }; },
  startGame, goHome,
  dropAt(x) { dropX = x; dropCooldown = 0; dropFruit(); },
  spawn(x, y, tier) { return addFruit(x, y, tier); },
  setTiers(c, n) { currentTier = c; nextTier = n; refreshHud(); },
  forceGameOver() { dangerTimer = 99; if (screen === 'game') gameOver(); },
  openPause() { if (screen === 'game') { screen = 'pause'; show('pause'); } },
  openSettings() { refreshSettings(); openModal('settings'); },
  openEvolution() { buildEvolution(); openModal('evolution'); },
};
