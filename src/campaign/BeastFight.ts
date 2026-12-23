import Phaser from 'phaser';
import type { Box, HitData } from '../config/types';
import { Fighter } from '../core/Fighter';
import type { EnemyId } from '../config/enemyDefs';
import { GAME_H, GAME_W } from '../config/gameConfig';
import type { PickupId } from '../arcade/loot';
import { loadout } from '../progression/loadout';
import { artKey } from './art/provisional';
import { drawCampaignCel, showCampaignState } from './art/loader';
import type { CampaignLayer } from './CampaignLayer';
import type { ElevatorHost } from './ElevatorRide';

// =====================================================================
//  Operación Campaña Legendaria · BESTIAS DE CAMPAÑA.
//   N2 · La Bestia del Glaciar   (zarpazo, embestida, aliento, estalactitas)
//   N4 · La Bestia de las Cadenas (pisotón con onda, latigazo de cadena, embestida
//        de fuego, pozas de magma)
//   N5 · El Leviatán Dimensional (arcos entre grietas, mordida que lo deja
//        expuesto, orbes del vacío)
//   N6 · La Manifestación Colosal (manos que caen sobre su sombra y quedan
//        expuestas, rayo del ojo, ecos; el núcleo se expone al romper las manos)
//
//  Reglas comunes (justicia): TODO ataque se anuncia en el suelo antes de golpear
//  (contorno que late) y se puede evitar cambiando de carril, saltando (ondas y
//  cadenas) o alejándose. Cada bestia tiene ventanas de vulnerabilidad claras
//  (×2 de daño, rótulo «¡VULNERABLE!») tras fallar sus ataques fuertes.
//  Arena: cámara fija; HUD de vida con nombre; derrota → botín y se guarda.
// =====================================================================

export type BeastKind = 'glacial' | 'infernal' | 'leviathan' | 'colossus';
export interface BeastDef {
  id: string; kind: BeastKind;
  /** Scroll de cámara de la arena (borde izquierdo). */
  camX: number;
  /** El protagonista la dispara al cruzar esta x (sin enemigos vivos ni encuentro en curso). */
  trigger: number;
  hp: number;
  reward?: { shards?: number; pickup?: PickupId };
}

type Host = ElevatorHost & { fighters: Fighter[]; checkpoint: (id: string) => void; hurt: (dmg: number, lethal: boolean) => void; encounterActive?: () => boolean; nextEncounterAt?: () => number; pickup: (id: PickupId, x: number, y: number) => void };

const Y0 = 790, Y1 = 1005, YM = (Y0 + Y1) / 2;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const rot = (dx: number, dy: number, a: number): [number, number] => [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];

// ------------------------------------------------------------------ peligros anunciados
interface Hazard {
  kind: 'circle' | 'lane' | 'ring';
  x: number; y: number; r: number; x0: number; x1: number; half: number;
  warn: number; active: number; t: number; dmg: number; knock: boolean; jumpable: boolean; speed: number;
  color: number; hit: boolean; struck: boolean; onStrike?: () => void; follow?: () => { x0: number; x1: number };
}

/** Pieza golpeable de una bestia (cuerpo, cabeza, mano, núcleo…). */
class BeastPart extends Fighter {
  box: () => Box | null = () => null;
  mul = 1;
  constructor(world: Fighter['world'], readonly fight: BeastFight, readonly label: string) {
    super(world, 'enemy', '__DEFAULT', -9999, YM, 10);
    this.hitDepth = 130; this.shadow.setVisible(false);
  }
  getHurtbox(): Box | null { return this.fight.live ? this.box() : null; }
  softBody(): boolean { return false; }
  bodySolid(): boolean { return false; }
  canBeHit(): boolean { return this.fight.live && !!this.box(); }
  acceptsHitFrom(a: Fighter): boolean { return a.team === 'player'; }
  receiveHit(h: HitData, _from: Fighter): boolean { if (!this.canBeHit()) return false; this.fight.damage(h.damage * this.mul, this); return true; }
  debugLines(): string[] { return [`BESTIA ${this.label} ×${this.mul}`]; }
  tick(): void { this.savePrev(); }
  render(_a: number): void { /* la dibuja la bestia */ }
}

// ------------------------------------------------------------------ esqueleto de cuadrúpedo (glaciar, cadenas)
interface QuadLayout { body: string; head: string; jaw: string; leg: string; tail?: string; S: number;
  bodyPivot: [number, number]; legs: [number, number][]; legLen: number; neck: [number, number]; jawAt: [number, number]; tailAt?: [number, number];
  headOrigin: [number, number]; jawOrigin: [number, number]; legOrigin: [number, number]; tailOrigin?: [number, number]; tintFar: number }
interface QuadPose { walk: number; rear: number; crouch: number; head: number; jaw: number; tail: number; swipe: number }

class QuadRig {
  readonly body: Phaser.GameObjects.Image; readonly head: Phaser.GameObjects.Image; readonly jaw: Phaser.GameObjects.Image;
  readonly legs: Phaser.GameObjects.Image[]; readonly tail?: Phaser.GameObjects.Image; readonly shadow: Phaser.GameObjects.Ellipse;
  constructor(scene: Phaser.Scene, readonly L: QuadLayout) {
    const im = (k: string, o: [number, number], w: number, h: number) => scene.add.image(-9999, 0, artKey(k)).setOrigin(o[0] / w, o[1] / h).setScale(L.S);
    this.shadow = scene.add.ellipse(-9999, 0, 700 * L.S, 90 * L.S, 0x000000, 0.4).setDepth(505);
    this.body = scene.add.image(-9999, 0, artKey(L.body)).setScale(L.S);
    const bt = scene.textures.get(artKey(L.body)).getSourceImage() as HTMLImageElement;
    this.body.setOrigin(L.bodyPivot[0] / bt.width, L.bodyPivot[1] / bt.height);
    const sz = (k: string) => { const s = scene.textures.get(artKey(k)).getSourceImage() as HTMLImageElement; return [s.width, s.height] as [number, number]; };
    const [hw, hh] = sz(L.head), [jw, jh] = sz(L.jaw), [lw, lh] = sz(L.leg);
    this.head = im(L.head, L.headOrigin, hw, hh); this.jaw = im(L.jaw, L.jawOrigin, jw, jh);
    this.legs = L.legs.map(() => im(L.leg, L.legOrigin, lw, lh));
    if (L.tail && L.tailOrigin) { const [tw, th] = sz(L.tail); this.tail = im(L.tail, L.tailOrigin, tw, th); }
    this.legs[1].setTint(L.tintFar); this.legs[3].setTint(L.tintFar);
  }
  get all(): Phaser.GameObjects.Image[] { return [this.body, this.head, this.jaw, ...this.legs, ...(this.tail ? [this.tail] : [])]; }
  /** x = centro del cuerpo; gy = suelo (profundidad); f = -1 mira a la izquierda. */
  draw(x: number, gy: number, f: 1 | -1, p: QuadPose): { mouth: { x: number; y: number }; front: number } {
    const L = this.L, S = L.S, m = -f; // m = 1 cuando mira a la izquierda (arte nativo)
    const a = -p.rear * 0.32 * m; // el cuerpo se encabrita (frente arriba)
    const hip = L.legs[2]; // la cadera trasera queda fija en su sitio
    const lift = (L.legs[2][1] + L.legLen) * S * (1 - p.crouch * 0.12);
    const hipW = { x: x + hip[0] * S * m, y: gy - lift + hip[1] * S };
    const [rx, ry] = rot(hip[0] * S * m, hip[1] * S, a);
    const px = hipW.x - rx, py = hipW.y - ry + Math.sin(p.walk * 2) * 4;
    const at = (o: [number, number]) => { const [ox, oy] = rot(o[0] * S * m, o[1] * S, a); return { x: px + ox, y: py + oy }; };
    this.body.setPosition(px, py).setRotation(a).setFlipX(f === 1).setDepth(gy);
    this.shadow.setPosition(x, gy + 6).setDepth(505);
    L.legs.forEach((o, i) => {
      const s = at(o), front = i < 2, far = i % 2 === 1;
      let r = Math.sin(p.walk + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.32;
      if (front) r += -p.rear * 0.9 - p.swipe * 1.1;
      this.legs[i].setPosition(s.x, s.y).setRotation(r * m + a * 0.3).setFlipX(f === 1).setDepth(gy + (far ? -2 : 1));
    });
    const n = at(L.neck), hr = a + p.head * m;
    this.head.setPosition(n.x, n.y).setRotation(hr).setFlipX(f === 1).setDepth(gy + 2);
    const [jx, jy] = rot(L.jawAt[0] * S * m, L.jawAt[1] * S, hr);
    this.jaw.setPosition(n.x + jx, n.y + jy).setRotation(hr - p.jaw * 0.55 * m).setFlipX(f === 1).setDepth(gy + 1.5);
    if (this.tail && L.tailAt) { const t = at(L.tailAt); this.tail.setPosition(t.x, t.y).setRotation(a + p.tail * m).setFlipX(f === 1).setDepth(gy - 3); }
    const [mx, my] = rot((42 - L.headOrigin[0]) * S * m, (L.jawAt[1] - 7) * S, hr);
    const mouth = { x: n.x + mx, y: n.y + my };
    return { mouth, front: px - 300 * S * m };
  }
  tint(c: number | null): void { for (const o of this.all) { if (c === null) { if (o === this.legs[1] || o === this.legs[3]) o.setTint(this.L.tintFar); else o.clearTint(); } else o.setTintFill(c); } }
  alpha(v: number): void { for (const o of [...this.all, this.shadow]) o.setAlpha(v); }
  destroy(): void { for (const o of [...this.all, this.shadow]) o.destroy(); }
}

// ------------------------------------------------------------------ controlador de la pelea
type FightPhase = 'idle' | 'intro' | 'fight' | 'dying' | 'done';

export class BeastFight {
  phase: FightPhase = 'idle';
  hp: number;
  t = 0;
  private hazards: Hazard[] = [];
  private g: Phaser.GameObjects.Graphics | null = null;
  private hud: Phaser.GameObjects.Graphics | null = null;
  private hudText: Phaser.GameObjects.Text | null = null;
  private vulnText: Phaser.GameObjects.Text | null = null;
  readonly parts: BeastPart[] = [];
  private brain: BeastBrain | null = null;
  vulnerable = 0;
  private flashT = 0;
  readonly log: string[] = [];
  readonly metrics = { startedAt: 0, endedAt: 0, hitsTaken: 0, hitsDealt: 0, vulnerableWindows: 0, attacks: {} as Record<string, number> };

  constructor(readonly host: Host, readonly layer: CampaignLayer, readonly def: BeastDef, done: boolean) {
    this.hp = def.hp;
    if (done) this.phase = 'done';
  }

  get live(): boolean { return this.phase === 'fight'; }
  get active(): boolean { return this.phase === 'intro' || this.phase === 'fight' || this.phase === 'dying'; }
  get arena(): { x0: number; x1: number } { return { x0: this.def.camX + 90, x1: this.def.camX + GAME_W - 90 }; }

  tick(dtMs: number): boolean {
    const k = this.host.player(), d = this.def;
    if (this.phase === 'done') return false;
    if (this.phase === 'idle') {
      if (k.x >= d.trigger && k.x < d.camX + GAME_W && !k.dead && this.host.enemiesAlive() === 0 && !this.host.encounterActive?.() && (this.host.nextEncounterAt?.() ?? Infinity) > d.camX + 10) this.start();
      return false;
    }
    const dt = dtMs / 1000;
    this.t += dt;
    this.g?.clear();
    if (this.vulnerable > 0) this.vulnerable -= dt;
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.brain?.tint(null); }
    this.brain!.tick(dt, k);
    if (this.phase === 'intro' && this.brain!.introDone) { this.phase = 'fight'; this.log.push('lucha'); }
    if (this.phase === 'fight' || this.phase === 'dying') this.tickHazards(dt, k);
    this.drawHud();
    if (this.phase === 'dying' && this.brain!.deathDone) { this.finish(); return true; }
    return false;
  }

  private start(): void {
    const s = this.host.scene, d = this.def;
    this.phase = 'intro'; this.t = 0; this.hp = d.hp; this.log.push('inicio');
    this.host.checkpoint(d.id);
    this.host.lockCamera(d.camX);
    this.g = s.add.graphics().setDepth(510);
    this.hud = s.add.graphics().setScrollFactor(0).setDepth(9500);
    this.hudText = s.add.text(GAME_W / 2, GAME_H - 118, '', { fontFamily: 'Georgia, serif', fontSize: '30px', color: '#f4ece0', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5, 1).setScrollFactor(0).setDepth(9501);
    this.vulnText = s.add.text(GAME_W / 2, GAME_H - 200, '¡VULNERABLE!', { fontFamily: 'Impact, Arial Black, sans-serif', fontSize: '44px', color: '#ffe066', stroke: '#2a1400', strokeThickness: 8 }).setOrigin(0.5).setScrollFactor(0).setDepth(9501).setVisible(false);
    this.brain = makeBrain(this);
    this.hudText.setText(this.brain.name);
    this.host.banner(`${this.brain.name} · ${this.brain.sub}`);
    this.host.ctx.cam.hit(8, 26, 0); this.host.ctx.sfx.play('herculesRoar');
  }

  /** Daño a la bestia desde una pieza (multiplicador por pieza y por vulnerabilidad). */
  damage(raw: number, part: BeastPart): void {
    if (!this.live) return;
    // Coraza: fuera de las ventanas de vulnerabilidad la bestia encaja poco (×0,4); dentro, mucho (×1,6).
    const mul = this.vulnerable > 0 ? 1.6 : 0.4, dmg = raw * mul;
    this.hp = Math.max(0, this.hp - dmg); this.metrics.hitsDealt++;
    this.brain!.onHit(part, dmg);
    this.brain!.tint(0xffffff); this.flashT = 0.06;
    if (this.hp <= 0) { this.phase = 'dying'; this.hazards = []; this.log.push('derrota'); this.metrics.endedAt = Math.round(this.t * 10) / 10; this.brain!.die(); this.host.ctx.sfx.play('explode'); this.host.ctx.cam.hit(12, 30, 0); }
  }

  /** Abre una ventana de vulnerabilidad (×1,6 en lugar de ×0,4) con rótulo. */
  expose(sec: number): void {
    this.vulnerable = Math.max(this.vulnerable, sec); this.metrics.vulnerableWindows++; this.log.push(`vulnerable:${sec}`);
    this.host.ctx.sfx.play('tell');
  }

  attack(id: string): void { this.metrics.attacks[id] = (this.metrics.attacks[id] ?? 0) + 1; this.log.push(`ataque:${id}`); }

  addHazard(h: Partial<Hazard> & Pick<Hazard, 'kind' | 'warn' | 'active' | 'dmg'>): Hazard {
    const z: Hazard = { x: 0, y: YM, r: 120, x0: 0, x1: 0, half: 60, t: 0, knock: false, jumpable: false, speed: 0, color: 0xff5a3a, hit: false, struck: false, ...h };
    this.hazards.push(z); return z;
  }

  private tickHazards(dt: number, k: Fighter): void {
    const g = this.g!;
    for (const h of [...this.hazards]) {
      h.t += dt;
      if (h.follow) { const f = h.follow(); h.x0 = f.x0; h.x1 = f.x1; }
      const warn = h.t < h.warn, q = warn ? h.t / h.warn : 1, pulse = 0.45 + 0.45 * Math.sin(this.t * 18);
      if (!warn && !h.struck) { h.struck = true; h.onStrike?.(); }
      // dibujo
      if (h.kind === 'circle') {
        if (warn) g.lineStyle(5, h.color, pulse).strokeEllipse(h.x, h.y, h.r * 2, h.r * 0.76).fillStyle(h.color, 0.12 + 0.22 * q).fillEllipse(h.x, h.y, h.r * 2 * q, h.r * 0.76 * q);
        else g.fillStyle(h.color, 0.35).fillEllipse(h.x, h.y, h.r * 2, h.r * 0.76);
      } else if (h.kind === 'lane') {
        if (warn) g.lineStyle(4, h.color, pulse).strokeRect(h.x0, h.y - h.half, h.x1 - h.x0, h.half * 2).fillStyle(h.color, 0.08 + 0.15 * q).fillRect(h.x0, h.y - h.half, h.x1 - h.x0, h.half * 2);
        else g.fillStyle(h.color, 0.3).fillRect(h.x0, h.y - h.half, h.x1 - h.x0, h.half * 2);
      } else {
        const R = h.r + h.speed * Math.max(0, h.t - h.warn);
        if (warn) g.lineStyle(4, h.color, pulse).strokeEllipse(h.x, h.y, h.r * 2, h.r * 0.76);
        else g.lineStyle(26, h.color, 0.6).strokeEllipse(h.x, h.y, R * 2, R * 0.76).lineStyle(8, 0xffffff, 0.6).strokeEllipse(h.x, h.y, R * 2, R * 0.76);
      }
      // impacto (una vez por peligro)
      if (h.dmg > 0 && !warn && !h.hit && !k.dead && k.invuln <= 0 && this.inside(h, k)) {
        h.hit = true; this.metrics.hitsTaken++; this.log.push(`golpe:${h.dmg}`);
        const hit: HitData = { damage: h.dmg, hitstun: h.knock ? 30 : 20, hitstop: 6, knockbackX: h.knock ? 380 : 90, knockbackY: h.knock ? 260 : 0, knockdown: h.knock, level: h.knock ? 'heavy' : 'medium',
          shake: { amp: h.knock ? 7 : 4, frames: 10 }, dir: k.x >= (h.kind === 'lane' ? (h.x0 + h.x1) / 2 : h.x) ? 1 : -1, px: k.x, py: 120, attackId: 'BEAST', radial: true };
        k.receiveHit(hit, this.parts[0] ?? k);
      }
      if (h.t >= h.warn + h.active) this.hazards.splice(this.hazards.indexOf(h), 1);
    }
  }

  private inside(h: Hazard, k: Fighter): boolean {
    const z = k.z + k.baseZ;
    if (h.kind === 'circle') return ((k.x - h.x) / h.r) ** 2 + ((k.y - h.y) / (h.r * 0.38)) ** 2 <= 1 && z < (h.jumpable ? 70 : 220);
    if (h.kind === 'lane') return k.x >= h.x0 && k.x <= h.x1 && Math.abs(k.y - h.y) <= h.half && z < (h.jumpable ? 70 : 240);
    const R = h.r + h.speed * Math.max(0, h.t - h.warn), d = Math.hypot(k.x - h.x, (k.y - h.y) / 0.38);
    return Math.abs(d - R) < 46 && z < 60;
  }

  private drawHud(): void {
    const g = this.hud; if (!g) return;
    // Abajo y centrada (como la barra de Hércules): no tapa el HUD del jugador.
    const w = 860, x = (GAME_W - w) / 2, y = GAME_H - 108, q = this.hp / this.def.hp;
    g.clear().fillStyle(0x07060a, 0.85).fillRoundedRect(x - 10, y - 8, w + 20, 34, 8).fillStyle(0x3a2a2a, 1).fillRect(x, y, w, 18)
      .fillStyle(this.vulnerable > 0 ? 0xffd34a : 0xd8402a, 1).fillRect(x, y, w * q, 18).lineStyle(2, 0xe8d8b8, 0.9).strokeRect(x, y, w, 18);
    for (const m of this.brain?.marks ?? []) g.fillStyle(0xe8d8b8, 0.9).fillRect(x + w * m - 1, y - 4, 3, 26);
    this.vulnText?.setVisible(this.vulnerable > 0 && this.live).setAlpha(0.65 + 0.35 * Math.sin(this.t * 12));
    const show = this.phase !== 'done'; g.setVisible(show); this.hudText?.setVisible(show);
  }

  private finish(): void {
    const d = this.def, k = this.host.player();
    this.phase = 'done'; this.log.push('fin');
    this.host.banner(`¡${this.brain!.name} DERROTADA!`); this.host.ctx.sfx.play('victory');
    if (d.reward?.shards) { loadout.addShards(d.reward.shards); this.host.ctx.effects.damageText(k.x, k.y - 380, `+${d.reward.shards} ✦`, '#ffd966'); }
    if (d.reward?.pickup) this.host.pickup(d.reward.pickup, clamp(k.x + 160, this.arena.x0, this.arena.x1), clamp(k.y, Y0, Y1));
    this.host.lockCamera(null);
    this.cleanup();
  }

  private cleanup(): void {
    this.brain?.destroy(); this.brain = null;
    for (const p of this.parts) { p.dead = true; (p as Fighter & { removeMe?: boolean }).removeMe = true; }
    this.g?.destroy(); this.g = null; this.hud?.destroy(); this.hud = null; this.hudText?.destroy(); this.hudText = null; this.vulnText?.destroy(); this.vulnText = null;
    this.hazards = [];
  }

  /** Pieza golpeable registrada en el mundo. */
  part(label: string, box: () => Box | null, mul = 1): BeastPart {
    const p = new BeastPart(this.host.ctx, this, label); p.box = box; p.mul = mul;
    this.parts.push(p); this.host.fighters.push(p); return p;
  }

  spawn(kind: EnemyId, x: number, y: number): void { this.host.spawn(kind, x, y, 'smoke'); }

  state(): object { return { id: this.def.id, kind: this.def.kind, phase: this.phase, hp: Math.round(this.hp), maxHp: this.def.hp, t: Math.round(this.t * 10) / 10, vulnerable: this.vulnerable > 0, brain: this.brain?.state(), hazards: this.hazards.length, metrics: this.metrics, log: this.log.slice(-40) }; }

  destroy(): void { this.cleanup(); }
}

// ------------------------------------------------------------------ cerebros
abstract class BeastBrain {
  abstract readonly name: string; abstract readonly sub: string;
  introDone = false; deathDone = false;
  marks: number[] = [];
  protected st = 'enter'; protected stT = 0; protected deadT = -1;
  constructor(protected F: BeastFight) {}
  protected get k(): Fighter { return this.F.host.player(); }
  protected get fx() { return this.F.host.ctx.effects; }
  protected get sfx() { return this.F.host.ctx.sfx; }
  protected go(s: string): void { this.st = s; this.stT = 0; }
  protected get phase2(): boolean { return this.F.hp < this.F.def.hp * 0.5; }
  abstract tick(dt: number, k: Fighter): void;
  abstract onHit(part: BeastPart, dmg: number): void;
  abstract tint(c: number | null): void;
  die(): void { this.deadT = 0; this.go('dead'); }
  abstract destroy(): void;
  state(): object { return { st: this.st, t: Math.round(this.stT * 10) / 10 }; }
}

/** Cuadrúpedo genérico: caminar hacia el jugador y elegir ataques. */
abstract class QuadBrain extends BeastBrain {
  protected rig: QuadRig;
  protected x: number; protected y = YM - 20; protected f: 1 | -1 = -1;
  protected pose: QuadPose = { walk: 0, rear: 0, crouch: 0, head: 0, jaw: 0, tail: 0, swipe: 0 };
  protected body: BeastPart; protected headPart: BeastPart;
  protected mouth = { x: 0, y: 0 };
  protected dashV = 0;
  constructor(F: BeastFight, L: QuadLayout) {
    super(F);
    this.rig = new QuadRig(F.host.scene, L);
    this.x = F.def.camX + GAME_W + 500;
    this.body = F.part('cuerpo', () => ({ x0: this.x - 300 * L.S * 1.1, x1: this.x + 300 * L.S * 1.1, b: 40, t: 420 * L.S + 120 }), 1);
    this.headPart = F.part('cabeza', () => ({ x0: this.mouth.x - 120, x1: this.mouth.x + 120, b: 60, t: 360 }), 1.25);
    this.body.y = this.headPart.y = this.y;
  }
  protected face(): void { const want: 1 | -1 = this.k.x > this.x ? 1 : -1; if (want !== this.f && Math.abs(this.k.x - this.x) > 120) this.f = want; }
  protected walkTo(tx: number, dt: number, speed = 170): boolean {
    const dx = tx - this.x; if (Math.abs(dx) < 12) return true;
    this.x += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt); this.pose.walk += dt * 6;
    const dy = clamp(this.k.y, Y0 + 10, Y1 - 30) - this.y; this.y += Math.sign(dy) * Math.min(Math.abs(dy), 60 * dt);
    return false;
  }
  protected relax(dt: number): void { const p = this.pose, e = Math.min(1, dt * 6); p.rear += (0 - p.rear) * e; p.crouch += (0 - p.crouch) * e; p.jaw += (0 - p.jaw) * e; p.swipe += (0 - p.swipe) * e; p.head += (0 - p.head) * e; }
  protected draw(): void {
    const bodyState = this.st === 'dead' ? 3 : this.st === 'stunned' ? 2
      : this.st.startsWith('charge') || (this.rig.L.body === 'beast_hell_body' && this.phase2) ? 1 : 0;
    showCampaignState(this.rig.body, this.rig.L.body, bodyState);
    this.pose.tail = Math.sin(this.F.t * 2.2) * 0.25;
    const r = this.rig.draw(this.x, this.y, this.f, this.pose); this.mouth = r.mouth;
    this.body.y = this.headPart.y = this.y;
  }
  tint(c: number | null): void { this.rig.tint(c); }
  /** Embestida de lado a lado por el carril del jugador; al chocar con el borde, queda aturdida. */
  protected chargeTick(dt: number, color: number, dmg: number, burn: boolean): void {
    const F = this.F, A = F.arena;
    if (this.stT === 0 && this.st === 'chargeWind') { this.f = this.k.x > this.x ? 1 : -1; this.dashV = 0; F.attack('embestida'); }
    this.stT += dt;
    if (this.st === 'chargeWind') {
      this.pose.crouch = Math.min(1, this.stT * 2); this.pose.head = 0.2; this.pose.walk += dt * 14 * (this.stT > 0.5 ? 1 : 0);
      if (this.stT < dt * 1.5) F.addHazard({ kind: 'lane', y: this.y, half: 70, x0: A.x0 - 60, x1: A.x1 + 60, warn: 1.0, active: 0, dmg: 0, color });
      if (this.stT > 1.0) { this.go('charge'); this.sfx.play('herculesRoar'); F.addHazard({ kind: 'lane', y: this.y, half: 66, warn: 0, active: 3, dmg, knock: true, color, follow: () => ({ x0: this.x - 260, x1: this.x + 260 }) }); }
      return;
    }
    // embistiendo
    this.dashV = Math.min(1350, this.dashV + 4200 * dt); this.x += this.f * this.dashV * dt; this.pose.walk += dt * 22; this.pose.crouch = 0.6;
    if (Math.random() < 0.5) this.fx.dust(this.x - this.f * 200, this.y, 2, 60);
    if (burn && Math.random() < 0.35) F.addHazard({ kind: 'circle', x: this.x - this.f * 220, y: this.y, r: 70, warn: 0.15, active: 1.6, dmg: 6, color: 0xff6a1a, jumpable: false });
    if ((this.f > 0 && this.x > A.x1 - 120) || (this.f < 0 && this.x < A.x0 + 120)) {
      this.x = clamp(this.x, A.x0 + 120, A.x1 - 120);
      this.F.host.ctx.cam.hit(10, 18, 0); this.sfx.play('wall'); this.fx.debris(this.x + this.f * 260, this.y - 200, -this.f as 1 | -1, 6);
      this.go('stunned'); F.expose(2.4);
    }
  }
  protected stunnedTick(dt: number): boolean {
    this.stT += dt; this.pose.crouch = 0.8; this.pose.head = 0.35 + Math.sin(this.stT * 9) * 0.08; this.pose.jaw = 0.4;
    if (Math.random() < 0.08) this.fx.spark(this.mouth.x, this.y, 260, 'light', 1, false, false, true);
    return this.stT > 2.4;
  }
  protected dying(dt: number): void {
    this.deadT += dt; this.pose.crouch = Math.min(1, this.deadT); this.pose.head = Math.min(0.6, this.deadT * 0.5); this.pose.jaw = 0.8;
    if (this.deadT < 1.6 && Math.random() < 0.3) this.fx.debris(this.x + (Math.random() - 0.5) * 400, this.y - 200, Math.random() < 0.5 ? 1 : -1, 2);
    if (this.deadT > 1.6) this.rig.alpha(Math.max(0, 1 - (this.deadT - 1.6) / 1.2));
    if (this.deadT > 2.9) this.deathDone = true;
  }
  protected enterTick(dt: number, roar: import('../core/Sfx').SfxKind): void {
    this.stT += dt;
    const tx = this.F.def.camX + GAME_W - 360;
    if (this.walkTo(tx, dt, 300) && this.stT > 1) { this.pose.rear = Math.min(1, this.pose.rear + dt * 3); this.pose.jaw = 1; if (this.stT > 2.6) { this.introDone = true; this.go('stalk'); this.sfx.play(roar); this.F.host.ctx.cam.hit(8, 20, 0); } }
  }
  destroy(): void { this.rig.destroy(); }
}

// ---------------------------------------------------------------- N2 · BESTIA DEL GLACIAR
class GlacialBeast extends QuadBrain {
  readonly name = 'LA BESTIA DEL GLACIAR'; readonly sub = 'EL HIELO QUE CAMINA';
  marks = [0.5];
  private next = 0; private cycle = 0;
  constructor(F: BeastFight) {
    super(F, { body: 'beast_ice_body', head: 'beast_ice_head', jaw: 'beast_ice_jaw', leg: 'beast_ice_leg', tail: 'beast_ice_tail', S: 0.78,
      bodyPivot: [360, 210], legs: [[-190, 80], [-130, 92], [160, 80], [230, 92]], legLen: 262, neck: [-270, -60], jawAt: [-88, 44], tailAt: [320, -40],
      headOrigin: [290, 150], jawOrigin: [210, 20], legOrigin: [80, 30], tailOrigin: [20, 70], tintFar: 0x8a9ab0 });
  }
  tick(dt: number, k: Fighter): void {
    const F = this.F;
    if (this.st === 'dead') { this.dying(dt); this.draw(); return; }
    if (!this.introDone) { this.enterTick(dt, 'herculesRoar'); this.draw(); return; }
    if (this.st === 'stalk') {
      this.stT += dt; this.face(); this.relax(dt);
      const dist = 330 + (this.cycle % 2) * 80, tx = clamp(k.x - this.f * dist, F.arena.x0 + 200, F.arena.x1 - 200);
      this.walkTo(tx, dt, this.phase2 ? 210 : 165);
      if (this.stT > (this.phase2 ? 1.0 : 1.5)) {
        const near = Math.abs(k.x - this.x) < 480 && Math.abs(k.y - this.y) < 110;
        const order = this.phase2 ? ['swipe', 'icicles', 'charge', 'breath', 'swipe', 'charge'] : ['swipe', 'breath', 'charge', 'swipe'];
        let pick = order[this.cycle++ % order.length];
        if (pick === 'swipe' && !near) pick = 'charge';
        this.go(pick === 'charge' ? 'chargeWind' : pick);
      }
    } else if (this.st === 'swipe') {
      this.stT += dt; this.pose.rear = Math.min(1, this.stT * 2.2); this.pose.jaw = 0.7;
      if (this.next === 0) { F.attack('zarpazo'); this.next = 1; F.addHazard({ kind: 'lane', y: this.y, half: 95, x0: this.f < 0 ? this.x - 560 : this.x + 120, x1: this.f < 0 ? this.x - 120 : this.x + 560, warn: 0.75, active: 0.25, dmg: 14, knock: true, color: 0x7fd8ff,
        onStrike: () => { this.pose.swipe = 1; this.pose.rear = 0.2; this.sfx.play('seismicSlam'); this.F.host.ctx.cam.hit(6, 10, 0); this.fx.dust(this.x + this.f * 380, this.y, 8, 120); } }); }
      if (this.stT > 1.6) { this.next = 0; this.go('stalk'); }
    } else if (this.st === 'breath') {
      this.stT += dt; this.pose.head = -0.15; this.pose.jaw = Math.min(1, this.stT * 1.5);
      if (this.next === 0) { F.attack('aliento'); this.next = 1; this.face();
        F.addHazard({ kind: 'lane', y: this.y, half: 75, x0: this.f < 0 ? F.arena.x0 - 40 : this.x, x1: this.f < 0 ? this.x : F.arena.x1 + 40, warn: 0.9, active: 1.1, dmg: 10, color: 0xbfeeff,
          onStrike: () => this.sfx.play('steam') }); }
      if (this.stT > 0.9 && this.stT < 2.0) for (let i = 0; i < 3; i++) this.fx.parts.emit({ tex: 'fx_spark', x: this.mouth.x, y: this.mouth.y, vx: this.f * (700 + Math.random() * 500), vy: (Math.random() - 0.5) * 120, grav: 0, ms: 600, s0: 1.4, s1: 0.4, a0: 0.9, a1: 0, tint: 0xd8f6ff, add: true, depth: this.y + 10 });
      if (this.stT > 2.4) { this.next = 0; this.go('stalk'); }
    } else if (this.st === 'icicles') {
      this.stT += dt; this.pose.rear = Math.min(1, this.stT * 2); this.pose.jaw = 1;
      if (this.next === 0) { this.next = 1; F.attack('estalactitas'); this.sfx.play('herculesRoar'); this.F.host.ctx.cam.hit(6, 30, 0);
        const A = F.arena;
        for (let i = 0; i < 6; i++) { const onP = i === 0, x = onP ? k.x : A.x0 + 120 + Math.random() * (A.x1 - A.x0 - 240), y = onP ? k.y : Y0 + 20 + Math.random() * (Y1 - Y0 - 40);
          F.addHazard({ kind: 'circle', x, y, r: 95, warn: 1.1 + i * 0.12, active: 0.2, dmg: 12, color: 0x9fe6ff, onStrike: () => { this.fx.debris(x, y - 30, 1, 3); this.fx.debris(x, y - 30, -1, 3); this.fx.dust(x, y, 6, 60); this.sfx.play('wall'); } }); } }
      if (this.stT > 2.2) { this.next = 0; this.go('stalk'); }
    } else if (this.st === 'chargeWind' || this.st === 'charge') this.chargeTick(dt, 0x7fd8ff, 18, false);
    else if (this.st === 'stunned') { if (this.stunnedTick(dt)) { this.next = 0; this.go('stalk'); } }
    this.draw();
  }
  onHit(): void { /* el arte se tiñe en blanco: lo hace el controlador */ }
}

// ---------------------------------------------------------------- N4 · BESTIA DE LAS CADENAS
class ChainBeast extends QuadBrain {
  readonly name = 'LA BESTIA DE LAS CADENAS'; readonly sub = 'LO QUE EL INFIERNO NO PUDO ATAR';
  marks = [0.5];
  private next = 0; private cycle = 0;
  private chain: Phaser.GameObjects.TileSprite;
  constructor(F: BeastFight) {
    super(F, { body: 'beast_hell_body', head: 'beast_hell_head', jaw: 'beast_hell_jaw', leg: 'beast_hell_leg', S: 0.76,
      bodyPivot: [380, 220], legs: [[-200, 80], [-140, 92], [180, 80], [245, 92]], legLen: 262, neck: [-300, -70], jawAt: [-94, 44],
      headOrigin: [300, 170], jawOrigin: [196, 18], legOrigin: [85, 30], tintFar: 0x8a6a60 });
    this.chain = F.host.scene.add.tileSprite(-9999, 0, 10, 40, artKey('beast_hell_chain')).setOrigin(0, 0.5).setVisible(false);
  }
  tick(dt: number, k: Fighter): void {
    const F = this.F;
    if (this.st === 'dead') { this.chain.setVisible(false); this.dying(dt); this.draw(); return; }
    if (!this.introDone) { this.enterTick(dt, 'infernalRumble'); this.draw(); return; }
    // en fase 2 las grietas laten
    if (this.phase2 && Math.random() < 0.25) this.fx.parts.emit({ tex: 'fx_spark', x: this.x + (Math.random() - 0.5) * 420, y: this.y - 200 - Math.random() * 120, vx: 0, vy: -80, grav: -30, ms: 700, s0: 0.6, s1: 0.1, a0: 1, a1: 0, tint: 0xff7a2a, add: true, depth: this.y + 5 });
    this.chain.setVisible(this.st === 'lash');
    if (this.st === 'stalk') {
      this.stT += dt; this.face(); this.relax(dt);
      const tx = clamp(k.x - this.f * 380, F.arena.x0 + 200, F.arena.x1 - 200);
      this.walkTo(tx, dt, this.phase2 ? 200 : 150);
      if (this.stT > (this.phase2 ? 1.2 : 1.6)) {
        const order = this.phase2 ? ['stomp', 'lash', 'charge', 'pools', 'charge'] : ['stomp', 'lash', 'charge'];
        const pick = order[this.cycle++ % order.length]; this.go(pick === 'charge' ? 'chargeWind' : pick);
      }
    } else if (this.st === 'stomp') {
      this.stT += dt; this.pose.rear = this.stT < 0.8 ? Math.min(1, this.stT * 1.6) : Math.max(0, 1 - (this.stT - 0.8) * 8); this.pose.jaw = 0.8;
      if (this.next === 0) { this.next = 1; F.attack('pisoton'); const fx0 = this.x + this.f * 300;
        F.addHazard({ kind: 'circle', x: fx0, y: this.y, r: 150, warn: 0.85, active: 0.2, dmg: 16, knock: true, color: 0xff6a1a });
        F.addHazard({ kind: 'ring', x: fx0, y: this.y, r: 150, warn: 0.85, active: 1.4, speed: 900, dmg: 10, color: 0xffa040, jumpable: true,
          onStrike: () => { this.sfx.play('seismicSlam'); this.F.host.ctx.cam.hit(10, 14, 0); this.fx.dust(fx0, this.y, 12, 200); } }); }
      if (this.stT > 2.2) { this.next = 0; this.go('stalk'); }
    } else if (this.st === 'lash') {
      // Latigazo: la cadena barre el carril del jugador A RAS DE SUELO (se salta).
      this.stT += dt; this.pose.head = -0.2; this.pose.jaw = 0.5;
      if (this.next === 0) { this.next = 1; F.attack('latigazo'); this.face(); const y = clamp(k.y, Y0 + 20, Y1 - 20);
        F.addHazard({ kind: 'lane', y, half: 55, x0: F.arena.x0 - 60, x1: F.arena.x1 + 60, warn: 0.95, active: 0.35, dmg: 14, jumpable: true, color: 0xffb060,
          onStrike: () => { this.sfx.play('chainPull'); this.F.host.ctx.cam.hit(5, 8, 0); } }); this.lashY = y; }
      const q = clamp((this.stT - 0.95) / 0.35, 0, 1);
      const sx = this.mouth.x, len = q * (this.f < 0 ? sx - F.arena.x0 + 60 : F.arena.x1 + 60 - sx);
      this.chain.setPosition(this.f < 0 ? sx - len : sx, this.lashY - 30).setSize(Math.max(10, len), 40).setDepth(this.lashY + 3).setTint(this.stT < 0.95 ? 0xffffff : 0xffd0a0);
      if (this.stT > 1.9) { this.next = 0; this.go('stalk'); }
    } else if (this.st === 'pools') {
      this.stT += dt; this.pose.rear = Math.min(1, this.stT * 2); this.pose.jaw = 1;
      if (this.next === 0) { this.next = 1; F.attack('pozas'); this.sfx.play('infernalRumble');
        const A = F.arena;
        for (let i = 0; i < 5; i++) { const onP = i === 0, x = onP ? k.x : A.x0 + 120 + Math.random() * (A.x1 - A.x0 - 240), y = onP ? k.y : Y0 + 20 + Math.random() * (Y1 - Y0 - 40);
          F.addHazard({ kind: 'circle', x, y, r: 100, warn: 1.1 + i * 0.15, active: 1.2, dmg: 12, color: 0xff4a10, onStrike: () => { this.sfx.play('explode'); for (let j = 0; j < 6; j++) this.fx.parts.emit({ tex: 'fx_spark', x: x + (Math.random() - 0.5) * 120, y, vx: (Math.random() - 0.5) * 200, vy: -400 - Math.random() * 300, grav: 900, ms: 800, s0: 0.9, s1: 0.2, a0: 1, a1: 0, tint: 0xffa040, add: true, depth: y + 4 }); } }); } }
      if (this.stT > 2.6) { this.next = 0; this.go('stalk'); }
    } else if (this.st === 'chargeWind' || this.st === 'charge') this.chargeTick(dt, 0xff6a1a, 18, true);
    else if (this.st === 'stunned') { if (this.stunnedTick(dt)) { this.next = 0; this.go('stalk'); } }
    this.draw();
  }
  private lashY = YM;
  onHit(): void { /* tinte blanco: controlador */ }
  destroy(): void { this.chain.destroy(); super.destroy(); }
}

// ---------------------------------------------------------------- N5 · LEVIATÁN DIMENSIONAL
class VoidLeviathan extends BeastBrain {
  readonly name = 'EL LEVIATÁN DIMENSIONAL'; readonly sub = 'NADA ENTRE MUNDOS';
  marks = [0.5];
  private head: Phaser.GameObjects.Image; private jaw: Phaser.GameObjects.Image; private tail: Phaser.GameObjects.Image;
  private segs: Phaser.GameObjects.Image[] = []; private rifts: Phaser.GameObjects.Image[] = [];
  private hist: { x: number; y: number; z: number }[] = [];
  private hx = 0; private hy = YM; private hz = -400; private lane = YM;
  private arc = { x0: 0, x1: 0, h: 0, u: 0, dur: 1 };
  private next = 0; private cycle = 0; private stuck = 0;
  private headPart: BeastPart; private bodyPart: BeastPart;
  private orbs: { x: number; y: number; vx: number; vy: number; img: Phaser.GameObjects.Image; t: number }[] = [];
  constructor(F: BeastFight) {
    super(F);
    const s = F.host.scene, im = (k: string, ox: number, oy: number, w: number, h: number) => s.add.image(-9999, 0, artKey(k)).setOrigin(ox / w, oy / h).setTint(0xb49aff);
    for (let i = 0; i < 3; i++) this.rifts.push(s.add.image(-9999, 0, artKey('void_rift')).setDepth(506).setVisible(false));
    this.tail = im('leviathan_tail', 30, 100, 260, 200);
    for (let i = 13; i >= 0; i--) this.segs[i] = im('leviathan_segment', 100, 90, 200, 180).setScale(1.25 - i * 0.04);
    this.jaw = im('leviathan_jaw', 250, 30, 300, 120).setScale(1.25); this.head = im('leviathan_head', 300, 140, 420, 260).setScale(1.25);
    this.hx = F.def.camX + GAME_W / 2;
    for (let i = 0; i < 14 * 5 + 2; i++) this.hist.push({ x: this.hx, y: YM, z: -400 });
    this.headPart = F.part('cabeza', () => this.hz > -40 ? { x0: this.hx - 150, x1: this.hx + 150, b: Math.max(0, this.hz - 60), t: this.hz + 260 } : null, 1);
    this.bodyPart = F.part('cuerpo', () => { const m = this.hist[30]; return m && m.z > 0 ? { x0: m.x - 140, x1: m.x + 140, b: Math.max(0, m.z - 80), t: m.z + 120 } : null; }, 0.6);
  }
  private rift(i: number, x: number, y: number, open: number): void { this.rifts[i].setPosition(x, y).setVisible(open > 0).setScale(Math.max(0.05, open), Math.max(0.05, open)); }
  tick(dt: number, k: Fighter): void {
    const F = this.F;
    this.headPart.y = this.lane; this.bodyPart.y = this.lane;
    if (this.st === 'dead') { this.deadT += dt; this.hz -= 260 * dt; this.hist.unshift({ x: this.hx, y: this.lane, z: this.hz }); this.hist.length = 72;
      if (Math.random() < 0.4) this.fx.parts.emit({ tex: 'fx_spark', x: this.hx + (Math.random() - 0.5) * 300, y: this.lane - Math.max(0, this.hz), vx: 0, vy: -200, grav: -50, ms: 800, s0: 1, s1: 0, a0: 1, a1: 0, tint: 0xb08aff, add: true, depth: 2000 });
      this.render(); for (const r of this.rifts) r.setAlpha(Math.max(0, 1 - this.deadT / 2)); if (this.deadT > 2.4) this.deathDone = true; return; }
    if (this.stuck > 0) this.stuck -= dt;
    this.headPart.mul = this.stuck > 0 ? 2.5 : 1;
    this.stT += dt;
    if (!this.introDone) {
      // Emerge en el centro, ruge y se hunde.
      const cx = F.def.camX + GAME_W / 2; this.lane = YM; this.rift(0, cx, YM, Math.min(1, this.stT * 1.5));
      this.hx = cx; this.hz = this.stT < 1 ? -400 : this.stT < 2.2 ? -400 + (this.stT - 1) * 600 : 320 - (this.stT - 2.2) * 600;
      if (this.stT > 2.9) { this.introDone = true; this.rift(0, 0, 0, 0); this.go('pause'); }
    } else if (this.st === 'pause') {
      this.hz = -400; if (this.stT > (this.phase2 ? 0.7 : 1.1)) { const o = this.phase2 ? ['arc', 'bite', 'orbs', 'arc', 'bite', 'arc2'] : ['arc', 'bite', 'arc', 'bite', 'orbs']; this.go(o[this.cycle++ % o.length]); this.next = 0; }
    } else if (this.st === 'arc' || this.st === 'arc2') {
      // Arco entre dos grietas por el carril del jugador: el cuerpo barre el carril (cambia de carril o pasa por debajo del arco alto).
      if (this.next === 0) { this.next = 1; F.attack('arco'); const A = F.arena, ltr = k.x > (A.x0 + A.x1) / 2 ? -1 : 1;
        this.lane = clamp(k.y, Y0 + 30, Y1 - 30); this.arc = { x0: ltr > 0 ? A.x0 + 60 : A.x1 - 60, x1: ltr > 0 ? A.x1 - 60 : A.x0 + 60, h: 420, u: 0, dur: this.st === 'arc2' ? 1.3 : 1.7 };
        F.addHazard({ kind: 'lane', y: this.lane, half: 70, x0: A.x0 - 40, x1: A.x1 + 40, warn: 1.1, active: 0, dmg: 0, color: 0xa070ff });
        this.trail = F.addHazard({ kind: 'lane', y: this.lane, half: 68, warn: 1.1, active: this.arc.dur + 0.6, dmg: 15, knock: true, color: 0xa070ff, follow: () => this.lowSpan() }); }
      const open = Math.min(1, this.stT * 2); this.rift(0, this.arc.x0, this.lane, open); this.rift(1, this.arc.x1, this.lane, open);
      if (this.stT > 1.1) { this.arc.u = Math.min(1, (this.stT - 1.1) / this.arc.dur); const u = this.arc.u; this.hx = this.arc.x0 + (this.arc.x1 - this.arc.x0) * u; this.hz = Math.sin(Math.PI * u) * this.arc.h - 60; if (this.stT < 1.12) this.sfx.play('herculesRoar'); }
      if (this.stT > 1.1 + this.arc.dur + 0.9) { this.rift(0, 0, 0, 0); this.rift(1, 0, 0, 0); this.go(this.phase2 && this.st === 'arc' && this.cycle % 2 === 0 ? 'arc2' : 'pause'); this.next = 0; }
    } else if (this.st === 'bite') {
      // Mordida desde una grieta bajo el jugador; si falla, queda clavada y EXPUESTA.
      if (this.next === 0) { this.next = 1; this.biteHits = F.metrics.hitsTaken; F.attack('mordida'); this.lane = clamp(k.y, Y0 + 30, Y1 - 30); this.biteX = clamp(k.x, F.arena.x0 + 100, F.arena.x1 - 100);
        F.addHazard({ kind: 'circle', x: this.biteX, y: this.lane, r: 130, warn: 1.15, active: 0.3, dmg: 17, knock: true, color: 0xc08aff, onStrike: () => { this.sfx.play('seismicSlam'); this.F.host.ctx.cam.hit(8, 12, 0); } }); }
      this.rift(0, this.biteX, this.lane, Math.min(1, this.stT * 1.6)); this.hx = this.biteX;
      if (this.stT < 1.15) this.hz = -400;
      else if (this.stT < 1.35) { this.hz = -400 + (this.stT - 1.15) / 0.2 * 560; }
      else if (this.stT < 1.5) { this.hz = 160; if (this.stT > 1.46 && this.stuck <= 0 && F.metrics.hitsTaken === this.biteHits) { this.stuck = 2.2; F.expose(2.2); this.F.host.banner('¡SE HA CLAVADO! · ¡GOLPEA LA CABEZA!'); } }
      else if (this.stuck <= 0) this.hz -= 700 * dt;
      if (this.stT > 4.5 || (this.stT > 2 && this.hz < -390)) { this.rift(0, 0, 0, 0); this.go('pause'); this.next = 0; }
    } else if (this.st === 'orbs') {
      if (this.next === 0) { this.next = 1; F.attack('orbes'); this.lane = YM; this.hx = F.def.camX + GAME_W / 2; }
      this.rift(0, this.hx, this.lane, Math.min(1, this.stT * 2)); this.hz = Math.min(360, -400 + this.stT * 900);
      if (this.stT > 1 && this.stT < 3.4 && Math.floor((this.stT - 1) / 0.45) !== Math.floor((this.stT - 1 - dt) / 0.45)) this.fireOrb(k);
      if (this.stT > 3.6) this.hz -= 1200 * dt;
      if (this.stT > 4.4) { this.rift(0, 0, 0, 0); this.go('pause'); this.next = 0; }
    }
    this.tickOrbs(dt, k);
    this.hist.unshift({ x: this.hx, y: this.lane, z: this.hz }); this.hist.length = 72;
    this.render();
  }
  private biteX = 0; private biteHits = 0;
  private trail: Hazard | null = null;
  /** Tramo del cuerpo a ras de suelo (z < 150) durante el arco: es lo que golpea en el carril. */
  private lowSpan(): { x0: number; x1: number } {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 72; i += 4) { const p = this.hist[i]; if (p && p.z > -40 && p.z < 150) { lo = Math.min(lo, p.x - 90); hi = Math.max(hi, p.x + 90); } }
    return lo < hi ? { x0: lo, x1: hi } : { x0: -1e6, x1: -1e6 };
  }
  private fireOrb(k: Fighter): void {
    const s = this.F.host.scene, x = this.hx, y = this.lane, sy = y - this.hz;
    const dx = k.x - x, dy = (k.y - y), d = Math.max(1, Math.hypot(dx, dy)), sp = 420;
    this.orbs.push({ x, y, vx: dx / d * sp, vy: dy / d * sp * 0.5, img: s.add.image(x, sy, artKey('sky_orb')).setTint(0xa070ff).setScale(1.2), t: 0 });
    this.sfx.play('voidChime');
  }
  private tickOrbs(dt: number, k: Fighter): void {
    for (const o of [...this.orbs]) {
      o.t += dt; o.x += o.vx * dt; o.y += o.vy * dt;
      drawCampaignCel(o.img, 'sky_orb', o.t * 1000);
      const zz = Math.max(60, (this.hz > 0 ? this.hz : 200) * (1 - o.t / 1.2));
      o.img.setPosition(o.x, o.y - zz).setDepth(o.y + 20).setRotation(o.t * 6);
      // Cada orbe golpea UNA vez y se deshace (no se encadena con la invulnerabilidad).
      if (!k.dead && k.invuln <= 0 && Math.abs(k.x - o.x) < 50 && Math.abs(k.y - o.y) < 34 && k.z + k.baseZ < 200) {
        const hit: HitData = { damage: 9, hitstun: 18, hitstop: 4, knockbackX: 80, knockbackY: 0, knockdown: false, level: 'medium', shake: { amp: 3, frames: 6 }, dir: o.vx >= 0 ? 1 : -1, px: k.x, py: 120, attackId: 'BEAST_ORB', radial: true };
        k.receiveHit(hit, this.F.parts[0] ?? k); this.F.metrics.hitsTaken++; this.F.log.push('golpe:orbe'); o.t = 99;
      }
      if (o.t > 3.2 || o.x < this.F.arena.x0 - 200 || o.x > this.F.arena.x1 + 200) { o.img.destroy(); this.orbs.splice(this.orbs.indexOf(o), 1); }
    }
  }
  private render(): void {
    showCampaignState(this.head, 'leviathan_head', this.stuck > 0 ? 3 : this.st === 'bite' ? 2 : this.st === 'orbs' ? 1 : 0);
    for (const r of this.rifts) if (r.visible) drawCampaignCel(r, 'void_rift', this.F.t * 1000);
    const sy = (p: { y: number; z: number }) => p.y - Math.max(-500, p.z);
    const visible = (z: number) => z > -60;
    const h = this.hist, hp = h[0];
    // cabeza: mira en la dirección del movimiento
    const prev = h[3] ?? hp, ang = Math.atan2(sy(hp) - sy(prev), hp.x - prev.x || 0.001);
    const leftward = hp.x - prev.x < 0 || (Math.abs(hp.x - prev.x) < 0.5 && this.k.x < hp.x);
    this.head.setPosition(hp.x, sy(hp)).setFlipX(!leftward).setRotation(leftward ? ang + Math.PI : ang).setDepth(this.lane + 30).setVisible(visible(hp.z));
    this.jaw.setPosition(hp.x + (leftward ? -20 : 20), sy(hp) + 26).setFlipX(!leftward).setRotation((leftward ? ang + Math.PI : ang) + (this.st === 'bite' && this.stT < 1.4 ? (leftward ? -0.5 : 0.5) : 0)).setDepth(this.lane + 29).setVisible(visible(hp.z));
    this.segs.forEach((s, i) => {
      const index = (i + 1) * 5;
      const p = h[index] ?? hp;
      const before = h[index - 2] ?? p;
      const after = h[index + 2] ?? p;
      const dx = after.x - before.x, dy = sy(after) - sy(before);
      if (Math.hypot(dx, dy) > 2) {
        s.setRotation(Math.atan2(dy, dx) + (dx < 0 ? Math.PI : 0)).setFlipX(dx < 0);
      }
      s.setPosition(p.x, sy(p)).setDepth(this.lane + 20 - i).setVisible(visible(p.z));
    });
    const tp = h[71] ?? hp, root = h[66] ?? tp;
    const tx = tp.x - root.x, ty = sy(tp) - sy(root);
    if (Math.hypot(tx, ty) > 2) this.tail.setRotation(Math.atan2(ty, tx) + (tx < 0 ? Math.PI : 0)).setFlipX(tx < 0);
    this.tail.setPosition(tp.x, sy(tp)).setDepth(this.lane + 2).setVisible(visible(tp.z));
  }
  onHit(): void { /* tinte: controlador */ }
  tint(c: number | null): void { for (const o of [this.head, this.jaw, this.tail, ...this.segs]) { if (c === null) o.setTint(0xb49aff); else o.setTintFill(c); } }
  destroy(): void { for (const o of [this.head, this.jaw, this.tail, ...this.segs, ...this.rifts]) o.destroy(); for (const o of this.orbs) o.img.destroy(); }
}

// ---------------------------------------------------------------- N6 · MANIFESTACIÓN COLOSAL
class Colossus extends BeastBrain {
  readonly name = 'LA MANIFESTACIÓN COLOSAL'; readonly sub = 'EL ORIGEN TOMA FORMA';
  marks = [0.66, 0.33];
  private torso: Phaser.GameObjects.Image; private mask: Phaser.GameObjects.Image; private core: Phaser.GameObjects.Image;
  private hands: { img: Phaser.GameObjects.Image; x: number; y: number; z: number; hp: number; state: 'up' | 'fall' | 'down' | 'rise' | 'broken'; t: number; part: BeastPart; side: -1 | 1 }[] = [];
  private beam: Phaser.GameObjects.Graphics;
  private corePart: BeastPart;
  private rise = 0; private next = 0; private cycle = 0; private coreOpen = 0; private beamY = YM; private eye = 0;
  constructor(F: BeastFight) {
    super(F);
    const s = F.host.scene, cx = F.def.camX + GAME_W / 2;
    this.torso = s.add.image(cx, 0, artKey('colossus_torso')).setOrigin(0.5, 120 / 820).setDepth(-10).setScale(1.15).setTint(0xc8bce0); // detrás del horizonte y velado por la bruma: está MÁS ALLÁ de la arena
    this.mask = s.add.image(cx, 0, artKey('colossus_mask')).setOrigin(0.5, 320 / 600).setDepth(-9.8).setScale(0.72).setTint(0xd8cfe8);
    this.core = s.add.image(cx, 0, artKey('colossus_core')).setDepth(522).setAlpha(0);
    this.beam = s.add.graphics().setDepth(4000);
    for (const side of [-1, 1] as const) {
      const img = s.add.image(cx + side * 420, -400, artKey('colossus_hand')).setOrigin(0.5, 350 / 380).setFlipX(side > 0).setScale(0.9);
      const h: Colossus['hands'][number] = { img, x: cx + side * 420, y: YM, z: 900, hp: F.def.hp * 0.18, state: 'up', t: 0, side, part: null as unknown as BeastPart };
      h.part = F.part(side < 0 ? 'mano izq.' : 'mano der.', () => (h.state === 'down' ? { x0: h.x - 190, x1: h.x + 190, b: 0, t: 300 } : null), 1);
      this.hands.push(h);
    }
    this.corePart = F.part('núcleo', () => (this.coreOpen > 0 ? { x0: cx - 110, x1: cx + 110, b: 0, t: 380 } : null), 2);
  }
  private get cx(): number { return this.F.def.camX + GAME_W / 2; }
  tick(dt: number, k: Fighter): void {
    const F = this.F, cam = F.host.scene.cameras.main;
    this.stT += dt;
    // El coloso se alza detrás de la arena (fondo vivo).
    this.rise = Math.min(1, this.rise + dt * (this.introDone ? 1 : 0.5));
    const baseY = cam.scrollY + 250 + (1 - this.rise) * 700, lean = this.coreOpen > 0 ? 120 : 0;
    this.torso.setPosition(this.cx, baseY + 60 + lean * 0.6 + Math.sin(F.t * 0.8) * 8);
    this.mask.setPosition(this.cx + Math.sin(F.t * 0.5) * 10, baseY + 90 + lean + Math.sin(F.t * 0.8) * 8).setRotation(Math.sin(F.t * 0.4) * 0.03);
    showCampaignState(this.mask, 'colossus_mask', this.st === 'dead' ? 3 : this.st === 'beam' ? 2 : this.introDone ? 1 : 0);
    drawCampaignCel(this.core, 'colossus_core', F.t * 1000);
    this.core.setPosition(this.cx, YM - 150 + Math.sin(F.t * 2) * 10).setAlpha(this.coreOpen > 0 ? 1 : 0).setScale(1 + Math.sin(F.t * 6) * 0.05).setDepth(YM + 40);
    if (this.coreOpen > 0) { this.coreOpen -= dt; if (this.coreOpen <= 0) this.log('núcleo cerrado'); }
    this.corePart.y = YM;
    if (this.st === 'dead') { this.deadT += dt; this.rise = Math.max(0, 1 - this.deadT * 0.5);
      for (const h of this.hands) { h.z = Math.min(900, h.z + 300 * dt); h.img.setAlpha(Math.max(0, 1 - this.deadT / 2)); }
      if (Math.random() < 0.4) this.fx.debris(this.cx + (Math.random() - 0.5) * 900, cam.scrollY + 300 + Math.random() * 400, Math.random() < 0.5 ? 1 : -1, 2);
      this.torso.setAlpha(Math.max(0, 1 - this.deadT / 2.6)); this.mask.setAlpha(Math.max(0, 1 - this.deadT / 2.6)); this.core.setAlpha(Math.max(0, 1 - this.deadT / 1.5));
      this.drawHands(dt); if (this.deadT > 3) this.deathDone = true; return; }
    if (!this.introDone) { if (this.stT > 2.6) { this.introDone = true; this.go('pause'); this.sfx.play('herculesRoar'); } this.drawHands(dt); return; }
    const alive = this.hands.filter((h) => h.state !== 'broken');
    if (this.st === 'pause') {
      if (this.stT > (alive.length === 0 ? 0.6 : 1.0)) {
        const o = alive.length === 0 ? ['beam', 'echoes', 'beam', 'beam'] : this.F.hp < this.F.def.hp * 0.66 ? ['slam', 'beam', 'slam2', 'echoes', 'slam'] : ['slam', 'beam', 'slam'];
        let pick = o[this.cycle++ % o.length]; if ((pick === 'slam' || pick === 'slam2') && alive.length === 0) pick = 'beam';
        this.go(pick); this.next = 0;
      }
    } else if (this.st === 'slam' || this.st === 'slam2') {
      if (this.next === 0) { this.next = 1; F.attack('manotazo');
        const hs = alive.length ? (this.st === 'slam2' ? alive : [alive[this.cycle % alive.length]]) : [];
        hs.forEach((h, i) => { h.state = 'fall'; h.t = -(0.4 * i); h.x = clamp(k.x + (i ? h.side * 260 : 0), F.arena.x0 + 160, F.arena.x1 - 160); h.y = clamp(k.y, Y0 + 30, Y1 - 30);
          F.addHazard({ kind: 'circle', x: h.x, y: h.y, r: 175, warn: 1.25 + 0.4 * i, active: 0.25, dmg: 18, knock: true, color: 0xb08aff,
            onStrike: () => { this.sfx.play('explode'); this.F.host.ctx.cam.hit(12, 16, 0); this.fx.dust(h.x, h.y, 14, 220); this.fx.debris(h.x, h.y - 40, 1, 4); this.fx.debris(h.x, h.y - 40, -1, 4); } }); });
        if (hs.length === 0) this.go('pause'); }
      if (this.hands.every((h) => h.state !== 'fall' && h.state !== 'down')) { this.go('pause'); }
    } else if (this.st === 'beam') {
      // Rayo del ojo: barre el carril del jugador de lado a lado.
      if (this.next === 0) { this.next = 1; F.attack('rayo'); this.beamY = clamp(k.y, Y0 + 30, Y1 - 30); this.eye = 0;
        F.addHazard({ kind: 'lane', y: this.beamY, half: 62, x0: F.arena.x0 - 60, x1: F.arena.x1 + 60, warn: 1.2, active: 0.9, dmg: 15, color: 0xd9c8ff, onStrike: () => this.sfx.play('electricCharge') }); }
      this.eye = Math.min(1, this.stT / 1.2);
      this.beam.clear();
      const ex = this.mask.x, ey = this.mask.y - 20;
      if (this.stT < 1.2) this.beam.fillStyle(0xd9c8ff, 0.3 + 0.5 * this.eye).fillCircle(ex, ey, 20 + 30 * this.eye);
      else if (this.stT < 2.1) { const sweep = (this.stT - 1.2) / 0.9, bx = F.arena.x0 + (F.arena.x1 - F.arena.x0) * (this.cycle % 2 ? sweep : 1 - sweep);
        this.beam.lineStyle(46, 0xb08aff, 0.55).lineBetween(ex, ey, bx, this.beamY - 20).lineStyle(16, 0xffffff, 0.9).lineBetween(ex, ey, bx, this.beamY - 20).fillStyle(0xffffff, 0.8).fillEllipse(bx, this.beamY, 220, 60); }
      if (this.stT > 2.4) { this.beam.clear(); this.go('pause'); }
    } else if (this.st === 'echoes') {
      if (this.next === 0) { this.next = 1; F.attack('ecos'); this.sfx.play('riftPulse'); const n = Math.max(0, 2 - F.host.enemiesAlive()); if (n > 0) F.spawn('riftEcho', F.arena.x0 + 220, Y0 + 60); if (n > 1) F.spawn('riftEcho', F.arena.x1 - 220, Y1 - 60); }
      if (this.stT > 1.6) this.go('pause');
    }
    this.drawHands(dt);
  }
  private log(s: string): void { this.F.log.push(s); }
  private drawHands(dt: number): void {
    const cam = this.F.host.scene.cameras.main;
    for (const h of this.hands) {
      h.t += dt;
      if (h.state === 'fall' && h.t > 0) { const q = clamp(h.t / 1.25, 0, 1); h.z = 900 * (1 - q * q); if (q >= 1) { h.state = 'down'; h.t = 0; this.log('mano apoyada'); } }
      else if (h.state === 'down') { h.z = 0; if (h.t > 3.2) { h.state = 'rise'; h.t = 0; } }
      else if (h.state === 'rise') { h.z = Math.min(900, h.z + 900 * dt); if (h.z >= 900) { h.state = 'up'; h.x = this.cx + h.side * 420; } }
      else if (h.state === 'up') h.z = 900;
      const y = h.state === 'up' ? cam.scrollY + 120 + Math.sin(this.F.t + h.side) * 12 : h.y - h.z;
      showCampaignState(h.img, 'colossus_hand', h.state === 'broken' ? 3 : h.state === 'down' ? 2 : h.state === 'fall' ? 1 : 0);
      h.img.setPosition(h.x, y).setDepth(h.state === 'up' ? -9.6 : h.y + 6).setAlpha(h.state === 'broken' ? 0.35 : 1).setAngle(h.state === 'broken' ? h.side * 12 : 0);
      if (h.state === 'down' && Math.random() < 0.15) this.fx.parts.emit({ tex: 'fx_spark', x: h.x + (Math.random() - 0.5) * 300, y: h.y - Math.random() * 200, vx: 0, vy: -60, grav: -20, ms: 600, s0: 0.7, s1: 0, a0: 1, a1: 0, tint: 0xb08aff, add: true, depth: h.y + 8 });
      h.part.y = h.y;
    }
  }
  onHit(part: BeastPart, dmg: number): void {
    const h = this.hands.find((q) => q.part === part); if (!h) return;
    h.hp -= dmg;
    if (h.hp <= 0 && h.state !== 'broken') {
      h.state = 'broken'; h.y = YM + 120; h.z = 0; this.log('mano rota'); this.sfx.play('wall'); this.F.host.ctx.cam.hit(12, 20, 0);
      for (let i = 0; i < 8; i++) this.fx.debris(h.x, h.y - 100, i % 2 ? 1 : -1, 3);
      // Al romper una mano, el coloso se desploma sobre la arena y deja el núcleo al aire.
      this.coreOpen = 6; this.F.expose(6); this.F.host.banner('¡EL NÚCLEO QUEDA EXPUESTO!');
    }
    // Sin manos, el núcleo queda abierto de forma intermitente.
    if (this.hands.every((q) => q.state === 'broken') && this.coreOpen <= 0) this.coreOpen = 4;
  }
  tint(c: number | null): void { for (const o of [this.core, ...this.hands.map((h) => h.img)]) { if (c === null) o.clearTint(); else o.setTintFill(c); } if (c === null) this.mask.setTint(0xd8cfe8); else this.mask.setTintFill(c); }
  destroy(): void { for (const o of [this.torso, this.mask, this.core, this.beam, ...this.hands.map((h) => h.img)]) o.destroy(); }
  state(): object { return { ...super.state(), hands: this.hands.map((h) => `${h.state}:${Math.round(h.hp)}`), core: this.coreOpen > 0 }; }
}

function makeBrain(F: BeastFight): BeastBrain {
  switch (F.def.kind) {
    case 'glacial': return new GlacialBeast(F);
    case 'infernal': return new ChainBeast(F);
    case 'leviathan': return new VoidLeviathan(F);
    default: return new Colossus(F);
  }
}
