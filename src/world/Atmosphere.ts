import Phaser from 'phaser';
import { GAME_H, GAME_W } from '../config/gameConfig';
import { quality } from '../config/quality';
import type { Effects } from '../core/Effects';

/**
 * ATMÓSFERA reactiva (procedural, sin assets nuevos):
 *  - VIENTO con rachas: empuja ceniza, humo, polvo y escombros (Particles.wind).
 *  - CENIZA en 3 capas de profundidad (lejana/media/cercana) con parallax propio respecto a la cámara.
 *  - IMPULSOS: golpes fuertes, impactos contra paredes y destrucciones levantan la ceniza cercana.
 *  - BANDAS de bruma/nube a la deriva (profundidad) y RELÁMPAGOS de la invasión.
 *  - LUCES REACTIVAS: cada impacto/ataque eléctrico emite un destello aditivo que ilumina el entorno (calidad media+).
 * Todos los contadores escalan con la calidad visual (config/quality.ts).
 */
interface Ash { img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; ix: number; iy: number; layer: 0 | 1 | 2; a: number; ph: number; spin: number }

const LAYERS = [
  // sf = cuánto se desplaza con la cámara; fall = caída px/s; k = sensibilidad al viento; scale; alpha; depth
  { n: 34, sf: 0.55, fall: 14, k: 0.55, s: [0.1, 0.18], a: [0.18, 0.34], depth: 18000, tex: 'fx_flake' },
  { n: 30, sf: 1.0, fall: 26, k: 0.9, s: [0.16, 0.3], a: [0.3, 0.6], depth: 19000, tex: 'fx_flake' },
  { n: 10, sf: 1.7, fall: 48, k: 1.5, s: [0.7, 1.4], a: [0.1, 0.2], depth: 19050, tex: 'ashdot' },
] as const;

export interface AtmoOpts {
  /** Ceniza y nubes (la sala de entrenamiento solo usa luces y polvo). */
  ash: boolean;
  /** Viento base (px/s) según la X del mundo en el centro de pantalla. */
  windAt?: (x: number) => number;
  /** 0..1: intensidad de relámpagos/energía (arena final). */
  stormAt?: (x: number) => number;
  /** Factor "bajo tierra" 0..1 (apaga ceniza y nubes). */
  indoorAt?: (x: number) => number;
}

export class Atmosphere {
  wind = 0;

  /**
   * Racha a peticion. `fuerza` 0..1 por encima del viento ambiental; decae
   * sola en algo menos de un segundo por unidad. Sirve para que el escenario
   * y el personaje compartan la misma atmosfera durante un acontecimiento
   * (transformacion, definitiva, llegada de jefe) sin que nadie tenga que
   * acordarse de apagarla despues.
   */
  rafaga(fuerza: number): void {
    this.empuje = Math.max(this.empuje, Math.max(0, Math.min(1.4, fuerza)));
  }

  private t = 0;
  private gust = 0; private gustT = 4000; private gustLeft = 0;
  /** Refuerzo puntual de racha pedido por un acontecimiento (0 = ninguno). */
  private empuje = 0;
  private ash: Ash[] = [];
  private lastScroll: number | null = null;
  private cloud?: Phaser.GameObjects.TileSprite;
  private mist?: Phaser.GameObjects.TileSprite;
  private flashRect: Phaser.GameObjects.Rectangle;
  private flashK = 0; private flashT = 6000;
  private lightImgs: Phaser.GameObjects.Image[] = [];
  /** estadística QA */
  visibleAsh = 0;

  constructor(private scene: Phaser.Scene, private fx: Effects, private o: AtmoOpts) {
    if (o.ash) {
      this.cloudTexture();
      this.cloud = scene.add.tileSprite(0, 40, GAME_W, 360, 'TEMP_cloud').setOrigin(0).setScrollFactor(0).setDepth(-97).setAlpha(0.22).setTint(0x8c78c8);
      this.mist = scene.add.tileSprite(0, 520, GAME_W, 250, 'TEMP_cloud').setOrigin(0).setScrollFactor(0).setDepth(-78.5).setAlpha(0.1).setTint(0xb8aad0).setTileScale(1.4, 0.8);
      for (const [li, L] of LAYERS.entries()) {
        for (let i = 0; i < L.n; i++) {
          const img = scene.add.image(0, 0, L.tex).setScrollFactor(0).setDepth(L.depth).setVisible(false);
          this.ash.push({ img, x: Math.random() * GAME_W, y: Math.random() * GAME_H, vx: 0, vy: L.fall, ix: 0, iy: 0, layer: li as 0 | 1 | 2, a: Phaser.Math.FloatBetween(L.a[0], L.a[1]), ph: Math.random() * 6.28, spin: Phaser.Math.FloatBetween(-2, 2) });
          img.setScale(Phaser.Math.FloatBetween(L.s[0], L.s[1])).setTint(Math.random() < 0.18 ? 0xffb070 : 0xd8d8e8);
          img.setRotation(Math.random() * 6.28);
        }
      }
    }
    this.flashRect = scene.add.rectangle(0, 0, GAME_W, GAME_H, 0xa070ff, 0).setOrigin(0).setScrollFactor(0).setDepth(19500).setBlendMode(Phaser.BlendModes.ADD);
    for (let i = 0; i < 8; i++) this.lightImgs.push(scene.add.image(0, 0, 'fx_glow').setDepth(9050).setBlendMode(Phaser.BlendModes.ADD).setVisible(false));
    fx.onImpulse = (x, y, p, d) => this.impulse(x, y, p, d);
  }

  private cloudTexture(): void {
    if (this.scene.textures.exists('TEMP_cloud')) return;
    const c = this.scene.textures.createCanvas('TEMP_cloud', 1024, 256)!;
    const ctx = c.getContext();
    let s = 77;
    const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < 38; i++) {
      const x = r() * 1024, y = 40 + r() * 176, rad = 40 + r() * 90;
      for (const ox of [-1024, 0, 1024]) { // sin costura horizontal
        const g = ctx.createRadialGradient(x + ox, y, 0, x + ox, y, rad);
        g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(x + ox - rad, y - rad, rad * 2, rad * 2);
      }
    }
    c.refresh();
  }

  /** Empuja la ceniza cercana al punto (coords de MUNDO). */
  impulse(wx: number, wy: number, power: number, dir: number): void {
    if (!this.o.ash) return;
    const sx = wx - this.scene.cameras.main.scrollX, sy = wy - this.scene.cameras.main.scrollY;
    for (const a of this.ash) {
      const dx = a.x - sx, dy = a.y - sy, d2 = dx * dx + dy * dy;
      if (d2 > 380 * 380) continue;
      const k = (1 - Math.sqrt(d2) / 380) * power;
      const dd = Math.hypot(dx, dy) || 1;
      a.ix += (dir !== 0 ? dir * 260 : dx / dd * 300) * k * (0.6 + a.layer * 0.4);
      a.iy += (dy / dd * 220 - 110) * k;
    }
  }

  update(scrollX: number, dtMs: number): void {
    const dt = Math.min(dtMs, 50) / 1000;
    this.t += dtMs;
    const cx = scrollX + GAME_W / 2;
    const center=this.fx.parts.environmentSampler?.(cx,800),weatherDt=dt*(center?.timeScale??1);
    const base = this.o.windAt ? this.o.windAt(cx) : -50;
    const indoor = this.o.indoorAt ? this.o.indoorAt(cx) : 0;
    // rachas: cada 5-11 s sube el viento ×3 durante ~2.2 s
    this.gustT -= dtMs;
    if (this.gustT <= 0) { this.gustLeft = 1800 + Math.random() * 1200; this.gustT = 5000 + Math.random() * 6000; }
    this.gustLeft = Math.max(0, this.gustLeft - dtMs);
    // Un acontecimiento puede forzar su propia racha por encima del patron
    // ambiental. Sube rapido y baja sola, asi que el viento recupera su ritmo
    // normal sin intervencion.
    this.empuje = Math.max(0, this.empuje - dt * 1.1);
    const gTarget = Math.max(this.gustLeft > 0 ? 1 : 0, Math.min(1, this.empuje));
    this.gust += (gTarget - this.gust) * Math.min(1, dt * (this.empuje > this.gust ? 6 : 1.8));
    this.wind = (base * (1 + 2.2 * this.gust) + Math.sin(this.t / 1300) * 14) * (1 - 0.85 * indoor)*(center?.windScale??1);
    this.fx.parts.wind = this.wind;

    // ---- ceniza
    if (this.o.ash) {
      const ds = this.lastScroll === null ? 0 : scrollX - this.lastScroll;
      this.lastScroll = scrollX;
      const out = 1 - indoor;
      const show = Math.max(1,Math.round(quality.n(this.ash.length, 'ambient')*(center?.ambientDensity??1)));
      let vis = 0;
      for (let i = 0; i < this.ash.length; i++) {
        const a = this.ash[i];
        const L = LAYERS[a.layer];
        // el recorte por calidad quita primero las partículas de las capas intermedias (se conserva profundidad)
        if (out <= 0.02 || (i * 7) % this.ash.length >= show) { a.img.setVisible(false); continue; }
        vis++;
        const sample=this.fx.parts.environmentSampler?.(scrollX+a.x,a.y),localDt=dt*(sample?.timeScale??1);
        const target = (this.wind+(sample?.windX??0)) * L.k;
        a.vx += (target - a.vx) * Math.min(1, localDt * 1.4);
        a.ph += localDt * (1.2 + a.layer * 0.5);
        const sway = Math.sin(a.ph) * 14 * (1 + a.layer);
        a.ix *= Math.max(0, 1 - localDt * 2.2); a.iy *= Math.max(0, 1 - localDt * 2.2);
        a.x += (a.vx + sway + a.ix) * localDt - ds * L.sf;
        a.y += (L.fall + Math.cos(a.ph * 0.8) * 9 + a.iy) * localDt;
        if (a.y > GAME_H + 20) { a.y = -20; a.x = Math.random() * GAME_W; }
        else if (a.y < -40) a.y = GAME_H + 10;
        if (a.x < -30) a.x = GAME_W + 30; else if (a.x > GAME_W + 30) a.x = -30;
        a.img.setPosition(a.x, a.y).setAlpha(a.a * out).setRotation(a.img.rotation + a.spin * localDt).setVisible(true);
      }
      this.visibleAsh = vis;
      if (this.cloud) {
        this.cloud.tilePositionX += (this.wind * 0.05 + 3) * weatherDt; this.cloud.tilePositionX += ((scrollX - (this.cloud.getData('s') ?? scrollX)) * 0.06);
        this.cloud.setData('s', scrollX);
        this.cloud.setAlpha(0.22 * out * (quality.level === 'low' ? 0.6 : 1));
      }
      if (this.mist) {
        this.mist.tilePositionX += (this.wind * 0.12) * weatherDt + ((scrollX - (this.mist.getData('s') ?? scrollX)) * 0.5);
        this.mist.setData('s', scrollX);
        this.mist.setAlpha((0.1 + 0.05 * this.gust) * out * (quality.level === 'low' ? 0 : 1));
      }
    }

    // ---- relámpagos de la invasión (arena): destello violeta + sacudida de luz
    const storm = this.o.stormAt ? this.o.stormAt(cx) : 0;
    this.flashT -= dtMs * (0.3 + storm);
    if (storm > 0.05 && this.flashT <= 0) { this.flashK = 1; this.flashT = 4500 + Math.random() * 6500; }
    this.flashK *= Math.pow(0.001, dt * 1.6 / 1); // decae rápido
    this.flashRect.setAlpha(this.flashK * 0.16 * storm * (quality.q.lights ? 1 : 0.5));

    // ---- luces reactivas (impactos, rayos, avisos de ataque)
    const lights = quality.q.lights ? this.fx.lights : [];
    for (let i = 0; i < this.lightImgs.length; i++) {
      const im = this.lightImgs[i], l = lights[i];
      if (!l) { im.setVisible(false); continue; }
      const k = l.t / l.ms;
      im.setVisible(true).setPosition(l.x, l.y).setScale(l.r / 64).setTint(l.color).setAlpha(l.a * (1 - k) * (1 - k * 0.5));
    }
  }

  /** Relámpago manual (eventos de la historia / QA). */
  lightning(): void { this.flashK = 1; }
}
