import Phaser from 'phaser';
import { propBreakSound } from '../config/audioEvents';
import { Fighter, Blocker, WorldCtx } from '../core/Fighter';
import { Box, HitData } from '../config/types';
import type { MandoFx } from '../core/FxPlayer';
import {canBreakProp} from '../world/living/materials';
import { envKey, EnvMeta, PROPS, PROP_STATES, PropDef, PropFamily, PropState } from '../world/envConfig';
import { cellFor, hitElement, logReaction, propMaterial } from '../world/living/elementalMatrix';
import { detonate, EXPLOSION_RULES, type ExplosionEvent, type ExplosionId } from '../world/living/Explosions';
import { propPixelScale } from '../config/propScale';
import { CARRY, CARRY_RULES, type CarrySpec } from '../config/carry';

/** Objeto pesado: en su sitio (obstáculo), sostenido por un luchador o en vuelo/rodando. */
export type CarryMode = 'none' | 'held' | 'flying';
const approachP = (v: number, t: number, d: number) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

/** Duración del residuo de un objeto que explotó (humo y fuego que decaen), en ticks. */
const RESIDUE_TICKS = 720;

const LEVEL_DAMAGE = { light: 1, medium: 1, heavy: 2, finisher: 3 } as const;

/**
 * Prop destruible con 5 estados visuales (INTACT → DAMAGE1 → DAMAGE2 → CRITICAL → DESTROYED).
 * Es un Fighter neutral: jugador y tipos pesados autorizados pueden dañar familias concretas. Tiene hurtbox, HP,
 * colisión (Blocker) y z-index por profundidad (Y-sort con los personajes).
 * La escala es UNA por familia y el pivote es común a los 5 estados: nunca cambia de tamaño ni de apoyo.
 */
export class DestructibleProp extends Fighter {
  readonly def: PropDef;
  readonly lootTable: string;
  readonly img: Phaser.GameObjects.Image;
  readonly glow: Phaser.GameObjects.Image | null = null;
  stateIdx = 0;
  private blocker: Blocker | null = null;
  private flashT = 0;
  private shakeT = 0;
  private shakeAmp = 0;
  private smokeT = 0;
  private ignition?:MandoFx;
  private t = 0;
  private baseScale: number;
  private readonly flip: boolean;

  /** Ticks de residuo que quedan tras explotar (0 = no exploto o ya se apago). */
  private residueT = 0;
  private warnT = 0;

  // ---- OBJETO PESADO (config/carry.ts): levantar, sostener, lanzar, rodar.
  readonly carrySpec: CarrySpec | undefined;
  carry: CarryMode = 'none';
  carrier: Fighter | null = null;
  /** Luchadores ya arrollados en este vuelo (uno por lanzamiento) y quien lo lanzó. */
  readonly struck = new Set<Fighter>();
  thrower: Fighter | null = null;
  private fly = { vx: 0, vy: 0, freeze: 0 };
  private rot = 0;
  private heldDepth = 0;
  private pendingBlock = false;
  private pivot = { x: 0.5, y: 1 };

  /**
   * `burst`: perfil de explosión si ESTE objeto concreto puede explotar al
   * destruirse (se decide por instancia en los datos del nivel: no todos los
   * coches explotan). Sin `burst` se rompe como siempre.
   */
  constructor(world: WorldCtx, readonly family: PropFamily, x: number, y: number, flip = false, private meta: EnvMeta, loot?: string, readonly burst?: ExplosionId) {
    super(world, 'neutral', meta[`prop_${family}_intact`]?.textureKey??envKey(`prop_${family}_intact`), x, y, PROPS[family].shadowW);
    this.def = PROPS[family];
    this.carrySpec = CARRY[family];
    this.lootTable = loot ?? PROPS[family].loot;
    this.flip = flip;
    this.hp = this.maxHp = this.def.hp;
    this.hitDepth = this.def.hitDepth;
    const scene = world.scene;
    const m = meta[`prop_${family}_intact`];
    this.baseScale = propPixelScale(m, this.def.scale) / (m.t ?? 1);
    this.img = scene.add.image(x, y, m.textureKey??envKey(`prop_${family}_intact`)).setScale(this.baseScale * (flip ? -1 : 1), this.baseScale);
    this.shadow.setAlpha(0.5);
    if (this.def.glow) {
      this.glow = scene.add.image(x, y, envKey('fx_streetlamp_warm_glow_vfx')).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.7);
      const gm = meta['fx_streetlamp_warm_glow_vfx'];
      this.glow.setScale(0.34 / (gm.t ?? 1));
    }
    this.applyState(false);
    this.visual();
  }

  get state(): PropState { return PROP_STATES[this.stateIdx]; }

  /** Estado visual según la fracción de HP restante. */
  private stateFor(): number {
    if (this.hp <= 0) return 4;
    const f = this.hp / this.maxHp;
    return f <= 0.3 ? 3 : f <= 0.55 ? 2 : f < 1 && f <= 0.8 ? 1 : 0;
  }

  private applyState(fx: boolean): void {
    const st = this.state;
    const m = this.meta[`prop_${this.family}_${st}`];
    this.img.setTexture(m.textureKey??envKey(`prop_${this.family}_${st}`));
    const ox = (m.px ?? 0) / m.w, oy = (m.py ?? 0) / m.h;
    this.img.setOrigin(this.flip ? 1 - ox : ox, oy);
    this.pivot = { x: this.img.originX, y: this.img.originY };
    // colisión por estado (se reduce / elimina al destruirse)
    const b = this.def.block[st];
    if (this.blocker) {
      const i = this.world.blockers.indexOf(this.blocker);
      if (i >= 0) this.world.blockers.splice(i, 1);
      this.blocker = null;
    }
    if (b && this.carry === 'none') {
      this.blocker = { x0: this.x - b.w / 2, x1: this.x + b.w / 2, y0: this.y - b.d, y1: this.y, h: b.h };
      this.world.blockers.push(this.blocker);
    }
    if(fx&&this.family==='car'&&st==='critical')this.ignition=this.world.fx?.play('bestiario_explosion_vehiculo',this.x,this.y,{
      phase:'spawn',phaseOnly:true,durationMs:550,scale:.7,depth:this.y+5,
    });
    if (st === 'destroyed') { this.ignition?.parar(); if (fx && !this.dead) this.world.propDestroyed?.(this); this.dead = true; this.glow?.setVisible(false); this.smokeT = this.family === 'car' || this.family === 'machine' ? 240 : 0; }
    if (fx && this.burst && st === 'critical') this.warnEnter();
    if (fx) this.stateFx();
  }

  getHurtbox(): Box | null {
    if (this.dead || this.carry !== 'none') return null;
    const h = this.def.hurt;
    return { x0: this.x - h.w / 2, x1: this.x + h.w / 2, b: 0, t: h.h };
  }

  canBeHit(): boolean { return !this.dead && this.fuseT <= 0 && this.carry === 'none'; }
  softBody(): boolean { return false; }
  acceptsHitFrom(a: Fighter): boolean { return canBreakProp(a,this.family); }

  tick(): void {
    this.savePrev();
    this.activeHit = null;
    this.t++;
    if (this.flashT > 0) this.flashT--;
    if (this.shakeT > 0) this.shakeT--;
    // humo del coche: crítico (continuo) y, ya destruido, un rato más
    if (this.family === 'pipe_leak' && this.stateIdx >= 1 && !this.dead && this.t % 7 === 0) this.steam();
    if ((this.family === 'car' || this.family === 'machine') && (this.state === 'critical' || (this.state === 'destroyed' && this.smokeT > 0))) {
      if (this.state === 'destroyed') this.smokeT--;
      if (this.t % 12 === 0 && !(this.burst && this.state === 'destroyed')) this.puff();
    }
    if (this.burst && this.state === 'critical') this.warnTick();
    if (this.burst && this.state === 'critical' && EXPLOSION_RULES.damage && this.t % (this.fuseT > 0 ? 8 : 24) === 0) this.ring();
    if (this.fuseT > 0 && --this.fuseT === 0) { this.stateIdx = 4; this.applyState(true); }
    if (this.residueT > 0) this.residueTick();
    if (this.carry === 'held' && (!this.carrier || this.carrier.dead)) this.release(0, 80);
    if (this.carry === 'flying') this.flyTick();
    if (this.pendingBlock) this.tryRestoreBlock();
    if (this.carry === 'none' && this.rot !== 0) this.rot = Math.abs(this.rot) < 0.02 ? 0 : this.rot * 0.82; // se asienta
    this.visual();
  }

  // ------------------------------------------------------------------ OBJETO PESADO
  /** Se puede levantar: familia pesada, entero (no crítico), quieto en el suelo y sin mecha. */
  get liftable(): boolean { return !!this.carrySpec && !this.dead && this.carry === 'none' && this.z === 0 && this.stateIdx < 3 && this.fuseT <= 0 && !this.pendingBlock; }
  /** En vuelo o rodando lo bastante rápido como para arrollar. */
  get dangerous(): boolean { return this.carry === 'flying' && this.fly.freeze === 0 && (Math.abs(this.fly.vx) > 240 || this.z > 24); }
  get flightDir(): 1 | -1 { return this.fly.vx >= 0 ? 1 : -1; }
  get flightSpeed(): number { return Math.hypot(this.fly.vx, this.vz * 0.6); }

  liftBy(c: Fighter): void {
    this.carry = 'held'; this.carrier = c; this.thrower = c;
    this.removeBlocker(); this.struck.clear(); this.pendingBlock = false;
  }
  /** Posición en las manos (la marca el gesto de Kiba cada tick). */
  holdAt(x: number, y: number, z: number, depth: number, tilt = 0): void {
    this.savePrev(); this.x = x; this.y = y; this.z = Math.max(0, z); this.heldDepth = depth; this.rot = tilt;
  }
  /** Suelta o lanza: pasa a vuelo con la física de su masa. */
  release(vx: number, vz: number, vy = 0): void {
    if (this.carry === 'none') return;
    this.carry = 'flying'; this.fly.vx = vx; this.fly.vy = vy; this.fly.freeze = 0; this.vz = vz;
    this.struck.clear(); if (this.carrier) this.struck.add(this.carrier);
    this.carrier = null;
  }
  /** Ha arrollado a alguien: breve congelación, pierde velocidad y se resiente (o se astilla). */
  struckFighter(): void {
    const S = this.carrySpec!;
    this.fly.freeze = CARRY_RULES.hitFreeze; this.flashT = 2;
    if (S.shatterOnHit) { this.shatter(); return; }
    this.fly.vx *= 0.58; this.vz = Math.max(this.vz, 240);
    this.hp = Math.max(1, this.hp - 1); const next = this.stateFor(); if (next !== this.stateIdx && next < 4) { this.stateIdx = next; this.applyState(true); }
  }
  private shatter(): void {
    this.carry = 'none'; this.carrier = null; this.z = 0; this.vz = 0; this.rot = 0;
    this.hp = 0; this.stateIdx = 4; this.applyState(true);
  }
  private removeBlocker(): void {
    if (!this.blocker) return;
    const i = this.world.blockers.indexOf(this.blocker);
    if (i >= 0) this.world.blockers.splice(i, 1);
    this.blocker = null;
  }
  private flyTick(): void {
    const S = this.carrySpec!, F = this.fly, dt = 1 / 60, w = this.world;
    if (F.freeze > 0) { F.freeze--; return; }
    this.vz -= S.gravity * dt; this.z += this.vz * dt;
    // límites de la arena y obstáculos: rebota contra ellos
    let nx = this.x + F.vx * dt;
    const half = this.def.hurt.w * 0.45, lo = w.minX() + half * 0.5, hi = w.maxX() - half * 0.5;
    if (nx < lo || nx > hi || this.blocked(nx, this.y)) {
      if (Math.abs(F.vx) > 220) this.impact(Math.abs(F.vx), 'wall');
      nx = Math.max(lo, Math.min(hi, this.blocked(nx, this.y) ? this.x : nx));
      F.vx = -F.vx * 0.42;
    }
    this.x = nx;
    this.y = Math.max(w.minY(), Math.min(w.maxY(), this.y + F.vy * dt)); F.vy = approachP(F.vy, 0, 700 * dt);
    this.rot += F.vx * dt * S.spin * (this.z > 0 ? 1 : 0.85);
    if (this.z <= 0) {
      const impact = -this.vz; this.z = 0;
      if (impact > 70) {
        if (impact >= S.shatterSpeed) { this.shatter(); return; }
        this.impact(impact, 'ground');
        this.vz = impact > 170 ? impact * S.bounce : 0; F.vx *= 0.84;
      } else this.vz = 0;
      if (this.vz === 0) {
        F.vx = approachP(F.vx, 0, S.friction * dt);
        if (S.material === 'metal' && Math.abs(F.vx) > 120 && this.t % 9 === 0) w.effects.dust(this.x, this.y, 1, 22);
        if (Math.abs(F.vx) < CARRY_RULES.settleSpeed) this.settle();
      }
    }
  }
  private impact(speed: number, kind: 'ground' | 'wall'): void {
    const S = this.carrySpec!, w = this.world, heavy = speed * S.mass > 520;
    w.effects.dust(this.x, this.y, heavy ? 5 : 3, heavy ? 70 : 40);
    if (S.material === 'metal') { w.sfx.play(heavy ? 'wall' : 'thud'); w.sfx.playDetail?.('footstepMetal', heavy ? 0.42 : 0.26); }
    else w.sfx.play('thud');
    if (heavy) {
      w.cam.hit(kind === 'wall' ? 4 : 2.5 * S.mass, 6, kind === 'wall' ? this.flightDir : 0);
      w.emitWorld?.({ kind: 'GROUND_IMPACT', x: this.x, y: this.y, contactHeight: 0, source: this, contact: kind === 'wall' ? 'WALL' : 'GROUND', force: 'HEAVY', power: 0.45 * S.mass, radius: 140, cameraHandled: true });
    }
    // un golpe muy violento contra el suelo o una pared también lo castiga
    if (speed > 720 && S.shatterSpeed === Infinity) { this.hp = Math.max(1, this.hp - 1); const n = this.stateFor(); if (n !== this.stateIdx && n < 4) { this.stateIdx = n; this.applyState(true); } }
  }
  /** Deja de rodar: vuelve a ser obstáculo en cuanto nadie ocupe su sitio. */
  private settle(): void {
    this.carry = 'none'; this.fly.vx = this.fly.vy = 0; this.vz = 0; this.z = 0; this.thrower = null;
    this.pendingBlock = true; this.tryRestoreBlock();
  }
  private tryRestoreBlock(): void {
    const b = this.def.block[this.state];
    if (!b) { this.pendingBlock = false; return; }
    const occupied = this.world.fighters.some((f) => f !== this && !(f instanceof DestructibleProp) && !f.dead
      && Math.abs(f.x - this.x) < b.w / 2 + 40 && f.y > this.y - b.d - 30 && f.y < this.y + 30);
    if (occupied) return;
    this.pendingBlock = false; this.applyState(false);
  }

  /** Origen de la detonación: entre el centro y el motor. El aviso y el daño usan EL MISMO punto. */
  private blastOrigin(): number { return (this.x + this.hot().x) / 2; }
  /** Punto del motor / foco del fuego (relativo a los pies, respetando el volteo). */
  private hot(): { x: number; y: number } {
    const sm = this.def.smokeAt ?? [0, -100];
    return { x: this.x + sm[0] * (this.flip ? -1 : 1), y: this.y + sm[1] };
  }

  // ---- Estado C: advertencia de que va a explotar (anticipación).
  private warnEnter(): void {
    const h = this.hot();
    this.world.sfx.play('tell');
    this.world.effects.light(h.x, h.y, 260, 0.45, 420, 0xff8a3a);
    this.sparks(h.x, h.y, 0xffc070);
  }
  private warnTick(): void {
    const h = this.hot();
    // Ciclo de ~0.9 s: humo gris que no para, llama corta en el motor y chispa
    // intermitente. Tiene que leerse a distancia sin tapar al jugador.
    const w = ++this.warnT, fx = this.world.fx, ok = fx?.disponible('prod_fire_embers');
    if (w % 40 === 0) { this.sparks(h.x + Phaser.Math.Between(-30, 30), h.y + Phaser.Math.Between(-10, 20), 0xffc070); this.world.sfx.playDetail?.('electricCharge', 0.18); }
    if (w % 20 === 0) this.world.effects.light(h.x, h.y + 20, 240, 0.3 + 0.2 * Math.random(), 260, 0xff7a2a);
    if (ok && w % 54 === 1) fx!.play('prod_fire_embers', h.x + Phaser.Math.Between(-20, 20), h.y + 20, { scale: 1.9, depth: this.y + 1, blend: 'normal', tint: 0xc2bcc6, durationMs: 1700 });
    if (ok && w % 54 === 27) fx!.play('prod_fire_embers', h.x + 20, h.y + 30, { scale: 1.3, depth: this.y + 2, blend: 'add', tint: 0xff8a30, durationMs: 950 });
  }

  // ---- Estado E: restos carbonizados con humo negro y fuego que se apagan poco a poco.
  private residueTick(): void {
    this.residueT--;
    const k = this.residueT / RESIDUE_TICKS, h = this.hot();
    const every = Math.round(10 + (1 - k) * 26);
    if (this.residueT % every === 0) this.puffDark(h.x, h.y, 0.55 + 0.45 * k);
    if (k > 0.25 && this.residueT % 70 === 0 && this.world.fx?.disponible('prod_fire_embers'))
      this.world.fx.play('prod_fire_embers', h.x + Phaser.Math.Between(-60, 60), h.y + 60, { scale: 1 + 1.4 * k, depth: this.y + 1, blend: 'add', tint: 0xff8a30, durationMs: 1300 });
    if (k > 0.4 && this.residueT % 24 === 0) this.world.effects.light(h.x, h.y + 40, 200 + 140 * k, 0.18 + 0.2 * k, 400, 0xff7a2a);
  }
  private puffDark(x: number, y: number, a: number): void {
    const m = this.meta['fx_car_smoke_vfx'], kk = 0.2 / (m?.t ?? 1);
    this.world.effects.parts.emit({ tex: envKey('fx_car_smoke_vfx'), x: x + Phaser.Math.Between(-24, 24), y, vx: Phaser.Math.Between(-20, 40) / 1.6, vy: -Phaser.Math.Between(140, 220) / 1.6, drag: 0.45, ms: 2200,
      s0: kk, s1: kk * 2.8, a0: 0.8 * a, a1: 0, tint: 0x2a282e, depth: this.y + 1, rot: Phaser.Math.FloatBetween(0, 6.28), spin: Phaser.Math.FloatBetween(-0.6, 0.6), windK: 0.6, category: 'ambient' });
  }

  /** Fuga de vapor de la tubería dañada (más densa cuanto peor está). */
  private steam(): void {
    const k = 0.16 + this.stateIdx * 0.05;
    this.world.effects.parts.emit({ tex: 'fx_smoke', x: this.x + (Math.random() - 0.5) * 30, y: this.y - 120 - Math.random() * 90, vx: Phaser.Math.Between(10, 70), vy: -Phaser.Math.Between(30, 80), ms: 900, s0: k, s1: k * 2.2, a0: 0.4, a1: 0, tint: 0xdbe8ee, depth: this.y + 2 });
  }

  private puff(): void {
    const m = this.meta['fx_car_smoke_vfx'];
    const sm = this.def.smokeAt ?? [0, -100];
    const px = this.x + sm[0] * (this.flip ? -1 : 1) + Phaser.Math.Between(-14, 14);
    const py = this.y + sm[1];
    const k = 0.16 / (m.t ?? 1);
    this.world.effects.parts.emit({ tex: envKey('fx_car_smoke_vfx'), x: px, y: py, vx: Phaser.Math.Between(-30, 50) / 1.6, vy: -Phaser.Math.Between(150, 230) / 1.6, drag: 0.5, ms: 1600,
      s0: k, s1: k * 2.4, a0: 0.75, a1: 0, tint: 0xa6a6b8, depth: this.y + 1, rot: Phaser.Math.FloatBetween(0, 6.28), spin: Phaser.Math.FloatBetween(-0.7, 0.7), windK: 0.5 });
  }

  receiveHit(h: HitData, from: Fighter): boolean {
    if (this.dead) return false;
    const dmg = LEVEL_DAMAGE[h.level] ?? 1;
    this.hp = Math.max(0, this.hp - dmg);
    this.flashT = 3;
    this.shakeT = 10; this.shakeAmp = this.family === 'streetlamp' ? 3.2 : this.family === 'car' ? 2.4 : 4.2;
    this.hitFx(h, from);
    this.advance(null);
    return true;
  }

  // ---- Fase 1 (experimental): daño de explosión, cadena y mecha.
  /** Evento que provocó la detonación pendiente (para acotar la cadena). */
  private chainParent: ExplosionEvent | null = null;
  /** Ticks de mecha restantes antes de estallar (0 = sin mecha). */
  private fuseT = 0;
  get fusing(): boolean { return this.fuseT > 0; }
  /** Lo llama Explosions.applyRules: `levels` = niveles de golpe según material. */
  explosionHit(ev: ExplosionEvent, levels: number): void {
    if (this.dead || this.fuseT > 0) return;
    this.hp = Math.max(0, this.hp - levels);
    this.flashT = 3; this.shakeT = 12; this.shakeAmp = 4;
    this.advance(ev);
  }
  /** Aplica el estado que toca por HP; un coche explosivo con reglas activas pasa por la mecha. */
  private advance(ev: ExplosionEvent | null): void {
    const next = this.stateFor();
    if (next === this.stateIdx) return;
    if (next === 4 && this.burst && (EXPLOSION_RULES.damage || EXPLOSION_RULES.chain)) {
      if (this.stateIdx !== 3) { this.stateIdx = 3; this.applyState(true); }
      this.chainParent = ev;
      this.fuseT = Math.round(EXPLOSION_RULES.fuseMs / (1000 / 60));
      this.world.sfx.play('tell');
      return;
    }
    this.stateIdx = next; this.applyState(true);
  }
  /** Aviso del área EXACTA que dañará (elipse: la profundidad cuenta doble). */
  private ring(): void {
    const r = EXPLOSION_RULES.radius, k = this.fuseT > 0 ? 1 - this.fuseT / Math.round(EXPLOSION_RULES.fuseMs / (1000 / 60)) : 0;
    this.world.effects.parts.emit({ tex: 'fx_ring', x: this.blastOrigin(), y: this.y - 2, ms: 260, s0: r / 56, s1: r / 56, sy: 0.5, a0: 0.45 + 0.4 * k, a1: 0,
      tint: k > 0.6 ? 0xff3a22 : 0xff8a3a, add: true, depth: this.y - 1, priority: 'CRITICAL', category: 'impact' });
  }

  // ------------------------------------------------------------------ FX
  reactToImpulse(power:number):void {this.shakeT=Math.max(this.shakeT,10);this.shakeAmp=Math.max(this.shakeAmp,Math.min(4,power*2));}
  private shard(x: number, y: number, color: number, vx: number, vy: number, size: number, ms: number): void {
    const glass=this.family==='car'||this.family==='streetlamp'||this.family==='panel';
    this.world.effects.parts.emit({ tex: glass&&this.world.scene.textures.exists('micro_shard')?'micro_shard':'fx_px', x, y, vx, vy, grav: 900, ms, s0: 1, s1: 0.7, w: size, h: size * Phaser.Math.FloatBetween(0.4, 0.9), a0:glass?.55:1, a1: 0, tint: color, depth: 9001,category:'debris',priority:'NORMAL',
      rot: Phaser.Math.FloatBetween(0, 3), spin: Phaser.Math.FloatBetween(-6, 6), drag: 0.6, windK: 0.15 });
  }

  private hitFx(h: HitData, _from: Fighter): void {
    const fx = this.world.effects;
    const hy = this.y - Math.min(h.py, this.def.hurt.h * 0.9);
    fx.dust(this.x + Phaser.Math.Between(-20, 20), this.y, 3, this.family === 'car' ? 90 : 40);
    const c = this.def.shard;
    const n = 4 + LEVEL_DAMAGE[h.level] * 2;
    for (let i = 0; i < n; i++) {
      const a = (h.dir > 0 ? 0 : Math.PI) + Phaser.Math.FloatBetween(-1.2, 1.2);
      const sp = Phaser.Math.Between(140, 380);
      this.shard(h.px, hy, c[i % c.length], Math.cos(a) * sp, Math.sin(a) * sp - 120, Phaser.Math.Between(3, 6), Phaser.Math.Between(260, 520));
    }
    if (this.family === 'streetlamp' || this.family === 'panel') this.sparks(h.px, hy);
    if (this.family === 'car' && this.stateFor() >= 1) this.sparks(h.px, hy, 0xffd9a0);
    this.elementalFx(h, _from, hy);
  }

  /** Respuesta elemento × material en el punto de contacto (solo visual: ver elementalMatrix). */
  private elementalFx(h: HitData, from: Fighter, hy: number): void {
    const el = hitElement(h, from), mat = propMaterial(this.family), cell = cellFor(el, mat);
    logReaction(el, mat, cell);
    if (cell.cls !== 'visual' && cell.cls !== 'fisica' && cell.cls !== 'jugable') return;
    const fx = this.world.effects, x = h.px, R = Phaser.Math.FloatBetween;
    switch (cell.fx) {
      case 'arcs': fx.arcs(x, hy, 5, 130, 0, Math.PI * 2); fx.light(x, hy, 260, 0.5, 160, 0x9fd8ff);
        if (this.glow) this.flashT = Math.max(this.flashT, 2); break;
      case 'ember': if (this.world.fx?.disponible('prod_fire_embers')) this.world.fx.play('prod_fire_embers', x, this.y - 4, { scale: 0.9, tint: 0xff8a30, blend: 'add', depth: this.y + 3, durationMs: 800 });
        fx.light(x, hy, 220, 0.4, 260, 0xff9a48); break;
      case 'heat': fx.light(x, hy, 240, 0.45, 300, 0xff8a40); break;
      case 'sparksWhite': for (let i = 0; i < 3; i++) this.sparks(x + R(-20, 20), hy + R(-20, 20), 0xffffff); break;
      case 'shards': for (let i = 0; i < 6; i++) { const a = (h.dir > 0 ? 0 : Math.PI) + R(-0.6, 0.6), sp = R(260, 520); this.shard(x, hy, 0xd8e8f4, Math.cos(a) * sp, Math.sin(a) * sp - 160, 5, 520); } break;
      case 'motesGold': case 'motesViolet': {
        const tint = cell.fx === 'motesGold' ? 0xffe6a0 : 0xc8a8ff;
        for (let i = 0; i < 6; i++) fx.parts.emit({ tex: 'fx_spark', x: x + R(-30, 30), y: hy + R(-30, 30), vx: R(-60, 60), vy: -R(60, 160), drag: 1.2, ms: 700, s0: 0.18, s1: 0.04, a0: 0.9, a1: 0, tint, add: true, depth: this.y + 4, rot: R(0, 6.28), spin: R(-2, 2), category: 'ambient' });
        fx.light(x, hy, 200, 0.3, 300, tint); break; }
      case 'dust': fx.dust(x, this.y, 4, 70); break;
    }
  }

  private sparks(x: number, y: number, tint = 0xcfe8ff): void {
    const m = this.meta['fx_streetlamp_sparks_vfx'];
    const k = 0.16 / (m.t ?? 1);
    this.world.effects.parts.emit({ tex: envKey('fx_streetlamp_sparks_vfx'), x, y, ms: 170, s0: k, s1: k * 1.5, a0: 1, a1: 0, tint, add: true, depth: 9002, rot: Phaser.Math.FloatBetween(0, 6.28) });
    this.world.effects.light(x, y, 200, 0.4, 170, tint);
  }

  /** Cambio de estado: cascada de escombros (más fuerte al destruirse). */
  private stateFx(): void {
    const sc = this.world.scene;
    const destroyed = this.state === 'destroyed';
    if(destroyed)this.world.sfx.play(propBreakSound(this.family));
    const n = destroyed ? 5 : 2;
    const m = this.meta[this.def.debris];
    if(this.world.debris){if(!destroyed)this.world.debris(this.x,this.y,'stone',.6);}
    else for (let i = 0; i < n; i++) {
      const img = sc.add.image(this.x + Phaser.Math.Between(-30, 30), this.y - Phaser.Math.Between(30, this.def.hurt.h * 0.6), envKey(this.def.debris))
        .setDepth(9001).setScale((destroyed ? 0.12 : 0.08) / (m.t ?? 1)).setAngle(Phaser.Math.Between(0, 360));
      const dx = Phaser.Math.Between(-170, 170), peak = Phaser.Math.Between(60, 150);
      sc.tweens.add({ targets: img, x: img.x + dx, angle: img.angle + Phaser.Math.Between(-360, 360), duration: 620, ease: 'Linear' });
      sc.tweens.add({ targets: img, y: img.y - peak, duration: 240, ease: 'Quad.easeOut', yoyo: false, onComplete: () => {
        sc.tweens.add({ targets: img, y: this.y + Phaser.Math.Between(-6, 18), duration: 380, ease: 'Quad.easeIn', onComplete: () => {
          DestructibleProp.settle(img, destroyed); // los escombros de una destrucción se QUEDAN en el suelo (hasta un tope)
        } });
      } });
    }
    this.world.effects.dust(this.x, this.y, destroyed ? 9 : 5, destroyed ? 150 : 80);
    if (this.family === 'streetlamp' && destroyed) this.sparks(this.x + 60, this.y - 80);
    // Explosión: sustituye a la sacudida/anillo/luz genéricos de la rotura y deja residuo.
    if (destroyed && this.burst) {
      const h = this.hot();
      detonate(this.world, this.burst, this.blastOrigin(), this.y, this.y - h.y, 0, { source: this, parent: this.chainParent ?? undefined });
      this.residueT = RESIDUE_TICKS;
      if (!this.world.debris) this.scorch();
      return;
    }
    if (this.family === 'streetlamp' || this.family === 'car') this.world.cam.hit(destroyed ? 6 : 2.5, destroyed ? 10 : 6, 0);
    if (destroyed) {
      // El anillo de groundRing es azul eléctrico: solo encaja en objetos eléctricos.
      if (this.family === 'streetlamp' || this.family === 'panel') this.world.effects.groundRing(this.x, this.y, 80);
      else this.world.effects.shock(this.x, this.y, this.family === 'car' ? 1.1 : 0.7);
      if(!this.world.debris)this.scorch();
      this.world.effects.onImpulse?.(this.x, this.y - 120, this.family === 'car' ? 2 : 1.3, 0);
      this.world.effects.light(this.x, this.y - 100, this.family === 'car' ? 520 : 320, 0.55, 320, 0xffb878);
      for (let i = 0; i < 5; i++) this.puff(); // columna de humo de la destrucción
    }
  }

  // ------------------------------------------------------------------ render
  /** Último estado en reposo aplicado a la imagen: un prop quieto no rehace 7 setters de Phaser en cada tick. */
  private rest = { x: NaN, y: NaN, px: NaN, py: NaN, state: '', dead: false, tex: '' };
  private visual(): void {
    const r = this.rest, still = this.shakeT === 0 && this.flashT === 0 && this.rot === 0 && this.carry === 'none' && this.z === 0;
    const glowAnim = !!this.glow && !this.dead && !!this.def.glow?.[this.state] && this.stateIdx >= 2;
    if (still && !glowAnim && r.x === this.x && r.y === this.y && r.px === this.pivot.x && r.py === this.pivot.y && r.state === this.state && r.dead === this.dead && r.tex === this.img.texture.key) return;
    if (still) { r.x = this.x; r.y = this.y; r.px = this.pivot.x; r.py = this.pivot.y; r.state = this.state; r.dead = this.dead; r.tex = this.img.texture.key; } else r.x = NaN;
    const k = this.shakeT > 0 ? this.shakeT / 10 : 0;
    this.sox = Math.sin(this.t * 2.7) * this.shakeAmp * k;
    if (this.rot !== 0 || this.carry !== 'none') {
      // En las manos o en vuelo gira sobre su CENTRO (no sobre el pivote de los pies).
      const w = Math.abs(this.img.displayWidth), h = Math.abs(this.img.displayHeight);
      this.img.setOrigin(0.5, 0.5).setRotation(this.rot)
        .setPosition(this.x + this.sox + (0.5 - this.pivot.x) * w, this.y - this.z + (0.5 - this.pivot.y) * h)
        .setDepth(this.carry === 'held' ? this.heldDepth : this.y);
    } else this.img.setOrigin(this.pivot.x, this.pivot.y).setRotation(0).setPosition(this.x + this.sox, this.y).setDepth(this.y);
    if (this.flashT > 0) this.img.setTintFill(0xffffff); else this.img.clearTint();
    if (this.glow) {
      const g = this.def.glow?.[this.state];
      const on = !!g && !this.dead;
      this.glow.setVisible(on);
      if (on && g) {
        const flick = this.stateIdx >= 2 ? 0.45 + 0.3 * Math.abs(Math.sin(this.t * 0.9) * Math.sin(this.t * 0.37)) : 0.7;
        this.glow.setPosition(this.x + this.sox + g[0] * (this.flip ? -1 : 1), this.y + g[1]).setAlpha(this.flashT > 0 ? 1 : flick).setDepth(this.y + 0.5);
      }
    }
  }
  private sox = 0;

  private static persisted: Phaser.GameObjects.GameObject[] = [];
  /** Mantiene el escombro en el suelo (tope 60: los más viejos desaparecen suavemente). */
  private static settle(img: Phaser.GameObjects.Image, keep: boolean): void {
    const sc = img.scene;
    if (!keep) { sc.tweens.add({ targets: img, alpha: 0, duration: 500, delay: 700, onComplete: () => img.destroy() }); return; }
    img.setDepth(img.y - 0.5).setAlpha(0.95).setTint(0xb8b0a8);
    const P = DestructibleProp.persisted;
    P.push(img);
    if (P.length > 60) { const old = P.shift() as Phaser.GameObjects.Image; if (old.active) sc.tweens.add({ targets: old, alpha: 0, duration: 600, onComplete: () => old.destroy() }); }
  }

  /** Mancha de quemado persistente bajo la destrucción. */
  private scorch(): void {
    const sc = this.world.scene;
    if (!sc.textures.exists('TEMP_puddle')) return;
    const w = this.family === 'car' ? 300 : 190;
    const im = sc.add.image(this.x, this.y + 4, 'TEMP_puddle').setDisplaySize(w, w * 0.26).setTint(0x0a0810).setAlpha(0).setDepth(9.5);
    sc.tweens.add({ targets: im, alpha: 0.7, duration: 600 });
    DestructibleProp.persisted.push(im);
  }

  render(_alpha: number): void {
    const air = Math.max(0.55, 1 - this.z / 520), wS = this.def.shadowW * air;
    this.shadow.setPosition(this.x, this.y + 2).setDisplaySize(wS, wS * 0.22).setAlpha(this.dead ? 0.3 : 0.5 * Math.max(0.7, air));
  }

  debugLines(): string[] { return []; }

  destroy(): void {
    this.ignition?.parar();
    if (this.blocker) { const i = this.world.blockers.indexOf(this.blocker); if (i >= 0) this.world.blockers.splice(i, 1); }
    this.img.destroy(); this.glow?.destroy();
    super.destroy();
  }
}
