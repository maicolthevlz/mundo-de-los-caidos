import Phaser from 'phaser';
import { FX, FxSeqDef, FxAnchor, FxBlend, FX_RECETAS, picoAlto, picoAncho,picoFase } from './FxSequences';
import type { SocketName } from './Sockets';
import { VectorFx } from '../vfx/VectorFx';
import { VFX_VECTOR } from '../vfx/vfxRecetas';
import { modoVfx } from '../vfx/modo';

// =====================================================================
//  REPRODUCTOR DE FX ANIMADO.
//
//  Reproduce las familias de PNG (ya en atlas) como ANIMACIONES REALES, no
//  como una imagen que se mueve. Lo que aporta frente a dibujar un sprite:
//
//   · FASES      spawn -> loop -> impact -> fade. Un proyectil repite su fase
//                de viaje mientras vuela y solo salta a impacto cuando conecta.
//   · TIMING     frenos por frame (`holds`), para que el impacto aguante y la
//                aceleracion pase rapido. Nada de velocidad uniforme.
//   · ANCLAJE    'ground' deja el efecto apoyado en el suelo, 'hand' lo pega a
//                la mano. Un poder nace DONDE lo genera el personaje.
//   · SEGUIMIENTO los efectos atados a un luchador se mueven con el.
//   · TIEMPO DE JUEGO avanza con el delta YA escalado por hitstop y camara
//                lenta, asi que el golpe y su FX nunca se desincronizan.
//
//  Reutiliza sprites de una piscina: un combate con 6 enemigos no crea cientos
//  de objetos por segundo.
// =====================================================================

export type FxPhase = 'spawn' | 'loop' | 'impact' | 'fade';

/**
 * Lo minimo que el reproductor necesita de un luchador para seguirle.
 * `socket` es opcional: si el anfitrion sabe donde tiene la mano en el frame
 * actual, el efecto nace AHI y se mueve con ella. Si no lo sabe (o ese frame
 * no esta medido), se cae al cuerpo, que siempre existe.
 */
export interface FxHost {
  x: number; y: number; z: number; facing: number; dead?: boolean;
  removeMe?: boolean;
  destroyed?: boolean;
  hitstop?: number;
  freezeT?: number;
  socket?(n: SocketName): { x: number; y: number } | null;
  /** false = la mano de este frame es aproximada; el reproductor usa el pecho. */
  readonly manoFiable?: boolean;
  readonly altoDibujo?: number | null;
}

export interface FxOpts {
  /** Actual stage floor for ground layers in a contact recipe. */
  groundY?: number;
  /** Leave the remaining fragments at the last world point after the active interval. */
  followMs?: number;
  /** Keep the already visible contact frame during hitstop. */
  holdMs?: number;
  /** Duration for a one-shot drawing, independent of the simulation attack length. */
  durationMs?: number;
  /** Safety lifetime in game time. Sustained effects still need an explicit release. */
  maxDurationMs?: number;
  scale?: number;
  tint?: number;
  /** 1 = derecha, -1 = izquierda. Voltea el dibujo. */
  facing?: number;
  /** Profundidad explicita; por defecto se ordena con los luchadores (por Y). */
  depth?: number;
  /** Se pega a este luchador y le sigue. */
  follow?: FxHost;
  /** Desplazamiento adicional en px de juego. */
  offset?: [number, number];
  /** Rotacion en radianes. */
  rot?: number;
  /** Arranca directamente en esta fase. */
  phase?: FxPhase;
  /** Play only this phase; a charge must never advance into a release by itself. */
  phaseOnly?: boolean;
  /** Repeticiones maximas de la fase loop antes de pasar sola a fade. */
  maxLoops?: number;
  /**
   * Espera en ms antes de empezar a dibujarse. Es lo que permite montar un
   * impacto POR CAPAS: el nucleo sale en el contacto, el escombro unas
   * centesimas despues y el polvo al final. La espera corre con el tiempo YA
   * escalado por hitstop, asi que las capas nunca se desordenan al congelar.
   */
  delay?: number;
  /** Transparencia base de la capa. */
  alpha?: number;
  /**
   * Mezcla SOLO en esta llamada. El nucleo de un impacto es luz (aditivo) y
   * su escombro es materia (normal): la misma receta necesita las dos.
   */
  blend?: FxBlend;
  /**
   * Cambia donde se ancla SOLO en esta llamada. Una misma familia puede caer
   * al suelo en un sitio y pegarse al pecho en otro sin duplicar la
   * definicion ni inventar offsets para compensar.
   */
  anchor?: FxAnchor;
}

interface Inst {
  followMs: number;
  holdMs: number;
  generation: number;
  age: number;
  maxAge: number;
  timingScale: number;
  img: Phaser.GameObjects.Image;
  def: FxSeqDef;
  total: number;          // frames reales del atlas
  i: number;              // frame actual
  acc: number;            // ms acumulados en el frame
  phase: FxPhase;
  phaseOnly: boolean;
  loops: number;
  maxLoops: number;
  follow?: FxHost;
  ox: number; oy: number;
  facing: number;
  baseScale: number;
  phaseScales:Partial<Record<FxPhase,number>>;
  activo: boolean;
  /** ms que faltan para empezar a dibujarse (capas retrasadas). */
  espera: number;
  alphaBase: number;
  /** Donde se ancla: 'ground' se apoya, un nombre de socket sigue al cuerpo. */
  anchor: FxAnchor;
  depthFijo?: number;
}

/**
 * Lo que cualquier reproductor devuelve al lanzar un efecto. Existe para que
 * el sistema PNG y el vectorial sean intercambiables sin que ningun punto de
 * llamada sepa cual esta activo.
 */
export interface MandoFx {
  readonly vivo: boolean;
  impacto(): void;
  soltar(): void;
  mover(x: number, y: number): void;
  parar(): void;
}

/** Mando a distancia de un efecto ya lanzado. */
export class FxHandle implements MandoFx {
  private readonly generation: number;
  constructor(private readonly instance: Inst | null) { this.generation = instance?.generation ?? -1; }
  private get inst(): Inst | null {
    return this.instance?.generation === this.generation ? this.instance : null;
  }
  get vivo(): boolean { return !!this.inst && this.inst.activo; }
  /** Salta a la fase de impacto: lo llama el golpe cuando CONECTA. */
  impacto(): void {
    const n = this.inst;
    if (!n || !n.activo) return;
    // Contact is a world event. The explosion must survive projectile removal
    // and must not chase its former owner or a moving target.
    n.ox = n.img.x; n.oy = n.img.y; n.follow = undefined;
    n.depthFijo = n.img.depth;
    const ph = n.def.phases?.impact;
    if (ph) { n.phaseOnly = false; n.phase = 'impact';n.baseScale=n.phaseScales.impact??n.baseScale; n.i = Math.min(n.total - 1, ph[0]); n.acc = 0; n.img.setFrame(String(n.i).padStart(3, '0')); }
    else { this.soltar(); }
  }
  /** Cierra la fase sostenida y deja que termine. */
  soltar(): void {
    const n = this.inst;
    if (!n || !n.activo) return;
    if (n.phase === 'fade' && n.def.phases?.fade) return;
    const ph = n.def.phases?.fade;
    if (ph) { n.phase = 'fade';n.baseScale=n.phaseScales.fade??n.baseScale; n.i = Math.min(n.total - 1, ph[0]); n.acc = 0; n.img.setFrame(String(n.i).padStart(3, '0')); } else { n.activo = false; n.img.setVisible(false); }
  }
  mover(x: number, y: number): void {
    const n = this.inst;
    if (!n || !n.activo) return;
    n.depthFijo = n.img.depth;
    n.follow = undefined; n.ox = x; n.oy = y;
    n.img.setPosition(x, y);
  }
  parar(): void {
    const n = this.inst;
    if (!n) return;
    n.activo = false; n.img.setVisible(false);
  }
}

const VACIO = new FxHandle(null);

class FxGroup implements MandoFx {
  constructor(private readonly layers: MandoFx[]) {}
  get vivo(): boolean { return this.layers.some(h => h.vivo); }
  impacto(): void { for (const h of this.layers) h.impacto(); }
  soltar(): void { for (const h of this.layers) h.soltar(); }
  mover(x: number, y: number): void { for (const h of this.layers) h.mover(x, y); }
  parar(): void { for (const h of this.layers) h.parar(); }
}

export class FxPlayer {
  private pool: Inst[] = [];
  private readonly cargadas = new Set<string>();

  /**
   * Reproductor vectorial. Cuando el modo es SVG_VFX y la familia tiene
   * receta vectorial, el efecto se dibuja por codigo; si no, se usa el PNG.
   * Asi ningun ataque se queda sin efecto durante la transicion y los puntos
   * de llamada existentes no cambian ni una linea.
   */
  readonly vector: VectorFx;

  constructor(private readonly scene: Phaser.Scene) {
    this.vector = new VectorFx(scene, VFX_VECTOR);
    scene.events?.once('shutdown', () => this.limpiar());
  }

  /** ¿Esta familia la va a pintar el sistema vectorial ahora mismo? */
  private vectorial(nombre: string): boolean {
    return modoVfx() === 'SVG_VFX' && this.vector.tiene(nombre);
  }

  /** Marca una familia como disponible (su atlas ya esta en el cache). */
  registrar(nombre: string): void {
    if (this.scene.textures.exists(`fx_${nombre}`)) this.cargadas.add(nombre);
  }
  /**
   * Muchos puntos de llamada preguntan esto antes de dibujar. En modo
   * vectorial una familia esta disponible aunque su atlas no se haya
   * cargado: el efecto no necesita textura.
   */
  disponible(nombre: string): boolean {
    return this.vectorial(nombre) || this.cargadas.has(nombre);
  }
  get familias(): string[] { return [...this.cargadas]; }

  /**
   * Lanza un efecto. Si la familia no esta cargada devuelve un mando vacio en
   * vez de reventar: el combate nunca depende de que un FX exista.
   */
  play(nombre: string, x: number, y: number, o: FxOpts = {}): MandoFx {
    // El sistema vectorial tiene prioridad cuando el modo lo pide y hay
    // receta. Si no la hay, se cae al PNG: ningun ataque se queda sin efecto.
    if (this.vectorial(nombre)) {
      return this.vector.play(nombre, x, y, {
        escala: o.scale, facing: o.facing, depth: o.depth,
        follow: o.follow, offset: o.offset, anchor: o.anchor,
        delay: o.delay, maxLoops: o.maxLoops,
      });
    }
    const def = FX[nombre];
    if (!def || !this.cargadas.has(nombre)) return VACIO;
    const tex = this.scene.textures.get(`fx_${nombre}`);
    const total = tex.getFrameNames().length;
    if (!total) return VACIO;

    const n = this.libre();
    n.generation++;
    n.def = def; n.total = total;
    const requested=o.phase==='loop'&&!def.phases?.loop?undefined:o.phase;
    n.phase = requested ?? (def.phases?.spawn ? 'spawn' : def.phases?.loop ? 'loop' : 'fade');
    n.phaseOnly = o.phaseOnly ?? false;
    n.i = this.inicioDe(def, n.phase, total);
    n.acc = 0; n.loops = 0; n.maxLoops = o.maxLoops ?? (o.follow ? 999 : 1);
    n.age = 0; n.maxAge = o.maxDurationMs ?? 10000;
    n.followMs = o.followMs ?? Infinity;
    n.holdMs = Math.max(0, o.holdMs ?? 0);
    let sourceMs = 0;
    const first = n.phaseOnly ? this.inicioDe(def, n.phase, total) : 0;
    const last = n.phaseOnly ? this.finDe(def, n.phase, total) : total - 1;
    for (let i = first; i <= last; i++) sourceMs += (1000 / def.fps) * (1 + (def.holds?.[i] ?? 0));
    n.timingScale = o.durationMs && (n.phaseOnly || !def.phases?.loop) ? o.durationMs / sourceMs : 1;
    n.follow = o.follow;
    const off = o.offset ?? def.offset ?? [0, 0];
    n.ox = (o.follow ? off[0] : x + off[0] * (o.facing ?? 1));
    n.oy = (o.follow ? off[1] : y + off[1]);
    n.facing = o.facing ?? o.follow?.facing ?? 1;
    // Escala: si la familia declara una ALTURA OBJETIVO se calcula contra el
    // tamano real de su dibujo, asi que el efecto mide lo que debe medir en
    // pantalla sin depender del lienzo vacio que trajera el PNG.
    const anchoPico = def.anchoDeseado ? picoAncho(nombre) : 0;
    const altoPico = def.altoDeseado ? picoAlto(nombre) : 0;
    const base = anchoPico > 0 ? def.anchoDeseado! / anchoPico
      : altoPico > 0 ? def.altoDeseado! / altoPico
      : (def.scale ?? 1);
    n.baseScale = base * (o.scale ?? 1);
    n.phaseScales={};
    for(const [phase,size] of Object.entries(def.phaseSizes??{})){
      const w=size.width?picoFase(nombre,def.phases?.[size.reference],0):0,h=size.height?picoFase(nombre,def.phases?.[size.reference],1):0;
      n.phaseScales[phase as FxPhase]=(w>0?size.width!/w:h>0?size.height!/h:base)*(o.scale??1);
    }
    n.baseScale=n.phaseScales[n.phase]??n.baseScale;
    n.anchor = o.anchor ?? def.anchor ?? 'center';
    n.espera = Math.max(0, o.delay ?? 0);
    n.alphaBase = o.alpha ?? 1;
    n.activo = true;

    const img = n.img;
    img.setTexture(`fx_${nombre}`, this.nombreFrame(n.i, total));
    img.setVisible(true).setActive(true);
    img.setBlendMode((o.blend ?? def.blend ?? 'add') === 'add' ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    img.setTint(o.tint ?? def.tint ?? 0xffffff);
    img.setRotation(o.rot ?? 0);
    img.setAlpha(n.espera > 0 ? 0 : n.alphaBase);
    if (n.espera > 0) img.setVisible(false);
    // Store a depth offset for attachments, so walking in depth keeps the
    // front/back layers with the actor rather than at their spawn lane.
    n.depthFijo = o.depth === undefined ? undefined : o.depth - (o.follow?.y ?? 0);
    this.colocar(n);
    return new FxHandle(n);
  }

  /**
   * Reproduce una RECETA: varias capas con su propio retraso, escala, tinte y
   * mezcla. Es lo que convierte un impacto en una composicion con peso
   * (destello -> escombro -> polvo) en vez de una sola imagen que aparece y
   * desaparece. Devuelve el mando de la primera capa, que es la que marca el
   * ritmo; las demas la acompañan.
   */
  receta(nombre: string, x: number, y: number, o: FxOpts = {}): MandoFx {
    const r = FX_RECETAS[nombre];
    if (!r) return this.play(nombre, x, y, o);   // sin receta: familia suelta
    const layers: MandoFx[] = [];
    for (const c of r) {
      if (!this.disponible(c.fam)) continue;
      const offset: [number, number] = [(o.offset?.[0] ?? 0) + (c.offset?.[0] ?? 0), (o.offset?.[1] ?? 0) + (c.offset?.[1] ?? 0)];
      const grounded=c.anchor==='ground' && o.groundY!==undefined;
      if(grounded && o.groundY! - y > 180) continue;
      if(grounded)offset[1]=o.offset?.[1]??0;
      const h = this.play(c.fam, x, grounded?o.groundY!:y, {
        ...o,
        scale: (o.scale ?? 1) * (c.escala ?? 1),
        tint: c.tint ?? o.tint,
        blend: c.blend ?? o.blend,
        anchor: c.anchor ?? o.anchor,
        phase:c.phase??o.phase,
        delay: (o.delay ?? 0) + (c.retraso ?? 0),
        alpha: (o.alpha ?? 1) * (c.alpha ?? 1),
        depth: (o.depth ?? o.follow?.y ?? y + 12) + (c.depth ?? 0),
        offset,
      });
      layers.push(h);
    }
    return new FxGroup(layers);
  }

  /** ¿Hay receta Y al menos una de sus capas cargada? */
  recetaDisponible(nombre: string): boolean {
    const r = FX_RECETAS[nombre];
    return !!r && r.some((c) => this.disponible(c.fam));
  }

  /** Familias que necesita una receta, para la carga por nivel. */
  static familiasDeReceta(nombre: string): string[] {
    return (FX_RECETAS[nombre] ?? []).map((c) => c.fam);
  }

  /** Efecto pegado a un luchador (carga en la mano, aura, estado). */
  attach(nombre: string, host: FxHost, o: FxOpts = {}): MandoFx {
    return this.play(nombre, host.x, host.y, { ...o, follow: host });
  }

  /**
   * Avanza todos los efectos. `dtMs` debe venir YA escalado por hitstop y
   * camara lenta: asi el FX se congela con el golpe en vez de adelantarse.
   */
  tick(dtMs: number): void {
    if (!Number.isFinite(dtMs) || dtMs < 0) return;
    this.vector.tick(dtMs);
    for (const n of this.pool) {
      if (!n.activo) continue;
      if (n.follow?.dead || n.follow?.removeMe || n.follow?.destroyed) { n.activo = false; n.img.setVisible(false); continue; }
      if ((n.follow?.hitstop ?? 0) > 0 || (n.follow?.freezeT ?? 0) > 0) { this.colocar(n); continue; }
      let elapsed = dtMs;
      if (n.holdMs > 0) {
        elapsed = Math.max(0, dtMs - n.holdMs);
        n.holdMs = Math.max(0, n.holdMs - dtMs);
      }
      n.age += elapsed;
      if (n.follow && n.age >= n.followMs) {
        this.colocar(n);
        n.ox=n.img.x; n.oy=n.img.y; n.depthFijo=n.img.depth; n.follow=undefined;
      }
      if (n.age >= n.maxAge) { n.activo = false; n.img.setVisible(false); continue; }

      if (n.espera > 0) {
        const remaining = Math.max(0, elapsed - n.espera);
        n.espera -= elapsed;
        elapsed = remaining;
        if (n.espera > 0) continue;
        n.img.setVisible(true).setAlpha(n.alphaBase);
      }
      n.acc += elapsed;
      // Recompute duration after EVERY frame: an impact hold is not the
      // duration of all following frames in a slow render / dropped frame.
      while (n.activo) {
        const dur = (1000 / (n.def.fps || 18)) * (1 + (n.def.holds?.[n.i] ?? 0)) * n.timingScale;
        if (n.acc < dur) break;
        n.acc -= dur;
        this.avanzar(n);
      }
      if (n.activo) this.colocar(n);
    }
  }

  /**
   * Lo que hay vivo ahora mismo, para el depurador de anclajes: donde se
   * dibuja cada efecto, su radio y, si sigue a alguien, donde esta ese
   * alguien. Solo lectura; no se expone la piscina para que nadie la mute.
   */
  activos(): { x: number; y: number; r: number; hx?: number; hy?: number; family?: string; frame?: number; phase?: FxPhase; anchor?: FxAnchor; depth?: number; ageMs?: number }[] {
    const out: ReturnType<FxPlayer['activos']> = [...this.vector.activos()];
    for (const n of this.pool) {
      if (!n.activo) continue;
      const f = n.follow;
      out.push({
        x: n.img.x, y: n.img.y,
        r: Math.max(6, n.img.displayWidth * 0.5),
        hx: f ? f.x : undefined, hy: f ? f.y - f.z : undefined,
        family: n.def.key, frame: n.i, phase: n.phase, anchor: n.anchor, depth: n.img.depth, ageMs: n.age,
      });
    }
    return out;
  }

  /** Apaga todo (cambio de escena, muerte, pausa larga). */
  limpiar(): void {
    this.vector.limpiar();
    for (const n of this.pool) { n.activo = false; n.img.setVisible(false); }
  }

  // ----------------------------------------------------------------- interno
  private avanzar(n: Inst): void {
    const ph = n.def.phases;
    const fin = this.finDe(n.def, n.phase, n.total);
    if (n.i < fin) { n.i++; this.pintar(n); return; }
    if (n.phaseOnly) { n.activo = false; n.img.setVisible(false); return; }

    // Final de la fase actual: se decide la siguiente.
    if (n.phase === 'spawn') {
      if (ph?.loop) { n.phase = 'loop'; n.i = ph.loop[0]; this.pintar(n); return; }
      // One-shot melee sequences with spawn + impact explicitly contain a
      // release, whereas projectiles always declare a separate travel loop.
      if (ph?.impact) { n.phase = 'impact'; n.i = Math.min(n.total - 1, ph.impact[0]); this.pintar(n); return; }
      if (ph?.fade) { n.phase = 'fade'; n.i = ph.fade[0]; this.pintar(n); return; }
      n.activo = false; n.img.setVisible(false); return;
    }
    if (n.phase === 'loop') {
      n.loops++;
      if (n.loops < n.maxLoops) { n.i = ph!.loop![0]; this.pintar(n); return; }
      if (ph?.fade) { n.phase = 'fade'; n.i = ph.fade[0]; this.pintar(n); return; }
      n.activo = false; n.img.setVisible(false); return;
    }
    if (n.phase === 'impact') {
      if (ph?.fade) { n.phase = 'fade'; n.i = ph.fade[0]; this.pintar(n); return; }
      n.activo = false; n.img.setVisible(false); return;
    }
    n.activo = false; n.img.setVisible(false);
  }

  private pintar(n: Inst): void {
    n.baseScale=n.phaseScales[n.phase]??n.baseScale;
    n.img.setFrame(this.nombreFrame(n.i, n.total));
  }

  private colocar(n: Inst): void {
    const f = n.follow;
    const a = n.anchor;
    let x: number, yBase: number;
    // 1) Socket: el efecto nace en la MANO (o pecho, pie, arma) del frame que
    //    se esta dibujando ahora, asi que sigue a la animacion sola.
    // Si la mano de ese frame no esta medida sobre la luz del dibujo, el punto
    // es aproximado y puede caer en el hombro o detras del cuerpo. Antes que
    // poner el poder en un sitio equivocado se usa el pecho, que siempre es
    // correcto: mejor centrado en el torso que flotando fuera del personaje.
    const nom: SocketName | null = a === 'center' || a === 'ground' ? null : a as SocketName;
    const s = f && nom ? f.socket?.(nom) ?? null : null;
    // Missing measured landmarks must never turn a hand effect into a
    // chest/feet effect. Wait for a pose with that socket instead.
    if(f&&nom&&!s){n.img.setVisible(false);return;}
    if(n.espera<=0)n.img.setVisible(true);
    if (s) {
      x = s.x + n.ox * (f!.facing || 1);
      yBase = s.y + n.oy;
    } else if (f) {
      // 2) Sin socket medido: cuerpo del luchador. El desplazamiento VERTICAL
      //    tambien cuenta aqui. Antes solo se usaba n.oy en el caso suelto,
      //    asi que todo lo adjunto (carga en la mano, aura de jefe,
      //    anticipacion, energia de la transformacion) se dibujaba A LOS PIES
      //    en vez de a la altura pedida: de ahi la sensacion de efectos
      //    despegados del personaje.
      x = f.x + n.ox * (f.facing || 1);
      yBase = f.y - (a === 'ground' ? 0 : f.z) + n.oy;
    } else {
      x = n.ox; yBase = n.oy;
    }
    const img = n.img;
    img.setPosition(x, yBase);
    // 'ground' se apoya en el suelo; lo demas se centra en su punto. Un efecto
    // anclado a un socket NO se apoya: esta en la mano, no en el piso.
    img.setOrigin(n.def.origin?.[0] ?? 0.5, n.def.origin?.[1] ?? (a === 'ground' && !s ? 0.92 : 0.5));
    const dir = f ? (f.facing || n.facing) : n.facing;
    img.setScale(n.baseScale * (dir < 0 ? -1 : 1), n.baseScale);
    // Profundidad SIEMPRE recalculada: un sprite reciclado heredaba la del uso
    // anterior y aparecia detras del escenario o delante del HUD.
    img.setDepth(n.depthFijo === undefined ? ((f ? f.y : n.oy) + 12) : n.depthFijo + (f?.y ?? 0));
  }

  private nombreFrame(i: number, total: number): string {
    return String(Math.max(0, Math.min(total - 1, i))).padStart(3, '0');
  }

  private inicioDe(d: FxSeqDef, ph: FxPhase, total: number): number {
    const r = d.phases?.[ph];
    return Math.min(total - 1, r ? r[0] : 0);
  }
  private finDe(d: FxSeqDef, ph: FxPhase, total: number): number {
    const r = d.phases?.[ph];
    return Math.min(total - 1, r ? r[1] : total - 1);
  }

  private libre(): Inst {
    for (const n of this.pool) if (!n.activo) return n;
    const img = this.scene.add.image(0, 0, '__MISSING').setVisible(false);
    const n: Inst = {
      followMs: Infinity,
      holdMs: 0,
      generation: 0, age: 0, maxAge: 10000, timingScale: 1,
      img, def: FX.universal_light_impact, total: 1, i: 0, acc: 0, phase: 'fade', phaseOnly: false,phaseScales:{},
      loops: 0, maxLoops: 999, ox: 0, oy: 0, facing: 1, baseScale: 1,
      activo: false, espera: 0, alphaBase: 1, anchor: 'center', depthFijo: undefined,
    };
    this.pool.push(n);
    return n;
  }
}
