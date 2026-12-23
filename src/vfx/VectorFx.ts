import Phaser from 'phaser';
import type { FxAnchor } from '../core/FxSequences';
import type { SocketName } from '../core/Sockets';
import type { Chispa, G } from './VectorCore';

// =====================================================================
//  REPRODUCTOR DE VFX VECTORIAL
//
//  Misma superficie que FxPlayer (play / attach / impacto / soltar / mover /
//  parar) a proposito: los ~60 puntos de llamada que ya existen en Kiba,
//  Luna, Soren, Azael y Enemy no se tocan. El modo se cambia con un
//  interruptor y todo lo ganado antes —sockets, impactos por capas,
//  sincronizacion con la hitbox, IA— sigue en pie.
//
//  El tiempo llega YA escalado por hitstop y camara lenta, asi que un efecto
//  se congela con el golpe en vez de adelantarse.
// =====================================================================

export interface VfxHost {
  x: number; y: number; z: number; facing: number; dead?: boolean;
  socket?(n: SocketName): { x: number; y: number } | null;
  readonly manoFiable?: boolean;
}

export type VfxFase = 'nace' | 'viaja' | 'impacta' | 'muere';

/** Lo que recibe el pintor en cada frame. */
export interface VfxCtx {
  g: G;
  /** ms transcurridos DENTRO de la fase actual. */
  t: number;
  /** 0..1 dentro de la fase actual. */
  u: number;
  /** ms de este frame, ya escalados por hitstop. */
  dt: number;
  /** ms totales desde que nacio el efecto. */
  total: number;
  x: number; y: number;
  facing: number;
  /** Fija por instancia: la forma es estable si se congela el juego. */
  semilla: number;
  fase: VfxFase;
  /** Memoria libre de la instancia (chispas, brasas, trayectorias). */
  est: Record<string, unknown>;
  chispas: Chispa[];
}

export interface VfxDef {
  /** Duracion en ms de cada fase. `viaja` se repite hasta que algo lo corta. */
  nace: number;
  viaja?: number;
  impacta?: number;
  muere: number;
  anchor?: FxAnchor;
  /** Delante o detras del personaje. Una erupcion a los pies va detras. */
  capa?: 'detras' | 'delante';
  blend?: 'add' | 'normal';
  /** Si es true el efecto NO sigue al anfitrion tras nacer (proyectil, suelo). */
  suelta?: boolean;
  pintar(c: VfxCtx): void;
}

interface Inst {
  g: G;
  /** Nombre de la receta. Solo para depuracion: saber QUE se esta pintando. */
  nombre: string;
  def: VfxDef;
  fase: VfxFase;
  t: number;
  total: number;
  activo: boolean;
  follow?: VfxHost;
  ox: number; oy: number;
  x: number; y: number;
  facing: number;
  escala: number;
  semilla: number;
  depthFijo?: number;
  anchor: FxAnchor;
  est: Record<string, unknown>;
  chispas: Chispa[];
  espera: number;
}

export class VfxHandle {
  constructor(private readonly n: Inst | null) {}
  get vivo(): boolean { return !!this.n && this.n.activo; }
  /** Lo llama el golpe cuando CONECTA de verdad. */
  impacto(): void {
    const n = this.n;
    if (!n || !n.activo) return;
    n.fase = n.def.impacta ? 'impacta' : 'muere';
    n.t = 0;
    n.follow = undefined;   // el impacto se queda donde toco
  }
  soltar(): void {
    const n = this.n;
    if (!n || !n.activo) return;
    n.fase = 'muere'; n.t = 0;
  }
  mover(x: number, y: number): void {
    const n = this.n;
    if (!n || !n.activo) return;
    n.follow = undefined; n.x = x; n.y = y;
  }
  parar(): void {
    const n = this.n;
    if (!n) return;
    n.activo = false; n.g.clear().setVisible(false);
  }
}
const VACIO = new VfxHandle(null);

export interface VfxOpts {
  escala?: number; facing?: number; depth?: number;
  follow?: VfxHost; offset?: [number, number];
  anchor?: FxAnchor; delay?: number; maxLoops?: number;
}

export class VectorFx {
  private pool: Inst[] = [];
  private readonly defs: Record<string, VfxDef>;

  constructor(private readonly scene: Phaser.Scene, defs: Record<string, VfxDef>) {
    this.defs = defs;
  }

  tiene(nombre: string): boolean { return !!this.defs[nombre]; }

  play(nombre: string, x: number, y: number, o: VfxOpts = {}): VfxHandle {
    const def = this.defs[nombre];
    if (!def) return VACIO;
    const n = this.libre();
    n.nombre = nombre;
    n.def = def;
    n.fase = 'nace'; n.t = 0; n.total = 0; n.activo = true;
    n.follow = def.suelta ? undefined : o.follow;
    const off = o.offset ?? [0, 0];
    n.ox = off[0]; n.oy = off[1];
    n.x = x + (o.follow ? 0 : off[0]);
    n.y = y + (o.follow ? 0 : off[1]);
    n.facing = o.facing ?? 1;
    n.escala = o.escala ?? 1;
    n.semilla = Math.random() * 9999;
    n.depthFijo = o.depth;
    n.anchor = o.anchor ?? def.anchor ?? 'center';
    n.est = {};
    n.chispas = [];
    n.espera = Math.max(0, o.delay ?? 0);
    n.g.setVisible(n.espera <= 0).clear();
    n.g.setBlendMode((def.blend ?? 'add') === 'add' ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    this.colocar(n);
    return new VfxHandle(n);
  }

  attach(nombre: string, host: VfxHost, o: VfxOpts = {}): VfxHandle {
    return this.play(nombre, host.x, host.y - host.z, { ...o, follow: host });
  }

  /** `dtMs` llega YA escalado por hitstop y camara lenta. */
  tick(dtMs: number): void {
    const dt = Math.min(dtMs, 60);
    for (const n of this.pool) {
      if (!n.activo) continue;
      if (n.espera > 0) { n.espera -= dt; if (n.espera > 0) continue; n.g.setVisible(true); }
      if (n.follow?.dead) { n.fase = 'muere'; n.follow = undefined; }
      n.t += dt; n.total += dt;
      const dur = this.durDe(n);
      if (n.t >= dur) {
        if (n.fase === 'nace') { n.fase = n.def.viaja ? 'viaja' : n.def.impacta ? 'impacta' : 'muere'; n.t = 0; }
        else if (n.fase === 'viaja') { n.t = 0; }   // el viaje se repite hasta que conecta
        else if (n.fase === 'impacta') { n.fase = 'muere'; n.t = 0; }
        else { n.activo = false; n.g.clear().setVisible(false); continue; }
      }
      this.colocar(n);
      const g = n.g;
      g.clear();
      n.def.pintar({
        g, t: n.t, u: Math.min(1, n.t / this.durDe(n)), dt: dt / 1000, total: n.total,
        x: 0, y: 0, facing: n.facing, semilla: n.semilla, fase: n.fase, est: n.est, chispas: n.chispas,
      });
    }
  }

  limpiar(): void { for (const n of this.pool) { n.activo = false; n.g.clear().setVisible(false); } }

  /** Para el depurador de anclajes. */
  activos(): { x: number; y: number; r: number; hx?: number; hy?: number }[] {
    const out = [];
    for (const n of this.pool) {
      if (!n.activo) continue;
      const f = n.follow;
      out.push({ x: n.g.x, y: n.g.y, r: 24, hx: f ? f.x : undefined, hy: f ? f.y - f.z : undefined });
    }
    return out;
  }

  // ------------------------------------------------------------- interno
  private durDe(n: Inst): number {
    const d = n.def;
    return Math.max(1, n.fase === 'nace' ? d.nace : n.fase === 'viaja' ? (d.viaja ?? 1)
      : n.fase === 'impacta' ? (d.impacta ?? 1) : d.muere);
  }

  private colocar(n: Inst): void {
    const f = n.follow;
    let x = n.x, y = n.y;
    if (f) {
      const a = n.anchor;
      // Mano aproximada: mejor el pecho que un punto equivocado.
      const nom: SocketName | null = a === 'center' || a === 'ground' ? null
        : a === 'hand' && f.manoFiable === false ? 'chest' : a as SocketName;
      const s = nom ? f.socket?.(nom) ?? null : null;
      if (s) { x = s.x + n.ox * (f.facing || 1); y = s.y + n.oy; }
      else { x = f.x + n.ox * (f.facing || 1); y = (a === 'ground' ? f.y : f.y - f.z) + n.oy; }
      n.facing = f.facing || n.facing;
    }
    n.g.setPosition(x, y);
    n.g.setScale(n.escala * (n.facing < 0 ? -1 : 1), n.escala);
    n.g.setDepth(n.depthFijo ?? ((f ? f.y : n.y) + (n.def.capa === 'detras' ? -3 : 14)));
  }

  private libre(): Inst {
    for (const n of this.pool) if (!n.activo) return n;
    const g = this.scene.add.graphics().setVisible(false);
    const n: Inst = {
      g, nombre: '', def: { nace: 1, muere: 1, pintar: () => {} }, fase: 'muere', t: 0, total: 0,
      activo: false, ox: 0, oy: 0, x: 0, y: 0, facing: 1, escala: 1, semilla: 0,
      anchor: 'center', est: {}, chispas: [], espera: 0,
    };
    this.pool.push(n);
    return n;
  }
}
