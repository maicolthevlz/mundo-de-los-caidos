import Phaser from 'phaser';
import {chooseBossAttack,BOSS_DECISION} from '../ai/BossDecision';
import { Enemy, EnemyDirector } from './Enemy';
import { Fighter, WorldCtx } from '../core/Fighter';
import { FrameDef } from '../config/kibaFrames';
import { EnemyDef } from '../config/enemyDefs';
import { WIDOW, JAILER } from '../config/enemyDefs';
import { Box, HitData } from '../config/types';
import { newFx } from '../core/SpriteRig';
import { H_MOVES, H_TUNING as T, HMove } from '../data/hercules';
import { FEEL } from '../config/gameConfig';
import { FX, FX_HERCULES, FX_HERCULES_FASE } from '../core/FxSequences';
import { ownBossPose } from '../config/bossArt';
import { hasDivineBossMove } from '../config/divineBossArt';
import { ShockwaveRunner } from '../core/Shockwave';
import { PROGRESSION_CAPS } from '../progression/types';
import type {HerculesArena} from '../apocalypse/HerculesArena';
import {apocalypseFrame} from '../apocalypse/art';

const approach = (v: number, t: number, d: number) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

type HState = 'INTRO' | 'IDLE' | 'MOVE' | 'CHARGE' | 'RECOVER' | 'STAGGER' | 'TRANSITION' | 'DYING' | 'DONE';

export interface BossHooks {
  onIntroLand?: () => void;
  onPhase2?: () => void;
  onDyingStart?: () => void;
  onDefeated?: () => void;
}

/**
 * HÉRCULES — BossController con arquitectura propia (NO es un enemigo normal con más HP):
 *  · máquina de estados INTRO → IDLE → MOVE/CHARGE → RECOVER → … → STAGGER / TRANSITION (fase 2) / DYING
 *  · decisión por distancia y fase, con anti-repetición de movimientos (datos en data/hercules.ts)
 *  · POISE/STAGGER: los golpes acumulan poise; al llenarlo queda vulnerable (×1.3 de daño) y el siguiente poise máximo
 *    sube (stagger resistance); al recuperarse tiene invulnerabilidad corta y un empujón defensivo → sin stun-lock
 *  · armadura de titán: los golpes del jugador no lo interrumpen salvo en STAGGER
 *  · fase 2 (~50 % HP): transición con onda, menos recovery, combo de 4 golpes con finta, golpe devastador de 2 ondas y carga encadenada
 *  · derrota: tambaleo → rodillas → caída con impacto → pausa → cierre (hooks.onDefeated)
 */
export class Hercules extends Enemy {
  private advancingMove = false;
  /** Los jefes conservan su límite de arena histórico (sus coreografías se midieron con él). */
  override get edgeInset(): number { return 0; }
  h: HState = 'INTRO';
  hf = 0;
  phase: 1 | 2 | 3 = 1;
  apocalypse?:HerculesArena;
  poise = 0;
  poiseMax = T.poiseMax;
  staggered = false;
  hooks: BossHooks = {};
  defeated = false;
  readonly big = true;
  private mv: HMove | null = null;
  private recent: string[] = [];
  private thinkT = 60;
  private sincePoise = 999;
  private chargeLeft = 0;
  private chained = false;
  private recoverT = 0;
  private vulnerable = false;
  private phase2Pending = false;
  private resists = 0;
  private chargeHit = false;
  private introPhase = 0;
  private summonsUsed = false;
  private summoned: Enemy[] = [];
  private leapLandedAt=-1;

  constructor(world: WorldCtx, target: Fighter, director: EnemyDirector, def: EnemyDef, frames: Record<string, FrameDef>, x: number, y: number) {
    super(world, target, director, def, frames, x, y);
    this.hp = this.maxHp = T.hp;
    this.boundsMargin = 600;
    this.bodyR = 78;
    this.bodyHalfW=116;this.bodyHalfD=50;this.bodyHeight=510;
    // RESISTENCIA A ESTADOS: un jefe nunca queda anulado por Electrificado/Lento.
    this.status.resist = PROGRESSION_CAPS.bossStatusResist;
    this.state = 'ENTER';
  }

  get spd(): number { return T.speed[Math.min(1,this.phase - 1)]; }
  get labTecnicas():string[] {
    return Object.keys(H_MOVES).filter(id => id !== 'herculesRend' && id !== 'herculesAbyss' ||
      hasDivineBossMove(id) && (id === 'herculesAbyss' ? this.phase === 2 && !this.apocalypse : this.phase === 1 || this.phase === 2 && Boolean(this.apocalypse)));
  }
  labLanzar(id:string):boolean {
    const move=H_MOVES[id];if(!move||this.dead||!this.labTecnicas.includes(id))return false;
    this.mv=move;this.h='MOVE';this.hf=0;this.state='ATTACK';this.hitstop=this.freezeT=0;this.connected=false;
    return true;
  }
  get recMul(): number { return T.recoverMul[Math.min(1,this.phase - 1)]; }

  /** Entrada: cae desde arriba con impacto (sin cinemática larga: el control es inmediato). */
  startIntro(): void {
    this.h = 'INTRO'; this.hf = 0; this.z = 900; this.prevZ = 900; this.vz = 0; this.invuln = 9999; this.introPhase = 0;
    this.state = 'ENTER';
  }

  canBeHit(): boolean { return (!this.apocalypse||this.apocalypse.model.canDamage())&&!this.dead && this.h !== 'INTRO' && this.h !== 'DYING' && this.h !== 'DONE' && this.h !== 'TRANSITION' && this.invuln <= 0; }
  getHurtbox(): Box | null {
    if(this.apocalypse?.model.phase===3){const handX=this.x+this.facing*350;return this.canBeHit()?{x0:handX-130,x1:handX+130,b:0,t:350}:null;}
    if(this.apocalypse?.model.mode==='TRANSFORM')return null;
    return this.canBeHit() || this.h === 'RECOVER' || this.h === 'STAGGER' ? this.toWorld(this.def.hurtbox) : null;
  }
  softBody(): boolean { return false; }
  bodySolid():boolean {return !this.dead&&(!this.apocalypse||this.apocalypse.model.phase<3&&this.apocalypse.model.mode!=='TRANSFORM')&&!['DYING','DONE','STAGGER'].includes(this.h);}
  get projectile(): boolean { return false; }

  // ---------------------------------------------------------------- tick
  /** Ondas de choque en vuelo (core/Shockwave.ts): siguen avanzando tras el golpe. */
  private readonly waveRunner = new ShockwaveRunner(this.world, this);

  tick(): void {
    this.savePrev();
    this.activeHit = null;
    this.extraHits = [];
    this.rig.tick();
    if (this.flash > 0) this.flash--;
    if (this.hitstop > 0) { this.hitstop--; this.jitter ^= 1; this.visual(); return; }
    this.sinceHit++;
    if (this.waveRunner.active) this.extraHits.push(...this.waveRunner.tick());
    if (this.invuln > 0 && this.h !== 'INTRO') this.invuln--;
    this.sincePoise++;
    if (!this.staggered && this.sincePoise > T.poiseRegenDelay) this.poise = Math.max(0, this.poise - T.poiseRegen);
    if (this.recoil > 0) this.recoil = this.recoil < 0.03 ? 0 : this.recoil * 0.84;
    if (this.x >= this.world.minX() - 60 && this.x <= this.world.maxX() + 60) this.boundsMargin = 0;
    if(!this.apocalypse?.model.vulnerable)this.faceTarget();
    if(this.apocalypse&&this.h!=='DYING'&&this.h!=='DONE'&&this.h!=='INTRO'&&this.h!=='TRANSITION'){
      if(this.apocalypse.tick()){
        this.phase=this.apocalypse.model.phase;
        // El setpiece toma el control desde IDLE o RECOVER. Si lo hace en plena
        // ventana de castigo, esa ventana se cierra: antes quedaba congelada
        // (×1.3 de daño, retroceso máximo y "¡ABIERTO!") durante todo el
        // lanzamiento de coches, unos 7 s.
        if(this.h==='RECOVER'){this.vulnerable=false;this.recoverT=0;this.to('IDLE');}
        this.state='POSITION';this.visual();return;
      }
    }
    // Interruptions and defeat must not strand the titan above the arena.
    if(this.z>0&&this.h!=='INTRO'&&!(this.h==='MOVE'&&this.mv?.leap)){
      this.vz-=2800/60;this.z=Math.max(0,this.z+this.vz/60);
      if(this.z===0){this.vz=0;this.world.emitWorld?.({kind:'DIVINE_LANDING',x:this.x,y:this.y,source:this,force:'DIVINE',mass:'GIANT',contact:'GROUND',radius:300});}
    }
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
    this.visual();
  }

  private to(h: HState): void { if(h!=='MOVE'&&h!=='CHARGE')this.productionFx.stop();this.h = h; this.hf = -1; }

  // ---------------------------------------------------------------- intro
  private tickIntro(): void {
    const w = this.world;
    if (this.introPhase === 0) {
      const previousZ = this.z;
      this.vz -= 2800 / 60; this.z += this.vz / 60;
      if (previousZ > 165 && this.z <= 165) {
        w.effects.dust(this.x, this.y, 4, 68);
        w.cam.hit(.8, 5, 0);
      }
      if (this.z <= 0) {
        this.z = 0; this.vz = 0; this.introPhase = 1; this.hf = 0;
        w.emitWorld?.({kind:'DIVINE_LANDING',x:this.x,y:this.y,source:this,force:'DIVINE',mass:'GIANT',contact:'GROUND',radius:500,cameraHandled:true,power:1.5});
        w.effects.shock(this.x, this.y, 1.35);
        w.effects.groundRing(this.x, this.y, 110, 210, 'earth');
        if (!w.hasMicroReactions) {
          w.effects.groundRing(this.x, this.y, 250, 380, 'earth');
          w.effects.dust(this.x, this.y, 12, 190);
        }
        w.cam.hit(10, 13, 0); w.sfx.play('bossIntro'); w.sfx.play('explode');
        this.hooks.onIntroLand?.();
      }
    } else if (this.hf > 150) { this.invuln = 0;   // pose + nombre + barra: ~2.5 s antes de pelear (intro total 3–6 s)
      this.thinkT = 30; this.state = 'POSITION'; this.to('IDLE'); }
  }

  /**
   * Pisada pesada en el contacto real del paso (cada media zancada): polvo, micro-
   * sacudida, golpe sordo y un FOOTSTEP de masa gigante para charcos y suelos. Solo
   * presentación: no cambia ataques, fases ni ventanas de daño.
   */
  private lastFoot = 0;
  private footfall(): void {
    // walk.stride = px POR FOTOGRAMA de animación: el ciclo completo es frames × stride
    // y cada pie apoya una vez por medio ciclo.
    const W = this.def.walk, half = (W.stride * W.frames.length) / 2, n = Math.floor(this.walkPhase / half);
    if (n === this.lastFoot || this.z > 0) return;
    this.lastFoot = n;
    const w = this.world, demon = this.phase === 2, fx = this.x + this.facing * 40;
    w.effects.dust(fx, this.y, demon ? 4 : 3, demon ? 90 : 70);
    w.cam.hit(demon ? 0.8 : 0.5, 4, 0);
    w.sfx.playDetail?.('landHeavy', demon ? 0.3 : 0.22);
    w.emitWorld?.({ kind: 'FOOTSTEP', x: fx, y: this.y, source: this, mass: 'GIANT', force: demon ? 'HEAVY' : 'MEDIUM', contact: 'GROUND', radius: 160, cameraHandled: true } as never);
  }

  // ---------------------------------------------------------------- IDLE: acercarse y decidir
  private tickIdle(): void {
    const dx = Math.abs(this.target.x - this.x), dy = Math.abs(this.target.y - this.y);
    this.state = 'POSITION';
    if (this.phase2Pending) { this.to('TRANSITION'); return; }
    const want = dx > 480 ? this.target.x - this.facing * 300 : this.target.x - this.facing * 180;
    this.vx = approach(this.vx, Math.abs(want - this.x) < 12 ? 0 : Math.sign(want - this.x) * this.spd, 1800 / 60);
    this.vy = approach(this.vy, Math.abs(this.target.y - this.y) < 8 ? 0 : Math.sign(this.target.y - this.y) * this.def.speedY, 1800 / 60);
    this.move(1 / 60);
    this.walkPhase += Math.hypot(this.vx, this.vy) / 60;
    this.footfall();
    if (--this.thinkT > 0) return;
    if (dx > 560 || dy < 70) this.choose(dx, dy);
  }

  private pick(weights: [string, number][]): string {
    return chooseBossAttack(weights,this.recent);
  }

  private choose(dx: number, dy: number): void {
    if(!this.director.reserveBoss()){this.thinkT=8;return;}
    const p2 = this.phase === 2;
    let id: string;
    const authored = p2 && !this.apocalypse ? 'herculesAbyss' : 'herculesRend';
    const extra: [string, number][] = this.labTecnicas.includes(authored) ? [[authored, 3]] : [];
    if (dx < 200 && dy < 70) id = this.pick([['grab', 3], [p2 ? 'combo4' : 'combo', 3], ['punch', 1], [p2 ? 'slam2' : 'slam', 2], ...extra]);
    else if (dx < 400 && dy < 80) id = this.pick([[p2 ? 'combo4' : 'combo', 3], [p2 ? 'slam2' : 'slam', 3], ['punch', 2], ['charge', p2 ? 2 : 1], ...extra]);
    // LEJOS: antes sólo existía la embestida; ahora el titán también parte el suelo
    // y manda una onda, que es lo que castiga al jugador que mantiene la distancia.
    else if (dx < 620) id = this.pick([['charge', 4], ['punch', 2], [p2 ? 'slam2' : 'slam', 1], [p2 ? 'abyssWave' : 'titanQuake', 2]]);
    else id = this.pick([['charge', 3], [p2 ? 'abyssWave' : 'titanQuake', 3]]);
    if(!p2&&dx<450&&dy<80&&this.recent[this.recent.length-1]!=='breaker'&&Math.random()<.22)id='breaker';
    if(p2&&dx<900&&dy<100&&this.recent[this.recent.length-1]!=='abyssFault'&&Math.random()<.3)id='abyssFault';
    if(p2&&dx>280&&dx<850&&dy<80&&this.recent[this.recent.length-1]!=='titanDescent'&&Math.random()<.24)id='titanDescent';
    this.recent.push(id); if (this.recent.length > BOSS_DECISION.recentAttackMemory) this.recent.shift();
    if (id === 'charge') { this.chained = false; this.startCharge(); return; }
    this.mv = H_MOVES[id];
    this.leapLandedAt=-1;
    this.state = 'ATTACK';
    this.vx = 0; this.vy = 0;
    this.to('MOVE');
  }

  // ---------------------------------------------------------------- movimientos con ventanas de golpe
  private tickMove(): void {
    const M = this.mv!, f = this.hf, w = this.world;
    if(M.leap){
      if(f<M.leap.at){
        if(f===M.tellAt){w.effects.tell(this.x,this.y-400);w.sfx.play('tell');w.emitWorld?.({kind:'BOSS_CHARGE',x:this.x,y:this.y,source:this,force:'HEAVY',radius:300});}
        this.vx=this.vy=0;return;
      }
      if(f===M.leap.at){this.vz=M.leap.vz;this.vx=this.facing*M.leap.travel;this.hitList.clear();this.connected=false;w.effects.dust(this.x,this.y,4,80);w.cam.hit(.8,4,0);}
      if(this.leapLandedAt<0){
        this.vz-=2800/60;this.z+=this.vz/60;this.move_();
        if(this.z>0)return;
        this.z=this.vz=0;this.vx=0;this.leapLandedAt=f;
      }
    }
    const actionFrame=M.leap?f-this.leapLandedAt:f;
    this.vx = approach(this.vx, 0, 2600 / 60); this.vy = approach(this.vy, 0, 2600 / 60);
    if (f === 0) { this.hitList.clear(); this.connected = false; }
    if (!M.leap&&f < (M.hits[0].at - 8)) this.faceTarget();
    if (!M.leap&&f === M.tellAt) {
      this.visual();this.productionFx.charge(Math.max(1,M.hits[0].at-f));
      w.effects.tell(this.x + this.facing * 60, this.y - this.def.hurtbox.h - 10); w.sfx.play('tell');
      w.effects.tintGlow(this.x + this.facing * 90, this.y - 250, 300, 0xff9040, 360, 0.4, this.y + 2);
    }
    // ondas de choque: nacen en el cráter (bajo el titán), no delante
    for (const v of M.wave ?? []) if (actionFrame === v.at) this.waveRunner.spawn(v, this.x, this.y, this.facing);
    for (const h of M.hits) {
      if (actionFrame === h.at) {
        this.visual();if(h.fx)this.productionFx.endCharge();else this.productionFx.release('normal',h.dur);
        this.hitList.clear();
        if (h.lunge) this.vx = this.facing * h.lunge;
        w.sfx.play(h.fx?'herculesSlam':'whoosh_heavy');
        // Una familia animada POR TECNICA: el descenso, el quebrantador y la
        // fractura no comparten dibujo porque no son el mismo golpe. Nace en
        // el frame de contacto (h.at), no al empezar el movimiento, para que
        // el efecto y el dano ocurran a la vez.
        const famH = FX_HERCULES[M.id];
        if (famH && w.fx?.disponible(famH)&&(FX[famH]?.anchor==='ground'||!this.productionFx.available())) {
          const suelo = FX[famH]?.anchor === 'ground';
          const cx = this.x + this.facing * (h.box.x+h.box.w/2);
          w.fx.play(famH, cx, suelo ? this.y : this.y - 220,
            { facing: this.facing, depth: this.y - 2, scale: suelo?h.box.w/520:1 });
        }
        if (h.fx) {
          const big = h.fx === 'groundBig';
          const center=this.x+this.facing*(h.groundWave?h.box.x+h.box.w/2:big?0:150);
          w.emitWorld?.({kind:M.leap?'DIVINE_LANDING':'GROUND_IMPACT',x:center,y:this.y,source:this,force:big?'DIVINE':'MASSIVE',mass:'GIANT',contact:'GROUND',radius:big?360:180,power:big?1.6:1.2,cameraHandled:true});
          w.effects.shock(center, this.y, big ? 1.7 : 1.0);
          if(!w.hasMicroReactions){w.effects.groundRing(center, this.y, h.groundWave?h.box.w/2:big ? 360 : 180, 520, 'earth');
          w.effects.dust(h.groundWave?center:this.x+this.facing*100, this.y, big ? 12 : 7, big ? 200 : 120);}
          if(h.groundWave)w.effects.tintGlow(center,this.y-30,h.box.w,0xa3222d,280,.45,this.y+2);
          w.cam.hit(big ? 12 : 7, big ? 16 : 10, 0);
          w.sfx.play('thud');
          if(!w.hasMicroReactions)this.debris(big ? 10 : 5);
        }
      }
      if (actionFrame >= h.at && actionFrame < h.at + h.dur) {
        const box = this.toWorld(h.box);
        const hit: HitData = {
          damage: h.dmg, hitstun: h.stun, hitstop: h.hitstop, knockbackX: h.kbX, knockbackY: h.kbY, knockdown: h.knockdown, level: h.level,
          shake: { amp: h.shake[0], frames: h.shake[1] }, dir: this.facing, px: h.groundWave?(box.x0+box.x1)/2:h.radial ? this.x : (this.facing > 0 ? box.x1 - 30 : box.x0 + 30), py: (box.b + box.t) / 2,
          attackId: `HERCULES_${M.id}_${h.at}`, radial: h.radial,
        };
        this.activeHit = { box, hit };
      }
    }
    this.move_();
    const total = Math.round(M.total * this.recMul) ;
    const endAt = M.hits[M.hits.length - 1].at + 4 > total ? M.total : Math.max(M.hits[M.hits.length - 1].at + 14, total);
    if (actionFrame >= endAt) {
      this.recoverT = Math.round((this.connected ? 6 : M.whiffPunish) * this.recMul);
      this.vulnerable = !this.connected && M.whiffPunish > 0;
      this.thinkT = Math.round(rnd(T.think[0], T.think[0] + 22) * (this.phase === 2 ? T.think[1] / T.think[0] : 1));
      this.state = 'POSITION';
      this.to('RECOVER');
    }
  }
  private move_(): void { this.move(1 / 60); }

  // ---------------------------------------------------------------- carga
  private startCharge(): void {
    this.world.sfx.play('herculesRoar');
    this.state = 'ATTACK';
    this.chargeLeft = 52; this.chargeHit = false;
    this.mv = null;
    this.to('CHARGE');
  }
  private tickCharge(): void {
    const w = this.world, f = this.hf;
    const wind = this.chained ? 18 : 34;
    if (f < wind) {
      this.vx = approach(this.vx, 0, 3000 / 60); this.vy = approach(this.vy, 0, 3000 / 60);
      if (f < wind - 10) this.faceTarget();
      if (f === Math.floor(wind / 2)) { w.effects.tell(this.x + this.facing * 60, this.y - this.def.hurtbox.h - 10); w.sfx.play('tell'); w.sfx.play('whoosh_heavy'); }
      if (f % 6 === 0) w.effects.dust(this.x - this.facing * 40, this.y, 2, 60);
      this.move_();
      return;
    }
    if (f === wind) { this.visual();this.productionFx.release('normal',this.chargeLeft);this.hitList.clear(); w.sfx.play('whoosh_heavy'); }
    this.vx = this.facing * T.chargeSpeed[this.phase - 1];
    this.vy = approach(this.vy, Math.sign(this.target.y - this.y) * 90, 1400 / 60);
    const box = this.toWorld({ x: -20, w: 300, y: 10, h: 330 });
    this.activeHit = { box, hit: {
      damage: 16, hitstun: 32, hitstop: 8, knockbackX: 760, knockbackY: 180, knockdown: true, level: 'heavy', shake: { amp: 10, frames: 12 },
      dir: this.facing, px: this.facing > 0 ? box.x1 - 20 : box.x0 + 20, py: 160, attackId: 'HERCULES_CHARGE',
    } };
    if (f % 4 === 0) w.effects.dust(this.x - this.facing * 60, this.y, 2, 90);
    if(f%18===0)w.cam.hit(1.2,4,0);
    this.move_();
    if (--this.chargeLeft <= 0 || this.connected) {
      // fallo o impacto: ventana de castigo (más corta si conectó). Fase 2 puede encadenar otra carga
      this.vx *= 0.3;
      if (this.phase === 2 && !this.chained && !this.connected && Math.random() < 0.6) { this.chained = true; this.chargeLeft = 52; this.to('CHARGE'); return; }
      this.recoverT = this.connected ? 18 : Math.round(62 * this.recMul);
      this.vulnerable = !this.connected;
      this.thinkT = 30; this.state = 'POSITION';
      this.to('RECOVER');
    }
  }
  protected onWall(side: 1 | -1, speed: number): void {
    if (this.h !== 'CHARGE' || speed < 400) return;
    // se estrella contra el borde: aturdido y expuesto
    const w = this.world;
    w.effects.wallImpact(this.x + side * 40, this.y, 120, side); w.cam.hit(13, 16, -side); w.sfx.play('wall');
    w.emitWorld?.({kind:'WALL_IMPACT',x:this.x+side*40,y:this.y,contactHeight:120,contact:'WALL',source:this,force:'MASSIVE',radius:260,cameraHandled:true});
    this.debris(6);
    this.vx = 0; this.recoverT = 80; this.vulnerable = true; this.thinkT = 40; this.state = 'POSITION';
    this.to('RECOVER');
  }

  onHitConnected(v: Fighter, h: HitData): void { super.onHitConnected(v,h); }

  private tickRecover(): void {
    this.vx = approach(this.vx, 0, 2400 / 60); this.vy = approach(this.vy, 0, 2400 / 60);
    this.move_();
    if (this.hf === 0 && this.vulnerable) this.world.effects.damageText(this.x, this.y - this.def.hurtbox.h * this.def.bodyScale! - 10, '¡ABIERTO!', '#9fffb0');
    if (--this.recoverT <= 0) { this.vulnerable = false; this.to('IDLE'); }
  }

  // ---------------------------------------------------------------- stagger
  private enterStagger(): void {
    this.apocalypse?.model.cancelCarry();
    const w = this.world;
    this.staggered = true; this.vulnerable = true; this.poise = this.poiseMax;
    this.vx = 0; this.vy = 0; this.activeHit = null;
    this.resists++; this.poiseMax = Math.min(T.poiseCap, T.poiseMax + this.resists * T.poiseGainPerResist);
    this.state = 'POSITION';
    this.hitstop = 12;
    w.effects.damageText(this.x, this.y - 560, '¡STAGGER!', '#ffe14d');
    w.effects.shock(this.x, this.y, 1.1); w.cam.hit(8, 12, 0); w.sfx.play('wall');
    this.to('STAGGER');
  }
  private tickStagger(): void {
    this.vx = approach(this.vx, 0, 1800 / 60);
    this.move_();
    if (this.hf % 14 === 0) this.world.effects.dust(this.x, this.y, 1, 50);
    if (this.hf >= T.staggerFrames) {
      if(!this.director.reserveBoss())return;
      this.staggered = false; this.vulnerable = false; this.poise = 0; this.sincePoise = 0;
      this.invuln = T.postStaggerInvuln;
      // escape defensivo moderado: empujón que aparta al jugador (no hace stun-lock imposible)
      this.mv = H_MOVES.shove; this.state = 'ATTACK'; this.to('MOVE');
    }
  }

  // ---------------------------------------------------------------- fase 2
  private tickTransition(): void {
    const w = this.world, f = this.hf;
    this.vx = 0; this.vy = 0; this.activeHit = null; this.state = 'POSITION';
    this.invuln = 5;
    if (f === 0) { w.emitWorld?.({kind:'BOSS_PHASE',x:this.x,y:this.y,source:this,phase:2,power:1.6,radius:750});this.world.freezeEnemies(0); w.sfx.play('herculesDemon'); w.effects.damageText(this.x, this.y - 600, this.apocalypse?'¡FURIA DIVINA!':'¡FORMA DEMONÍACA!', '#ff7a5a'); this.hooks.onPhase2?.();
      // La furia se PEGA al titan y respira durante la transformacion, en vez
      // de ser un destello suelto en mitad de la pantalla.
      if (w.fx?.disponible(FX_HERCULES_FASE)) w.fx.attach(FX_HERCULES_FASE, this, { anchor: 'chest', depth: this.y + 8, maxLoops: 4, scale: 1.5 }); }
    if (f % 10 === 0 && f < 70) { w.cam.hit(5, 10, 0); w.effects.tintGlow(this.x, this.y - 200, 260 + f * 3, 0xff5a30, 420, 0.3, this.y + 2); w.effects.dust(this.x, this.y, 3, 120); }
    if (f === 60) {
      if(!this.apocalypse)this.callAbyss();
      const box: Box = { x0: this.x - 520, x1: this.x + 520, b: 0, t: 520 };
      this.activeHit = { box, hit: { damage: 5, hitstun: 24, hitstop: 8, knockbackX: 760, knockbackY: 0, knockdown: true, level: 'heavy', shake: { amp: 12, frames: 14 }, dir: this.facing, px: this.x, py: 150, attackId: 'HERCULES_ROAR', radial: true } };
      this.hitList.clear();
      w.effects.shock(this.x, this.y, 2.2); w.effects.groundRing(this.x, this.y, 460, 700, 'earth'); w.cam.hit(16, 20, 0);
    }
    if (f >= T.transitionFrames) {
      this.phase = 2; this.phase2Pending = false; this.poise = 0; this.invuln = 20; this.thinkT = 20; this.to('IDLE');
    }
  }

  /** One invocation per fight; no extra waves or unlimited farming. */
  private callAbyss():void {
    if(this.summonsUsed)return;this.summonsUsed=true;
    for(const [i,def] of [WIDOW,JAILER].entries()){
      const x=Math.max(this.world.minX()+100,Math.min(this.world.maxX()-100,this.x+(i===0?-280:280)));
      const e=new Enemy(this.world,this.target,this.director,def,this.frames,x,Fighter.clampFloor(this.y+(i===0?-40:40)));
      e.hp=e.maxHp=Math.round(def.hp*.6);e.cooldown=80;e.invuln=20;
      this.world.fighters.push(e);this.summoned.push(e);
      this.world.effects.dust(x,e.y,8,90);
    }
    this.world.effects.damageText(this.x,this.y-550,'LLAMADO DEL ABISMO','#e86068');
  }

  // ---------------------------------------------------------------- daño
  receiveHit(h: HitData, _from: Fighter): boolean {
    if (!this.canBeHit()) return false;
    const w = this.world;
    let dmg = h.damage * T.damageMul * (this.vulnerable ? T.vulnerableMul : 1);
    dmg = Math.max(1, Math.round(dmg));
    const oldHp=this.hp;
    this.hp = Math.max(0, this.hp - dmg);
    // A powerful super cannot jump over a required phase or kill the god before the new form.
    if(this.apocalypse&&this.phase===1&&oldHp>this.maxHp*.65)this.hp=Math.max(this.maxHp*.65,this.hp);
    if(this.apocalypse&&this.phase<3&&oldHp>this.maxHp*.3)this.hp=Math.max(this.maxHp*.3,this.hp);
    if(this.apocalypse&&this.phase===3&&this.apocalypse.model.mode!=='PURSUIT')this.hp=Math.max(this.maxHp*.1,this.hp);
    this.hitstop = Math.min(h.level === 'light' ? 3 : 6, 8);
    this.flash = 3; this.sinceHit = 0;
    w.effects.damageText(this.x, this.y - this.def.hurtbox.h * 1.42 - 20, `${dmg}`, this.vulnerable ? '#9fffb0' : '#ffe14d');
    // poise
    if (!this.staggered) {
      this.poise = Math.min(this.poiseMax, this.poise + T.poise[h.level]);
      this.sincePoise = 0;
    }
    this.recoil = this.vulnerable ? 0.9 : h.level === 'light' ? 0.15 : 0.35;
    this.vx += h.dir * (this.staggered ? 90 : 25);
    if(this.apocalypse&&this.phase===2&&this.hp<=this.maxHp*.3){
      this.waveRunner.clear();this.productionFx.stop();this.extraHits=[];this.activeHit=null;this.hitList.clear();this.staggered=false;this.vulnerable=false;this.h='IDLE';this.hf=0;this.apocalypse.model.beginTransformation();return true;
    }
    if(this.apocalypse&&this.phase===3&&this.hp<=this.maxHp*.1&&this.apocalypse.model.mode!=='PURSUIT'){
      this.waveRunner.clear();this.productionFx.stop();this.extraHits=[];this.activeHit=null;this.hitList.clear();this.staggered=false;this.vulnerable=false;this.h='IDLE';this.hf=0;this.apocalypse.beginPursuit();return true;
    }
    if (this.hp <= 0) { this.startDying(); return true; }
    if (!this.phase2Pending && this.phase === 1 && this.hp <= this.maxHp * (this.apocalypse ? .65 : T.phase2At)) this.phase2Pending = true;
    if (this.phase2Pending && (this.h === 'IDLE' || this.h === 'RECOVER')) { this.vulnerable = false; this.to('TRANSITION'); return true; }
    if (!this.staggered && this.poise >= this.poiseMax && (this.h === 'IDLE' || this.h === 'RECOVER' || this.h === 'MOVE' || this.h === 'CHARGE')) this.enterStagger();
    return true;
  }

  // ---------------------------------------------------------------- derrota
  private startDying(): void {
    this.apocalypse?.model.defeat();
    for(const e of this.summoned){if(!e.removeMe){e.dead=true;e.state='DEAD';e.activeHit=null;e.removeMe=true;this.director.release(e);this.world.effects.dust(e.x,e.y,6,80)}}
    this.summoned=[];
    this.world.freezeEnemies(0);
    this.h = 'DYING'; this.hf = -1; this.staggered = false; this.vulnerable = false; this.state = 'POSITION';
    this.activeHit = null; this.hitstop = 26; this.vx = -this.facing * 60;
    this.hooks.onDyingStart?.();
  }
  /** Only collision-checked projectiles from the vehicle segment reach this final health band. */
  receivePursuitDamage(damage:number):void {
    if(!this.apocalypse||this.apocalypse.model.mode!=='PURSUIT'||this.hp<=0)return;
    this.hp=Math.max(0,this.hp-Math.max(0,damage));this.flash=3;
    if(this.hp===0)this.startDying();
  }
  private tickDying(): void {
    const w = this.world, f = this.hf;
    this.activeHit = null; this.vy = 0;
    this.vx = approach(this.vx, 0, 400 / 60); this.move_();
    if (f < 60 && f % 9 === 0) { w.cam.hit(4, 8, 0); w.effects.damageText(this.x + rnd(-60, 60), this.y - rnd(200, 520), '', '#fff'); w.effects.dust(this.x, this.y, 2, 80); w.effects.tintGlow(this.x + rnd(-60, 60), this.y - rnd(100, 420), 150, 0xff9040, 260, 0.35, this.y + 3); }
    if (f === 100) { // caída
      w.effects.shock(this.x, this.y, 2.2); w.effects.groundRing(this.x, this.y, 420, 720, 'earth'); w.effects.dust(this.x, this.y, 16, 260);
      w.cam.hit(16, 22, 0); w.sfx.play('explode'); w.sfx.play('thud'); this.debris(12);
    }
    if (f === 100 + 110) { this.dead = true; this.defeated = true; this.state = 'DEAD'; this.fade = 70; this.h = 'DONE'; this.hooks.onDefeated?.(); }
  }

  private debris(n: number): void {
    const P = this.world.effects.parts;
    for (let i = 0; i < n; i++) P.emit({ tex: 'fx_px', x: this.x + this.facing * 90 + rnd(-90, 90), y: this.y - 10, vx: rnd(-320, 320), vy: -rnd(260, 680), grav: 1500, ms: 900, w: Phaser.Math.Between(6, 14), h: Phaser.Math.Between(5, 10), a0: 1, a1: 0, tint: [0x4a4048, 0x6a5a58, 0x2a2428][i % 3], depth: 9300, rot: rnd(0, 3), spin: rnd(-8, 8),category:'debris',priority:'NORMAL' });
  }

  // ---------------------------------------------------------------- visual
  protected visual(): void {
    const D = this.def;
    const fx = newFx();
    const special=this.apocalypse?.frame();
    const art=special?apocalypseFrame(this.h==='DYING'?(this.hf<100?'giant_dying':'giant_death'):special):undefined;
    if(art){
      this.rig.setFrame(art.tex,art,this.apocalypse?.model.mode==='TRANSFORM'?8:0);this.frameId=art.tex;
      if(this.flash>0)fx.tint=0xffffff;
      if(this.h==='DONE')fx.alpha=this.fade%6<3?.4:1;
      this.fx=fx;return;
    }
    const demonic=!this.apocalypse&&(this.phase===2||(this.h==='TRANSITION'&&this.hf>=61));
    const authoredContact = this.advancingMove && this.mv && hasDivineBossMove(this.mv.id);
    const reel=ownBossPose(D.id,this.h,this.hf-(authoredContact?0:1),Math.hypot(this.vx,this.vy)>14,this.walkPhase,D.walk.stride,this.mv??null,!!this.vulnerable,T.staggerFrames,this.chained?18:34,T.transitionFrames,this.z>0,demonic,this.leapLandedAt);
    const reaction=this.h==='STAGGER'&&this.hf<10?'impact':
      this.h==='STAGGER'&&this.hf>=T.staggerFrames-12||this.h==='RECOVER'&&this.vulnerable?'recover':undefined;
    const authored=reaction?`b3_hercules_${demonic?'demon':'human'}_${reaction}`:undefined;
    const own=authored&&this.frames[authored]&&this.world.scene.textures.exists(this.frames[authored].tex)?authored:reel;
    if(own){
      if(this.flash>0)fx.tint=0xffffff;
      if(this.h==='DONE')fx.alpha=this.fade%6<3?.4:1;
      this.rig.setFrame(own,this.frames[own],0);this.frameId=own;this.fx=fx;return;
    }
    let id = D.idle;
    const move = (this.vx !== 0 || this.vy !== 0) && Math.hypot(this.vx, this.vy) > 14;
    switch (this.h) {
      case 'INTRO': id = this.introPhase === 0 ? D.attack.poses[3][1] : this.hf < 40 ? D.attack.poses[2][1] : D.idle; if (this.introPhase === 1 && this.hf < 40) fx.rot = -3; break;
      case 'IDLE': if (move) id = D.walk.frames[Math.floor(this.walkPhase / D.walk.stride) % D.walk.frames.length]; break;
      case 'MOVE': { const M = this.mv!; for (const [from, pose] of M.poses) if (this.hf >= from) id = pose; break; }
      case 'CHARGE': id = this.hf < (this.chained ? 18 : 34) ? D.attack.poses[0][1] : D.attack.poses[3][1]; fx.rot = this.hf >= (this.chained ? 18 : 34) ? 8 : 0; break;
      case 'RECOVER': id = this.vulnerable ? D.hit.frames[1] : D.idle; if (this.vulnerable) fx.rot = 4; break;
      case 'STAGGER': id = D.hit.frames[this.hf < 8 ? 1 : 3]; fx.rot = -6 - Math.sin(this.hf / 5) * 2; fx.oy = 4; break;
      case 'TRANSITION': id = this.hf < 60 ? D.attack.poses[1][1] : D.attack.poses[3][1]; fx.rot = this.hf < 60 ? -4 : 0; break;
      case 'DYING': {
        const f = this.hf;
        id = D.hit.frames[f < 60 ? 2 : 3];
        if (f < 60) { fx.rot = -4 + Math.sin(f / 2) * 3; fx.ox = Math.sin(f * 1.3) * 5; }
        else if (f < 100) { fx.rot = -14 * easeOut((f - 60) / 40); fx.ox = -10; }
        else { fx.rot = -14 - 76 * easeOut((f - 100) / 12); fx.groundContact = this.z === 0; }
        break;
      }
      case 'DONE': id = D.hit.frames[3]; fx.rot = -90; fx.groundContact = true; fx.alpha = this.fade % 6 < 3 ? 0.4 : 1; break;
    }
    if (this.recoil > 0) fx.ox -= this.recoil * 10;
    if (this.flash > 0) fx.tint = 0xffffff;
    else if (this.phase === 2 || this.h === 'TRANSITION') fx.mul = this.h === 'TRANSITION' && this.hf % 8 < 4 ? 0xffffff : 0xff9a80;
    else if (D.tint !== undefined) fx.mul = D.tint;
    if (this.staggered && this.hf % 10 < 5) fx.mul = 0xbfd8ff;
    const def = this.frames[id];
    this.rig.setFrame(id, def, id === this.frameId ? 0 : this.h === 'MOVE' ? 0 : 1, false, D.bodyScale);
    this.frameId = id;
    this.fx = fx;
  }

  debugLines(): string[] { return [`HÉRCULES ${this.h} f${this.hf} fase ${this.phase} hp ${this.hp} poise ${Math.round(this.poise)}/${this.poiseMax}${this.vulnerable ? ' VULN' : ''}`]; }
}
