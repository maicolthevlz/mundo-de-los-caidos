import Phaser from 'phaser';
import type { Fighter } from '../../core/Fighter';
import { FLOOR } from '../../config/gameConfig';
import { quality } from '../../config/quality';

/**
 * BASURA SUELTA QUE REACCIONA AL PASO.
 *
 * Papeles y hojas de periódico (algunos quemados: estamos en la Calle de Ceniza) tirados en el
 * asfalto. Están quietos hasta que alguien pasa corriendo, esquiva, aterriza o cae cerca: el
 * aire que mueve el cuerpo los levanta, revolotean dándose la vuelta y vuelven a posarse. De vez
 * en cuando una racha de viento arrastra unos pocos. El escenario responde al jugador sin ruido:
 * en reposo no se mueve nada.
 *
 * Coste fijo: un pool pequeño de imágenes reasignado a las posiciones cercanas a la cámara
 * (las posiciones son deterministas, así que al volver atrás los papeles siguen donde estaban).
 */
export interface LitterConfig {
  /** Tramos del nivel donde hay basura (x0, x1) en px de mundo. */
  ranges: [number, number][];
  /** Piezas por cada 1000 px de calle. */
  density: number;
  /** Fracción de papeles quemados. */
  burnt: number;
  /** Dirección dominante del viento (1 = hacia la derecha). */
  wind: 1 | -1;
}

interface Piece { size: number; shade: number; x: number; y: number; z: number; vx: number; vz: number; rot: number; spin: number; flip: number; flipV: number; air: boolean; tex: string; img?: Phaser.GameObjects.Image }

/** Tintes multiplicativos: papel bajo la luz sucia de la calle (no blanco de interfaz). */
const LITTER_SHADES = [0x8f897c, 0x7d776c, 0x9a9283, 0x6f6a61];
const L = { pool: 34, margin: 260, reach: 78, depth: 34, kickSpeed: 300, gravity: 520, fall: 70, drag: 1.6, gustEvery: [5, 11] as const, gustShare: 0.18 };

export class LooseLitter {
  private pieces: Piece[] = [];
  private pool: Phaser.GameObjects.Image[] = [];
  private seen = new WeakMap<Fighter, { x: number; z: number }>();
  private gustT: number;
  private t = 0;

  constructor(private scene: Phaser.Scene, private cfg: LitterConfig) {
    LooseLitter.textures(scene);
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const n = quality.level === 'low' ? 0.5 : 1;
    for (const [x0, x1] of cfg.ranges) {
      const count = Math.round((x1 - x0) / 1000 * cfg.density * n);
      for (let i = 0; i < count; i++) {
        const k = rnd();
        // tamaño y tono propios: ni todos iguales ni más claros que la calle en penumbra
        const size = 0.7 + rnd() * 0.75 + (rnd() < 0.12 ? 0.6 : 0), shade = LITTER_SHADES[Math.floor(rnd() * LITTER_SHADES.length)];
        this.pieces.push({ size, shade, x: x0 + rnd() * (x1 - x0), y: FLOOR.top + 12 + rnd() * (FLOOR.bottom - FLOOR.top - 20), z: 0, vx: 0, vz: 0,
          rot: rnd() * 6.28, spin: 0, flip: rnd() * 6.28, flipV: 0, air: false, tex: k < cfg.burnt ? 'litter_burnt' : k < cfg.burnt + 0.25 ? 'litter_sheet' : 'litter_news' });
      }
    }
    this.gustT = this.nextGust();
  }

  /** Piezas en el aire ahora mismo (QA). */
  get airborne(): number { return this.pieces.reduce((n, p) => n + (p.air ? 1 : 0), 0); }

  update(dtMs: number, viewX: number, viewW: number, fighters: readonly Fighter[]): void {
    const dt = Math.min(0.05, dtMs / 1000);
    this.t += dt;
    const lo = viewX - L.margin, hi = viewX + viewW + L.margin;
    // ---- quién mueve el aire: velocidad horizontal del cuerpo y aterrizajes / caídas
    const movers: { x: number; y: number; vx: number; land: number }[] = [];
    for (const f of fighters) {
      if (f.dead || f.x < lo || f.x > hi || (f.team !== 'player' && f.team !== 'enemy')) continue;
      const prev = this.seen.get(f) ?? { x: f.x, z: f.z };
      const vx = (f.x - prev.x) / Math.max(dt, 1e-3), land = prev.z > 40 && f.z <= 1 ? prev.z : 0;
      this.seen.set(f, { x: f.x, z: f.z });
      if (Math.abs(vx) > L.kickSpeed || land) movers.push({ x: f.x, y: f.y, vx, land });
    }
    // ---- racha de viento ocasional
    let gust = false;
    if ((this.gustT -= dt) <= 0) { gust = true; this.gustT = this.nextGust(); }
    // ---- reasignar el pool a las piezas visibles
    let used = 0;
    for (const p of this.pieces) {
      const near = p.x > lo && p.x < hi;
      if (!near) { if (p.img) { p.img.setVisible(false); this.pool.push(p.img); p.img = undefined; } continue; }
      if (!p.img) {
        if (used >= L.pool) continue;
        p.img = this.pool.pop() ?? this.scene.add.image(0, 0, p.tex);
        p.img.setTexture(p.tex).setVisible(true).setTint(p.shade);
      }
      used++;
      for (const m of movers) {
        const dx = p.x - m.x, dy = p.y - m.y;
        if (Math.abs(dy) > L.depth || Math.abs(dx) > L.reach * (m.land ? 1.6 : 1)) continue;
        const power = m.land ? Math.min(1.4, m.land / 220) : Math.min(1.3, Math.abs(m.vx) / 700);
        p.vz = Math.max(p.vz, 110 + 170 * power * (0.7 + Math.random() * 0.6));
        p.vx += (m.land ? Math.sign(dx || 1) * 120 : Math.sign(m.vx) * 90 + m.vx * 0.22) * (0.6 + Math.random() * 0.8);
        p.spin = (Math.random() - 0.5) * 9; p.flipV = 6 + Math.random() * 8; p.air = true;
      }
      if (gust && Math.random() < L.gustShare) { p.vz = Math.max(p.vz, 60 + Math.random() * 70); p.vx += this.cfg.wind * (90 + Math.random() * 120); p.spin = this.cfg.wind * (2 + Math.random() * 4); p.flipV = 4 + Math.random() * 5; p.air = true; }
      if (p.air) this.step(p, dt);
      const img = p.img;
      img.setPosition(p.x, p.y - p.z).setRotation(p.rot).setScale(p.size, p.size * Math.max(0.18, Math.abs(Math.cos(p.flip))))
        .setDepth(p.y - 0.4).setAlpha(p.air ? 1 : 0.92);
    }
  }

  /** Vuelo de papel: cae despacio, el aire lo frena y lo hace girar y voltearse. */
  private step(p: Piece, dt: number): void {
    p.vz = Math.max(p.vz - L.gravity * dt, -L.fall - 20 * Math.sin(this.t * 7 + p.x));
    p.z = Math.max(0, p.z + p.vz * dt);
    p.vx *= Math.exp(-L.drag * dt);
    p.x += (p.vx + Math.sin(this.t * 4 + p.y) * 18 * (p.z > 0 ? 1 : 0)) * dt;
    p.rot += p.spin * dt; p.spin *= Math.exp(-1.2 * dt);
    p.flip += p.flipV * dt; p.flipV *= Math.exp(-0.9 * dt);
    p.y = Math.max(FLOOR.top + 6, Math.min(FLOOR.bottom - 4, p.y));
    if (p.z <= 0 && p.vz <= 0) { p.z = 0; p.vz = 0; p.vx *= 0.35; if (Math.abs(p.vx) < 12) { p.air = false; p.flip = Math.round(p.flip / Math.PI) * Math.PI; } }
  }

  private nextGust(): number { return L.gustEvery[0] + Math.random() * (L.gustEvery[1] - L.gustEvery[0]); }

  destroy(): void { for (const p of this.pieces) p.img?.destroy(); for (const i of this.pool) i.destroy(); this.pieces = []; this.pool = []; }

  /** Papeles dibujados a 2x y reducidos: hoja doblada, periódico con columnas y hoja quemada. */
  private static textures(scene: Phaser.Scene): void {
    if (scene.textures.exists('litter_news')) return;
    const make = (key: string, draw: (g: CanvasRenderingContext2D) => void) => {
      const c = document.createElement('canvas'); c.width = 44; c.height = 32;
      const g = c.getContext('2d')!; draw(g);
      const out = document.createElement('canvas'); out.width = 22; out.height = 16;
      const o = out.getContext('2d')!; o.imageSmoothingQuality = 'high'; o.drawImage(c, 0, 0, 22, 16);
      scene.textures.addCanvas(key, out);
    };
    const sheet = (g: CanvasRenderingContext2D, base: string, edge: string) => {
      g.beginPath(); g.moveTo(3, 5); g.lineTo(40, 2); g.lineTo(42, 27); g.lineTo(5, 30); g.closePath();
      g.fillStyle = base; g.fill(); g.lineWidth = 1.5; g.strokeStyle = edge; g.stroke();
      // pliegue
      g.beginPath(); g.moveTo(22, 3.4); g.lineTo(23.5, 28.6); g.strokeStyle = 'rgba(60,55,48,.35)'; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = 'rgba(0,0,0,.08)'; g.beginPath(); g.moveTo(22, 3.4); g.lineTo(40, 2); g.lineTo(42, 27); g.lineTo(23.5, 28.6); g.closePath(); g.fill();
    };
    make('litter_news', (g) => {
      sheet(g, '#cfc8b6', '#6f6a5e');
      g.fillStyle = 'rgba(40,38,34,.55)'; g.fillRect(7, 7, 12, 3); // titular
      g.fillStyle = 'rgba(55,52,46,.4)';
      for (let r = 0; r < 6; r++) { g.fillRect(7, 12 + r * 2.8, 12, 1); g.fillRect(26, 7 + r * 3.2, 13, 1); }
    });
    make('litter_sheet', (g) => { sheet(g, '#ddd8cc', '#7c776b'); g.fillStyle = 'rgba(70,90,120,.35)'; for (let r = 0; r < 5; r++) g.fillRect(8, 8 + r * 4, 28, 0.8); });
    make('litter_burnt', (g) => {
      sheet(g, '#bdb4a0', '#3a332b');
      const grd = g.createRadialGradient(40, 26, 2, 40, 26, 20); grd.addColorStop(0, 'rgba(20,14,10,1)'); grd.addColorStop(0.55, 'rgba(60,34,18,.85)'); grd.addColorStop(1, 'rgba(60,34,18,0)');
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = grd; g.fillRect(0, 0, 44, 32);
      g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(43, 29, 6, 0, 6.28); g.fill(); g.globalCompositeOperation = 'source-over';
    });
  }
}
