// AI-generated fruit sprites (assets-src sprite sheet, chroma-keyed by
// tools/process_art.py). Canvas-drawn fallback while a sprite loads.
import { FRUITS } from './game-logic.js';

const sprites = FRUITS.map(f => {
  const img = new Image();
  img.src = `assets/fruits/${f.sprite}.webp`;
  return img;
});
// Per-fruit visual scale so the fruit body fills the physics circle
// (pineapple/strawberry sprites include crown/point outside the body).
const VISUAL_SCALE = [1.12, 1.18, 1.1, 1.1, 1.12, 1.12, 1.14, 1.34, 1.1, 1.14, 1.12];
const VISUAL_DY = [0, -0.04, 0, 0, -0.02, -0.02, -0.02, 0.1, 0, -0.03, -0.02];

export function drawFruit(ctx, x, y, tier, angle = 0, scale = 1) {
  const f = FRUITS[tier], r = f.r * scale;
  const img = sprites[tier];
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  if (img.complete && img.naturalWidth > 0) {
    const d = r * 2 * VISUAL_SCALE[tier];
    ctx.drawImage(img, -d / 2, -d / 2 + r * VISUAL_DY[tier], d, d);
  } else {
    const g = ctx.createRadialGradient(-r * 0.38, -r * 0.42, r * 0.15, 0, 0, r * 1.05);
    g.addColorStop(0, f.light); g.addColorStop(0.45, f.body); g.addColorStop(1, f.dark);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#40260f';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * r * 0.34, -r * 0.06, Math.max(2, r * 0.085),
        Math.max(2.5, r * 0.11), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#40260f'; ctx.lineWidth = Math.max(1.6, r * 0.05);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, r * 0.08, r * 0.16, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  }
  ctx.restore();
}
export function fruitSpriteUrl(tier) { return `assets/fruits/${FRUITS[tier].sprite}.webp`; }
