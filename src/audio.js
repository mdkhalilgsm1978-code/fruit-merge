// Fruit Merge: Bazaar King — original synthesized music/SFX (2026-12-26).
// 3 new marimba-style bazaar loops, rotated. Silenced for ads/background.
const TRACKS = ['01-bazaar-morning', '02-mango-cart', '03-lantern-fair'];
const SFX = ['drop', 'merge', 'combo', 'button', 'select', 'powerup', 'coin', 'gameover', 'win', 'shake', 'bomb'];
class A {
  constructor() {
    this.reasons = new Set(); this.wanted = false; this.music = null; this.sfx = {};
    this.musicOn = true; this.sfxOn = true;
    this.track = Math.floor(Math.random() * TRACKS.length);
  }
  configure(settings) {
    this.musicOn = settings.music !== false;
    this.sfxOn = settings.sfx !== false;
    if (!this.musicOn && this.music) this.music.pause();
    if (this.musicOn && this.wanted) this._playMusic();
  }
  init() {
    for (const name of SFX) if (!this.sfx[name]) {
      const a = new Audio('assets/sfx/' + name + '.mp3');
      a.preload = 'auto'; a.volume = 0.9; this.sfx[name] = a;
    }
    if (this.wanted) this._playMusic();
  }
  silence(r) {
    this.reasons.add(r);
    if (this.music) this.music.pause();
    for (const a of Object.values(this.sfx)) { try { a.pause(); } catch {} }
  }
  unsilence(r) {
    this.reasons.delete(r);
    if (this.reasons.size) return;
    if (this.wanted) this._playMusic();
  }
  silenceForAd() { this.silence('ad'); }
  resumeAfterAd() { this.unsilence('ad'); }
  startMusic() { this.wanted = true; this._playMusic(); }
  _playMusic() {
    if (!this.wanted || !this.musicOn || this.reasons.size) return;
    if (!this.music) {
      this.music = new Audio(); this.music.volume = 0.4; this.music.preload = 'auto';
      this.music.addEventListener('ended', () => {
        this.track = (this.track + 1) % TRACKS.length;
        this.music.src = 'assets/music/' + TRACKS[this.track] + '.mp3';
        this._playMusic();
      });
      this.music.src = 'assets/music/' + TRACKS[this.track] + '.mp3';
    }
    const p = this.music.play(); if (p && p.catch) p.catch(() => {});
  }
  play(name) {
    if (!this.sfxOn || this.reasons.size) return;
    const a = this.sfx[name]; if (!a) return;
    try { a.currentTime = 0; const p = a.play(); if (p && p.catch) p.catch(() => {}); } catch {}
  }
}
export const audio = new A();
