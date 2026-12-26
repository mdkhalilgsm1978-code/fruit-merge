// Premium canvas-drawn fruits: shaded bodies, per-fruit texture, cute faces.
// All original artwork drawn in code for Fruit Merge: Bazaar King.
import { FRUITS } from './game-logic.js';

function body(ctx, r, f) {
  const g = ctx.createRadialGradient(-r * 0.38, -r * 0.42, r * 0.15, 0, 0, r * 1.05);
  g.addColorStop(0, f.light); g.addColorStop(0.45, f.body); g.addColorStop(1, f.dark);
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.045); ctx.strokeStyle = f.dark; ctx.globalAlpha = 0.55;
  ctx.stroke(); ctx.globalAlpha = 1;
}
function shine(ctx, r) {
  ctx.save(); ctx.rotate(-0.6);
  const g = ctx.createRadialGradient(-r*0.42, -r*0.5, 0, -r*0.42, -r*0.5, r*0.55);
  g.addColorStop(0, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.beginPath();
  ctx.ellipse(-r*0.42, -r*0.5, r*0.34, r*0.2, 0, 0, Math.PI*2); ctx.fill(); ctx.restore();
}
function leaf(ctx, x, y, s, rot, col = '#22a04b') {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
  const g = ctx.createLinearGradient(0, 0, 1, -0.5);
  g.addColorStop(0, '#15803d'); g.addColorStop(1, col);
  ctx.fillStyle = g; ctx.beginPath();
  ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.55, -0.55, 1.15, -0.28);
  ctx.quadraticCurveTo(0.6, 0.22, 0, 0); ctx.fill();
  ctx.strokeStyle = 'rgba(20,83,45,.7)'; ctx.lineWidth = 0.06;
  ctx.beginPath(); ctx.moveTo(0.05, -0.02); ctx.quadraticCurveTo(0.55, -0.25, 1.08, -0.27); ctx.stroke();
  ctx.restore();
}
function stem(ctx, r) {
  ctx.strokeStyle = '#6d4c1f'; ctx.lineWidth = Math.max(2, r * 0.09); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -r * 0.92);
  ctx.quadraticCurveTo(r * 0.08, -r * 1.12, r * 0.24, -r * 1.18); ctx.stroke();
}
function face(ctx, r, tier) {
  const ey = -r * 0.06, ex = r * 0.34, er = Math.max(2.2, r * 0.085);
  ctx.fillStyle = '#40260f';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(s * ex, ey, er, er * 1.25, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(s * ex - er * 0.35, ey - er * 0.45, er * 0.38, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#40260f';
  }
  ctx.strokeStyle = '#40260f'; ctx.lineWidth = Math.max(1.6, r * 0.05); ctx.lineCap = 'round';
  ctx.beginPath();
  if (tier >= 9) ctx.arc(0, r * 0.1, r * 0.2, 0.15 * Math.PI, 0.85 * Math.PI);
  else ctx.arc(0, r * 0.08, r * 0.16, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,105,135,.5)';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(s * r * 0.58, r * 0.16, r * 0.15, r * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  }
}
function dots(ctx, r, n, col, size, seed = 7) {
  ctx.fillStyle = col;
  let h = seed * 2654435761 % 4294967296;
  const rnd = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; };
  for (let i = 0; i < n; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * r * 0.86;
    ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, size * (0.7 + rnd() * 0.6), 0, Math.PI * 2); ctx.fill();
  }
}
function clipCircle(ctx, r) { ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.clip(); }

const PAINTERS = [
  (ctx, r, f) => { // Litchi — bumpy shell
    body(ctx, r, f); ctx.save(); clipCircle(ctx, r);
    dots(ctx, r, 46, 'rgba(255,170,150,.55)', r * 0.1, 11);
    dots(ctx, r, 30, 'rgba(140,25,35,.35)', r * 0.07, 23); ctx.restore();
    stem(ctx, r); leaf(ctx, r * 0.18, -r * 1.05, r * 0.55, -0.5);
  },
  (ctx, r, f) => { // Strawberry — seeds + leafy crown
    body(ctx, r, f); ctx.save(); clipCircle(ctx, r);
    ctx.fillStyle = 'rgba(255,240,200,.9)';
    for (let row = 0; row < 5; row++) for (let i = 0; i < 5; i++) {
      const x = (i - 2) * r * 0.36 + (row % 2) * r * 0.17, y = (row - 1.6) * r * 0.34;
      if (x * x + y * y < r * r * 0.8) {
        ctx.beginPath(); ctx.ellipse(x, y, r * 0.045, r * 0.075, 0, 0, Math.PI * 2); ctx.fill();
      }
    } ctx.restore();
    for (let i = -2; i <= 2; i++) leaf(ctx, i * r * 0.16, -r * 0.86, r * 0.5, -1.35 + i * 0.42);
    stem(ctx, r);
  },
  (ctx, r, f) => { // Lemon — oval tips + pores
    ctx.save(); ctx.rotate(0.5); ctx.scale(1.12, 0.92); body(ctx, r, f);
    ctx.save(); clipCircle(ctx, r); dots(ctx, r, 40, 'rgba(180,130,0,.35)', r * 0.04, 31); ctx.restore();
    ctx.fillStyle = f.dark;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * r * 0.97, 0, r * 0.13, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore(); leaf(ctx, r * 0.1, -r * 0.95, r * 0.6, -0.4);
  },
  (ctx, r, f) => { // Orange — pores + leaf
    body(ctx, r, f); ctx.save(); clipCircle(ctx, r);
    dots(ctx, r, 60, 'rgba(190,80,0,.35)', r * 0.035, 41);
    dots(ctx, r, 26, 'rgba(255,220,170,.5)', r * 0.03, 43); ctx.restore();
    stem(ctx, r); leaf(ctx, r * 0.15, -r * 1.02, r * 0.62, -0.45);
  },
  (ctx, r, f) => { // Apple — top dip, stem, leaf
    body(ctx, r, f);
    ctx.save(); clipCircle(ctx, r);
    const g = ctx.createRadialGradient(0, -r, 0, 0, -r, r * 0.7);
    g.addColorStop(0, 'rgba(90,10,10,.55)'); g.addColorStop(1, 'rgba(90,10,10,0)');
    ctx.fillStyle = g; ctx.fillRect(-r, -r, 2 * r, r); ctx.restore();
    stem(ctx, r); leaf(ctx, r * 0.2, -r * 1.08, r * 0.66, -0.35);
  },
  (ctx, r, f) => { // Guava — speckled green, blossom end
    body(ctx, r, f); ctx.save(); clipCircle(ctx, r);
    dots(ctx, r, 55, 'rgba(90,120,30,.4)', r * 0.035, 53);
    dots(ctx, r, 30, 'rgba(255,255,220,.45)', r * 0.03, 59); ctx.restore();
    ctx.fillStyle = '#5c7a1e'; ctx.beginPath(); ctx.arc(0, r * 0.82, r * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3f5712'; ctx.beginPath(); ctx.arc(0, r * 0.82, r * 0.06, 0, Math.PI * 2); ctx.fill();
    stem(ctx, r); leaf(ctx, r * 0.15, -r * 1.0, r * 0.6, -0.5);
  },
  (ctx, r, f) => { // Mango — blush sweep
    ctx.save(); ctx.rotate(-0.35); ctx.scale(1.06, 0.96); body(ctx, r, f);
    ctx.save(); clipCircle(ctx, r);
    const g = ctx.createRadialGradient(r * 0.75, r * 0.55, 0, r * 0.75, r * 0.55, r * 1.5);
    g.addColorStop(0, 'rgba(230,60,60,.75)'); g.addColorStop(0.55, 'rgba(244,114,182,.35)');
    g.addColorStop(1, 'rgba(244,114,182,0)');
    ctx.fillStyle = g; ctx.fillRect(-r, -r, 2 * r, 2 * r);
    dots(ctx, r, 34, 'rgba(160,90,0,.3)', r * 0.03, 61); ctx.restore(); ctx.restore();
    stem(ctx, r); leaf(ctx, r * 0.15, -r * 1.02, r * 0.62, -0.4);
  },
  (ctx, r, f) => { // Pineapple — crosshatch + crown
    body(ctx, r, f); ctx.save(); clipCircle(ctx, r);
    ctx.strokeStyle = 'rgba(146,90,0,.55)'; ctx.lineWidth = Math.max(1.4, r * 0.045);
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath(); ctx.moveTo(i * r * 0.42 - r, -r); ctx.lineTo(i * r * 0.42 + r, r); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i * r * 0.42 + r, -r); ctx.lineTo(i * r * 0.42 - r, r); ctx.stroke();
    }
    dots(ctx, r, 40, 'rgba(120,70,0,.5)', r * 0.045, 67); ctx.restore();
    for (let i = -2; i <= 2; i++)
      leaf(ctx, i * r * 0.14, -r * 0.9, r * 0.72, -1.5 + i * 0.38, '#2fae5f');
  },
  (ctx, r, f) => { // Coconut — fibre arcs + three eyes
    body(ctx, r, f); ctx.save(); clipCircle(ctx, r);
    ctx.strokeStyle = 'rgba(70,42,5,.45)'; ctx.lineWidth = Math.max(1.2, r * 0.03);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4, r * 0.62, a, a + 1.1); ctx.stroke();
    } ctx.restore();
    ctx.fillStyle = '#3d2703';
    for (const [x, y] of [[-0.2, -0.72], [0.2, -0.72], [0, -0.55]]) {
      ctx.beginPath(); ctx.arc(x * r, y * r, r * 0.09, 0, Math.PI * 2); ctx.fill();
    }
  },
  (ctx, r, f) => { // Jackfruit — spiky skin
    body(ctx, r, f); ctx.save(); clipCircle(ctx, r);
    ctx.fillStyle = 'rgba(60,90,10,.5)';
    const step = r * 0.24;
    for (let y = -r; y < r; y += step) for (let x = -r; x < r; x += step) {
      const ox = x + ((Math.round(y / step) % 2) ? step / 2 : 0);
      if (ox * ox + y * y < r * r * 0.92) {
        ctx.beginPath();
        ctx.moveTo(ox, y - r * 0.09); ctx.lineTo(ox + r * 0.08, y + r * 0.06);
        ctx.lineTo(ox - r * 0.08, y + r * 0.06); ctx.closePath(); ctx.fill();
      }
    } ctx.restore(); stem(ctx, r);
  },
  (ctx, r, f) => { // Watermelon — stripes + king crown
    body(ctx, r, f); ctx.save(); clipCircle(ctx, r);
    ctx.strokeStyle = 'rgba(10,70,35,.75)'; ctx.lineCap = 'round';
    for (let i = -3; i <= 3; i++) {
      ctx.lineWidth = r * (i === 0 ? 0.16 : 0.13);
      ctx.beginPath();
      ctx.moveTo(i * r * 0.34, -r);
      ctx.bezierCurveTo(i * r * 0.52, -r * 0.35, i * r * 0.52, r * 0.35, i * r * 0.34, r);
      ctx.stroke();
    } ctx.restore();
    // golden crown — the Bazaar King
    ctx.save(); ctx.translate(0, -r * 0.98); ctx.rotate(-0.08);
    const w = r * 0.62, h = r * 0.4;
    const g = ctx.createLinearGradient(0, -h, 0, 0);
    g.addColorStop(0, '#fde047'); g.addColorStop(1, '#d97706');
    ctx.fillStyle = g; ctx.strokeStyle = '#92400e'; ctx.lineWidth = Math.max(1.5, r * 0.035);
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0); ctx.lineTo(-w / 2, -h * 0.75); ctx.lineTo(-w * 0.22, -h * 0.35);
    ctx.lineTo(0, -h); ctx.lineTo(w * 0.22, -h * 0.35); ctx.lineTo(w / 2, -h * 0.75);
    ctx.lineTo(w / 2, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e11d48';
    ctx.beginPath(); ctx.arc(0, -h * 0.28, r * 0.07, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  },
];

export function drawFruit(ctx, x, y, tier, angle = 0, scale = 1, withFace = true) {
  const f = FRUITS[tier], r = f.r * scale;
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  // soft ground shadow inside the fruit silhouette base
  PAINTERS[tier](ctx, r, f);
  shine(ctx, r);
  if (withFace) face(ctx, r, tier);
  ctx.restore();
}
