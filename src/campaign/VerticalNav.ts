import type { Fighter, WorldCtx } from '../core/Fighter';
import type { EnemyDef } from '../config/enemyDefs';
import type { HitData } from '../config/types';

// =====================================================================
//  Operación Campaña Legendaria · navegación vertical de los enemigos.
//
//  Cada enemigo tiene un PERFIL según su clase (no todos saltan igual):
//   - flyer    (swoop): alcanza cualquier superficie planeando.
//   - agile    (pounce / dash / blink / flanqueador): saltos altos y largos.
//   - standard : escalones medios; encadena superficies (escaleras de cajas).
//   - ranged   : solo escalones bajos; contra un objetivo elevado sigue disparando.
//   - heavy    (corpulentos / slam): NO salta. Golpea la base de la plataforma y la
//                sacude: el jugador no puede refugiarse indefinidamente en una altura.
//  Las superficies forman un grafo (suelo + plataformas activas). El plan se recalcula
//  cada pocos ticks porque las plataformas se mueven, emergen o se destruyen.
// =====================================================================

export type NavKind = 'flyer' | 'agile' | 'standard' | 'ranged' | 'heavy';
export interface NavProfile { kind: NavKind; jumpH: number; reach: number; dropH: number }

export interface Surface { id: string; x0: number; x1: number; y0: number; y1: number; top: number }
/** Lo que la capa de campaña expone a la navegación. */
export interface SurfaceSource { surfaces(): Surface[]; floorAt(x: number, y: number, zAbs: number): number; shake?(s: Surface, from: Fighter): void }

export function navProfile(d: EnemyDef): NavProfile {
  if (d.swoop) return { kind: 'flyer', jumpH: 9999, reach: 9999, dropH: 9999 };
  const big = (d.bodyScale ?? 1) >= 1.2 || d.hp >= 140 || !!d.slam || d.armor;
  if (big) return { kind: 'heavy', jumpH: 0, reach: 0, dropH: 240 };
  if (d.style === 'pounce' || d.dash || d.blink || d.speedX >= 300 || d.erratic || /flanque|rápid|hostig|asesin/i.test(d.role ?? '') || d.tactics?.role === 'flanker') return { kind: 'agile', jumpH: 240, reach: 300, dropH: 9999 };
  if (d.style === 'ranged' || d.ranged) return { kind: 'ranged', jumpH: 80, reach: 160, dropH: 260 };
  return { kind: 'standard', jumpH: 150, reach: 220, dropH: 400 };
}

const GROUND: Surface = { id: 'ground', x0: -1e9, x1: 1e9, y0: -1e9, y1: 1e9, top: 0 };
const gapX = (a: Surface, b: Surface): number => Math.max(0, Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1));
const gapY = (a: Surface, b: Surface): number => Math.max(0, Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1));
const inside = (s: Surface, x: number, y: number): boolean => x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1;

/** Superficie sobre la que está un luchador (la de cota igual a su base bajo sus pies). */
export function surfaceOf(f: Fighter, list: Surface[]): Surface {
  let best: Surface = GROUND;
  for (const s of list) if (inside(s, f.x, f.y) && Math.abs(s.top - f.baseZ) < 6 && s.top > best.top) best = s;
  return best;
}

function canStep(a: Surface, b: Surface, p: NavProfile): boolean {
  const up = b.top - a.top;
  if (up > p.jumpH || -up > p.dropH) return false;
  if (a.id === 'ground' || b.id === 'ground') return true; // del suelo a cualquier borde de la plataforma (y viceversa)
  return gapX(a, b) <= p.reach && gapY(a, b) <= 70;
}

/** Ruta de superficies (BFS) desde `from` hasta `to` con el perfil dado; null si no hay. */
export function planRoute(from: Surface, to: Surface, list: Surface[], p: NavProfile): Surface[] | null {
  if (from.id === to.id) return [from];
  const all = [GROUND, ...list];
  const prev = new Map<string, Surface | null>([[from.id, null]]);
  const q: Surface[] = [from];
  while (q.length) {
    const a = q.shift()!;
    if (a.id === to.id) break;
    for (const b of all) if (!prev.has(b.id) && canStep(a, b, p)) { prev.set(b.id, a); q.push(b); }
  }
  if (!prev.has(to.id)) return null;
  const path: Surface[] = []; let c: Surface | null | undefined = to;
  while (c) { path.unshift(c); c = prev.get(c.id); }
  return path;
}

interface Hop { x0: number; y0: number; a0: number; x1: number; y1: number; top: number; t: number; dur: number; peak: number }
/** Mínimo que la navegación necesita del enemigo (evita acoplar este módulo a Enemy). */
export interface NavBody extends Fighter { def: EnemyDef; state: string; target: Fighter; removeMe?: boolean }

/**
 * Estado de navegación vertical de UN enemigo. `update` se llama al principio de su tick:
 * devuelve true si consumió el tick (está saltando entre superficies). `waypoint` sustituye al
 * destino de `steer` mientras el enemigo va hacia un punto de salto o de acceso.
 */
export class EnemyVertical {
  readonly profile: NavProfile;
  waypoint: { x: number; y: number } | null = null;
  private hop: Hop | null = null;
  /** Superficie a la que saltará al llegar al punto de despegue. */
  private pending: { s: Surface; x: number; y: number } | null = null;
  private planT = 0;
  private slamCd = 0;
  private unreachableT = 0;
  /** Superficie actual (caché del tick) y si el plan es bajar de ella. */
  private surf: Surface = GROUND;
  private descending = false;
  /** Contadores para QA (sondas y contratos). */
  readonly stats = { hops: 0, drops: 0, slams: 0, falls: 0 };

  constructor(def: EnemyDef, private readonly world: WorldCtx, private readonly src: () => SurfaceSource | null) { this.profile = navProfile(def); }

  get hopping(): boolean { return !!this.hop; }

  update(e: NavBody): boolean {
    const src = this.src();
    if (!src) { this.waypoint = null; return false; }
    if (this.slamCd > 0) this.slamCd--;
    if (this.hop) return this.tickHop(e);
    // Apoyo: superficie que desaparece o se mueve bajo los pies (también tras ser lanzado).
    const abs = e.z + e.baseZ, floor = src.floorAt(e.x, e.y, abs);
    if (floor !== e.baseZ) {
      if (e.z <= 0 && floor < e.baseZ - 3 && !['KNOCKDOWN', 'DEAD', 'GRABBED'].includes(e.state)) { this.startHop(e, e.x + Math.sign(e.vx || e.facing) * 30, e.y, floor, 0); this.stats.drops++; return true; }
      if (e.z <= 0 && floor > e.baseZ) e.baseZ = e.prevBaseZ = floor;
      else { e.baseZ = floor; e.z = Math.max(0, abs - floor); }
    }
    if (abs < -170 && !e.dead) { e.hp = 0; e.dead = true; e.removeMe = true; this.stats.falls++; return true; } // cayó a un foso
    if (!['IDLE', 'APPROACH', 'POSITION'].includes(e.state) || e.z > 0) return false;
    this.surf = surfaceOf(e, src.surfaces());
    if (--this.planT > 0) return this.follow(e);
    this.planT = 12;
    this.plan(e, src);
    return this.follow(e);
  }

  private plan(e: NavBody, src: SurfaceSource): void {
    const list = src.surfaces(), me = surfaceOf(e, list), goal = surfaceOf(e.target, list);
    if (me.id === goal.id || Math.abs(goal.top - me.top) < 20 && gapX(me, goal) === 0) { this.waypoint = null; this.pending = null; this.unreachableT = 0; this.descending = false; return; }
    if (this.profile.kind === 'flyer') { this.waypoint = null; return; } // los voladores ya atacan a cualquier altura
    const route = planRoute(me, goal, list, this.profile);
    if (route && route.length > 1) {
      const next = route[1];
      this.unreachableT = 0;
      // Punto de despegue: el más cercano de MI superficie al borde de la siguiente.
      const tx = next.id === 'ground' ? (e.target.x < (me.x0 + me.x1) / 2 ? me.x0 - 40 : me.x1 + 40) : Math.max(next.x0 + 30, Math.min(next.x1 - 30, e.x));
      const ty = next.id === 'ground' ? e.y : Math.max(next.y0 + 16, Math.min(next.y1 - 16, e.y));
      this.descending = next.top < me.top;
      if (next.id === 'ground') { this.pending = null; this.waypoint = { x: tx, y: ty }; return; } // bajar: caminar fuera del borde
      const lx = Math.max(me.x0 + 10, Math.min(me.x1 - 10, tx < next.x0 ? next.x0 - 70 : tx > next.x1 ? next.x1 + 70 : tx));
      const ly = me.id === 'ground' ? (ty < next.y0 ? next.y0 - 30 : ty > next.y1 ? next.y1 + 34 : next.y1 + 34) : Math.max(me.y0 + 10, Math.min(me.y1 - 10, ty));
      this.waypoint = { x: lx, y: ly };
      this.pending = { s: next, x: tx, y: ty };
      return;
    }
    // Sin ruta: los pesados van a la base de la plataforma a sacudirla; el resto se reposiciona debajo.
    this.unreachableT += 12;
    if (goal.id !== 'ground') this.waypoint = { x: Math.max(goal.x0 + 30, Math.min(goal.x1 - 30, e.target.x)), y: goal.y1 + 40 };
    else this.waypoint = null;
  }

  private follow(e: NavBody): boolean {
    const w = this.waypoint;
    if (!w) return false;
    const pend = this.pending;
    const close = Math.abs(e.x - w.x) < 34 && Math.abs(e.y - w.y) < 26;
    if (close && pend && pend.s.top > e.baseZ - 1e-3) { // en el punto de despegue: salto hacia la superficie siguiente
      this.startHop(e, pend.x, pend.y, pend.s.top, Math.max(40, pend.s.top - e.baseZ + 50));
      this.pending = null; this.waypoint = null; this.stats.hops++;
      return true;
    }
    if (this.profile.kind === 'heavy' && this.unreachableT > 60 && this.slamCd <= 0) {
      const src = this.src(), goal = src ? surfaceOf(e.target, src.surfaces()) : GROUND;
      const dx = e.x - Math.max(goal.x0, Math.min(goal.x1, e.x));
      if (goal.id !== 'ground' && Math.abs(dx) < 170 && e.y > goal.y0 - 80 && e.y < goal.y1 + 140 && Math.abs(e.target.x - e.x) < 340) this.slam(e);
    }
    return false;
  }

  private startHop(e: NavBody, x1: number, y1: number, top: number, peak: number): void {
    const a0 = e.z + e.baseZ, dist = Math.hypot(x1 - e.x, (y1 - e.y) * 1.4);
    const fall = Math.max(0, a0 - top);
    const dur = Math.round(Math.max(18, Math.min(48, 16 + dist / 14 + peak / 9 + Math.sqrt(fall) * 0.9)));
    this.hop = { x0: e.x, y0: e.y, a0, x1, y1, top, t: 0, dur, peak };
    e.facing = x1 >= e.x ? 1 : -1;
    if (peak > 0) { this.world.sfx.play('jump'); this.world.effects.dust(e.x, e.y - e.baseZ, 3, 40); }
  }

  private tickHop(e: NavBody): boolean {
    const h = this.hop!; h.t++;
    const q = Math.min(1, h.t / h.dur);
    const nx = h.x0 + (h.x1 - h.x0) * q, ny = h.y0 + (h.y1 - h.y0) * q;
    const abs = h.a0 + (h.top - h.a0) * q + h.peak * 4 * q * (1 - q);
    e.vx = (nx - e.x) * 60; e.vy = 0; e.x = nx; e.y = ny;
    if (q >= 1) {
      e.baseZ = h.top; e.z = 0; e.vz = 0; e.vx = 0; this.hop = null;
      this.world.effects.dust(e.x, e.y - e.baseZ, 4, 50); this.world.sfx.play('landSoft');
      if (h.top < -100) { e.hp = 0; e.dead = true; e.removeMe = true; this.stats.falls++; }
      return true;
    }
    e.baseZ = Math.min(h.top, abs); e.z = abs - e.baseZ;
    return true;
  }

  /**
   * Bordes de la superficie: un enemigo que está encima de una plataforma no la abandona al recolocarse para
   * atacar (su IA de posicionamiento no sabe de alturas); solo baja cuando su plan es bajar.
   */
  edgeBlocked(e: Fighter, x: number, y: number): boolean {
    if (this.hop || e.baseZ <= 0 || this.descending || this.surf.id === 'ground') return false;
    if (!['IDLE', 'APPROACH', 'POSITION', 'ATTACK'].includes((e as NavBody).state)) return false; // los golpes sí lo tiran
    const s = this.surf;
    return x < s.x0 + 8 || x > s.x1 - 8 || y < s.y0 + 4 || y > s.y1 - 4;
  }

  /** Pesado contra una plataforma inalcanzable: golpe a la base que hace tambalear a quien está encima. */
  private slam(e: NavBody): void {
    const src = this.src(); if (!src) return;
    const list = src.surfaces(), goal = surfaceOf(e.target, list);
    if (goal.id === 'ground') return;
    this.slamCd = 150; this.stats.slams++;
    e.facing = e.target.x >= e.x ? 1 : -1;
    this.world.effects.shockwave(e.x + e.facing * 60, e.y - e.baseZ, 1.1, 0xffc890);
    this.world.cam.hit(5, 10, 0); this.world.sfx.play('herculesSlam');
    src.shake?.(goal, e);
    const t = e.target;
    if (surfaceOf(t, list).id === goal.id && !t.dead && t.invuln <= 0) {
      const dir: 1 | -1 = t.x >= e.x ? -1 : 1; // lo sacude hacia el lado del pesado: cae del borde que da a él
      const hit: HitData = { damage: 5, hitstun: 26, hitstop: 4, knockbackX: 300, knockbackY: 260, knockdown: true, level: 'medium',
        shake: { amp: 3, frames: 6 }, dir, px: t.x, py: 60, attackId: 'NAV_PLATFORM_SLAM', radial: true };
      t.receiveHit(hit, e);
    }
  }
}
