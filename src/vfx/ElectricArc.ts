import Phaser from 'phaser';
import { quality } from '../config/quality';
import { comodidad } from '../config/comfort';

/**
 * FIRMA ELÉCTRICA DE KIBA — arcos procedurales con identidad propia.
 *
 * No son partículas azules sueltas: cada descarga es un rayo que NACE en un punto real del
 * cuerpo (mano, pie, pecho del agarrado…) y VIAJA hasta su destino, leído de nuevo en cada
 * frame (si el cuerpo se mueve, el rayo se mueve con él; nunca queda colgado donde estaba).
 *
 * Fases de toda manifestación:
 *   1. aparición     — el rayo crece desde el origen hacia el destino;
 *   2. concentración — tiembla y se densifica, todavía fino;
 *   3. liberación    — ancho, blanco en el núcleo, con ramas;
 *   4. disipación    — se adelgaza, se rompe en tramos y deja chispas residuales.
 *
 * Dirección artística fija (paleta, grosores, ángulo de quiebro, ramas cortas) con variación
 * procedural controlada: la forma se re-sortea cada 2-3 frames, nunca dos rayos iguales.
 * Una sola Graphics por escena (pool de arcos activos): coste mínimo en Android.
 */
export type ArcPoint = () => { x: number; y: number } | null;
export interface ArcSpec {
  from: ArcPoint; to: ArcPoint;
  /** Duración de cada fase en ms. */
  appear?: number; charge?: number; release?: number; fade?: number;
  /** Grosor relativo (1 = descarga de agarre). */
  power?: number;
  /** Ramas por cada 100 px en la liberación. */
  branches?: number;
  depth?: () => number;
  /** Color del halo (núcleo siempre blanco azulado). */
  tint?: number;
}

const PALETTE = { core: 0xf4fbff, inner: 0x9fe3ff, glow: 0x3a8cff };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

interface Live { s: Required<Omit<ArcSpec, 'depth'>> & { depth?: () => number }; t: number; seed: number[]; reseed: number }

export class ElectricArcs {
  private static byScene = new WeakMap<Phaser.Scene, ElectricArcs>();
  private static readonly inert = { spawn: () => 0 } as unknown as ElectricArcs;
  /** Arcos de la escena. Fuera de una escena real (simulaciones de Node) devuelve uno inerte. */
  static of(scene: Phaser.Scene): ElectricArcs {
    if (typeof scene?.add?.graphics !== 'function' || typeof scene?.events?.on !== 'function') return ElectricArcs.inert;
    let a = ElectricArcs.byScene.get(scene);
    if (!a) { a = new ElectricArcs(scene); ElectricArcs.byScene.set(scene, a); }
    return a;
  }
  private readonly g: Phaser.GameObjects.Graphics;
  private live: Live[] = [];
  private constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD).setDepth(9000);
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, (_t: number, dt: number) => this.update(dt));
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { ElectricArcs.byScene.delete(scene); this.live = []; });
  }

  /** Lanza una manifestación. Devuelve su duración total en ms. */
  spawn(spec: ArcSpec): number {
    const cap = quality.level === 'low' ? 3 : 8;
    if (this.live.length >= cap) this.live.shift();
    const s = { appear: 70, charge: 90, release: 110, fade: 170, power: 1, branches: 1.4, tint: PALETTE.glow, ...spec };
    this.live.push({ s, t: 0, seed: [], reseed: 0 });
    return s.appear + s.charge + s.release + s.fade;
  }

  private update(dt: number): void {
    const g = this.g; g.clear();
    if (!this.live.length) return;
    let depth = 0;
    this.live = this.live.filter((L) => {
      L.t += dt;
      const { appear, charge, release, fade } = L.s, total = appear + charge + release + fade;
      if (L.t >= total) return false;
      const a = L.s.from(), b = L.s.to();
      if (!a || !b) return false;
      depth = Math.max(depth, L.s.depth?.() ?? 0);
      // fase → crecimiento, grosor, brillo, fragmentación
      let grow = 1, width = 1, bright = 1, broken = 0, branch = 0;
      if (L.t < appear) { grow = L.t / appear; width = 0.45; bright = 0.7; }
      else if (L.t < appear + charge) { const k = (L.t - appear) / charge; width = 0.5 + 0.2 * k; bright = 0.75 + 0.25 * Math.sin(k * 18) ** 2; }
      else if (L.t < appear + charge + release) { width = 1.15; bright = 1; branch = 1; }
      else { const k = (L.t - appear - charge - release) / fade; width = 1 - 0.75 * k; bright = 1 - k; broken = k; branch = 0.4 * (1 - k); }
      if ((L.reseed -= dt) <= 0 || !L.seed.length) { L.reseed = rnd(28, 46); L.seed = Array.from({ length: 24 }, () => Math.random()); }
      this.bolt(a, b, grow, width * L.s.power, bright * comodidad.destellos, broken, branch * L.s.branches, L.seed, L.s.tint);
      return true;
    });
    if (depth) g.setDepth(depth);
  }

  /** Un rayo: tramos quebrados con desviación limitada (estilo constante), halo + núcleo + ramas. */
  private bolt(a: { x: number; y: number }, b: { x: number; y: number }, grow: number, w: number, bright: number, broken: number, branches: number, seed: number[], tint: number): void {
    const g = this.g, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
    if (len < 4 || bright <= 0.01) return;
    const nx = -dy / len, ny = dx / len;
    const n = Math.max(4, Math.min(14, Math.round(len / 26)));
    const amp = Math.min(34, len * 0.11);
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * grow, off = i === 0 || (i === n && grow >= 1) ? 0 : (seed[i % seed.length] - 0.5) * 2 * amp * Math.sin(Math.PI * t + 0.2);
      pts.push({ x: a.x + dx * t + nx * off, y: a.y + dy * t + ny * off });
    }
    const draw = (lw: number, color: number, alpha: number) => {
      g.lineStyle(lw, color, alpha);
      for (let i = 0; i < pts.length - 1; i++) {
        if (broken > 0 && seed[(i * 7) % seed.length] < broken * 0.8) continue; // se rompe al disiparse
        g.lineBetween(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y);
      }
    };
    draw(11 * w, tint, 0.16 * bright);
    draw(5 * w, PALETTE.inner, 0.42 * bright);
    draw(2.1 * w, PALETTE.core, 0.95 * bright);
    // ramas cortas que salen hacia delante (nunca hacia atrás: el rayo tiene dirección)
    const nb = Math.round(branches * len / 100);
    for (let k = 0; k < nb; k++) {
      const i = 1 + Math.floor(seed[(k * 5 + 3) % seed.length] * (pts.length - 2));
      const p = pts[i], side = seed[(k * 3 + 1) % seed.length] < 0.5 ? -1 : 1, l = rnd(18, 42) * w;
      const ex = p.x + (dx / len) * l * 0.7 + nx * side * l * 0.7, ey = p.y + (dy / len) * l * 0.7 + ny * side * l * 0.7;
      const mx = (p.x + ex) / 2 + nx * side * 6, my = (p.y + ey) / 2 + ny * side * 6;
      g.lineStyle(3.2 * w, PALETTE.inner, 0.35 * bright); g.lineBetween(p.x, p.y, mx, my); g.lineBetween(mx, my, ex, ey);
      g.lineStyle(1.2 * w, PALETTE.core, 0.8 * bright); g.lineBetween(p.x, p.y, mx, my); g.lineBetween(mx, my, ex, ey);
    }
    // destello de contacto en el destino durante la liberación
    if (grow >= 1 && w > 0.9) { g.fillStyle(PALETTE.inner, 0.3 * bright); g.fillCircle(b.x, b.y, 9 * w); g.fillStyle(PALETTE.core, 0.85 * bright); g.fillCircle(b.x, b.y, 3.2 * w); }
  }
}
