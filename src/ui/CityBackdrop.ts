import Phaser from 'phaser';
import { audio } from '../core/audioHooks';
import { envKey, EnvMeta } from '../world/envConfig';
import { AmbientParticles } from '../world/ambient/AmbientParticles';
import { FlickeringLight } from '../world/ambient/FlickeringLight';
import { quality } from '../config/quality';

const W = 1920, H = 1080;
const ORDER = ['partial_collapse_10', 'brutalist_08', 'fireescape_apartments_07', 'artdeco_09', 'corner_market_06', 'brutalist_08', 'partial_collapse_10', 'fireescape_apartments_07'];

export interface BackdropOpts {
  /** 0 = menú principal (vivo), 1 = más oscuro/desenfocado (selección / opciones). */
  dim?: number;
  /** Cámara mínima de parallax con el ratón. */
  pointerParallax?: boolean;
  /** Sin farola de primer plano (cinemática / selección dejan el centro libre). */
  lamp?: boolean;
}

/**
 * CityBackdrop — fondo animado de ciudad en ruinas para menús (y reutilizable en cinemáticas):
 * cielo con fuego en el horizonte, nubes, skyline lejano y medio con ventanas titilantes y balizas rojas,
 * columnas de humo, ceniza en dos planos, destellos lejanos de la invasión, suelo con farolas que parpadean
 * (una con fallo, una rota con chispas) y viñeta. Todo procedural + los PNG de edificios existentes.
 */
export class CityBackdrop {
  private lights: FlickeringLight[] = [];
  private parts: AmbientParticles[] = [];
  private layers: { o: Phaser.GameObjects.Image[]; k: number }[] = [];
  private clouds: { i: Phaser.GameObjects.Image; v: number }[] = [];
  private flash!: Phaser.GameObjects.Rectangle;
  private flashT = 3000;
  private glow!: Phaser.GameObjects.Image;
  private t = 0;
  private px = 0;
  private onMove = (p: Phaser.Input.Pointer) => { this.px = (p.x / W - 0.5); };
  readonly dimRect: Phaser.GameObjects.Rectangle;

  constructor(private scene: Phaser.Scene, opts: BackdropOpts = {}) {
    const meta = scene.registry.get('env') as EnvMeta;
    // ---- cielo
    if (!scene.textures.exists('ui_sky')) {
      const t = scene.textures.createCanvas('ui_sky', 4, 256)!, c = t.getContext();
      const g = c.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, '#05060d'); g.addColorStop(0.3, '#160b1a'); g.addColorStop(0.52, '#3a1414'); g.addColorStop(0.68, '#80301a'); g.addColorStop(0.76, '#c4561f'); g.addColorStop(1, '#c4561f');
      c.fillStyle = g; c.fillRect(0, 0, 4, 256); t.refresh();
    }
    if (!scene.textures.exists('ui_vig')) {
      const t = scene.textures.createCanvas('ui_vig', 256, 144)!, c = t.getContext();
      const g = c.createRadialGradient(128, 72, 40, 128, 72, 150);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.65, 'rgba(0,0,0,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0.7)');
      c.fillStyle = g; c.fillRect(0, 0, 256, 144); t.refresh();
    }
    scene.add.image(0, 0, 'ui_sky').setOrigin(0).setDisplaySize(W, H).setDepth(-300);
    this.glow = scene.add.image(W * 0.62, 740, 'fx_glow').setDisplaySize(1800, 560).setTint(0xff7a28).setAlpha(0.4).setBlendMode(Phaser.BlendModes.ADD).setDepth(-299);
    // estrellas/ascuas lejanas
    for (let i = 0; i < 40; i++) scene.add.image(Math.random() * W, Math.random() * 380, 'fx_px').setDisplaySize(2, 2).setAlpha(0.15 + Math.random() * 0.3).setDepth(-298);
    // nubes de humo
    for (let i = 0; i < 5; i++) {
      const im = scene.add.image(Math.random() * W, 240 + Math.random() * 300, 'fx_smoke').setDisplaySize(900 + Math.random() * 500, 300 + Math.random() * 160).setTint(i % 2 ? 0x3a1a20 : 0x1c1a28).setAlpha(0.42).setDepth(-297 + i * 0.01);
      this.clouds.push({ i: im, v: 6 + Math.random() * 10 });
    }
    // ---- skyline lejano + medio
    const mk = (base: number, sc: number, tint: number, depth: number, k: number, start: number, alpha = 1, gap = 0.8) => {
      const arr: Phaser.GameObjects.Image[] = [];
      let x = start, n = 0;
      while (x < W + 300) {
        const id = ORDER[n++ % ORDER.length], m = meta['bld_' + id];
        const s = sc / (m.t ?? 1) * (0.9 + ((n * 37) % 20) / 100);
        const im = scene.add.image(x, base, envKey('bld_' + id)).setOrigin(0, 1).setScale(s).setTint(tint).setAlpha(alpha).setDepth(depth).setFlipX(n % 2 === 0);
        arr.push(im); x += m.w * s * gap;
      }
      this.layers.push({ o: arr, k });
      return arr;
    };
    mk(790, 0.3, 0x6a3a48, -280, 6, -200, 1, 1.15);
    scene.add.image(W * 0.5, 800, 'fx_glow').setDisplaySize(2600, 560).setTint(0xff6420).setAlpha(0.5).setBlendMode(Phaser.BlendModes.ADD).setDepth(-275);
    const mid = mk(880, 0.5, 0x2a1628, -270, 14, -320, 1, 1.0);
    // ventanas titilantes + balizas rojas sobre el plano medio
    mid.forEach((b, i) => {
      const w = b.displayWidth, h = b.displayHeight;
      for (let k = 0; k < 5; k++) {
        const wx = b.x + w * (0.18 + Math.random() * 0.62), wy = b.y - h * (0.12 + Math.random() * 0.6);
        const r = scene.add.rectangle(wx, wy, 9 + Math.random() * 5, 13, k % 3 === 0 ? 0xff8a30 : 0xffc060).setBlendMode(Phaser.BlendModes.ADD).setDepth(-269.9).setAlpha(0.5);
        const l = new FlickeringLight([{ img: r, base: 0.55 }], k % 4 === 0 ? 'fail' : 'buzz', i * 7 + k, 0.5 + Math.random() * 0.6);
        this.lights.push(l); this.layers[this.layers.length - 1].o.push(r as unknown as Phaser.GameObjects.Image);
      }
      if (i % 2 === 0) {
        const bx = b.x + w * 0.5, by = b.y - h + 6;
        const g = scene.add.image(bx, by, 'fx_glow').setDisplaySize(46, 46).setTint(0xff2010).setBlendMode(Phaser.BlendModes.ADD).setDepth(-269.8);
        this.lights.push(new FlickeringLight([{ img: g, base: 1 }], 'blink', i * 1.7)); this.layers[this.layers.length - 1].o.push(g);
      }
    });
    // columnas de humo desde el horizonte
    for (const x of [W * 0.2, W * 0.55, W * 0.82]) {
      this.parts.push(new AmbientParticles(scene, { key: 'fx_smoke', max: 28, rate: 5, area: () => ({ x: x - 30, y: 760, w: 60, h: 30 }), vx: [4, 22], vy: [-46, -26], size: [110, 190], alpha: [0.22, 0.4], life: [7, 11], tint: [0x2a1a1e, 0x3a1c14, 0x1c1a22], depth: -268, grow: 1.6, sway: 20, swayHz: 0.15, windK: 0.4, prewarm: true }));
    }
    // destello lejano de la invasión
    this.flash = scene.add.rectangle(0, 0, W, 760, 0xffb060, 0).setOrigin(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(-266);

    // ---- suelo
    const ground = scene.add.tileSprite(0, 900, W, 200, envKey('asphalt_dark')).setOrigin(0).setTileScale(0.73, 0.4).setTint(0x4a4458).setDepth(-250);
    void ground;
    scene.add.rectangle(0, 886, W, 20, 0x2a2430).setOrigin(0).setDepth(-249);
    scene.add.rectangle(0, 884, W, 4, 0x6a5a62, 0.7).setOrigin(0).setDepth(-248);
    const hg = scene.add.image(0, 1080, 'ui_sky').setOrigin(0, 1).setDisplaySize(W, 220).setTint(0x000000).setAlpha(0.55).setDepth(-247);
    void hg;
    // ---- farolas
    if (opts.lamp !== false) {
      this.lamp(meta, 1480, 990, 1.0, 'buzz', 3);
      this.lamp(meta, 1160, 965, 0.8, 'fail', 11);
      this.lamp(meta, 820, 950, 0.68, 'broken', 5, true);
    }
    // ---- ceniza en dos planos
    const area = (y0: number) => () => ({ x: -100, y: y0, w: W + 400, h: 40 });
    this.parts.push(new AmbientParticles(scene, { key: 'fx_flake', max: 80, rate: 22, area: area(-30), vx: [-70, -30], vy: [36, 70], size: [5, 9], alpha: [0.25, 0.55], life: [14, 22], tint: [0xcfc6c0, 0x9a8f90], depth: 400, sway: 22, swayHz: 0.4, spin: [-2, 2], prewarm: true }));
    this.parts.push(new AmbientParticles(scene, { key: 'fx_flake', max: 26, rate: 5, area: area(-60), vx: [-190, -110], vy: [110, 190], size: [11, 18], alpha: [0.35, 0.7], life: [8, 11], tint: [0xe4dcd6], depth: 700, sway: 40, swayHz: 0.3, spin: [-3, 3], prewarm: true }));
    this.parts.push(new AmbientParticles(scene, { key: 'fx_px', max: 22, rate: 3, area: () => ({ x: 200, y: 700, w: 1500, h: 200 }), vx: [-30, 30], vy: [-90, -40], size: [3, 5], alpha: [0.5, 1], life: [2.5, 4.5], tint: [0xff9a40, 0xff6a20], add: true, depth: 450, twinkle: true, prewarm: true }));
    // ---- viñeta + atenuación
    this.dimRect = scene.add.rectangle(0, 0, W, H, 0x000000, opts.dim ?? 0).setOrigin(0).setDepth(800);
    scene.add.image(0, 0, 'ui_vig').setOrigin(0).setDisplaySize(W, H).setDepth(801);
    if (opts.pointerParallax !== false) { scene.input.on('pointermove', this.onMove); scene.events.once('shutdown', () => this.destroy()); }
  }

  private lamp(meta: EnvMeta, x: number, y: number, s: number, mode: 'buzz' | 'fail' | 'broken', seed: number, broken = false): void {
    const sc = scene_s(s), m = meta['prop_streetlamp_' + (broken ? 'damage2' : 'intact')] ?? meta.prop_streetlamp_intact;
    const img = this.scene.add.image(x, y, envKey(broken ? 'prop_streetlamp_damage2' : 'prop_streetlamp_intact')).setOrigin((m.px ?? 0) / m.w, (m.py ?? m.h) / m.h).setScale(sc).setDepth(-240 + y * 0.001).setTint(0x8a8a98);
    void img;
    const gx = x + (broken ? 237 : 163) * sc / 0.84 * 0.84, gy = y - (broken ? 583 : 599) * sc / 0.84 * 0.84;
    const halo = this.scene.add.image(gx, gy, 'fx_glow').setDisplaySize(420 * s, 420 * s).setTint(0xffd890).setBlendMode(Phaser.BlendModes.ADD).setDepth(-239);
    const cone = this.scene.add.image(gx, gy + 10, 'fx_glow').setDisplaySize(330 * s, 760 * s).setOrigin(0.5, 0.1).setTint(0xffc880).setBlendMode(Phaser.BlendModes.ADD).setDepth(-239.5);
    const pool = this.scene.add.image(gx - 20, y + 10, 'fx_glow').setDisplaySize(620 * s, 140 * s).setTint(0xffc070).setBlendMode(Phaser.BlendModes.ADD).setDepth(-238);
    const L = new FlickeringLight([{ img: halo, base: 0.85 }, { img: cone, base: 0.3 }, { img: pool, base: 0.4 }], mode, seed);
    // Flickering is visual; a continuous electronic buzz overwhelms the menu mix.
    if (mode === 'broken') {
      const sp = new AmbientParticles(this.scene, { key: 'fx_px', max: 14, rate: 0, area: () => ({ x: gx - 6, y: gy, w: 12, h: 12 }), vx: [-90, 90], vy: [-60, 160], size: [3, 5], alpha: [0.8, 1], life: [0.35, 0.8], tint: [0xffe090, 0xffb040], add: true, depth: -238.5 });
      this.parts.push(sp);
      L.onSpark = () => { sp.burst(9); this.glow.setAlpha(0.5); };
    }
    this.lights.push(L);
  }

  update(tMs: number, dtMs: number): void {
    this.t = tMs;
    for (const l of this.lights) l.update(tMs, dtMs);
    const d = quality.level === 'low' ? 0.5 : quality.level === 'medium' ? 0.75 : 1;
    for (const p of this.parts) { p.density = d; p.update(dtMs, -60); }
    for (const c of this.clouds) { c.i.x -= c.v * dtMs * 0.001; if (c.i.x < -c.i.displayWidth * 0.5) c.i.x = W + c.i.displayWidth * 0.5; }
    // parallax suave: respiración automática + ratón
    const sway = Math.sin(tMs * 0.00013) * 0.5 + this.px;
    for (const L of this.layers) for (const o of L.o) o.setData('bx', o.getData('bx') ?? o.x), o.x = o.getData('bx') - sway * L.k * 2;
    // resplandor del fuego y destellos lejanos
    this.glow.setAlpha(0.34 + 0.08 * Math.sin(tMs * 0.0011) + (this.glow.alpha > 0.5 ? -0.02 : 0));
    this.flashT -= dtMs;
    if (this.flashT <= 0) {
      this.flashT = 5500 + Math.random() * 7000;
      this.flash.setPosition(0, 0).setAlpha(0.22); this.scene.tweens.add({ targets: this.flash, alpha: 0, duration: 700, ease: 'Cubic.easeOut' });
      this.glow.setAlpha(0.65);
    }
  }
  destroy(): void { this.scene.input.off('pointermove', this.onMove); for (const p of this.parts) p.destroy(); this.parts.length = 0; this.lights.length = 0; }
  setDim(a: number, ms = 400): void { this.scene.tweens.add({ targets: this.dimRect, alpha: a, duration: ms }); }
}
const scene_s = (s: number) => 0.84 * s;
