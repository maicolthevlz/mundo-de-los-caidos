import { attackerHitstop } from '../config/feedback';
import type { WaveElement } from '../core/Effects';
import Phaser from 'phaser';
import {chooseBossAttack,BOSS_DECISION} from '../ai/BossDecision';
import { Enemy, EnemyDirector } from './Enemy';
import { Projectile } from './Projectile';
import { Fighter, WorldCtx } from '../core/Fighter';
import { FrameDef } from '../config/kibaFrames';
import { EnemyDef } from '../config/enemyDefs';
import { Box, HitData } from '../config/types';
import { newFx } from '../core/SpriteRig';
import { BBolt, BMove, BossSpec } from '../data/bosses';
import { FEEL } from '../config/gameConfig';
import { ownBossPose, bossHasFallArt } from '../config/bossArt';
import { hasDivineBossMove } from '../config/divineBossArt';
import { DIVINE_ATTACKS } from '../data/divineAttacks';
import { ShockwaveRunner } from '../core/Shockwave';
import { PROGRESSION_CAPS } from '../progression/types';

const approach = (v: number, t: number, d: number) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const MS = 1000 / 60;

type BState = 'INTRO' | 'IDLE' | 'MOVE' | 'CHARGE' | 'RECOVER' | 'STAGGER' | 'TRANSITION' | 'DYING' | 'DONE';

export interface BossHooks2 {
  onIntroLand?: () => void;
  /** Cambio de fase (1 = primera transición…): el nivel intensifica tormenta/cielo. */
  onPhase?: (phase: number) => void;
  onDyingStart?: () => void;
  /** El colapso final (el cielo se rompe). */
  onCollapse?: () => void;
  onDefeated?: () => void;
}

/**
 * BossController GENÉRICO dirigido por datos (data/bosses.ts): Thor, Zeus, Heraldo de Thor y Custodio del Olimpo.
 *  · estados INTRO → IDLE → MOVE/CHARGE → RECOVER → STAGGER / TRANSITION / DYING (igual que Hércules)
 *  · movimientos = ventanas de golpe + proyectiles + pulsos + RAYOS MARCADOS (aviso → retardo → impacto; world.strike)
 *  · POISE/STAGGER con resistencia creciente e invulnerabilidad breve al recuperarse (sin stun-lock)
 *  · fases por umbral de vida (2 o 3): cut-in de texto, menos recuperación, repertorio nuevo (no solo más velocidad)
 *  · derrota no instantánea (titán: tambaleo/caída · eléctrica: energía descontrolada + colapso del cielo)
 */
export class Boss extends Enemy {
  /** Los jefes conservan su límite de arena histórico (sus coreografías se midieron con él). */
  override get edgeInset(): number { return 0; }
  h: BState = 'INTRO';
  hf = 0;
  /** Fase 1-based (HUD). */
  get phase(): number { return this.ph + 1; }
  ph = 0;
  poise = 0;
  poiseMax: number;
  staggered = false;
  hooks: BossHooks2 = {};
  defeated = false;
  readonly big: boolean;
  private mv: BMove | null = null;
  private recent: string[] = [];
  private thinkT = 60;
  private sincePoise = 999;
  private chargeLeft = 0;
  private chained = false;
  private recoverT = 0;
  private vulnerable = false;
  private pending = false;
  private resists = 0;
  private introPhase = 0;
  private introAlpha = 1;
  private queue: { t: number; fn: () => void }[] = [];
  private sinceWrath = 0;
  private advancingMove = false;
  get labTecnicas():string[] {return Object.keys(this.spec.moves).filter(id => !(id in DIVINE_ATTACKS) || hasDivineBossMove(id));}
  labLanzar(id:string):boolean {
    const move=this.spec.moves[id];if(!move||this.dead||!this.labTecnicas.includes(id))return false;
    this.mv=move;this.h='MOVE';this.hf=0;this.state='ATTACK';this.hitstop=this.freezeT=0;this.connected=false;
    return true;
  }

  /** Thor = eléctrico, Zeus = divino; el resto golpea el suelo con masa (tierra). */
  private get waveEl(): WaveElement { return this.def.id === 'thor' ? 'electric' : this.def.id === 'zeus' ? 'divine' : 'earth'; }
  constructor(world: WorldCtx, target: Fighter, director: EnemyDirector, def: EnemyDef, frames: Record<string, FrameDef>, x: number, y: number, readonly spec: BossSpec) {
    super(world, target, director, def, frames, x, y);
    this.hp = this.maxHp = spec.hp;
    this.poiseMax = spec.poise.max;
    this.big = !spec.mini;
    this.boundsMargin = 600;
    this.bodyR = Math.round(def.hurtbox.w * 0.45);
    this.bodyHalfW=Math.max(96,Math.min(116,Math.ceil(def.hurtbox.w*.6+20)));this.bodyHalfD=50;
    this.bodyHeight=Math.max(spec.mini?450:520,this.bodyHeight);
    // RESISTENCIA A ESTADOS: un jefe nunca queda anulado por Electrificado/Lento.
    this.status.resist = PROGRESSION_CAPS.bossStatusResist;
    this.state = 'ENTER';
  }

  get spd(): number { return this.spec.speed[Math.min(this.ph, this.spec.speed.length - 1)]; }
  get recMul(): number { return this.spec.recoverMul[Math.min(this.ph, this.spec.recoverMul.length - 1)]; }
  private get bodyH(): number { return this.def.hurtbox.h; }

  startIntro(): void {
    const k = this.spec.intro;
    this.h = 'INTRO'; this.hf = 0; this.introPhase = 0; this.invuln = 9999; this.state = 'ENTER'; this.vz = 0;
    if (k === 'drop') { this.z = 900; this.prevZ = 900; this.introAlpha = 1; }
    else if (k === 'descend') { this.z = 520; this.prevZ = 520; this.introAlpha = 0; }
    else { this.z = 0; this.introAlpha = 0; }
  }

  canBeHit(): boolean { return !this.dead && this.h !== 'INTRO' && this.h !== 'DYING' && this.h !== 'DONE' && this.h !== 'TRANSITION' && this.invuln <= 0; }
  getHurtbox(): Box | null { return this.canBeHit() || this.h === 'RECOVER' || this.h === 'STAGGER' ? this.toWorld(this.def.hurtbox) : null; }
  softBody(): boolean { return false; }
  bodySolid():boolean {return !this.dead&&!['DYING','DONE','STAGGER'].includes(this.h)&&!(this.h==='INTRO'&&(this.introAlpha??1)<.5);}
  get projectile(): boolean { return false; }

  // ---------------------------------------------------------------- tick
  /** Ondas de choque en vuelo (core/Shockwave.ts). Siguen viajando aunque el movimiento acabe. */
  private readonly waveRunner = new ShockwaveRunner(this.world, this);

  tick(): void {
    this.savePrev();
    this.activeHit = null;
    this.extraHits = [];
    this.rig.tick();
    if (this.flash > 0) this.flash--;
    if (this.hitstop > 0) { this.hitstop--; this.jitter ^= 1; this.visual(); return; }
    this.sinceHit++; this.sinceWrath++;
    // las ondas siguen viajando aunque el jefe ya esté en recuperación
    if (this.waveRunner.active) this.extraHits.push(...this.waveRunner.tick());
    if (this.invuln > 0 && this.h !== 'INTRO') this.invuln--;
    this.sincePoise++;
    const S = this.spec.poise;
    if (!this.staggered && this.sincePoise > S.regenDelay) this.poise = Math.max(0, this.poise - S.regen);
    if (this.recoil > 0) this.recoil = this.recoil < 0.03 ? 0 : this.recoil * 0.84;
    if (this.x >= this.world.minX() - 60 && this.x <= this.world.maxX() + 60) this.boundsMargin = 0;
    this.faceTarget();
    for (const q of this.queue) q.t--;
    const due = this.queue.filter((q) => q.t <= 0); this.queue = this.queue.filter((q) => q.t > 0);
    for (const q of due) q.fn();
    switch (this.h) {
      case 'INTRO': this.tickIntro(); break;
      case 'IDLE': this.tickIdle(); break;
      case 'MOVE':
        this.advancingMove = true;
        this.tickMove();
        this.advancingMove = false;
        break;
      case 'CHARGE': this.tickCharge(); break;
      case 'RECOVER': this.tickRecover(); break;
      case 'STAGGER': this.tickStagger(); break;
      case 'TRANSITION': this.tickTransition(); break;
      case 'DYING': this.tickDying(); break;
      case 'DONE': if (--this.fade <= 0) this.removeMe = true; break;
    }
    this.hf++;
    // aura de la fase (barata: una partícula luminosa cada pocos frames)
    if (this.spec.aura && this.ph > 0 && this.h !== 'DONE' && this.hf % 6 === 0) {
      this.world.effects.parts.emit({ tex: 'fx_glow', x: this.x + rnd(-60, 60), y: this.y - this.z - rnd(20, this.bodyH), vy: -rnd(30, 90), ms: 600, s0: 0.22, s1: 0.04, a0: 0.5, a1: 0, tint: this.spec.aura, add: true, depth: this.y + 3 });
    }
    this.visual();
  }

  private to(h: BState): void { if(h!=='MOVE'&&h!=='CHARGE')this.productionFx.stop();this.h = h; this.hf = -1; }

  // ---------------------------------------------------------------- intro (breve; sin cinemática larga)
  private tickIntro(): void {
    const w = this.world, k = this.spec.intro;
    if (k === 'drop') {
      if (this.introPhase === 0) {
        this.vz -= 2800 / 60; this.z += this.vz / 60;
        if (this.z <= 0) { this.land(1.4); }
      } else if (this.hf > (this.spec.mini ? 80 : 150)) this.endIntro();
    } else if (k === 'descend') {
      if (this.introPhase === 0) {
        if (this.hf < 40) { this.introAlpha = 0; return; } // silencio breve antes de aparecer
        if (this.hf === 40) { w.effects.tintGlow(this.x, this.y - 300, 700, 0xfff3c8, 600, 0.6, this.y + 2); w.sfx.play('bossIntro'); }
        this.introAlpha = Math.min(1, (this.hf - 40) / 50);
        this.z = Math.max(0, this.z - 4.6);
        if (this.hf % 5 === 0) w.effects.parts.emit({ tex: 'fx_glow', x: this.x + rnd(-80, 80), y: this.y - this.z - rnd(0, 300), vy: rnd(20, 80), ms: 700, s0: 0.3, s1: 0.05, a0: 0.55, a1: 0, tint: 0xfff3c8, add: true, depth: this.y + 3 });
        if (this.z <= 0) { this.z = 0; this.land(1.0); }
      } else if (this.hf > (this.spec.mini ? 70 : 150)) this.endIntro();
    } else { // strike: un rayo cae donde aparecerá
      if (this.hf === 6) { w.strike?.(this.x, this.y, { r: 140, warn: 600, dmg: 0, kind: 'bolt' }); w.sfx.play('tell'); }
      if (this.hf === 46 && this.introPhase === 0) { this.introAlpha = 1; this.land(1.6); }
      else if (this.introPhase === 1 && this.hf > (this.spec.mini ? 100 : 150)) this.endIntro();
    }
  }
  private land(power: number): void {
    const w = this.world;
    this.introPhase = 1; this.hf = 0; this.introAlpha = 1; this.z = 0; this.vz = 0;
    w.effects.shock(this.x, this.y, 1.8 * power); w.effects.groundRing(this.x, this.y, 260 * power, 620, this.waveEl); w.effects.dust(this.x, this.y, 12, 200);
    w.cam.hit(12 * power, 20, 0); w.sfx.play('bossIntro'); w.sfx.play('explode');
    this.hooks.onIntroLand?.();
  }
  private endIntro(): void { this.invuln = 0; this.thinkT = 30; this.state = 'POSITION'; this.to('IDLE'); }

  // ---------------------------------------------------------------- IDLE
  private tickIdle(): void {
    const dx = Math.abs(this.target.x - this.x), dy = Math.abs(this.target.y - this.y);
    this.state = 'POSITION';
    if (this.pending) { this.to('TRANSITION'); return; }
    const want = dx > 520 ? this.target.x - this.facing * 340 : this.target.x - this.facing * 190;
    this.vx = approach(this.vx, Math.abs(want - this.x) < 12 ? 0 : Math.sign(want - this.x) * this.spd, 1900 / 60);
    this.vy = approach(this.vy, Math.abs(this.target.y - this.y) < 8 ? 0 : Math.sign(this.target.y - this.y) * this.def.speedY, 1900 / 60);
    this.move(1 / 60);
    this.walkPhase += Math.hypot(this.vx, this.vy) / 60;
    if (--this.thinkT > 0) return;
    if (dx > 480 || dy < 80) this.choose(dx, dy);
  }

  private pick(weights: [string, number][]): string {
    const ws = weights.filter(([id]) => id === 'charge' ? !!this.spec.charge : !!this.spec.moves[id])
      .map(([id, w]) => [id,w*(id==='wrath'||id==='tempest'?(this.sinceWrath<900?.05:1):1)] as [string,number]);
    return chooseBossAttack(ws,this.recent);
  }

  private choose(dx: number, dy: number): void {
    if(!this.director.reserveBoss()){this.thinkT=8;return;}
    const weights = this.spec.pick(dx, dy, this.ph);
    if (this.def.id === 'thor' && dy < 100 && dx < 455) {
      if (hasDivineBossMove('thorReturn')) weights.push(['thorReturn', 2]);
      if (this.ph > 0 && dx < 355 && hasDivineBossMove('thorSky')) weights.push(['thorSky', 3]);
    }
    if (this.def.id === 'zeus') {
      if (dx < 360 && dy < 94 && hasDivineBossMove('zeusCrown')) weights.push(['zeusCrown', 3]);
      if (this.ph > 0 && dx > 285 && hasDivineBossMove('zeusTribunal')) weights.push(['zeusTribunal', 3]);
    }
    if (this.def.id === 'susanoo' && this.ph > 0 && dx < 540 && dy < 125 &&
        hasDivineBossMove('susanooEye')) weights.push(['susanooEye', 3]);
    if (this.def.id === 'buda' && dx < 340 && dy < 110 &&
        hasDivineBossMove('budaStillness')) weights.push(['budaStillness', 3]);
    const id = this.pick(weights);
    this.recent.push(id); if (this.recent.length > (this.spec.decision?.recentAttackMemory??BOSS_DECISION.recentAttackMemory)) this.recent.shift();
    if (id === 'wrath' || id === 'tempest') this.sinceWrath = 0;
    if (id === 'charge') { this.chained = false; this.startCharge(); return; }
    this.mv = this.spec.moves[id];
    this.state = 'ATTACK'; this.vx = 0; this.vy = 0;
    this.to('MOVE');
  }

  // ---------------------------------------------------------------- movimientos
  private tickMove(): void {
    const M = this.mv!, f = this.hf, w = this.world;
    const lastHit = M.hits.length ? M.hits[M.hits.length - 1].at : 0;
    const dashing = !!M.dash && f >= M.dash.at && f < M.dash.at + M.dash.frames;
    if (!dashing) { this.vx = approach(this.vx, 0, 2600 / 60); this.vy = approach(this.vy, 0, 2600 / 60); }
    if (f === 0) { this.hitList.clear(); this.connected = false; }
    const firstAct = Math.min(M.hits[0]?.at ?? 999, M.dash?.at ?? 999, M.bolts?.[0]?.at ?? 999, M.proj?.[0]?.at ?? 999, M.pulse?.[0]?.at ?? 999, M.wave?.[0]?.at ?? 999);
    if (f < firstAct - 8) this.faceTarget();
    if (f === M.tellAt) {
      this.visual();this.productionFx.charge(Math.max(1,firstAct-f));
      if(!this.spec.mini)w.emitWorld?.({kind:'BOSS_CHARGE',x:this.x,y:this.y,source:this,force:'HEAVY',radius:300,contact:'BODY',contactHeight:200,cameraHandled:true});
      w.sfx.play(this.def.id==='zeus'?'divineCast':this.def.id==='thor'?'enemyHeavy':'enemyCast');
      w.effects.tell(this.x + this.facing * 60, this.y - this.bodyH - 10); w.sfx.play('tell');
      w.effects.tintGlow(this.x + this.facing * 90, this.y - 250, 300, this.spec.aura ?? 0xff9040, 360, 0.45, this.y + 2);
      if (M.shout) w.effects.damageText(this.x, this.y - this.bodyH - 60, M.shout, '#' + (this.spec.aura ?? 0xffffff).toString(16).padStart(6, '0'));
      if (M.dash) w.effects.tintGlow(this.x + this.facing * M.dash.dist, this.y - 40, 240, this.spec.aura ?? 0xfff0a0, 520, 0.5, this.y + 2); // marca el destino del desplazamiento
    }
    if (M.dash && f === M.dash.at) {w.emitWorld?.({kind:'TELEPORT_DEPART',x:this.x,y:this.y,source:this,force:'HEAVY'});this.rig.afterimage(this.spec.aura??0xcceeff,.25,110); this.vx = this.facing * M.dash.dist / (M.dash.frames / 60); w.sfx.play('whoosh_heavy'); w.effects.tintGlow(this.x, this.y - 120, 280, this.spec.aura ?? 0xfff0a0, 260, 0.6, this.y + 2); }
    if(M.dash&&f===M.dash.at+M.dash.frames)w.emitWorld?.({kind:'TELEPORT_ARRIVE',x:this.x,y:this.y,source:this,force:'HEAVY'});
    if (dashing && f % 2 === 0) w.effects.parts.emit({ tex: 'fx_glow', x: this.x, y: this.y - 120, ms: 260, s0: 0.5, s1: 0.1, a0: 0.5, a1: 0, tint: this.spec.aura ?? 0xfff0a0, add: true, depth: this.y + 1 });
    for (const h of M.hits) {
      if (f === h.at) {
        this.visual();this.productionFx.release(h.radial&&this.productionFx.profile?.pulse?'pulse':h.fx&&h.fx!=='none'?'ground':'normal',h.dur);
        this.hitList.clear();
        if (h.lunge) this.vx = this.facing * h.lunge;
        w.sfx.play(this.def.id==='zeus'?'zeusAttack':this.def.id==='thor'?'thorHammer':'enemyHeavy');
        if (h.fx && h.fx !== 'none') {
          w.emitWorld?.({kind:'GROUND_IMPACT',x:this.x+this.facing*(h.fx==='groundBig'?0:150),y:this.y,source:this,force:h.fx==='groundBig'?'DIVINE':'HEAVY',contact:'GROUND',radius:h.fx==='groundBig'?320:180,cameraHandled:true});
          const big = h.fx === 'groundBig';
          w.effects.shock(this.x + this.facing * (big ? 0 : 150), this.y, big ? 1.7 : 1.0);
          w.effects.groundRing(this.x + this.facing * (big ? 0 : 150), this.y, big ? 360 : 180, 520, this.waveEl);
          w.effects.dust(this.x + this.facing * 100, this.y, big ? 12 : 7, big ? 200 : 120);
          w.cam.hit(big ? 12 : 7, big ? 16 : 10, 0);
          w.sfx.play('thud'); this.debris(big ? 10 : 5);
        }
      }
      if (f >= h.at && f < h.at + h.dur) {
        const box = this.toWorld(h.box);
        const hit: HitData = {
          damage: h.dmg, hitstun: h.stun, hitstop: h.hitstop, knockbackX: h.kbX, knockbackY: h.kbY, knockdown: h.knockdown, level: h.level,
          shake: { amp: h.shake[0], frames: h.shake[1] }, dir: this.facing, px: h.radial ? this.x : (this.facing > 0 ? box.x1 - 30 : box.x0 + 30), py: (box.b + box.t) / 2,
          attackId: `${this.def.id.toUpperCase()}_${M.id}_${h.at}`, radial: h.radial, fxBlue: this.def.id === 'zeus' || this.def.id === 'thor' || this.def.id === 'herald',
        };
        this.activeHit = { box, hit };
      }
    }
    for (const p of M.proj ?? []) if (f === p.at) this.fireProj(p);
    for (const b of M.bolts ?? []) if (f === b.at) this.castBolts(b);
    for (const p of M.pulse ?? []) this.tickPulse(p, f);
    for (const v of M.wave ?? []) if (f === v.at) this.waveRunner.spawn(v, this.x + this.facing * 80, this.y, this.facing);
    this.move(1 / 60);
    const total = Math.round(M.total * this.recMul);
    const needed = Math.max(lastHit, M.proj?.[M.proj.length - 1]?.at ?? 0, M.bolts?.[M.bolts.length - 1]?.at ?? 0, M.pulse?.[M.pulse.length - 1]?.at ?? 0, M.wave?.[M.wave.length - 1]?.at ?? 0, M.dash ? M.dash.at + M.dash.frames : 0);
    const endAt = Math.max(needed + 14, total);
    if (f >= endAt) {
      this.recoverT = Math.round((this.connected ? 6 : M.whiffPunish) * this.recMul);
      this.vulnerable = !this.connected && M.whiffPunish > 0;
      this.thinkT = Math.round(this.spec.think[Math.min(this.ph, this.spec.think.length - 1)] + rnd(0, 18));
      this.state = 'POSITION';
      this.to('RECOVER');
    }
  }

  private tickPulse(p: NonNullable<BMove['pulse']>[number], f: number): void {
    const w = this.world, col = this.def.id.startsWith('azael')?0x9963c4:this.def.id==='zeus' ? 0xffedac : p.blue ? 0x9fd8ff : 0xffb060;
    if (f >= p.at - 30 && f < p.at && f % 6 === 0) w.effects.tintGlow(this.x, this.y, p.r * 2.1 * ((f - (p.at - 30)) / 30 + 0.3), col, 240, 0.28, this.y + 2); // anillo de aviso creciente
    if (f === p.at) {
      this.visual();this.productionFx.release('pulse',4);
      w.effects.shock(this.x, this.y, 1.6); w.effects.groundRing(this.x, this.y, p.r * 1.05, 620); this.stormArcs(this.x, this.y - 40, 10, p.r * 0.8); w.cam.hit(9, 12, 0); w.sfx.play('zap');
    }
    if (f >= p.at && f < p.at + 4) {
      const box: Box = { x0: this.x - p.r, x1: this.x + p.r, b: 0, t: 360 };
      if (f === p.at) this.hitList.clear();
      this.activeHit = { box, hit: { damage: p.dmg, hitstun: p.stun, hitstop: 7, knockbackX: p.kb, knockbackY: 0, knockdown: false, level: 'heavy', shake: { amp: 8, frames: 10 }, dir: this.facing, px: this.x, py: 150, attackId: `${this.def.id.toUpperCase()}_PULSE`, radial: true, fxBlue: !!p.blue } };
    }
  }

  private stormArcs(x:number,y:number,n:number,dist:number):void {
      this.world.effects.arcs(x,y,n,dist,0,Math.PI*2,this.def.id.startsWith('azael')?[0x9963c4,0xffd98a]:this.def.id==='zeus'?[0xffe9aa,0xfffcf0]:undefined);
  }

  private fireProj(p: NonNullable<BMove['proj']>[number]): void {
    const w = this.world, dir = this.facing;
    this.visual();const origin=this.productionFx.available()?this.productionFx.origin():null;this.productionFx.endCharge();
    const o = { tint: p.tint, size: p.size, life: p.life, kb: 360, blue: !this.def.id.startsWith('azael'), label: p.label ?? 'DESVIADO',fx:this.productionFx.profile?.projectile };
    w.fighters.push(new Projectile(w, origin?.x??this.x+dir*90, this.y, origin?this.y-origin.y:p.z??150, dir, p.speed, p.dmg, this, o));
    w.sfx.play('whoosh_heavy');
    if (p.ret) { // el arma regresa: segundo proyectil desde el punto más lejano hacia el jefe
      const far = this.x + dir * (90 + p.speed * (p.life / 60));
      this.queue.push({ t: p.ret, fn: () => { if (this.dead) return; const o2 = { ...o, label: 'RETORNO' }; w.fighters.push(new Projectile(w, far, this.y, p.z ?? 150, (dir * -1) as 1 | -1, p.speed, p.dmg, this, o2)); w.effects.damageText(far, this.y - 260, '¡REGRESA!', '#cfe6ff'); w.sfx.play('whoosh'); } });
    }
  }

  // ---------------------------------------------------------------- rayos marcados
  private strikeAt(b: BBolt, x: number, y: number): void {
    const w = this.world;
    const cx = Math.max(w.minX() + 30, Math.min(w.maxX() - 30, x));
    this.productionFx.endCharge();
    w.strike?.(cx, Fighter.clampFloor(y), { r: b.r, warn: Math.round(b.warn * MS), dmg: b.dmg, kind: b.kind ?? 'bolt', life: b.life,fx:this.productionFx.profile?.strike??this.productionFx.profile?.zone??this.productionFx.profile?.pulse });
  }
  private castBolts(b: BBolt): void {
    this.world.sfx.play('divineCast');
    const w = this.world, t = this.target, dirT = t.x >= this.x ? 1 : -1;
    const at = (delay: number, fn: () => void) => { if (delay <= 0) fn(); else this.queue.push({ t: delay, fn: () => { if (!this.dead) fn(); } }); };
    switch (b.pattern) {
      case 'target': for (let i = 0; i < b.n; i++) at((b.interval ?? 0) * i, () => this.strikeAt(b, this.target.x + (i ? rnd(-90, 90) : 0), this.target.y + (i ? rnd(-30, 30) : 0))); break;
      case 'front': this.strikeAt(b, this.x + this.facing * (b.dist ?? 300), this.y); break;
      case 'line': for (let i = 0; i < b.n; i++) at((b.interval ?? 8) * i, () => this.strikeAt(b, this.x + dirT * (b.gap ?? 200) * (i + 1), this.y + Math.sin(i * 1.7) * 70)); break;
      case 'rand': for (let i = 0; i < b.n; i++) at((b.interval ?? 0) * i, () => this.strikeAt(b, (i === 0 ? t.x : t.x + rnd(-(b.spread ?? 500), b.spread ?? 500)), i === 0 ? t.y : rnd(800, 1000))); break;
      case 'self': for (let i = 0; i < b.n; i++) at(0, () => this.strikeAt(b, this.x + rnd(-(b.spread ?? 300), b.spread ?? 300), rnd(800, 1000))); break;
      case 'wrath': {
        // muro de rayos con HUECOS seguros (uno siempre junto al jugador): grande, lento y muy legible, no un instakill
        const sc = w.cam.scrollX, gap = b.gap ?? 190, safe = b.safe ?? 2;
        const holes = [Phaser.Math.Clamp(t.x + rnd(-160, 160), sc + 160, sc + 1760)];
        while (holes.length < safe) holes.push(sc + rnd(200, 1720));
        let k = 0;
        for (let row = 0; row < 2; row++) {
          for (let x = sc + 70 + (row ? gap / 2 : 0); x < sc + 1900; x += gap) {
            if (holes.some((hx) => Math.abs(hx - x) < 150)) continue;
            const y = row ? 925 : 835 + (k % 2) * 40; k++;
            this.strikeAt(b, x, y);
          }
        }
        w.effects.damageText(this.x, this.y - this.bodyH - 100, '¡BUSCA EL HUECO!', '#ffe14d');
        break;
      }
    }
  }

  // ---------------------------------------------------------------- carga
  private startCharge(): void { this.state = 'ATTACK'; this.chargeLeft = this.spec.charge!.dur; this.mv = null; this.to('CHARGE'); }
  private tickCharge(): void {
    const w = this.world, f = this.hf, C = this.spec.charge!;
    const wind = this.chained ? Math.round(C.wind * 0.55) : C.wind;
    if (f < wind) {
      this.vx = approach(this.vx, 0, 3000 / 60); this.vy = approach(this.vy, 0, 3000 / 60);
      if (f < wind - 10) this.faceTarget();
      if (f === Math.floor(wind / 2)) { w.effects.tell(this.x + this.facing * 60, this.y - this.bodyH - 10); w.sfx.play('tell'); w.sfx.play('whoosh_heavy'); w.effects.damageText(this.x, this.y - this.bodyH - 60, '¡CARGA!', '#ffe14d'); }
      if (f % 6 === 0) w.effects.dust(this.x - this.facing * 40, this.y, 2, 60);
      this.move(1 / 60); return;
    }
    if (f === wind) { this.visual();this.productionFx.release('normal',C.dur);this.hitList.clear(); w.sfx.play('whoosh_heavy'); }
    this.vx = this.facing * C.speed[Math.min(this.ph, C.speed.length - 1)];
    this.vy = approach(this.vy, Math.sign(this.target.y - this.y) * 90, 1400 / 60);
    const box = this.toWorld(C.hitbox);
    this.activeHit = { box, hit: { damage: C.dmg, hitstun: 32, hitstop: 8, knockbackX: 760, knockbackY: 180, knockdown: true, level: 'heavy', shake: { amp: 10, frames: 12 }, dir: this.facing, px: this.facing > 0 ? box.x1 - 20 : box.x0 + 20, py: 160, attackId: `${this.def.id.toUpperCase()}_CHARGE`, fxBlue: true } };
    if (f % 4 === 0) { w.effects.dust(this.x - this.facing * 60, this.y, 2, 90); w.cam.hit(2.2, 4, 0); }
    this.move(1 / 60);
    if (--this.chargeLeft <= 0 || this.connected) {
      this.vx *= 0.3;
      if (this.ph >= 1 && !this.chained && !this.connected && Math.random() < 0.5) { this.chained = true; this.chargeLeft = C.dur; this.to('CHARGE'); return; }
      this.recoverT = this.connected ? 18 : Math.round(62 * this.recMul);
      this.vulnerable = !this.connected; this.thinkT = 30; this.state = 'POSITION';
      this.to('RECOVER');
    }
  }
  protected onWall(side: 1 | -1, speed: number): void {
    if (this.h !== 'CHARGE' || speed < 400) return;
    const w = this.world;
    w.effects.wallImpact(this.x + side * 40, this.y, 120, side); w.cam.hit(13, 16, -side); w.sfx.play('wall'); this.debris(6);
    this.vx = 0; this.recoverT = 80; this.vulnerable = true; this.thinkT = 40; this.state = 'POSITION';
    this.to('RECOVER');
  }

  onHitConnected(v: Fighter, h: HitData): void { super.onHitConnected(v,h); }

  private tickRecover(): void {
    this.vx = approach(this.vx, 0, 2400 / 60); this.vy = approach(this.vy, 0, 2400 / 60);
    this.move(1 / 60);
    if (this.hf === 0 && this.vulnerable) this.world.effects.damageText(this.x, this.y - this.bodyH - 10, '¡ABIERTO!', '#9fffb0');
    if (--this.recoverT <= 0) { this.vulnerable = false; this.to('IDLE'); }
  }

  // ---------------------------------------------------------------- stagger
  private enterStagger(): void {
    const w = this.world, S = this.spec.poise;
    this.staggered = true; this.vulnerable = true; this.poise = this.poiseMax;
    this.vx = 0; this.vy = 0; this.activeHit = null; this.queue = [];
    this.resists++; this.poiseMax = Math.min(S.cap, S.max + this.resists * S.perResist);
    this.state = 'POSITION'; this.hitstop = 12;
    w.effects.damageText(this.x, this.y - this.bodyH - 60, '¡STAGGER!', '#ffe14d'); w.effects.shock(this.x, this.y, 1.1); w.cam.hit(8, 12, 0); w.sfx.play('wall');
    this.to('STAGGER');
  }
  private tickStagger(): void {
    this.vx = approach(this.vx, 0, 1800 / 60); this.move(1 / 60);
    if (this.hf % 14 === 0) this.world.effects.dust(this.x, this.y, 1, 50);
    if (this.hf >= this.spec.staggerFrames) {
      if(!this.director.reserveBoss())return;
      this.staggered = false; this.vulnerable = false; this.poise = 0; this.sincePoise = 0; this.invuln = this.spec.postStaggerInvuln;
      // escape defensivo moderado: empujón que aparta al jugador (anti stun-lock)
      this.mv = { id: 'shove', name: 'EMPUJÓN', total: 40, tellAt: 0, whiffPunish: 0, poses: [[0, 'demon_attack_2'], [8, 'demon_attack_3']], hits: [{ at: 8, dur: 4, box: { x: -180, w: 360, y: 0, h: 280 }, dmg: 4, stun: 18, kbX: 620, kbY: 0, level: 'medium', knockdown: false, radial: true, shake: [5, 8], hitstop: 5, fx: 'ground' }] };
      this.state = 'ATTACK'; this.to('MOVE');
    }
  }

  // ---------------------------------------------------------------- fases
  private tickTransition(): void {
    const w = this.world, f = this.hf, T = this.spec.transitionFrames;
    this.vx = 0; this.vy = 0; this.activeHit = null; this.state = 'POSITION'; this.invuln = 5; this.queue = [];
    if (f === 0) {
      w.freezeEnemies(0); w.sfx.play('bossIntro');
      w.effects.damageText(this.x, this.y - this.bodyH - 90, this.spec.phaseNames[this.ph + 1] ?? '', '#' + (this.spec.aura ?? 0xff7a5a).toString(16).padStart(6, '0'));
      this.hooks.onPhase?.(this.ph + 1);
      w.emitWorld?.({kind:'BOSS_PHASE',x:this.x,y:this.y,source:this,phase:this.ph+2,power:1.5,radius:750});
    }
    if (f % 10 === 0 && f < T - 40) { w.cam.hit(5, 10, 0); w.effects.tintGlow(this.x, this.y - 200, 260 + f * 3, this.spec.aura ?? 0xff5a30, 420, 0.3, this.y + 2); if(this.def.id.startsWith('azael'))this.stormArcs(this.x,this.y-120,4,160);else w.effects.arcs(this.x, this.y - 120, 4, 160, 0); }
    if (f === T - 50) {
      const box: Box = { x0: this.x - 540, x1: this.x + 540, b: 0, t: 520 };
      this.activeHit = { box, hit: { damage: 5, hitstun: 24, hitstop: 8, knockbackX: 760, knockbackY: 0, knockdown: true, level: 'heavy', shake: { amp: 12, frames: 14 }, dir: this.facing, px: this.x, py: 150, attackId: `${this.def.id.toUpperCase()}_ROAR`, radial: true, fxBlue: true } };
      this.hitList.clear(); w.effects.shock(this.x, this.y, 2.2); w.effects.groundRing(this.x, this.y, 460, 700, this.waveEl); w.cam.hit(16, 20, 0);
    }
    if (f >= T) { this.ph++; this.pending = this.ph < this.spec.phaseAt.length && this.hp <= this.maxHp * this.spec.phaseAt[this.ph]; this.poise = 0; this.invuln = 20; this.thinkT = 20; this.to('IDLE'); }
  }

  // ---------------------------------------------------------------- daño
  receiveHit(h: HitData, _from: Fighter): boolean {
    if (!this.canBeHit()) return false;
    const w = this.world, S = this.spec;
    let dmg = h.damage * S.damageMul * (this.vulnerable ? S.vulnerableMul : 1);
    dmg = Math.max(1, Math.round(dmg));
    this.hp = Math.max(0, this.hp - dmg);
    this.hitstop = h.kibaImpact ? attackerHitstop(h) : h.level === 'light' ? 3 : 6;
    this.flash = 3; this.sinceHit = 0;
    if (h.kibaImpact) this.fx.tint = 0xffffff;
    w.effects.damageText(this.x, this.y - this.bodyH - 20, `${dmg}`, this.vulnerable ? '#9fffb0' : '#ffe14d');
    if (!this.staggered) { this.poise = Math.min(this.poiseMax, this.poise + S.poise.gain[h.level]); this.sincePoise = 0; }
    this.recoil = this.vulnerable ? 0.9 : h.level === 'light' ? 0.15 : 0.35;
    this.vx += h.dir * (this.staggered ? 90 : 25);
    if (this.hp <= 0) { this.startDying(); return true; }
    if (!this.pending && this.ph < S.phaseAt.length && this.hp <= this.maxHp * S.phaseAt[this.ph]) this.pending = true;
    if (this.pending && (this.h === 'IDLE' || this.h === 'RECOVER')) { this.vulnerable = false; this.to('TRANSITION'); return true; }
    if (!this.staggered && this.poise >= this.poiseMax && (this.h === 'IDLE' || this.h === 'RECOVER' || this.h === 'MOVE' || this.h === 'CHARGE')) this.enterStagger();
    return true;
  }

  // ---------------------------------------------------------------- derrota
  private startDying(): void {
    this.world.freezeEnemies(0);
    this.h = 'DYING'; this.hf = -1; this.staggered = false; this.vulnerable = false; this.state = 'POSITION'; this.queue = [];
    this.activeHit = null; this.hitstop = 26; this.vx = -this.facing * 60;
    this.hooks.onDyingStart?.();
  }
  private tickDying(): void {
    const w = this.world, f = this.hf, el = this.spec.death === 'electric';
    this.activeHit = null; this.vy = 0;
    this.vx = approach(this.vx, 0, 400 / 60); this.move(1 / 60);
    if (f < 90 && f % 7 === 0) {
      w.cam.hit(4, 8, 0); w.effects.dust(this.x, this.y, 2, 80);
      w.effects.tintGlow(this.x + rnd(-80, 80), this.y - rnd(80, this.bodyH), 170, this.def.id.startsWith('azael')?0x9963c4:el ? 0x9fd8ff : this.spec.aura ?? 0xff9040, 260, 0.4, this.y + 3);
      if (el) { if(this.def.id.startsWith('azael'))this.stormArcs(this.x+rnd(-100,100),this.y-rnd(60,this.bodyH),5,150);else w.effects.arcs(this.x + rnd(-100, 100), this.y - rnd(60, this.bodyH), 5, 150, 0); if (f % 14 === 0) w.sfx.play('zap'); }
    }
    if (el && f === 60) { this.hooks.onCollapse?.(); w.effects.damageText(this.x, this.y - this.bodyH - 80, 'EL CIELO SE DERRUMBA', '#fff3c8'); }
    if (f === 100) {
      w.effects.shock(this.x, this.y, 2.2); w.effects.groundRing(this.x, this.y, 420, 720, this.waveEl); w.effects.dust(this.x, this.y, 16, 260);
      w.cam.hit(16, 22, 0); w.sfx.play('explode'); w.sfx.play('thud'); this.debris(12);
    }
    if (f === 100 + (el ? 130 : 100)) { this.dead = true; this.defeated = true; this.state = 'DEAD'; this.fade = 70; this.h = 'DONE'; this.hooks.onDefeated?.(); }
  }

  private debris(n: number): void {
    const P = this.world.effects.parts;
    for (let i = 0; i < n; i++) P.emit({ tex: 'fx_px', x: this.x + this.facing * 90 + rnd(-90, 90), y: this.y - 10, vx: rnd(-320, 320), vy: -rnd(260, 680), grav: 1500, ms: 900, w: Phaser.Math.Between(6, 14), h: Phaser.Math.Between(5, 10), a0: 1, a1: 0, tint: [0x4a4048, 0x6a5a58, 0x2a2428][i % 3], depth: 9300, rot: rnd(0, 3), spin: rnd(-8, 8) });
  }

  // ---------------------------------------------------------------- visual (escala de cuerpo FIJA: bodyScale constante)
  protected visual(): void {
    const D = this.def, fx = newFx();
    const authoredContact = this.advancingMove && this.mv && hasDivineBossMove(this.mv.id);
    const own=ownBossPose(D.id,this.h,this.hf-(authoredContact?0:1),Math.hypot(this.vx,this.vy)>14,this.walkPhase,D.walk.stride,this.mv??null,!!this.vulnerable,this.spec?.staggerFrames??120,this.spec?.charge?.wind??34,this.spec?.transitionFrames??120,this.z>0);
    if(own){
        if(!bossHasFallArt(D.id)&&(this.h==='DYING'&&this.hf>=60||this.h==='DONE')){
          const t=this.h==='DONE'?1:Math.min(1,(this.hf-60)/45); fx.rot=-90*t;
          fx.groundContact = this.z === 0;
        }
      if(this.flash>0)fx.tint=0xffffff;
      if(this.h==='INTRO')fx.alpha=this.introAlpha??1;
      if(this.h==='DONE')fx.alpha=this.fade%6<3?.4:1;
      this.rig.setFrame(own,this.frames[own],0);this.frameId=own;this.fx=fx;return;
    }
    let id = D.idle;
    const move = Math.hypot(this.vx, this.vy) > 14;
    switch (this.h) {
      case 'INTRO': id = this.introPhase === 0 ? D.attack.poses[3][1] : this.hf < 40 ? D.attack.poses[2][1] : D.idle; if (this.introPhase === 1 && this.hf < 40) fx.rot = -3; fx.alpha = this.introAlpha; break;
      case 'IDLE': if (move) id = D.walk.frames[Math.floor(this.walkPhase / D.walk.stride) % D.walk.frames.length]; break;
      case 'MOVE': { const M = this.mv!; for (const [from, pose] of M.poses) if (this.hf >= from) id = pose; break; }
      case 'CHARGE': { const wd = this.chained ? Math.round(this.spec.charge!.wind * 0.55) : this.spec.charge!.wind; id = this.hf < wd ? D.attack.poses[0][1] : D.attack.poses[3][1]; fx.rot = this.hf >= wd ? 8 : 0; break; }
      case 'RECOVER': id = this.vulnerable ? D.hit.frames[1] : D.idle; if (this.vulnerable) fx.rot = 4; break;
      case 'STAGGER': id = D.hit.frames[this.hf < 8 ? 1 : 3]; fx.rot = -6 - Math.sin(this.hf / 5) * 2; fx.oy = 4; break;
      case 'TRANSITION': id = this.hf < this.spec.transitionFrames - 50 ? D.attack.poses[1][1] : D.attack.poses[3][1]; break;
      case 'DYING': {
        const f = this.hf; id = D.hit.frames[f < 60 ? 2 : 3];
        if (f < 60) { fx.rot = -4 + Math.sin(f / 2) * 3; fx.ox = Math.sin(f * 1.3) * 5; }
        else if (f < 100) { fx.rot = -14 * easeOut((f - 60) / 40); fx.ox = -10; }
        else { fx.rot = -14 - 76 * easeOut((f - 100) / 12); fx.groundContact = this.z === 0; }
        break;
      }
      case 'DONE': id = D.hit.frames[3]; fx.rot = -90; fx.groundContact = true; fx.alpha = this.fade % 6 < 3 ? 0.4 : 1; break;
    }
    if (this.recoil > 0) fx.ox -= this.recoil * 10;
    const tl = this.spec?.tint; // (visual() también se llama desde el constructor de Enemy, antes de asignar spec)
    const tint = tl ? tl[Math.min(this.ph ?? 0, tl.length - 1)] : (D.tint ?? 0xffffff);
    if (this.flash > 0) fx.tint = 0xffffff;
    else if (this.h === 'TRANSITION' && this.hf % 8 < 4) fx.mul = 0xffffff;
    else fx.mul = tint;
    if (this.staggered && this.hf % 10 < 5) fx.mul = 0xbfd8ff;
    const def = this.frames[id];
    this.rig.setFrame(id, def, id === this.frameId ? 0 : this.h === 'MOVE' ? 0 : 1, false, D.bodyScale);
    this.frameId = id;
    this.fx = fx;
  }

  debugLines(): string[] { return [`${this.def.name} ${this.h} f${this.hf} fase ${this.phase} hp ${this.hp} poise ${Math.round(this.poise)}/${this.poiseMax}${this.vulnerable ? ' VULN' : ''}`]; }
}
