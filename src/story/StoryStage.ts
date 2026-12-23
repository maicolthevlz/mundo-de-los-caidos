import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../config/gameConfig';
import { CHARACTERS, CharId } from '../config/characters';
import { FrameDef } from '../config/kibaFrames';
import { LEVEL1_TITLE } from '../data/lore.es';
import { AmbientParticles } from '../world/ambient/AmbientParticles';
import { CityBackdrop } from '../ui/CityBackdrop';
import { imp, placeFrame, UI } from '../ui/ArcadeUI';
import type { ShotTitle, StageKind } from './types';

const GROUND_Y = 975;
const HERO_Y = 858;

/**
 * StoryStage — escena MUNDO de las cinemáticas (con cámara propia que hace zoom/pan). La UI (barras, subtítulos,
 * retratos) vive en StoryScene, por encima. Cada plano pide `build(kind)`; los personajes usan los FrameDefs oficiales
 * (misma escala que en juego: nunca se reescalan).
 */
export class StoryStage extends Phaser.Scene {
  private bg?: CityBackdrop;
  private ticks: ((t: number, dt: number) => void)[] = [];
  private frames!: Record<string, FrameDef>;
  private extra: AmbientParticles[] = [];
  ready = false;
  constructor() { super('StoryStage'); }

  create(): void {
    this.ready = false;
    this.frames = this.registry.get('frames') as Record<string, FrameDef>;
    this.cameras.main.setBackgroundColor(0x05060a);
    this.ready = true;
  }

  build(kind: StageKind, char: CharId, title?: ShotTitle): void {
    this.ticks = []; this.bg?.destroy(); for (const e of this.extra) e.destroy(); this.extra = [];
    this.tweens.killAll(); this.children.removeAll(true);
    this.cameras.main.setZoom(1).centerOn(GAME_W / 2, GAME_H / 2);
    switch (kind) {
      case 'skyline': this.bg = new CityBackdrop(this, { dim: 0.1, lamp: false, pointerParallax: false }); break;
      case 'street': this.bg = new CityBackdrop(this, { dim: 0.05, pointerParallax: false }); break;
      case 'march': this.march(); break;
      case 'hero': this.hero(char); break;
      case 'title': this.title(title); break;
      case 'stormSky': this.scape({ top: 0x0a0e1c, mid: 0x1c2a4a, bot: 0x3a4a6a, rain: 1, bolt: 1800, ridge: 0x0a0e18, tint: 0x6a7aa8 }); break;
      case 'stormLand': this.scape({ top: 0x0c1222, mid: 0x1e2e50, bot: 0x344466, rain: 1.4, bolt: 1200, ridge: 0x060a12, tint: 0x5a6a98, ruins: true }); break;
      case 'olympusSky': this.scape({ top: 0x4a6a9c, mid: 0x9ab4d8, bot: 0xe0d8c8, rain: 0, bolt: 0, ridge: 0x6a7898, tint: 0xf0ead8, gold: true, temple: true }); break;
      case 'olympusRuins': this.scape({ top: 0x2c3a62, mid: 0x6a7aa4, bot: 0xb4aab4, rain: 0, bolt: 2600, ridge: 0x2a3250, tint: 0xd8d0c0, gold: true, temple: true, ruins: true, broken: true }); break;
      case 'riftDark': this.scape({ top: 0x050308, mid: 0x1a0a14, bot: 0x3a1218, rain: 0, bolt: 0, ridge: 0x050204, tint: 0x6a2a2a, fire: true, souls: true }); break;
      case 'riftFire': this.scape({ top: 0x0a0306, mid: 0x3a0c10, bot: 0x8a2410, rain: 0, bolt: 0, ridge: 0x040203, tint: 0xa8402a, fire: true, souls: true }); break;
    }
  }

  /** Columna de siluetas de demonios caminando por el fondo (a su escala oficial, teñidas de negro con filo rojo). */
  private march(): void {
    this.bg = new CityBackdrop(this, { dim: 0.2, pointerParallax: false });
    const defs: { img: Phaser.GameObjects.Image; id: string; x: number; v: number; ph: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const id = i % 3 === 2 ? 'stalker_walk' : 'demon_walk';
      const img = this.add.image(0, 0, 'shadow').setDepth(-200 + i).setTint(0x08060a).setAlpha(0.96);
      defs.push({ img, id, x: 1900 + i * 330, v: 120 + (i % 3) * 18, ph: i * 1.3 });
    }
    this.ticks.push((_t, dt) => {
      for (const d of defs) {
        d.x -= d.v * dt / 1000; if (d.x < -300) d.x = GAME_W + 300;
        const n = 5, f = Math.floor((d.x + d.ph * 100) / 38) % n;
        placeFrame(d.img, this.frames[`${d.id}_${(f + n) % n + 1}`], d.x, GROUND_Y - 70 + (d.ph % 3) * 8, -1);
      }
    });
    // los ojos y la brasa de los demonios
    this.extra.push(new AmbientParticles(this, { key: 'fx_glow', max: 8, rate: 1.5, area: () => ({ x: 200, y: 780, w: 1500, h: 120 }), vx: [-20, 0], vy: [-10, 0], size: [40, 70], alpha: [0.2, 0.5], life: [3, 5], tint: [0xff2a10], add: true, depth: 460 }));
  }

  /** El personaje elegido entra caminando, se detiene y respira en idle. */
  private hero(char: CharId): void {
    this.bg = new CityBackdrop(this, { dim: 0.1, pointerParallax: false });
    const cfg = CHARACTERS[char];
    const sh = this.add.ellipse(0, HERO_Y + 3, cfg.shadowW * 1.1, 40, 0x000000, 0.55).setDepth(900);
    const img = this.add.image(0, 0, 'shadow').setDepth(901);
    let x = -220, idle = 0, idleI = 0, walkD = 0;
    const stopX = 860;
    this.ticks.push((_t, dt) => {
      const frames60 = dt / (1000 / 60);
      if (x < stopX) {
        const v = 210 * (0.35 + 0.65 * Math.min(1, (stopX - x) / 300 + 0.2));
        x += v * dt / 1000; walkD += v * dt / 1000;
        const id = cfg.walk.frames[Math.floor(walkD / cfg.walk.stride) % cfg.walk.frames.length];
        placeFrame(img, this.frames[id], x, HERO_Y);
      } else {
        idle += frames60;
        const d = cfg.idle.durations[idleI % cfg.idle.frames.length];
        if (idle >= d) { idle -= d; idleI++; }
        placeFrame(img, this.frames[cfg.idle.frames[idleI % cfg.idle.frames.length]], x, HERO_Y);
      }
      sh.x = x;
    });
  }

  /** Escenario de cielo/paisaje parametrizado (niveles 2, 3 y gancho del Yomi). Procedural: TEMP_STORY_*. */
  private scape(o: { top: number; mid: number; bot: number; rain: number; bolt: number; ridge: number; tint: number; ruins?: boolean; gold?: boolean; temple?: boolean; broken?: boolean; fire?: boolean; souls?: boolean }): void {
    const key = 'TEMP_story_sky_' + o.top.toString(16) + o.bot.toString(16);
    if (!this.textures.exists(key)) {
      const t = this.textures.createCanvas(key, 4, 256)!, c = t.getContext(), g = c.createLinearGradient(0, 0, 0, 256), h = (n: number) => '#' + n.toString(16).padStart(6, '0');
      g.addColorStop(0, h(o.top)); g.addColorStop(0.55, h(o.mid)); g.addColorStop(1, h(o.bot)); c.fillStyle = g; c.fillRect(0, 0, 4, 256); t.refresh();
    }
    this.add.image(0, 0, key).setOrigin(0).setDisplaySize(GAME_W, GAME_H).setDepth(-100);
    if (!this.textures.exists('TEMP_story_cloud')) {
      const t = this.textures.createCanvas('TEMP_story_cloud', 512, 256)!, c = t.getContext();
      for (let i = 0; i < 40; i++) { const x = Math.random() * 512, y = 40 + Math.random() * 170, r = 40 + Math.random() * 90; for (const ox of [0, -512, 512]) { const g = c.createRadialGradient(x + ox, y, 4, x + ox, y, r); g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x + ox - r, y - r, r * 2, r * 2); } }
      t.refresh();
    }
    const cl = this.add.tileSprite(0, 0, GAME_W, 560, 'TEMP_story_cloud').setOrigin(0).setDepth(-90).setAlpha(0.55).setTint(o.tint).setTileScale(2.6, 2.2);
    const cl2 = this.add.tileSprite(0, 260, GAME_W, 480, 'TEMP_story_cloud').setOrigin(0).setDepth(-80).setAlpha(0.35).setTint(o.tint).setTileScale(3.2, 2.4);
    this.ticks.push((_t, dt) => { cl.tilePositionX += dt * 0.012; cl2.tilePositionX += dt * 0.026; });
    // siluetas: crestas + (opcional) templo / ruinas
    const g = this.add.graphics().setDepth(-60);
    g.fillStyle(o.ridge, 1);
    let y = 760; g.beginPath(); g.moveTo(0, GAME_H);
    for (let x = 0; x <= GAME_W; x += 40) { y += (Math.random() - 0.5) * 50; y = Math.max(680, Math.min(860, y)); g.lineTo(x, y); }
    g.lineTo(GAME_W, GAME_H); g.closePath(); g.fillPath();
    if (o.temple) { g.fillStyle(o.ridge, 0.85); const bx = 1050, by = 640; g.fillRect(bx - 330, by, 660, 40); for (let i = 0; i < 9; i++) g.fillRect(bx - 300 + i * 74, by - 150, 18, 150); g.fillTriangle(bx - 350, by - 150, bx, by - 260, bx + 350, by - 150); if (o.gold) { g.fillStyle(0xffe49a, 0.5); for (let i = 0; i < 8; i++) g.fillRect(bx - 270 + i * 74, by - 70, 10, 40); } }
    if (o.ruins) { g.fillStyle(o.ridge, 1); for (let i = 0; i < 7; i++) { const x = 160 + i * 260 + Math.random() * 60, h = 90 + Math.random() * 190; g.fillRect(x, 820 - h, 34, h); if (!o.broken || Math.random() < 0.5) g.fillRect(x - 10, 820 - h - 14, 54, 14); } }
    if (o.fire) { const glow = this.add.image(GAME_W / 2, 800, 'fx_glow').setDisplaySize(2400, 600).setTint(0xff4a20).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35).setDepth(-55); this.tweens.add({ targets: glow, alpha: 0.6, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); }
    if (o.rain > 0) this.extra.push(new AmbientParticles(this, { key: 'fx_px', max: Math.round(160 * o.rain), rate: 140 * o.rain, area: () => ({ x: -200, y: -40, w: GAME_W + 400, h: 20 }), vx: [-380, -300], vy: [1100, 1400], size: [2, 3], alpha: [0.35, 0.7], life: [0.9, 1.1], tint: [0xcfe0ff], depth: 20, prewarm: true }));
    if (o.gold) this.extra.push(new AmbientParticles(this, { key: 'fx_px', max: 50, rate: 8, area: () => ({ x: 0, y: 300, w: GAME_W, h: 600 }), vx: [-10, 14], vy: [-30, -8], size: [3, 6], alpha: [0.4, 0.95], life: [4, 7], tint: [0xffe49a, 0xfff0c0], add: true, depth: 30, twinkle: true, prewarm: true }));
    if (o.souls) this.extra.push(new AmbientParticles(this, { key: 'fx_glow', max: 22, rate: 3, area: () => ({ x: 0, y: 760, w: GAME_W, h: 160 }), vx: [-10, 20], vy: [-70, -30], size: [40, 80], alpha: [0.15, 0.4], life: [4, 7], tint: [0x9fb8ff, 0xc8a0ff], add: true, depth: 30, prewarm: true }));
    if (o.fire) this.extra.push(new AmbientParticles(this, { key: 'fx_px', max: 60, rate: 14, area: () => ({ x: 0, y: 900, w: GAME_W, h: 120 }), vx: [-30, 50], vy: [-170, -70], size: [3, 6], alpha: [0.5, 1], life: [2.5, 4.5], tint: [0xff9a40, 0xff6a20], add: true, depth: 31, twinkle: true, prewarm: true }));
    if (o.bolt > 0) {
      let tt = 900;
      this.ticks.push((_t, dt) => { tt -= dt; if (tt <= 0) { tt = o.bolt * (0.6 + Math.random() * 0.8); this.fx('lightning'); } });
    }
  }

  private title(t?: ShotTitle): void {
    this.cameras.main.setBackgroundColor(0x040408);
    const g = this.add.image(GAME_W / 2, GAME_H / 2 + 40, 'fx_glow').setDisplaySize(1700, 700).setTint(0xff5a20).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(10);
    this.tweens.add({ targets: g, alpha: 0.4, duration: 1400, delay: 700 });
    this.extra.push(new AmbientParticles(this, { key: 'fx_flake', max: 70, rate: 24, area: () => ({ x: -100, y: -30, w: GAME_W + 300, h: 20 }), vx: [-120, -50], vy: [50, 110], size: [6, 13], alpha: [0.3, 0.7], life: [9, 13], tint: [0xd0c8c4], depth: 100, sway: 30, prewarm: true }));
    const T = t ?? { kicker: LEVEL1_TITLE.kicker, name: LEVEL1_TITLE.name };
    const k = this.add.text(GAME_W / 2, GAME_H / 2 - 120, T.kicker, imp(64, UI.emberHex, 6, 18)).setOrigin(0.5).setAlpha(0).setDepth(20);
    const bar = this.add.rectangle(GAME_W / 2, GAME_H / 2 - 66, 0, 5, UI.red).setDepth(20);
    const big = this.add.text(GAME_W / 2, GAME_H / 2 + 30, T.name, imp(T.name.length > 18 ? 110 : 150, UI.bone, 10, 4)).setOrigin(0.5).setAlpha(0).setDepth(20);
    big.setShadow(0, 0, T.glow ?? '#ff4a10', 36, false, true);
    if (T.sub) { const sub = this.add.text(GAME_W / 2, GAME_H / 2 + 150, T.sub, imp(44, UI.emberHex, 6, 8)).setOrigin(0.5).setAlpha(0).setDepth(20); this.tweens.add({ targets: sub, alpha: 1, duration: 600, delay: 1500 }); }
    this.tweens.add({ targets: k, alpha: 1, duration: 400, delay: 200 });
    this.tweens.add({ targets: bar, width: 760, duration: 500, delay: 500, ease: 'Cubic.easeOut' });
    this.time.delayedCall(900, () => { big.setAlpha(1).setScale(1.08); this.tweens.add({ targets: big, scale: 1, duration: 260, ease: 'Cubic.easeOut' }); });
  }

  // ---- efectos que dispara el director
  fx(kind: 'flash' | 'shake' | 'lightning' | 'quake' | 'redpulse'): void {
    const cam = this.cameras.main;
    const sheet = (c: number, a: number, ms: number) => {
      const r = this.add.rectangle(0, 0, GAME_W, GAME_H, c, a).setOrigin(0).setDepth(8000).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: r, alpha: 0, duration: ms, ease: 'Cubic.easeOut', onComplete: () => r.destroy() });
    };
    if (kind === 'flash') sheet(0xffb060, 0.55, 800);
    else if (kind === 'lightning') { sheet(0xbcd8ff, 0.7, 110); this.time.delayedCall(150, () => sheet(0xbcd8ff, 0.45, 420)); }
    else if (kind === 'shake') cam.shake(320, 0.006);
    else if (kind === 'quake') { cam.shake(900, 0.004); sheet(0xff6a20, 0.18, 900); }
    else if (kind === 'redpulse') sheet(0xff1a10, 0.35, 1200);
  }

  update(t: number, dt: number): void {
    this.bg?.update(t, dt);
    for (const f of this.ticks) f(t, dt);
    for (const e of this.extra) e.update(dt, -60);
  }
}
