import type { WaveElement } from '../core/Effects';
import { CONTROLS } from '../config/controls';
import { ActiveHit, Fighter, WorldCtx } from '../core/Fighter';
import { InputManager } from '../core/InputManager';
import { FEEL, KIBA, TICK } from '../config/gameConfig';
import { FEEDBACK, flashFrames, knockbackScale } from '../config/feedback';
import { FrameDef, IDLE_FRAMES, IDLE_FRAME_DUR, KIBA_HURTBOX, tlPick, WALK_FRAMES } from '../config/kibaFrames';
import { FORMS, FormDef, FormId, KD, TRANSFORM, WOLF_ATTACKS, WOLF_HURTBOX, WOLF_POWER } from '../config/forms';
import { ATTACKS, AttackDefinition, attackTotal } from '../config/kibaMoves';
import { Box, HitData, KibaState, RelBox } from '../config/types';
import { newFx } from '../core/SpriteRig';
import { COMBAT, victimHitstop } from '../core/combatPhysics';
import { bus } from '../ui/debugBus';
import { HitSpec, METER, MOVES, MoveDef, MoveId, MoveHost, RD } from './KibaSpecials';
import { TECH_MOVES, canGrabSomething, liftablePropFor, residualCrackle } from './Techs';
import { celAnchor, divineReactionPose, paintedTiming, poseAt, poseInPhase, transformationPose } from '../vividity/art';
import { kibaPhase2Enabled, kibaPhase2Pose, playKibaPhase2Fx } from '../vividity/kibaPhase2';
import { phase4PunchCharge, phase4PunchSwing } from '../vfx/Phase4Fx';
import { energyEffect, energySparks, energySweep, powerAnchor, rgbEnergy } from '../vfx/ReactiveEnergy';
import { vividity } from '../vividity/progress';
import { CRESTS } from '../vividity/glyphs';
import { skillById, STYLES, type Slot, type Style } from '../vividity/tree';
import { STORM_MAX, STORM_MOVES, STORM_TICKS, VIVID_COOLDOWN, VIVID_LAUNCH_WINDOWS, VIVID_MOVES, moveId, styleAir, styleAttacks, type VividMoveId } from '../vividity/moves';
import type { PoseFx, TechSet } from '../config/techs';
import type { Action } from '../config/controls';
import { WeaponSprite } from './Weapon';
import { WEAPONS, WeaponId } from '../data/weapons';
import { MOVE_ACTIVATION_AUDIO } from '../config/audioEvents';
import { difficulty } from '../arcade/difficulty';
import { SOREN_MOVES } from './SorenSpecials';
import {hasSorenArt,sorenFrame,sorenPose,SOREN_ART} from '../config/sorenArt';
import { Projectile } from './Projectile';
import { LUNA_MOVES } from './LunaSpecials';
import { AZAEL_MOVES } from './AzaelSpecials';
import {productionFrame} from '../config/productionPlayables';
import {productionPlayableReady} from '../config/productionAvailability';
import { CHARACTERS, CharacterConfig, CharId, KIBA_CONFIG, KoSet, WOLF_KO } from '../config/characters';
import { KIBA_ART, canonicalPose } from '../config/kibaCanonical';
import { kibaRunPose } from '../config/kibaRunCycle';
import { COMBAT_ART } from '../config/combatExpansion';
import { combatProg } from '../progression/combat';
import { WOLF_MOVES } from './WolfSpecials';
import {socketMundo} from '../core/Sockets';

// ---------------------------------------------------------------------
//  Tabla de transiciones permitidas. Cualquier cambio que no esté aquí se
//  rechaza (evita: andar durante HIT, atacar en frames de daño, saltar desde
//  estados donde no corresponde...). Los estados "futuros" ya tienen hueco.
// ---------------------------------------------------------------------
const HURT: KibaState[] = ['HIT', 'HEAVY_HIT', 'KNOCKBACK'];
const GROUND_OUT: KibaState[] = ['WALK', 'IDLE', 'JUMP_START', 'ATTACK_1', ...HURT, 'DEAD'];
const MOVE_IN: KibaState[] = ['SPECIAL', 'SUPER'];
const TRANSITIONS: Record<KibaState, KibaState[]> = {
  IDLE: [...GROUND_OUT, 'RUN', 'DASH', 'HEAVY_ATTACK', 'GRAB', 'TRANSFORM', ...MOVE_IN],
  WALK: [...GROUND_OUT, 'RUN', 'DASH', 'HEAVY_ATTACK', 'GRAB', 'TRANSFORM', ...MOVE_IN],
  RUN: ['WALK', 'IDLE', 'JUMP_START', 'ATTACK_1', 'HEAVY_ATTACK', 'DASH', ...MOVE_IN, ...HURT, 'DEAD'],
  DASH: ['IDLE', 'WALK', 'RUN', 'ATTACK_1', ...HURT, 'DEAD'],
  JUMP_START: ['JUMP', 'SPECIAL', ...HURT, 'DEAD'],
  JUMP: ['FALL', 'AIR_ATTACK', 'AIR_SPECIAL', ...HURT, 'DEAD'],
  FALL: ['LAND', 'AIR_ATTACK', 'AIR_SPECIAL', ...HURT, 'DEAD'],
  LAND: ['IDLE', 'WALK', 'JUMP_START', 'ATTACK_1', ...MOVE_IN, ...HURT, 'DEAD'],
  ATTACK_1: ['ATTACK_2', 'IDLE', 'WALK', 'JUMP_START', ...MOVE_IN, ...HURT, 'DEAD'],
  ATTACK_2: ['ATTACK_3', 'IDLE', 'WALK', 'JUMP_START', ...MOVE_IN, ...HURT, 'DEAD'],
  ATTACK_3: ['ATTACK_4', 'IDLE', 'WALK', 'JUMP_START', ...MOVE_IN, ...HURT, 'DEAD'],
  ATTACK_4: ['ATTACK_5', 'IDLE', 'WALK', 'JUMP_START', ...MOVE_IN, ...HURT, 'DEAD'],
  ATTACK_5: ['IDLE', 'WALK', 'JUMP_START', ...MOVE_IN, ...HURT, 'DEAD'],
  HEAVY_ATTACK: ['IDLE', 'WALK', ...HURT, 'DEAD'],
  AIR_ATTACK: ['FALL', 'LAND', ...HURT, 'DEAD'],
  HIT: ['IDLE', 'WALK', 'HIT', 'HEAVY_HIT', 'KNOCKBACK', 'DEAD'],
  HEAVY_HIT: ['IDLE', 'WALK', 'HIT', 'HEAVY_HIT', 'KNOCKBACK', 'DEAD'],
  KNOCKBACK: ['KNOCKDOWN', 'DEAD'],
  KNOCKDOWN: ['GROUND', 'DEAD'],
  GROUND: ['GET_UP', 'DEAD'],
  GET_UP: ['IDLE', 'WALK', 'HIT', 'HEAVY_HIT', 'KNOCKBACK', 'DEAD'],
  TRANSFORM: ['IDLE', 'WALK', 'ATTACK_1', 'JUMP_START', 'DEAD'],
  GRAB: ['IDLE', ...HURT, 'DEAD'],
  SPECIAL: ['IDLE', 'WALK', 'JUMP_START', 'JUMP', 'ATTACK_1', ...HURT, 'DEAD'],
  AIR_SPECIAL: ['IDLE', 'WALK', 'LAND', 'AIR_SPECIAL', 'JUMP_START', ...HURT, 'DEAD'],
  SUPER: ['SUPER_RECOVERY', 'DEAD'],
  SUPER_RECOVERY: ['IDLE', 'WALK', ...HURT, 'DEAD'],
  ULTIMATE: ['IDLE', 'DEAD'],
  DEAD: [],
};

/** Estados con comportamiento implementado en esta iteración. */
const IMPLEMENTED = new Set<KibaState>([
  'IDLE', 'WALK', 'JUMP_START', 'JUMP', 'FALL', 'LAND',
  'ATTACK_1', 'ATTACK_2', 'ATTACK_3', 'ATTACK_4', 'ATTACK_5', 'HIT', 'DEAD',
  'HEAVY_HIT', 'KNOCKBACK', 'KNOCKDOWN', 'GROUND', 'GET_UP', 'TRANSFORM',
  'SPECIAL', 'AIR_SPECIAL', 'SUPER', 'SUPER_RECOVERY', 'RUN', 'DASH',
]);

const approach = (v: number, target: number, d: number) => (v < target ? Math.min(target, v + d) : Math.max(target, v - d));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeInOut = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const isAttack = (s: KibaState) => s.startsWith('ATTACK_');
const isKo = (s: KibaState) => s === 'KNOCKBACK' || s === 'KNOCKDOWN' || s === 'GROUND' || s === 'GET_UP';
const isMoveState = (s: KibaState) => s === 'SPECIAL' || s === 'AIR_SPECIAL' || s === 'SUPER';

/** Técnicas de Kiba que dejan electricidad residual en la mano al terminar. */
const ELECTRIC_MOVES = /^(FLASH_FANG|THUNDER|VOLT|RAIJIN|LAUNCHER|AIR_STORM|AIR_KICK|LIGHTNING|WRATH)/;
const PHASE4_SPECIAL = /^(?:FLASH_FANG|THUNDER_RISING|VOLT_BREAKER|RAIJIN|LIGHTNING|WRATH|VV_(?:flashAir|thunderfall|arc|coil|chain|divine|stormSurge|edict|horizon|cataclysm|heaven))/i;

export class Kiba extends Fighter implements MoveHost {
  state: KibaState = 'IDLE';
  prevState: KibaState = 'IDLE';
  stateFrame = 0;
  attack: AttackDefinition | null = null;
  atkFrame = 0;
  comboIndex = 0;
  hitstunLeft = 0;
  hitFlash = 0;
  walkPhase = 0;
  private runHurtboxPose?: string;
  private turnPoseTicks = 0;
  private sidestepCooldown = 0;
  private sidestepDirection = 1;
  idleTick = 0;
  frameId = 'idle_1';
  warnings = 0;
  lastRejected = '';
  // --- especiales / supers
  energy: number = METER.energyMax;
  superMeter = 0;
  curMove: MoveDef | null = null;
  recMove: MoveDef | null = null;
  mf = 0; // frame dentro del movimiento
  md: MoveHost['md'] = {};
  hidden = false;
  mountedPresentation = false;
  attackConnected = false;
  // --- personaje (config compartida) y formas
  cfg: CharacterConfig = KIBA_CONFIG;
  victims: Fighter[] = [];
  formId: FormId = 'HUMAN';
  form: FormDef = FORMS.HUMAN;
  private transformTo: FormId = 'WEREWOLF';
  private transformCd = 0;
  private vividCooldowns: Partial<Record<VividMoveId, number>> = {};
  private vividTick = 0;
  private vividRebound = 0;
  private vividCooldownTick = 0;
  private vividCounterUntil = -1;
  private vividBrakeAt = -Infinity;
  private vividDodgeOrigin: { x: number; y: number; baseZ: number } | null = null;
  private vividPulse: { x: number; y: number; baseZ: number } | null = null;
  private vividResolve = false;
  private stormTransition: 'ascend' | 'descend' | null = null;
  stormCharge = 0;
  stormTicks = 0;
  /** Energia de la transformacion mientras carga; se suelta en el estallido. */
  private wolfFx?: import('../core/FxPlayer').MandoFx;
  wolfTicksLeft = 0;
  private wolfExpired = false;
  private fallBackward = false;
  // --- cadena de daño
  private hitChain = 0;
  private sinceHit = 999;
  private kbVx = 0;
  private kbVz = 0;
  private dying = false;
  private blendOverride = -1;
  private getUpDur = 0;
  // --- técnicas comunes (agarre, carrera, armas…)
  pfx: PoseFx = {};
  weapon: { def: (typeof WEAPONS)[WeaponId]; dur: number } | null = null;
  weaponN = 0;
  private weaponSpr: WeaponSprite | null = null;
  private weaponIdle = 0;
  techCd = { launcher: 0, grab: 0 };
  private victoryQ = false;
  private wang = -62;
  private runDust = 0;
  /** Ticks seguidos en RUN sin avanzar en X (bloqueado). */
  private runStall = 0;
  private footDistance = 0;
  private audioSuperReady = false;
  private chased: Fighter | null = null;
  get airPartner(): Fighter | null {
    const target = this.chased;
    return target && !target.dead && (target.z > 0 || target.vz > 0) && target.canBeHit()
      && Math.abs(target.x - this.x) < 285 && Math.abs(target.y - this.y) < 60 ? target : null;
  }

  /** Tabla de fotogramas (solo lectura): la usan las secuencias de montura para componer al jinete. */
  get frameTable(): Record<string, FrameDef> { return this.frames; }
  constructor(world: WorldCtx, private input: InputManager, private frames: Record<string, FrameDef>, x: number, y: number) {
    super(world, 'player', 'g_idle_1', x, y, 195);
    this.hp = this.maxHp = KIBA.maxHp;
    this.updateVisual();
  }

  reset(x: number, y: number): void {
    this.chased = null;
    this.sidestepCooldown = 0;
    this.curMove?.end?.(this);
    this.releaseMoveFx();
    this.x = this.prevX = x; this.y = this.prevY = y; this.z = this.prevZ = 0;
    this.vx = this.vy = this.vz = 0;
    this.hp = this.maxHp; this.dead = false; this.invuln = 0; this.hitstop = 0;
    this.attack = null; this.comboIndex = 0;
    this.state = 'IDLE'; this.stateFrame = 0; this.idleTick = 0;
    this.curMove = null; this.hidden = false; this.depthBias = 0; this.shadow.setVisible(true);
    this.resetVividity();
    this.setForm('HUMAN'); this.transformCd = 0; this.hitChain = 0; this.sinceHit = 999; this.dying = false;
    this.weapon = null; this.dropWeaponSprite(); this.weaponN = 0; this.victoryQ = false; this.techCd.launcher = this.techCd.grab = 0;
    this.energy = METER.energyMax; this.superMeter = 0;
    this.facing = 1;
    this.input.clear();
    this.updateVisual();
  }

  // ===================================================================
  //  TICK (60 Hz fijo)
  // ===================================================================
  tick(): void {
    this.savePrev();
    this.activeHit = null;
    // Sin golpe activo se olvida la ultima estela: repetir la misma tecnica
    // debe volver a dibujarla, no quedarse muda.
    if (!this.attack && !this.curMove) this.estelaDe = '';
    this.extraHits = [];
    this.rig.tick();
    if (this.hitstop > 0) {
      // Congelado: no avanza lógica, ni animación, ni envejece el buffer.
      this.hitstop--;
      this.jitter ^= 1;
      if (this.hitFlash > 0) this.hitFlash--;
      this.updateVisual();
      return;
    }
    if (this.invuln > 0 && this.invuln < 900) this.invuln--;
    this.sinceHit++;
    if (this.transformCd > 0) this.transformCd--;
    if (this.charId === 'KIBA') this.tickVividity();
    if (this.techCd.launcher > 0) this.techCd.launcher--;
    if (this.techCd.grab > 0) this.techCd.grab--;
    if (this.sidestepCooldown > 0) this.sidestepCooldown--;
    if (this.weaponN > 0 && ++this.weaponIdle > 40) { this.weaponN = 0; }
    if (this.hitFlash > 0) this.hitFlash--;
    if(this.isWolf&&!this.dead){
      this.wolfTicksLeft=Math.max(0,this.wolfTicksLeft-1);
      this.energy=Math.max(0,this.energy-WOLF_POWER.drainPerSecond*TICK);
      this.wolfExpired=this.wolfTicksLeft===0||this.energy<=0;
      if(this.wolfExpired&&this.z===0&&['IDLE','WALK','RUN','LAND'].includes(this.state)){
        this.transformTo='HUMAN';this.vx*=.4;this.vy=0;this.changeState('TRANSFORM',true);
      }
    }else if (!isMoveState(this.state) && this.state !== 'SUPER_RECOVERY' && !this.dead) this.energy = Math.min(METER.energyMax, this.energy + METER.energyRegenPerSec * TICK * (this.vividKiba && vividity.has('breath') ? 1.32 : 1));

    if (this.vividPulse) {
      const { x, y, baseZ } = this.vividPulse;
      this.vividPulse = null;
      this.hitList.clear();
      this.strikeBox({ x0: x - 142, x1: x + 142, b: baseZ, t: baseZ + 245 }, y, {
        damage: 4, hitstun: 17, hitstop: 2, kbX: 230, kbY: 40, level: 'medium', shake: [2, 4], radial: true,
      }, 'VV_DODGE');
      this.world.effects.groundRing(x, y - baseZ, 144, 240);
    }
    const audioX = this.x, audioY = this.y;
    switch (this.state) {
      case 'IDLE': this.updateIdle(); break;
      case 'WALK': this.updateWalk(); break;
      case 'JUMP_START': this.updateJumpStart(); break;
      case 'JUMP': case 'FALL': this.updateAir(); break;
      case 'RUN': this.updateRun(); break;
      case 'DASH': this.updateSidestep(); break;
      case 'LAND': this.updateLand(); break;
      case 'ATTACK_1': case 'ATTACK_2': case 'ATTACK_3': case 'ATTACK_4': case 'ATTACK_5':
        this.updateAttack(); break;
      case 'SPECIAL': case 'AIR_SPECIAL': case 'SUPER': this.updateMove(); break;
      case 'SUPER_RECOVERY': this.updateSuperRecovery(); break;
      case 'HIT': case 'HEAVY_HIT': this.updateHit(); break;
      case 'KNOCKBACK': this.updateKnockback(); break;
      case 'KNOCKDOWN': this.updateKnockdown(); break;
      case 'GROUND': this.updateGround(); break;
      case 'GET_UP': this.updateGetUp(); break;
      case 'TRANSFORM': this.updateTransform(); break;
      case 'DEAD': this.updateDead(); break;
      default: break; // estados futuros sin implementar
    }
    this.applySupport();
    if (this.z === 0 && (this.state === 'WALK' || this.state === 'RUN')) {
      this.footDistance += Math.hypot(this.x-audioX,(this.y-audioY)*1.5);
      const stride = this.isWolf ? 120 : (this.state === 'RUN' ? this.cfg.techs.run.stride : this.cfg.walk.stride)/2;
      if (this.footDistance >= stride) { this.footDistance %= stride; if(!this.world.hasFootsteps)this.world.sfx.step(); }
    } else this.footDistance = 0;
    const ready=this.superMeter>=METER.superMax;
    if(ready&&!this.audioSuperReady)this.world.sfx.play('superReady');
    this.audioSuperReady=ready;
    this.stateFrame++;
    this.input.tickAges();
    this.updateVisual();
  }

  // ===================================================================
  //  Máquina de estados
  // ===================================================================
  changeState(next: KibaState, force = false): boolean {
    if (!force) {
      if (!TRANSITIONS[this.state].includes(next) || !IMPLEMENTED.has(next)) {
        this.warnings++;
        this.lastRejected = `${this.state}→${next}`;
        return false;
      }
    }
    if (next !== 'JUMP' && next !== 'FALL' && next !== 'AIR_SPECIAL') this.chased = null;
    this.prevState = this.state;
    this.turnPoseTicks = 0;
    this.state = next;
    this.stateFrame = 0;
    if (next === 'JUMP_START') this.world.sfx.play('jump');
    // microsonido de ropa: el cuerpo arranca, se aparta o cambia de apoyo
    if ((next === 'RUN' || next === 'DASH') && this.prevState !== next) this.world.sfx.playDetail('cloth', next === 'DASH' ? .22 : .16);
    if (next === 'IDLE') this.idleTick = 0;
    if (next === 'WALK' || next === 'RUN') {
      const previousStride = this.prevState === 'RUN' ? this.techs.run.stride : this.cfg.walk.stride;
      const nextStride = next === 'RUN' ? this.techs.run.stride : this.cfg.walk.stride;
      if (this.charId === 'KIBA' && !this.isWolf && (this.prevState === 'WALK' || this.prevState === 'RUN'))
        this.walkPhase = this.walkPhase % previousStride / previousStride * nextStride;
      else this.walkPhase = 0;
    }
    if (!isAttack(next)) { this.attack = null; if (next !== 'HIT') this.comboIndex = 0; }
    if (!isMoveState(next) && next !== 'SUPER_RECOVERY') { this.curMove?.end?.(this); this.releaseMoveFx(); this.curMove = null; }
    if (next !== 'SUPER' && next !== 'SUPER_RECOVERY') { this.hidden = false; this.depthBias = 0; this.shadow.setVisible(true); }
    return true;
  }

  softBody(): boolean {
    if (this.dead || this.z > 50) return false;
    switch (this.state) {
      case 'SPECIAL': case 'AIR_SPECIAL': case 'SUPER': case 'SUPER_RECOVERY': case 'DASH': case 'KNOCKBACK': case 'KNOCKDOWN': case 'GROUND': case 'GET_UP': case 'TRANSFORM':
        return false;
      default: return true;
    }
  }

  bodySolid():boolean {
    return !this.dead&&!this.hidden&&!['KNOCKBACK','KNOCKDOWN','GROUND','DEAD'].includes(this.state)&&!(this.state==='GET_UP'&&this.stateFrame<this.getUpDur/2);
  }
  /** Invulnerable durante la caída/suelo/levantarse y la transformación (evita stunlocks y golpes "tramposos"). */
  canBeHit(): boolean {
    return !this.dead && this.invuln <= 0 && !isKo(this.state) && this.state !== 'TRANSFORM' && !this.pendingKnock;
  }

  setForm(id: FormId): void {
    const enteringWolf = id === 'WEREWOLF' && this.formId !== id;
    this.formId = id;
    this.form = FORMS[id];
    this.wolfTicksLeft=id==='WEREWOLF'?WOLF_POWER.maxTicks:0;this.wolfExpired=false;
    this.setShadowWidth(id === 'WEREWOLF' ? this.form.shadowW : this.cfg.shadowW);
    this.bodyR = id === 'WEREWOLF' ? 64 : this.cfg.bodyR;
    const core=id==='WEREWOLF'?WOLF_HURTBOX.default:this.cfg.hurtbox('default');
    this.bodyHalfW=id==='WEREWOLF'?96:Math.max(64,this.cfg.bodyR+12,Math.ceil(core.w/2+10));
    this.bodyHalfD=id==='WEREWOLF'?48:42;
    this.bodyHeight=id==='WEREWOLF'?380:Math.max(320,Math.ceil(core.h+core.y));
    if (enteringWolf) {
      const pos={x:this.x,y:this.y-this.baseZ};
      if (energyEffect(this.world,{shape:'pillar',ramp:'wolf',anchor:()=>pos,depth:this.y-3,start:3,size:1.55})) {
        energySparks(this.world,{x:pos.x,y:pos.y-130},this.y+12,'wolf',17);
        this.world.effects.light(pos.x,pos.y,345,.62,270,rgbEnergy('wolf',2));
        energyEffect(this.world,{shape:'sigil',ramp:'wolf',anchor:powerAnchor(this,'chest'),
          depth:this.y-4,start:5,end:9,size:1.34,loop:()=>this.isWolf&&!this.dead});
      }
    }
  }

  get isWolf(): boolean { return this.formId === 'WEREWOLF'; }
  /** Elemento de sus ondas en el suelo: el lobo es masa (tierra), el resto, su elemento. */
  get waveElement(): WaveElement { return this.isWolf ? 'earth' : this.cfg.fx === 'electric' ? 'electric' : this.cfg.fx === 'fire' ? 'fire' : this.cfg.fx === 'metal' ? 'metal' : this.cfg.id === 'AZAEL' ? 'divine' : 'earth'; }
  private get speedX(): number { return KIBA.speedX * this.form.speedMul * this.cfg.speedMul; }
  private get speedY(): number { return KIBA.speedY * this.form.speedMul * this.cfg.speedMul; }
  private get grav(): number { return this.cfg.gravityMul; }
  /** Poses de salto: el lobo usa las suyas; el resto, las del personaje. */
  private get jumpSet(): readonly string[] {
    return this.isWolf ? this.form.jump : this.cfg.jump;
  }
  /** Poses de herido/caída activas (el lobo es procedural con sus propios frames). */
  private get ko(): KoSet {
    return this.isWolf ? WOLF_KO : this.cfg.ko;
  }
  private get attackTable() {
    return this.isWolf ? WOLF_ATTACKS : styleAttacks(this.vividStyle, this.cfg.attacks);
  }
  get isStorm(): boolean { return this.formId === 'STORM'; }
  private get vividKiba(): boolean { return this.charId === 'KIBA' && !this.isWolf; }
  get vividStyle(): Style {
    return this.isStorm ? 'divine' : this.vividKiba ? vividity.style : 'original';
  }
  get vividHUD() {
    const slots: Slot[] = ['neutral', 'upper', 'down', 'air', 'ultimate'];
    const skills = slots.flatMap(slot => {
      const id = this.vividMove(slot);
      const move = id ? VIVID_MOVES[id] : undefined;
      if (!id || !move) return [];
      const skill = skillById(id.slice(3));
      const duration = VIVID_COOLDOWN[id] ?? 1;
      const left = Math.max(0, (this.vividCooldowns[id] ?? 0) - this.vividCooldownTick);
      return [{ slot, id: skill?.id ?? 'special', glyph: skill?.glyph ?? CRESTS.special, name: move.label, fraction: left / duration, left,
        ready: left === 0 && (move.meter === 'super' ? this.superMeter : this.energy) >= move.cost }];
    });
    return { visible: this.vividKiba, style: STYLES[this.vividStyle], storm: this.isStorm,
      charge: this.stormCharge / STORM_MAX, seconds: this.stormTicks / 60, skills,
      equipped: this.vividKiba && (this.isStorm || vividity.ascension) };
  }

  private resetVividity(): void {
    this.vividCooldowns = {};
    this.vividTick = this.vividCooldownTick = 0;
    this.vividRebound = 0;
    this.vividCounterUntil = -1;
    this.vividBrakeAt = -Infinity;
    this.vividPulse = this.vividDodgeOrigin = null;
    this.vividResolve = false;
    this.stormTransition = null;
    this.stormCharge = this.stormTicks = 0;
  }

  private vividMove(slot: Slot): VividMoveId | undefined {
    if (!this.vividKiba) return;
    const equipped = vividity.move(slot, this.isStorm);
    if (equipped) return moveId(equipped);
    if (this.isStorm) return STORM_MOVES[slot];
  }

  private tickVividity(): void {
    this.vividTick++;
    this.vividCooldownTick += this.vividKiba && bus.combo >= 12 && vividity.has('flow') ? 2 : 1;
    if (this.dead || !this.isStorm) return;
    if (this.state !== 'TRANSFORM') this.stormTicks = Math.max(0, this.stormTicks - 1);
    if (this.stormTicks === 0 && this.z === 0 && ['IDLE', 'WALK', 'RUN', 'LAND'].includes(this.state)) {
      this.beginStorm('descend');
    }
    if (this.vividTick % 10 === 0) {
      const y = this.y - this.baseZ - this.z;
      this.world.effects.arcs(this.x, y - 146, 2, 82, 0, Math.PI * 2, [0xa9d8ff, 0xffecac]);
      if (this.vividTick % 20 === 0) this.world.effects.light(this.x, y - 118, 150, .13, 190, 0xffcc70);
    }
  }

  onVividPerfectDodge(): void {
    if (!this.vividKiba) return;
    if (this.vividStyle === 'wolf') this.vividCounterUntil = this.vividTick + 34;
    if (vividity.has('afterimage')) this.vividPulse = this.vividDodgeOrigin ?? { x: this.x, y: this.y, baseZ: this.baseZ };
    if (this.isStorm && vividity.has('halo')) {
      this.stormTicks = Math.min(STORM_TICKS, this.stormTicks + 165);
      this.vividPulse = { x: this.x, y: this.y, baseZ: this.baseZ };
    }
    if (vividity.has('rebound') && this.vividTick >= this.vividRebound) {
      this.vividRebound = this.vividTick + 570;
      this.energy = Math.min(METER.energyMax, this.energy + 14);
      this.hp = Math.min(this.maxHp, this.hp + 5);
      this.world.sfx.play('heal');
    }
  }
  /** Nº de golpes de la cadena del personaje/forma activos (Kiba humano: 4 desde el pack eléctrico). */
  private get comboLen() { let n = 0; while (this.attackTable['ATTACK_' + (n + 1)]) n++; return n; }

  /** Cambia de personaje (1/2 en testing): reinicia stats, sprite, hitboxes, animaciones y especiales. */
  setCharacter(id: CharId): void {
    this.curMove?.end?.(this); this.releaseMoveFx(); this.wolfFx?.parar();
    this.cfg = CHARACTERS[id];
    this.resetVividity();
    this.setForm('HUMAN');
    this.setShadowWidth(this.cfg.shadowW); this.bodyR = this.cfg.bodyR;
    this.attack = null; this.activeHit = null; this.extraHits = []; this.curMove = null; this.recMove = null;
    this.hidden = false; this.depthBias = 0; this.shadow.setVisible(true);
    this.hitList.clear(); this.victims = [];
    this.vx = this.vy = this.vz = 0; this.z = 0; this.baseZ = this.prevBaseZ = 0;
    this.maxHp = this.cfg.maxHp ?? KIBA.maxHp; this.hp = this.maxHp; this.dead = false; this.dying = false; this.invuln = 0; this.hitstop = 0; this.freezeT = 0;
    this.weapon = null; this.dropWeaponSprite(); this.weaponN = 0; this.techCd.launcher = this.techCd.grab = 0; this.victoryQ = false;
    this.energy = METER.energyMax; this.superMeter = 0;
    this.comboIndex = 0; this.hitChain = 0; this.sinceHit = 999; this.transformCd = 0; this.pendingKnock = false;
    this.state = 'IDLE'; this.stateFrame = 0; this.idleTick = 0; this.walkPhase = 0;
    this.turnPoseTicks = 0;
    this.rig.reset?.();
    this.world.effects.glow(this.x, this.y - 120, 220, 260, 0.7);
  }

  axis() { return this.input.axis(); }
  /** Cancel a move when boarding, preserving character, form, health, meters and native scale. */
  mountSetpiece():void {
    this.chased = null;
    this.curMove?.end?.(this);this.releaseMoveFx();this.curMove=null;this.recMove=null;this.attack=null;
    this.activeHit=null;this.extraHits=[];this.pendingKnock=false;this.hidden=false;this.depthBias=0;
    this.vx=this.vy=this.vz=0;this.hitstop=0;this.state='IDLE';this.stateFrame=0;
    this.input.flush();this.updateVisual();
  }

  // --- MoveHost (técnicas comunes)
  get techs(): TechSet { return this.cfg.techs; }
  get charId(): string { return this.cfg.id; }
  get gravMul(): number { return this.grav; }
  attachmentFor(frameId: string): { x: number; height: number } | null {
    const d = this.frames[frameId];
    if (!d?.hand) return null;
    return { x: this.x + this.facing * (d.hand.x - d.pivotX) * d.scale, height: (d.pivotY - d.hand.y) * d.scale };
  }
  /** Resolve the drawn contact pose even when its VFX event precedes render. */
  socketAt(frameId:string,n:import('../core/Sockets').SocketName):{x:number;y:number}|null {
    const d=this.frames[frameId];if(!d)return null;
    const point = celAnchor(frameId, n);
    if (point) return {
      x: this.x + this.facing * (point.x - d.pivotX) * d.scale,
      y: this.y - this.z - this.baseZ + (point.y - d.pivotY) * d.scale,
    };
    return socketMundo(d.tex.startsWith('g_')?d.tex.slice(2):frameId,n,
      this.x+this.facing*(d.offX??0),this.y-this.z+(d.offY??0),this.facing,d.pivotX,d.pivotY,d.scale);
  }
  override socket(n: import('../core/Sockets').SocketName): { x: number; y: number } | null {
    return (this.frameId.startsWith('vv_') ? this.socketAt(this.frameId, n) : null) ?? super.socket(n);
  }

  consume(a: Action): boolean { return this.input.consume(a, (KIBA.buffer as Record<string, number>)[a] ?? 8); }
  pressed(a: Action): boolean { return this.input.has(a, (KIBA.buffer as Record<string, number>)[a] ?? 8); }
  markChase(f: Fighter): void { this.chased = f; }
  /** Salto de persecución: llega a la altura máxima del rival marcado (no a la de un salto normal). */
  chaseJump(force = false): boolean {
    const target = this.chased;
    if (!target || target.dead || !this.changeState('JUMP', force)) return false;
    this.chased = target;
    const P = COMBAT.juggle.pursuit, g = KIBA.jump.gravityUp * this.grav;
    const apex = target.z + Math.max(0, target.vz) ** 2 / (2 * COMBAT.juggle.gravity);
    const rise = Math.max(140, apex - P.below - this.z);
    this.vz = Math.max(P.minVz, Math.min(P.maxVz, Math.sqrt(2 * g * rise)));
    this.world.sfx.play('jump');
    this.world.effects.dust(this.x, this.y - this.baseZ, 3, 30);
    return true;
  }

  spendEnergy(cost: number): boolean {
    if (this.energy < cost) {
      bus.energyFail = 22;
      this.world.sfx.play('energyEmpty');
      return false;
    }
    this.energy -= cost;
    return true;
  }

  // --- armas (sin inventario: UNA a la vez)
  equipWeapon(id: WeaponId, dur?: number): void {
    const def = WEAPONS[id];
    this.dropWeaponSprite();
    this.weapon = { def, dur: dur ?? def.dur };
    this.weaponSpr = new WeaponSprite(this.world.scene, def);
    this.weaponN = 0;
    this.world.effects.damageText(this.x, this.y - 330, def.name, '#ffe9a8');
    this.world.effects.glow(this.x, this.y - 150, 220, 260, 0.6);
    this.world.sfx.play('weaponEquip');
  }
  private dropWeaponSprite(): void { this.weaponSpr?.destroy(); this.weaponSpr = null; }
  weaponHit(): void {
    const W = this.weapon; if (!W) return;
    W.dur--;
    if (W.dur <= 0) {
      const e = this.world.effects;
      this.world.effects.damageText(this.x, this.y - 330, `¡${W.def.name} ROTO!`, '#ff9a6a');
      e.dust(this.x + this.facing * 90, this.y, 6, 80); e.shock(this.x + this.facing * 90, this.y, 0.7);
      this.world.sfx.play('weaponBreak');
      this.weapon = null; this.dropWeaponSprite();
    }
  }
  /** La escena pide la pose de victoria (se ejecuta en cuanto el personaje esté libre). */
  queueVictory(): void { if (!this.dead) this.victoryQ = true; }

  render(alpha: number): void {
    if(this.mountedPresentation){this.hidePresentation();this.weaponSpr?.hide();return;}
    super.render(alpha);
    const W = this.weaponSpr;
    if (!W) return;
    if (!this.weapon || this.hidden || this.dead || this.state === 'GROUND' || this.state === 'GET_UP') { W.hide(); return; }
    const x = this.prevX + (this.x - this.prevX) * alpha, y = this.prevY + (this.y - this.prevY) * alpha, z = this.prevZ + (this.z - this.prevZ) * alpha;
    const ang = this.curMove?.id === 'PICK_UP' ? lerp(-8,this.wang,easeInOut((this.mf-6)/9))
      : this.state === 'HIT' || this.state === 'HEAVY_HIT' || this.state === 'KNOCKBACK' ? 38 : this.wang;
    const anchor = this.attachmentFor(this.frameId);
    const depth=(this.presentationDepth??y)+0.5;
    if (anchor) {
      let gripX = x + anchor.x - this.x, gripY = y - z - this.baseZ - anchor.height;
      const from = this.curMove?.id === 'PICK_UP' ? this.md.grip as { x:number; y:number } | undefined : undefined;
      if (from && this.mf < 11) {
        const lift = easeInOut((this.mf - 7 + alpha) / 4);
        gripX = lerp(from.x,gripX,lift);
        gripY = lerp(from.y,gripY,lift);
      }
      W.place(gripX, gripY, ang, this.facing, depth);
      return;
    }
    const hand = this.socket('hand');
    if (hand) { W.place(hand.x,hand.y,ang,this.facing,depth); return; }
    W.place(x + this.facing * 46, y - z - this.baseZ - 186, ang, this.facing, depth);
  }

  private accelTowards(tvx: number, tvy: number): void {
    const A = KIBA.accel * this.cfg.accelMul * TICK, D = KIBA.decel * this.cfg.accelMul * TICK;
    const rx = tvx === 0 || Math.sign(tvx) !== Math.sign(this.vx) && this.vx !== 0 ? D : A;
    const ry = tvy === 0 || Math.sign(tvy) !== Math.sign(this.vy) && this.vy !== 0 ? D : A;
    this.vx = approach(this.vx, tvx, rx);
    this.vy = approach(this.vy, tvy, ry);
  }

  /** Arranque inmediato: da un golpe de velocidad inicial para que no se sienta "pesado". */
  private kickStart(ax: { x: number; y: number }): void {
    const kx = ax.x * this.speedX * KIBA.startKick;
    const ky = ax.y * this.speedY * KIBA.startKick;
    if (Math.abs(kx) > Math.abs(this.vx) || Math.sign(kx) !== Math.sign(this.vx)) this.vx = kx;
    if (Math.abs(ky) > Math.abs(this.vy) || Math.sign(ky) !== Math.sign(this.vy)) this.vy = ky;
  }

  // ---------------------------------------------------------------- IDLE
  private updateIdle(): void {
    this.vx = approach(this.vx, 0, KIBA.decel * TICK);
    this.vy = approach(this.vy, 0, KIBA.decel * TICK);
    if (this.tryTransform()) return;
    if (this.trySuper() || this.trySpecial()) return;
    if (this.tryTechs()) return;
    if (this.tryAttack()) return;
    if (this.tryJump()) return;
    const ax = this.axis();
    if (ax.x !== 0 || ax.y !== 0) {
      if (ax.x !== 0) this.facing = ax.x > 0 ? 1 : -1;
      this.changeState('WALK');
      this.kickStart(ax);
      this.updateWalk(); // sin perder un frame: responde en el mismo tick
      return;
    }
    this.idleTick++;
    this.move(TICK);
  }

  // ---------------------------------------------------------------- WALK
  private updateWalk(): void {
    if (this.tryTransform()) return;
    if (this.trySuper() || this.trySpecial()) return;
    if (this.tryTechs()) return;
    if (this.tryAttack()) return;
    if (this.tryJump()) return;
    const ax = this.axis();
    if (this.turnPoseTicks > 0) this.turnPoseTicks--;
    if (ax.x !== 0) {
      const direction = ax.x > 0 ? 1 : -1;
      const braking = !this.isWolf && this.charId === 'KIBA' && direction !== this.facing
        && this.vx * direction < -70;
      if (braking) { if (this.turnPoseTicks === 0) this.world.sfx.playDetail('cloth', .16); this.turnPoseTicks = 5; }
      else { if (direction !== this.facing) this.world.sfx.playDetail('cloth', .12); this.facing = direction; }
    }
    this.accelTowards(ax.x * this.speedX, ax.y * this.speedY);
    const fromX = this.x, fromY = this.y;
    this.move(TICK);
    const speed = Math.hypot(this.vx, this.vy * 1.5);
    this.walkPhase += this.cfg.id === 'KIBA' && !this.isWolf
      ? Math.hypot(this.x - fromX, (this.y - fromY) * 1.5) : speed * TICK;
    if (ax.x === 0 && ax.y === 0 && speed < KIBA.walkStopSpeed) {
      this.vx = this.vy = 0;
      this.changeState('IDLE');
    }
  }

  private tryLauncher(): boolean {
    if (this.isWolf || this.weapon || this.techCd.launcher > 0
        || !this.input.has('attack', KIBA.buffer.attack) || !this.input.has('jump', 2)) return false;
    if (!this.startMove('LAUNCHER')) return false;
    this.input.consume('attack', KIBA.buffer.attack);
    this.input.consume('jump', KIBA.buffer.jump);
    this.techCd.launcher = this.techs.launcher.cooldown;
    return true;
  }

  private tryAttack(): boolean {
    if (!this.input.has('attack', KIBA.buffer.attack)) return false;
    if (this.isWolf) { this.input.consume('attack', KIBA.buffer.attack); return this.startAttack(1); }
    const ax = this.axis();
    // arma equipada: el ataque es el golpe de arma (la piedra se lanza)
    if (this.weapon) {
      this.input.consume('attack', KIBA.buffer.attack);
      return this.startMove(this.weapon.def.throwOnly ? 'WEAPON_THROW' : 'WEAPON_SWING');
    }
    if (this.vividStyle === 'wolf' && this.vividTick <= this.vividCounterUntil && this.startMove('VV_wolfCounter')) {
      this.input.consume('attack', KIBA.buffer.attack);
      this.vividCounterUntil = -1;
      return true;
    }
    // JUMP + ATAQUE casi a la vez = launcher (altura controlada, cooldown propio)
    if (this.tryLauncher()) return true;
    // enemigo tumbado cerca y nadie de pie a la vista (o ↓ + ataque): ataque de suelo
    const down = this.world.fighters.find((f) => f.team === 'enemy' && f.canBeGroundHit() && Math.abs(f.y - this.y) < 50 && (f.x - this.x) * this.facing > -30 && (f.x - this.x) * this.facing < 170);
    if (down) {
      const standing = this.world.fighters.some((f) => f.team === 'enemy' && !f.dead && f.canBeHit() && Math.abs(f.x - this.x) < 190 && Math.abs(f.y - this.y) < 60);
      if (!standing || ax.y > 0.5) { this.input.consume('attack', KIBA.buffer.attack); return this.startMove('GROUND_ATTACK'); }
    }
    this.input.consume('attack', KIBA.buffer.attack);
    return this.startAttack(1);
  }

  /** Agarrar / recoger arma / lanzar arma · carrera · pose de victoria pendiente. */
  private tryTechs(): boolean {
    if (this.isWolf) { this.input.consume('grab', KIBA.buffer.grab); this.input.consume('dash', KIBA.buffer.dash); return false; }
    if (this.victoryQ) { this.victoryQ = false; return this.startMove('VICTORY'); }
    if (this.input.consume('grab', KIBA.buffer.grab)) {
      const target = this.world.weaponAt?.(this.x,this.y);
      if (target && this.charId === 'KIBA' && KIBA_ART.animations.pickup && this.startMove('PICK_UP')) {
        if (Math.abs(target.x-this.x)>12) this.facing = target.x>this.x ? 1 : -1;
        this.md.pickup = target;
        return true;
      }
      const pick = this.world.tryPickWeapon?.(this.x, this.y);
      if (pick) {
        this.equipWeapon(pick.id, pick.dur);
        return true;
      }
      if (this.weapon) return this.startMove('WEAPON_THROW');
      if (this.techCd.grab > 0) return false;
      const ok = canGrabSomething(this);
      // Sin enemigo al alcance: un objeto pesado delante (barril, bidón, caja) se levanta.
      if (!ok && this.charId === 'KIBA' && KIBA_ART.animations.throwenemy && KIBA_ART.animations.pickup) {
        const prop = liftablePropFor(this);
        if (prop && this.startMove('HEAVY_CARRY')) { this.md.prop = prop; return true; }
      }
      if (!ok) this.techCd.grab = this.cfg.techs.grabCooldown;
      if (this.isStorm) return this.startMove(this.vividMove('upper')!);
      if (this.vividStyle === 'wolf') {
        return this.startMove(vividity.move('neutral') === 'piledriver' ? 'VV_piledriver' : 'VV_wolfThrow');
      }
      return this.startMove('GRAB');
    }
    if (this.input.consume('dash', KIBA.buffer.dash)) {
      const ax = this.axis();
      if (this.charId === 'KIBA' && Math.abs(ax.y) > .55 && Math.abs(ax.y) > Math.abs(ax.x)) {
        if (this.sidestepCooldown || !this.changeState('DASH')) return false;
        this.sidestepDirection = Math.sign(ax.y);
        this.sidestepCooldown = 31;
        this.vividDodgeOrigin = { x: this.x, y: this.y, baseZ: this.baseZ };
        combatProg.armDodge();
        this.world.sfx.playDetail('whoosh', .2);
        return true;
      }
      if (ax.x !== 0) this.facing = ax.x > 0 ? 1 : -1;
      if (this.changeState('RUN')) {
        this.vividDodgeOrigin = { x: this.x, y: this.y, baseZ: this.baseZ };
        this.vx = this.facing * Math.max(Math.abs(this.vx), this.cfg.techs.run.speed * 0.55); this.runDust = 0;
        this.world.effects.dust(this.x, (this.y - this.baseZ), 4, 50); this.world.sfx.play('whoosh');
        if (this.vividStyle === 'flash' && vividity.has('phase')) {
          const opponent = this.world.fighters.find(f => f.team === 'enemy' && f.canBeHit() && Math.abs(f.y - this.y) < 48 &&
            (f.x - this.x) * this.facing >= 0 && Math.abs(f.x - this.x) < 154);
          if (opponent) this.reposition(this.clampX(opponent.x + this.facing * (opponent.bodyHalfW + this.bodyHalfW + 8)), this.y);
          this.invuln = Math.max(8, this.invuln);
          this.rig.afterimage(0x8affee, .27, 105);
          this.world.sfx.play('vv_flash');
        }
        combatProg.armDodge();   // ESQUIVA PERFECTA: la carrera abre la ventana (sin botón nuevo)
        return true;
      }
    }
    return false;
  }

  /** CARRERA: acelera según el personaje (Kiba muy rápido, Soren medio, Brann pesado con momentum). Ataque = RUN ATTACK. */
  /**
   * Peso del personaje para las reacciones de locomocion. Sale de su ALTURA
   * DIBUJADA real, no de una tabla a mano: asi un personaje grande levanta
   * mas polvo sin tocar su arte ni su escala. Kiba (~331 px) es el 1.0.
   */
  private pesoLocomocion(): number {
    const h = this.altoDibujo;
    return h ? Math.max(0.8, Math.min(1.5, h / 331)) : 1;
  }

  private updateSidestep(): void {
    const f = this.stateFrame;
    this.vx = approach(this.vx, 0, 3700 * TICK);
    const speed = f < 2 ? 220 : f < 8 ? 650 : 650 * Math.max(0, (14-f)/6);
    this.vy = this.sidestepDirection * speed;
    this.move(TICK);
    if (f >= 9 && this.input.has('attack', KIBA.buffer.attack)) {
      this.input.consume('attack', KIBA.buffer.attack);
      if (this.startAttack(1)) return;
    }
    if (f >= 14) {
      const ax = this.axis();
      this.changeState(ax.x || ax.y ? 'WALK' : 'IDLE');
    }
  }

  private updateRun(): void {
    const R = this.cfg.techs.run, ax = this.axis(), f = this.stateFrame;
    if (this.tryTransform()) return;
    if (this.trySuper() || this.trySpecial()) return;
    if (this.input.consume('attack', KIBA.buffer.attack)) {
      if (this.startMove(this.isStorm ? 'VV_divineRush' : 'RUN_ATTACK')) return;
    }
    if (this.input.consume('jump', KIBA.buffer.jump) && this.changeState('JUMP_START')) return;
    this.input.consume('grab', KIBA.buffer.grab);
    const reverse = ax.x !== 0 && Math.sign(ax.x) !== this.facing;
    if ((ax.x === 0 && f >= R.minFrames) || reverse) { // frena con inercia
      if (Math.abs(this.vx) > 260) {
        // El polvo de frenada sale HACIA DELANTE: la inercia lo arrastra por
        // delante de los pies, no lo deja atras. Antes se emitia detras, que
        // es lo que hace una zancada, no un frenazo.
        const peso = this.pesoLocomocion();
        this.world.effects.dust(this.x + this.facing * 26, (this.y - this.baseZ), Math.round(4 * peso), 46 * peso);
        this.world.effects.parts.impulse?.(this.x + this.facing * 40, this.y, 150 * peso, 0.5 * peso, this.facing);
        this.world.sfx.play('whoosh');
        // Un cambio de sentido ademas levanta polvo en el punto de pivote:
        // el cuerpo no solo para, cambia de direccion contra el suelo.
        if (reverse) this.world.effects.dust(this.x, (this.y - this.baseZ), Math.round(3 * peso), 62 * peso);
      }
      if (this.vividStyle === 'wolf') this.vividBrakeAt = this.vividTick;
      this.changeState(Math.abs(this.vx) > 40 ? 'WALK' : 'IDLE');
      return;
    }
    const runX = ax.x === 0 ? this.facing * Math.sqrt(Math.max(0, 1 - ax.y * ax.y)) : ax.x;
    const style = this.vividStyle;
    const mobility = style === 'flash' ? 1.22 : style === 'divine' ? 1.16 : style === 'wolf' ? .95 : 1;
    this.vx = approach(this.vx, runX * R.speed * mobility, R.accel * TICK * mobility);
    this.vy = approach(this.vy, ax.y * R.speedY, R.accel * TICK);
    const fromX = this.x, fromY = this.y;
    this.move(TICK);
    // Carrera contra un obstáculo, el borde de cámara o un cuerpo: la zancada
    // depende de la distancia recorrida, así que sin avance la pose quedaba
    // congelada en RUN indefinidamente. Tras 3 ticks sin avanzar en X la carrera
    // se corta; con la dirección pulsada pasa a WALK y se puede rodear.
    this.runStall = Math.abs(this.x - fromX) < 0.5 ? this.runStall + 1 : 0;
    if (this.runStall >= 3) {
      this.runStall = 0;
      this.world.effects.dust(this.x + this.facing * 22, this.y - this.baseZ, 3, 34 * this.pesoLocomocion());
      this.vx = 0;
      this.changeState('IDLE');
      return;
    }
    const canonicalRun = this.cfg.id === 'KIBA' && !this.isWolf && KIBA_ART.animations.run;
    this.walkPhase += canonicalRun ? Math.hypot(this.x - fromX, (this.y - fromY) * 1.5)
      : Math.hypot(this.vx, this.vy * 1.5) * TICK;
    // El polvo de carrera si va DETRAS, y su cantidad depende del peso del
    // personaje: Azael deja mas rastro que Kiba sin cambiar su dibujo.
    if (--this.runDust <= 0) {
      const peso = this.pesoLocomocion();
      this.runDust = peso > 1.1 ? 4 : 5;
      this.world.effects.dust(this.x - this.facing * 30, (this.y - this.baseZ), Math.max(1, Math.round(peso)), 36 * peso);
    }
    if (canonicalRun ? f % 8 === 0 : f % 4 === 0) this.rig.afterimage(R.trail, canonicalRun ? 0.16 : 0.28, canonicalRun ? 85 : 120);
  }

  /** Ataque aéreo: ↓ + ataque = picado (Meteor Kick / Anchor Drop / Body Slam); si no, golpe aéreo. */
  private tryAirAttack(): boolean {
    if (!this.input.has('attack', KIBA.buffer.attack)) return false;
    if (this.z < 40 && this.state === 'FALL') { return false; }
    this.input.consume('attack', KIBA.buffer.attack);
    if(this.isWolf)return this.startMove('WOLF_DIVE');
    const styleMove = styleAir(this.vividStyle);
    if (styleMove) return this.startMove(styleMove);
    const ax = this.axis();
    if (ax.y > 0.4 && this.z >= 120) return this.startMove('AIR_DIVE');
    // Kiba: sin rival lanzado al que perseguir, el ataque aéreo es la patada de derribo
    return this.startMove(this.charId === 'KIBA' && !this.airPartner && KIBA_ART.animations.runatk ? 'AIR_KICK' : 'AIR_ATTACK');
  }

  private tryJump(): boolean {
    if (this.input.consume('jump', KIBA.buffer.jump)) return this.changeState('JUMP_START');
    return false;
  }

  // ---------------------------------------------------------------- ESPECIALES / SUPERS
  /** Especial contextual en suelo: neutro=Flash Fang · Arriba=Thunder Rising · Abajo=Volt Breaker. */
  private trySpecial(): boolean {
    if (!this.form.canSpecial) return this.denyMoves();
    if (!this.input.consume('special', KIBA.buffer.special)) return false;
    const ay = this.axis().y;
    const th = CONTROLS.specialDirThreshold;
    if(this.isWolf)return this.startMove(ay < -th?'WOLF_HOWL':ay > th?'WOLF_CRUSH':'WOLF_RUSH');
    const equipped = this.vividMove(ay < -th ? 'upper' : ay > th ? 'down' : 'neutral');
    if (equipped) return this.startMove(equipped);
    const sp = this.cfg.specials;
    const id = (ay < -th ? sp.up : ay > th ? sp.down : undefined) ?? sp.neutral;
    return this.startMove(id as MoveId);
  }

  private trySuper(): boolean {
    if (!this.form.canSuper) {this.input.consume('super1',KIBA.buffer.super);this.input.consume('super2',KIBA.buffer.super);return false;}
    const sp = this.cfg.specials;
    if (!sp.super1) { this.input.consume('super1', KIBA.buffer.super); this.input.consume('super2', KIBA.buffer.super); return false; }
    if (this.input.consume('super1', KIBA.buffer.super)) return this.startMove(this.vividMove('ultimate') ?? sp.super1 as MoveId);
    if (this.input.consume('super2', KIBA.buffer.super)) return this.startMove(this.isStorm ? 'VV_stormSurge' : sp.super2 as MoveId);
    return false;
  }

  /** En el aire (JUMP/FALL): Raijin Dive. Necesita algo de altura para tener recorrido. */
  private tryAirSpecial(): boolean {
    if (!this.form.canSpecial) return this.denyMoves();
    if(this.isWolf){if(this.z<80||!this.input.consume('special',KIBA.buffer.special))return false;return this.startMove('WOLF_DIVE');}
    const air = this.vividMove('air') ?? this.cfg.specials.air;
    if (!air) { this.input.consume('special', KIBA.buffer.special); return false; }
    if (this.z < RD.minHeight || !this.input.consume('special', KIBA.buffer.special)) return false;
    return this.startMove(air as MoveId);
  }

  /** Lobo: sin especiales ni supers. Se consume la pulsación (no queda en buffer) y la barra "se niega". */
  private denyMoves(): boolean {
    if (this.input.consume('special', KIBA.buffer.special)) bus.energyFail = 22;
    if (this.input.consume('super1', KIBA.buffer.super) || this.input.consume('super2', KIBA.buffer.super)) bus.superFail = 22;
    return false;
  }

  /** Deja los dos medidores llenos. Lo usan el atajo de pruebas y el laboratorio. */
  rellenarMedidores(): void { this.energy = METER.energyMax; this.superMeter = METER.superMax; if (this.vividKiba) this.stormCharge = STORM_MAX; }

  /**
   * Lanza una tecnica por su id, sin pasar por la combinacion de teclas.
   * Es lo que permite al laboratorio probar un poder concreto aislado en
   * lugar de tener que reproducir su entrada en combate.
   */
  labLanzar(id: string): boolean {
    this.rellenarMedidores();
    if (id.startsWith('ATTACK_')) return this.startAttack(Number(id.slice(-1)));
    return this.startMove(id as MoveId);
  }

  /** Ids de todas las tecnicas del personaje activo, para el panel de pruebas. */
  get labTecnicas(): string[] {
    const s = this.cfg.specials as unknown as Record<string, string | undefined>;
    return [...new Set([...Object.keys(this.cfg.attacks), 'RUN_ATTACK', 'LAUNCHER', 'GROUND_ATTACK', 'AIR_ATTACK', 'AIR_DIVE', 'GRAB', ...Object.values(s).filter((v): v is string => !!v)])];
  }

  /** Handles stored by a move belong to that move, including on cancellation. */
  private releaseMoveFx(): void {
    for (const v of Object.values(this.md ?? {})) {
      if (v && typeof v === 'object' && 'soltar' in v && typeof v.soltar === 'function') v.soltar();
    }
  }

  private startMove(id: MoveId): boolean {
    if (!id) return false;
    const vivid = id.startsWith('VV_');
    if (vivid && (!this.vividKiba || this.vividCooldownTick < (this.vividCooldowns[id as VividMoveId] ?? 0))) return false;
    const m = VIVID_MOVES[id as VividMoveId] ?? (WOLF_MOVES as Record<string, MoveDef>)[id] ?? (MOVES as Record<string, MoveDef>)[id] ?? (SOREN_MOVES as Record<string, MoveDef>)[id] ?? LUNA_MOVES[id] ?? AZAEL_MOVES[id] ?? (TECH_MOVES as Record<string, MoveDef>)[id];
    if(!m)return false;
    const have = m.meter === 'energy' ? this.energy : this.superMeter;
    if (have < m.cost) { // sin recurso: feedback en la barra, sin cambiar de estado
      this.world.sfx.play('energyEmpty');
      if (m.meter === 'energy') bus.energyFail = 22; else bus.superFail = 22;
      return false;
    }
    if (!this.changeState(m.state)) return false;
    if (vivid) this.vividCooldowns[id as VividMoveId] = this.vividCooldownTick + (VIVID_COOLDOWN[id as VividMoveId] ?? 0);
    if (m.meter === 'energy') this.energy -= m.cost; else this.superMeter -= m.cost;
    this.curMove = m; this.mf = 0; this.md = {};
    if(m.state==='SUPER')this.world.emitWorld?.({kind:'ULTIMATE_START',x:this.x,y:this.y,source:this,radius:750,power:1.2});
    this.hitList.clear(); this.victims = [];
    this.attack = null;
    // microcinemática previa (energía ya validada y gastada UNA vez; la sim queda congelada hasta el corte)
    const cine = this.cfg.cinematics?.[id];
    const begin=()=>{
      if(this.curMove!==m||this.state!==m.state)return;
      const cue=MOVE_ACTIVATION_AUDIO[id];if(cue)this.world.sfx.play(cue);
      m.start(this);
      if(this.charId==='KIBA'&&!this.isWolf&&PHASE4_SPECIAL.test(id))
        energyEffect(this.world,{shape:'sigil',ramp:this.isStorm?'allyDivine':'kiba',
          anchor:()=>this.curMove===m?powerAnchor(this)():null,depth:this.y+13,start:0,end:3,size:.65});
    };
    if (cine && this.world.cinematic(cine, begin)) return true;
    begin();
    return true;
  }

  private updateMove(): void {
    const m = this.curMove!;
    const f = this.mf;
    if (m.id === 'PICK_UP' && f === 6 && this.md.pickup) {
      const pick = this.world.tryPickWeapon?.(this.x,this.y,this.md.pickup);
      if (pick) {
        this.md.grip = this.md.pickup.grip;
        this.equipWeapon(pick.id,pick.dur);
      }
    }
    this.pfx = {};
    if (this.charId === 'KIBA' && !this.isWolf) {
      if (m.id === 'LAUNCHER' && this.md.hit && f <= this.techs.launcher.startup + this.techs.launcher.active + 10) {
        let target: Fighter | undefined;
        let nearest = Infinity;
        for (const victim of this.victims) {
          const dx = (victim.x - this.x) * this.facing, dy = Math.abs(victim.y - this.y);
          if (victim.team !== 'enemy' || victim.dead || !victim.canBeHit()
              || (victim.vz <= 0 && victim.z <= 0) || dx < 0 || dx >= 245 || dy >= 56) continue;
          const distance = dx + dy * 2;
          if (distance < nearest) { nearest = distance; target = victim; }
        }
        // PERSECUCIÓN: SALTO o, en táctil, simplemente seguir pulsando ATAQUE tras el
        // launcher. El ataque NO se consume: queda en el buffer y sale como golpe aéreo
        // en cuanto Kiba tiene altura (ritmo de un solo botón: ataque-ataque-salto-ataque…).
        if (target && (this.input.consume('jump', KIBA.buffer.jump) || (f >= this.techs.launcher.startup + this.techs.launcher.active && this.input.has('attack', KIBA.buffer.attack)))) {
          this.chased = target;
          if (this.chaseJump()) return;
        }
      }
      const window = VIVID_LAUNCH_WINDOWS[m.id as VividMoveId];
      if (window && f >= window[0] && f <= window[1]) {
        const target = this.victims.find(v => !v.dead && (v.z > 0 || v.vz > 0) &&
          Math.abs(v.x - this.x) < 245 && Math.abs(v.y - this.y) < 64);
        if (target && this.input.consume('jump', KIBA.buffer.jump)) {
          this.markChase(target);
          if (this.chaseJump(true)) return;
        }
      }
      // CADENA AÉREA: patada de enlace, segundo golpe, tormenta y remate.
      // ↓ + ataque remata en cualquier momento. El tope de juggle del enemigo y su
      // gravedad creciente (JuggleResistance) impiden convertirlo en un infinito.
      const airHit = m.id === 'AIR_ATTACK' || m.id === 'AIR_FOLLOW' || m.id === 'AIR_STORM';
      if (airHit && this.md.hit && this.z > 0 && this.airPartner
          && f >= (m.id === 'AIR_STORM' ? 7 : this.techs.air.a.startup + 2) && this.input.consume('attack', KIBA.buffer.attack)) {
        const next = this.axis().y > .4 || m.id === 'AIR_STORM' ? 'AIR_DIVE' : m.id === 'AIR_FOLLOW' ? 'AIR_STORM' : 'AIR_FOLLOW';
        this.startMove(next);
        return;
      }
    }
    m.tick(this, f);
    if (m.id === 'AIR_ATTACK' || m.id === 'AIR_FOLLOW' || m.id === 'AIR_STORM') this.steerChase();
    this.stepMove(TICK);
    if (this.state !== 'SUPER') {
      const ax = this.axis();
      if (m.canMoveCancel?.(this, f) && this.z === 0) {
        if (this.input.consume('jump', KIBA.buffer.jump) && this.changeState('JUMP_START')) return;
        if (ax.x !== 0 || ax.y !== 0) {
          if (ax.x !== 0) this.facing = ax.x > 0 ? 1 : -1;
          if (this.changeState('WALK')) { this.kickStart(ax); return; }
        }
      }
      if (m.canAttackCancel?.(this, f) && this.z === 0 && this.input.has('attack', KIBA.buffer.attack)) {
        this.input.consume('attack', KIBA.buffer.attack);
        if (this.weapon ? this.startMove(this.weapon.def.throwOnly ? 'WEAPON_THROW' : 'WEAPON_SWING') : this.startAttack(1)) return;
      }
    }
    if (m.done(this, f)) {
      this.endMove(m);
      return;
    }
    this.mf++;
  }

  private endMove(m: MoveDef): void {
    // La electricidad no se apaga de golpe: tras una técnica eléctrica la mano sigue chisporroteando.
    if (this.charId === 'KIBA' && !this.isWolf && ELECTRIC_MOVES.test(m.id)) residualCrackle(this, 2);
    if (this.state === 'SUPER' && m.recovery) {
      this.recMove = m;
      this.hidden = false; this.shadow.setVisible(true); this.depthBias = 0;
      this.vx = 0; this.vy = 0;
      this.changeState('SUPER_RECOVERY');
      m.end?.(this);
      this.releaseMoveFx();
      this.curMove = null;
      this.invuln = 10; // ventana de gracia al salir del super
      return;
    }
    if (m.id.startsWith('VV_') && m.state === 'AIR_SPECIAL') {
      this.changeState(this.z > 0 ? 'FALL' : 'LAND', true);
      return;
    }
    const a = this.axis();
    if (this.charId === 'KIBA' && this.z === 0 && (m.id === 'AIR_ATTACK' || m.id === 'AIR_FOLLOW' || m.id === 'AIR_STORM' || m.id === 'AIR_KICK')) {
      this.landPulse = 1;
      this.changeState('LAND');
      return;
    }
    // Supers with authored recovery use the branch above. A completed super
    // without that optional tail must still finish: SUPER deliberately
    // disallows ordinary movement cancels, so only this completion forces it.
    this.changeState(a.x !== 0 || a.y !== 0 ? 'WALK' : 'IDLE',this.state==='SUPER');
    if (this.state === 'WALK') this.kickStart(a);
  }

  private updateSuperRecovery(): void {
    const r = this.recMove!.recovery!;
    this.vx = approach(this.vx, 0, 9000 * TICK); this.vy = 0;
    this.stepMove(TICK);
    if (this.stateFrame + 1 >= r.frames) {
      const a = this.axis();
      this.changeState(a.x !== 0 || a.y !== 0 ? 'WALK' : 'IDLE');
      if (this.state === 'WALK') this.kickStart(a);
    }
  }

  // --- API que usan los movimientos (MoveHost)
  /**
   * Lanza un proyectil DEL JUGADOR. Nace donde se le indique (la mano, la punta
   * del arma), viaja con su propia animacion y estalla al conectar: las fases
   * las lleva el FxPlayer, no una imagen arrastrada.
   */
  spawnProjectile(o: { x: number; y: number; z: number; dir: 1 | -1; speed: number; dmg: number;
    fx?: string; tint?: number; fire?: boolean; blue?: boolean; label?: string; size?: number; life?: number }): void {
    this.world.fighters.push(new Projectile(this.world, o.x, o.y, o.z, o.dir, o.speed, o.dmg, this, {
      team: 'player', fx: o.fx, tint: o.tint, fire: o.fire, blue: o.blue,
      label: o.label, size: o.size, life: o.life ?? 110,
    }));
  }

  strike(rel: RelBox, spec: HitSpec, id: string): void {
    this.activeHit = this.buildHit(this.worldBox(rel), this.y, spec, id);
    this.estelaDeGolpe(rel, spec, id);
    this.phase4Release(id);
  }

  private phase4Release(id:string):void {
    if(this.charId!=='KIBA'||this.isWolf||!PHASE4_SPECIAL.test(id)||this.md.phase4Release===id)return;
    this.md.phase4Release=id;
    const anchor=powerAnchor(this,/DIVE|AIR/i.test(id)?'foot':'hand');
    const pos=(id==='VV_DIVINE_RUSH' && typeof this.md.contactCel==='string'
      ? this.socketAt(this.md.contactCel,'hand') : null) ?? anchor();
    if(!pos)return;
    energyEffect(this.world,{shape:/VOLT|WRATH|JUDGMENT|STORM/i.test(id)?'pillar':'bolt',
      ramp:this.isStorm?'allyDivine':'kiba',anchor:()=>pos,depth:this.y+18,facing:this.facing,
      start:id==='VV_DIVINE_RUSH'?5:3,size:id==='VV_DIVINE_RUSH'?.86:1.25});
  }

  /** Ultima tecnica a la que se le pinto estela (para no repetirla por frame). */
  private estelaDe = '';
  /**
   * ESTELA DEL ARMA. Se pinta UNA vez por tecnica, en el primer frame activo, y
   * solo en golpes con peso (heavy/finisher): si cada toque dejara estela, el
   * combate se volveria ilegible. El elemento sale del personaje, asi que cada
   * uno deja la suya sin codigo por personaje.
   */
  private estelaDeGolpe(rel: RelBox, spec: HitSpec, id: string): void {
    if(id==='VV_DIVINE_RUSH')return;
    if(/^(VOID_CHAIN_PULL|FLASH_FANG|THUNDER_RISING|VOLT_BREAKER|RAIJIN_DIVE|LUNA_|AZAEL_|CRIMSON_MAELSTROM|SOREN_ULT|WS_|WOLF_HOWL|WOLF_CRUSH|WOLF_DIVE|SEISMIC_SLAM)/.test(id)||id==='AIR_DIVE_LAND'||id==='AIR_KICK')return; // Phase controllers own these strokes (AIR_KICK: rayo por la pierna sincronizado con el contacto).
    if (this.estelaDe === id) return;
    this.estelaDe = id;
    const dive = id === 'AIR_DIVE' || id === 'AIR_SLAM';
    const kick = id === 'ATTACK_4' || id === 'AIR_ATTACK' || id === 'AIR_FOLLOW' || id === 'AIR_STORM' || id === 'AIR_KICK';
    const production = this.charId === 'KIBA' && !this.isWolf ? kick?'prod_kiba_kick_cel':id==='LAUNCHER'?'prod_kiba_launcher':dive?'prod_kiba_dive':id==='RUN_ATTACK'||id==='AIR_FOLLOW'?'prod_physical_rush':'prod_kiba_combo'
      : this.isWolf||this.charId==='BRANN' ? 'prod_physical_claw' : this.charId === 'SOREN' ? 'prod_soren_void_arc' : this.charId==='LUNA'?'prod_luna_flame_arc':this.charId==='AZAEL'?'prod_azael_radiant_arc':'';
    if (production && this.world.fx?.disponible(production)) {
      const socket = this.charId==='SOREN'?(['ATTACK_1','ATTACK_2','LAUNCHER','RUN_ATTACK'].includes(id)?'hand':'weapon'):this.charId==='AZAEL' ? 'weapon' : this.charId==='KIBA'&&!this.isWolf&&(kick||dive) ? 'foot' : 'hand';
      // Each drawn stroke follows its emitting limb only during the active
      // interval; its remaining fragments detach and finish in world space.
      this.md.strokeFx = this.world.fx.attach(production,this,{
        anchor:socket,scale:spec.level==='light'?.5:spec.level==='medium'?.7:1,
        durationMs:spec.level==='light'?120:spec.level==='medium'?150:210,
        rot: this.facing * (this.charId==='KIBA'&&!this.isWolf?(id==='ATTACK_4'?-.45:.35):0),depth:this.y+24,maxDurationMs:500,followMs:spec.level==='light'?45:70,
      });
      return;
    }
    if (spec.level !== 'heavy' && spec.level !== 'finisher') return;
    // El REMATE tiene su propio arco por elemento: si remate y golpe fuerte
    // dejan la misma estela, el remate no se nota que lo es. Solo donde hay
    // una familia especifica; el resto sigue con la estela elemental normal.
    const remate = spec.level === 'finisher';
    const esp = remate ? (this.cfg.fx === 'electric' ? 'electric_slash'
      : this.cfg.fx === 'void' ? 'infernal_slash' : '') : '';
    const fam = this.isWolf ? 'universal_corrupted_trail'
      : esp && this.world.fx?.disponible(esp) ? esp
      : this.cfg.fx === 'electric' ? 'universal_electric_trail'
      : this.cfg.fx === 'fire' ? 'universal_fire_trail'
      : this.cfg.fx === 'void' ? 'universal_void_trail'
      : this.cfg.fx === 'metal' ? 'universal_divine_trail'
      : 'universal_ice_trail';
    const alcance = rel.x + rel.w * 0.6;
    this.world.fx?.play(fam, this.x + this.facing * alcance, this.y - this.z - (rel.y + rel.h * 0.5), {
      facing: this.facing, depth: this.y + 25,
      scale: 0.8 + (spec.level === 'finisher' ? 0.5 : 0.2),
      rot: this.facing * -0.25,
    });
  }

  strikeBox(box: Box, y: number, spec: HitSpec, id: string): void {
    this.extraHits.push(this.buildHit(box, y, spec, id));
    this.phase4Release(id);
  }

  private buildHit(box: Box, y: number, s: HitSpec, id: string): ActiveHit {
    return {
      box, y,
      hit: {
        damage: s.damage, hitstun: s.hitstun, hitstop: s.hitstop, knockbackX: s.kbX * knockbackScale(s.level, s.kbY, !!s.knockdown), knockbackY: s.kbY,
        knockdown: !!s.knockdown, level: s.level, shake: { amp: s.shake[0], frames: s.shake[1] }, dir: this.facing,
        px: this.facing > 0 ? box.x1 - 20 : box.x0 + 20, py: (box.b + box.t) / 2, attackId: id,
        radial: s.radial, ground: s.ground, super: s.super, fxBlue: this.cfg.fx === 'electric'&&!this.isWolf, metal: this.cfg.fx === 'metal'&&!this.isWolf, claw:this.isWolf,fire:this.cfg.fx==='fire'&&!id.includes('CHRONO'),
        vfxElement:this.isWolf?'physical':this.charId==='SOREN'?'void':this.charId==='AZAEL'?'divine':undefined,
      },
    };
  }

  clampX(x: number): number {
    return Math.max(this.world.minX() + this.edgeInset, Math.min(this.world.maxX() - this.edgeInset, x));
  }

  // ---------------------------------------------------------------- SALTO
  private updateJumpStart(): void {
    if (!this.isWolf && this.techCd.launcher <= 0 && !this.weapon && this.input.consume('attack', KIBA.buffer.attack)) {
      this.input.consume('jump', KIBA.buffer.jump); this.techCd.launcher = this.cfg.techs.launcher.cooldown;
      if (this.startMove('LAUNCHER')) return;
    }
    this.vx = approach(this.vx, 0, 2200 * TICK); // conserva inercia en la preparación
    this.vy = approach(this.vy, 0, KIBA.decel * TICK);
    this.move(TICK);
    if (this.stateFrame + 1 >= KIBA.jump.startup) {
      this.vz = KIBA.jump.vz * this.form.jumpVzMul * this.cfg.jumpVzMul;
      this.vy = 0; // la profundidad se conserva durante el salto
      this.changeState('JUMP');
      this.world.effects.dust(this.x, (this.y - this.baseZ), 3, 30);
    }
  }

  /**
   * Operación Campaña Legendaria · superficies de las plataformas. `z` es la altura sobre la superficie pisada
   * (`baseZ`), así que la máquina de estados no cambia: en el aire se rebasa la cota bajo los pies (aterriza en la
   * superficie más alta que queda por debajo); en el suelo, si la superficie desaparece o se acaba, cae; si sube o
   * baja (ascensor, plataforma que se hunde) la sigue. Sin `world.floorAt` no hace nada.
   */
  private applySupport(): void {
    const floorAt = this.world.floorAt;
    if (!floorAt || this.dead) return;
    const abs = this.z + this.baseZ;
    // Ayuda de borde: cerca del ápice o cayendo, una superficie hasta 40 px por encima de los pies cuenta como alcanzada.
    const assist = this.z > 0 && this.vz <= 160 ? 40 : 0;
    const floor = floorAt(this.x, this.y, abs + assist);
    if (floor === this.baseZ) return;
    const grounded = this.z <= 0 && this.state !== 'JUMP' && this.state !== 'FALL';
    if (grounded && floor < this.baseZ - 3) {
      // Borde o superficie que se retira: conserva la altura absoluta y cae.
      this.baseZ = floor; this.z = abs - floor; this.vz = Math.min(this.vz, 0);
      if (this.state !== 'KNOCKBACK' && this.state !== 'KNOCKDOWN') this.changeState('FALL', true);
      return;
    }
    if (grounded) { this.baseZ = floor; this.z = 0; return; } // ascensor / superficie que se mueve
    this.baseZ = floor; this.z = Math.max(0, abs - floor);
  }

  /**
   * Muerte ambiental (lava, foso, derrumbe): se aplica en cualquier estado —también derribado o invulnerable—
   * y sigue el flujo normal de vidas / continuar de la escena (que vigila `dead`).
   */
  forceDeath(): void {
    if (this.dead) return;
    this.hp = 0; this.dead = true; this.dying = true; this.invuln = 0; this.hitstop = 0;
    this.vx = this.vy = 0; this.vz = 0;
    this.changeState('DEAD', true);
  }

  /** Pulso de aterrizaje (sombra que recupera su forma). */
  landPulse = 0;

  private steerChase(): void {
    const target = this.airPartner;
    if (!target) { this.chased = null; return; }
    const offset = (target.x - this.x) * this.facing - 105;
    if (this.axis().x * this.facing < -.4 || offset < -100) { this.chased = null; return; }
    this.vx = approach(this.vx, this.facing * Math.max(-160, Math.min(520, offset * 8)), 3200 * TICK);
    this.vy = Math.max(-200, Math.min(200, (target.y - this.y) * 8));
    // Muelle de altura: durante los golpes aéreos Kiba acompaña la trayectoria del rival.
    // En el salto libre solo ayuda a SUBIR (nunca lo sostiene artificialmente al caer).
    const P = COMBAT.juggle.pursuit;
    const goal = target.z + target.vz * P.leadFrames * TICK - P.below;
    const want = Math.max(-P.maxTrack, Math.min(P.maxTrack, (goal - this.z) * P.gain + target.vz * .5));
    if (this.state === 'AIR_SPECIAL' || want > this.vz) this.vz = approach(this.vz, want, P.accel * TICK);
  }

  private updateAir(): void {
    const ax = this.axis();
    if (this.chased && ax.x * this.facing < -.4) this.chased = null;
    if (this.tryAirSpecial()) return;
    if (this.tryAirAttack()) return;
    if (ax.x !== 0) {
      this.facing = ax.x > 0 ? 1 : -1;
      this.vx = approach(this.vx, ax.x * KIBA.jump.airSpeedX * this.form.speedMul * (this.vividKiba && vividity.has('feather') ? 1.16 : 1), KIBA.jump.airAccel * TICK);
    } else {
      this.vx = approach(this.vx, 0, 600 * TICK);
    }
    this.vy = approach(this.vy, ax.y * this.speedY * .58, KIBA.jump.airAccel * .42 * TICK);
    this.steerChase();
    this.vz -= (this.vz > 0 ? KIBA.jump.gravityUp : KIBA.jump.gravityDown) * this.grav * TICK;
    this.z += this.vz * TICK;
    this.move(TICK);
    if (this.state === 'JUMP' && this.vz <= 0) this.changeState('FALL');
    if (this.z <= 0) {
      const vi = -this.vz; // velocidad de caída: aterrizaje pesado = juice mayor
      this.z = 0; this.vz = 0;
      this.changeState('LAND');
      const heavy = vi > KIBA.jump.vz * 1.05;
      this.world.sfx.play(heavy?'landHeavy':'landSoft');
      this.world.effects.landing(this.x, this.y - this.baseZ, heavy ? 2 : vi > KIBA.jump.vz * 0.8 ? 1 : 0, this.waveElement);
      if (heavy && this.cfg.id === 'KIBA' && !this.isWolf) this.world.emitWorld?.({
        kind: 'HEAVY_LANDING', x: this.x, y: this.y, source: this, contact: 'GROUND',
        mass: 'NORMAL', force: 'HEAVY', power: .58, radius: 130, cameraHandled: true,
      });
      if (heavy) this.world.cam.hit(2.5, 6, 0);
      this.landPulse = 1;
    }
  }

  private updateLand(): void {
    const f = this.stateFrame;
    this.vx = approach(this.vx, 0, KIBA.jump.landFriction * TICK);
    this.vy = 0;
    this.move(TICK);
    const agile = this.vividKiba && vividity.has('feather');
    if (f >= KIBA.jump.landCancelAt - (agile ? 2 : 0)) {
      if (this.trySuper() || this.trySpecial()) return;
      if (this.tryTechs()) return;
      if (this.tryAttack()) return;
      if (this.tryJump()) return;
      const ax = this.axis();
      if (ax.x !== 0 || ax.y !== 0) {
        if (ax.x !== 0) this.facing = ax.x > 0 ? 1 : -1;
        this.changeState('WALK');
        this.kickStart(ax);
        return;
      }
    }
    if (f + 1 >= KIBA.jump.landFrames - (agile ? 2 : 0)) this.changeState('IDLE');
  }

  // ---------------------------------------------------------------- ATAQUE
  private startAttack(n: number): boolean {
    const def = this.attackTable['ATTACK_' + n];
    if (!def || !this.changeState(def.id)) return false;
    this.attack = def;
    this.atkFrame = 0;
    this.hitList.clear();
    this.attackConnected = false;
    this.comboIndex = n;
    const ax = this.axis();
    if (ax.x !== 0) this.facing = ax.x > 0 ? 1 : -1; // girar al iniciar/encadenar
    this.vx = this.facing * def.lunge.speed;
    this.vy *= 0.3;
    if (this.charId === 'KIBA' && !this.isWolf && !this.isStorm)
      phase4PunchCharge(this,def.id,def.startup,() => this.state === def.id && this.attack === def);
    if (this.charId==='KIBA' && this.isStorm && def.id==='ATTACK_4')
      energyEffect(this.world,{shape:'crescent',ramp:this.isStorm?'allyDivine':'kiba',
        anchor:()=>this.attack===def?powerAnchor(this,'foot')():null,depth:this.y+17,
        facing:this.facing,start:0,end:3,durationMs:def.startup*1000/60,size:.78});
    return true;
  }

  private updateAttack(): void {
    const def = this.attack!;
    const f = this.atkFrame;
    const total = attackTotal(def);
    const ax = this.axis();

    // Giro tolerante en los primeros frames (cambios de dirección no torpes)
    if (f < KIBA.turnWindow && ax.x !== 0 && Math.sign(ax.x) !== this.facing) {
      this.facing = ax.x > 0 ? 1 : -1;
      this.vx = this.facing * def.lunge.speed;
    }
    // Paso adelante propio del ataque y luego frenado
    if (f < def.lunge.frames) this.vx = this.facing * def.lunge.speed * (1 - 0.6 * (f / def.lunge.frames));
    else this.vx = approach(this.vx, 0, 15000 * TICK);
    this.vy = approach(this.vy, ax.y * this.speedY * KIBA.attackDepthDrift, 9000 * TICK);
    this.move(TICK);

    // ¿Cancelar en especial/super? Solo tras conectar o al terminar la fase activa (ventanas permitidas)
    if (this.attackConnected ? f >= def.startup + 1 : f >= def.startup + def.active) {
      if (this.trySuper() || this.trySpecial()) return;
    }
    if (this.charId === 'KIBA' && this.attackConnected && f >= def.comboWindow[0]
        && f <= def.comboWindow[1] && this.tryLauncher()) return;
    // ¿Encadenar? (ventana de combo + buffer: se recuerda si se pulsó un poco antes)
    if (this.vividStyle === 'wolf' && vividity.has('pursuit') && def.knockdown && this.attackConnected
      && f >= def.startup + def.active && this.chased && this.input.consume('jump', KIBA.buffer.jump)) {
      const victim = this.chased;
      if (!victim.dead && victim.canBeHit() && this.chaseJump(true)) return;
    }
    if (def.cancelInto.length && f >= def.comboWindow[0] && f <= def.comboWindow[1] && this.input.has('attack', KIBA.buffer.attack)) {
      const nextId = def.cancelInto[0];
      this.input.consume('attack', KIBA.buffer.attack);
      if (this.startAttack(Number(nextId.slice(-1)))) return;
    }
    // ¿Cancelar recovery hacia movimiento / salto?
    if (f >= def.moveCancelAt) {
      if (this.input.consume('jump', KIBA.buffer.jump) && this.changeState('JUMP_START')) return;
      if (ax.x !== 0 || ax.y !== 0) {
        if (ax.x !== 0) this.facing = ax.x > 0 ? 1 : -1;
        if (this.changeState('WALK')) { this.kickStart(ax); return; }
      }
    }
    // Hitbox activa (se calcula DESPUÉS de decidir cancelaciones para no duplicar golpes)
    if (f >= def.startup && f < def.startup + def.active) {
      const rel = def.hitboxByFrame ? def.hitboxByFrame[Math.min(f - def.startup, def.hitboxByFrame.length - 1)] : def.hitbox;
      const box = this.toWorld(rel);
      if (f === def.startup) this.attackStartFx(def, box);
      this.activeHit = {
        box,
        hit: {
          damage: Math.round(def.damage * this.form.damageDealtMul), hitstun: def.hitstun, hitstop: def.hitstop,
          knockbackX: def.knockbackX * knockbackScale(def.level, def.knockbackY, def.knockdown), knockbackY: def.knockbackY, knockdown: def.knockdown,
          level: def.level, shake: def.shake, dir: this.facing,
          px: this.facing > 0 ? box.x1 - 14 : box.x0 + 14, py: (box.b + box.t) / 2, attackId: def.id,
          claw: this.isWolf, metal: this.cfg.fx === 'metal' && !this.isWolf,
          fxBlue:this.cfg.fx==='electric'&&!this.isWolf,fire:this.cfg.fx==='fire'&&!this.isWolf,
          vfxElement:this.isWolf?'physical':this.charId==='SOREN'?'void':this.charId==='AZAEL'?'divine':undefined,
        },
      };
    }
    this.atkFrame++;
    if (this.atkFrame >= total) {
      const a2 = this.axis();
      this.changeState(a2.x !== 0 || a2.y !== 0 ? 'WALK' : 'IDLE');
      if (this.state === 'WALK') this.kickStart(a2);
    }
  }

  private addHitProgress(victim: Fighter, h: HitData): void {
    this.superMeter = Math.min(METER.superMax, this.superMeter + h.damage * METER.superPerDamageDealt);
    if (this.vividKiba && h.fxBlue) {
      if (!this.isStorm) this.stormCharge = Math.min(STORM_MAX, this.stormCharge + h.damage * (vividity.has('conduit') ? .68 : .38));
      if (vividity.has('capacitor') && victim.status.has('electrified')) this.energy = Math.min(METER.energyMax, this.energy + 2);
    }
  }

  onProjectileConnected(victim: Fighter, hit: HitData): void {
    this.addHitProgress(victim, hit);
  }

  onHitConnected(victim: Fighter, h: HitData): void {
    this.attackConnected = true;
    this.addHitProgress(victim, h);
    if (this.vividStyle === 'wolf' && h.knockdown) this.markChase(victim);
    if (!this.curMove&&!this.isWolf) this.energy = Math.min(METER.energyMax, this.energy + METER.energyPerHit + h.damage * METER.energyPerDamage);
    if (!this.victims.includes(victim)) this.victims.push(victim);
    this.curMove?.onHit?.(this);
  }

  // ---------------------------------------------------------------- TRANSFORMACIÓN (T)
  private tryTransform(): boolean {
    if (!this.cfg.hasForms) { this.input.consume('transform', KIBA.buffer.transform); return false; }
    if (this.transformCd > 0 || !this.input.consume('transform', KIBA.buffer.transform)) return false;
    if (this.isStorm) return this.beginStorm('descend');
    const previewWolf = kibaPhase2Enabled && this.cfg.id === 'KIBA' && this.vividStyle === 'original';
    if (!previewWolf && this.vividKiba && vividity.ascension) {
      if (this.stormCharge < STORM_MAX) { bus.superFail = 22; return false; }
      return this.beginStorm('ascend');
    }
    if(!this.isWolf&&this.energy<WOLF_POWER.entryMin){bus.energyFail=22;return false;}
    if (!this.changeState('TRANSFORM')) return false;
    if(!this.isWolf)this.energy-=WOLF_POWER.entryCost;
    this.transformTo = this.isWolf ? 'HUMAN' : 'WEREWOLF';
    this.world.emitWorld?.({kind:'TRANSFORMATION_START',x:this.x,y:this.y,source:this,force:'HEAVY',element:'ELECTRIC',radius:350,power:.6});
    this.vx *= 0.4; this.vy = 0;
    // humano → lobo: cinemática de vídeo; la sim se congela y al corte el lobo YA está en pantalla (misma escala oficial)
    // (lobo → humano: basta declarar `TRANSFORM_HUMAN` en cfg.cinematics; hoy no hay vídeo y usa la secuencia procedural)
    const cine = this.cfg.cinematics?.[this.transformTo === 'WEREWOLF' ? 'TRANSFORM_WOLF' : 'TRANSFORM_HUMAN'];
    if (cine && !previewWolf) this.world.cinematic(cine, () => this.finishTransformCinematic());
    return true;
  }

  /** Corte del vídeo de transformación: forma destino inmediata (sin frame humano), sin ghost y con el estallido ya hecho. */
  private finishTransformCinematic(): void {
    if (this.state !== 'TRANSFORM') return;
    this.setForm(this.transformTo);
    this.stateFrame = TRANSFORM.swapAt; // salta a la fase "lobo" de la secuencia (silueta blanca → agachado → idle)
    this.rig.reset();
    this.world.effects.morphBurst(this.x, this.y, 150);
    this.world.sfx.play('morph');
    this.world.cam.hit(5, 9, this.facing);
    this.updateVisual();
    this.prevX = this.x; this.prevY = this.y; this.prevZ = this.z;
  }

  private beginStorm(transition: 'ascend' | 'descend'): boolean {
    if (!this.changeState('TRANSFORM', this.state === 'RUN' || this.state === 'LAND')) return false;
    this.stormTransition = transition;
    this.vx = this.vy = 0;
    if (transition === 'ascend') this.stormCharge = 0;
    this.world.sfx.play(transition === 'ascend' ? 'vv_ascend' : 'vv_descend');
    this.world.emitWorld?.({ kind: 'TRANSFORMATION_START', x: this.x, y: this.y, source: this,
      force: 'HEAVY', element: 'ELECTRIC', radius: 370, power: .85 });
    return true;
  }

  private updateStormTransform(transition: 'ascend' | 'descend'): void {
    const f = this.stateFrame;
    const entering = transition === 'ascend';
    const burst = entering ? 34 : 22;
    if (f === 1 && entering) this.world.cam.punchZoom(.083, 24, 8, 23);
    if (f % 4 === 0) {
      const y = this.y - this.baseZ;
      const reach = 60 + f * 2.7;
      this.world.effects.arcs(this.x, y - 136, entering ? 3 : 2, reach, 0, Math.PI * 2, [0xb0dfff, 0xffe2a3]);
      if (f % 8 === 0) this.world.effects.groundRing(this.x, y, reach + 24, 238);
    }
    if (f === burst) {
      this.setForm(entering ? 'STORM' : 'HUMAN');
      this.stormTicks = entering ? STORM_TICKS : 0;
      this.rig.reset();
      this.world.effects.morphBurst(this.x, this.y - this.baseZ, 160);
      if (entering) {
        this.world.effects.flash(.22, 160);
        this.world.cam.hit(9, 12, this.facing);
        this.world.emitWorld?.({ kind: 'TRANSFORMATION_COMPLETE', x: this.x, y: this.y, source: this,
          force: 'MASSIVE', element: 'ELECTRIC', mass: 'DIVINE', contact: 'GROUND', radius: 340, cameraHandled: true });
      }
    }
    if (f + 1 >= (entering ? 60 : 42)) {
      this.stormTransition = null;
      this.transformCd = 32;
      this.changeState('IDLE');
    }
  }

  private updateTransform(): void {
    if (this.stormTransition) { this.updateStormTransform(this.stormTransition); return; }
    const f = this.stateFrame;
    this.vx = approach(this.vx, 0, 5000 * TICK);
    this.vy = 0;
    this.move(TICK);
    // La energia de la transformacion ACOMPANA la carga: nace con ella, la
    // sigue mientras Kiba se encorva y se suelta justo en el estallido. No es
    // el morfado dibujado (eso lo hace el cambio de sprite y la cinematica);
    // es la energia que lo rodea, que es lo que faltaba en pantalla.
    if(this.transformTo==='WEREWOLF'&&f===1) {
      const effect=energyEffect(this.world,{shape:'sigil',ramp:'wolf',
        anchor:()=>this.state==='TRANSFORM'?powerAnchor(this,'chest')():null,depth:this.y-4,start:0,end:3,
        durationMs:TRANSFORM.swapAt*1000/60,size:1.35});
      if(!effect&&this.world.fx?.disponible('prod_kiba_aura'))
        this.wolfFx=this.world.fx.attach('prod_kiba_aura',this,{depth:this.y-4,maxLoops:4,maxDurationMs:2500});
    }
    // =================================================================
    //  LAS CINCO FASES, sobre la MISMA linea de tiempo de 36 frames.
    //  No se alarga la tecnica: alargarla moveria la ventana de cancelacion
    //  y el enfriamiento, es decir, el balance. Lo que si continua despues
    //  es el RESIDUO, que no bloquea al jugador.
    // =================================================================
    if (this.transformTo === 'WEREWOLF') {
      const e = this.world.effects;
      // --- FASE 1 · ACUMULACION (0 → 5): se concentra. Poco y creciendo.
      if (f === 2) {
        this.world.cam.punchZoom(0.035, 6, 10, 22);   // acercamiento moderado
        this.world.atmo?.rafaga(0.35);
      }
      if (f > 0 && f < 6 && f % 2 === 0) {
        const p = f / 6;
        e.arcs(this.x, this.y - 110, 1, 40 + p * 30, 0, Math.PI * 2, [0x8bccff, 0xffffff]);
        e.dust(this.x, this.y, 1, 20 + p * 20);
        // Las particulas cercanas se vienen HACIA el: impulso negativo.
        e.parts.impulse?.(this.x, this.y - 60, 230, -0.30 - p * 0.25);
      }
      // --- FASE 2 · SOBRECARGA (6 → burstAt): ramifica y el suelo acusa.
      if (f >= 6 && f < TRANSFORM.burstAt) {
        const p = (f - 6) / Math.max(1, TRANSFORM.burstAt - 6);
        if (f % 2 === 0) {
          this.world.cam.hit(0.5 + p * 1.1, 2, 0);
          e.arcs(this.x, this.y - 120, 2 + Math.round(p * 2), 70 + p * 80, 0, Math.PI * 2, [0x8bccff, 0xffffff]);
          e.light(this.x, this.y - 90, 150 + p * 130, 0.14 + p * 0.16, 90, 0x8bccff);
          e.parts.impulse?.(this.x, this.y - 40, 260 + p * 120, -0.45 - p * 0.35);
        }
        if (f % 4 === 0) e.groundRing(this.x, this.y, 90 + p * 130, 260);  // presion sobre el suelo
        if (f === 9) this.world.atmo?.rafaga(0.8);
      }
      // --- FASE 3 · TRANSFORMACION: el estallido y la reaccion del mundo.
      if (f === TRANSFORM.burstAt) {
        e.morphBurst(this.x, this.y, 150);
        this.world.sfx.play('morph');
        this.world.cam.hit(7, 11, this.facing);
        this.world.cam.punchZoom(0.06, 2, 4, 20);
        this.wolfFx?.soltar(); this.wolfFx = undefined;
        this.world.fx?.play('prod_kiba_ground_wave', this.x, this.y,
          { depth: this.y - 2, scale: 2, facing: this.facing });
        // Ahora el impulso es HACIA FUERA: lo que se habia atraido sale.
        e.parts.impulse?.(this.x, this.y - 40, 520, 1.5);
        e.dust(this.x, this.y, 10, 170);
        e.groundRing(this.x, this.y, 300, 420);
        this.world.atmo?.rafaga(1.25);
        // Iluminacion BREVE del escenario. Corta a proposito: un fogonazo
        // sostenido taparia al personaje justo en su frame clave.
        e.light(this.x, this.y - 120, 620, 0.30, 150, 0x9fd8ff);
      }
      // --- FASE 4 · LIBERACION (tras el cambio): descargas residuales que se
      //     van espaciando y escombro que cae. El mundo se estabiliza solo.
      if (f > TRANSFORM.swapAt && f < TRANSFORM.frames) {
        const p = 1 - (f - TRANSFORM.swapAt) / (TRANSFORM.frames - TRANSFORM.swapAt);
        if (f % 5 === 0) e.arcs(this.x, this.y - 100, 1, 50 * p, 0, Math.PI * 2, [0x8bccff, 0xffffff]);
        if (f % 7 === 0) e.dust(this.x, this.y, 2, 60 * p);
      }
    }
    if (f === TRANSFORM.swapAt) {this.setForm(this.transformTo);if(this.transformTo==='WEREWOLF'){this.hitstop=Math.max(this.hitstop,4);this.world.emitWorld?.({kind:'TRANSFORMATION_COMPLETE',x:this.x,y:this.y,source:this,force:'MASSIVE',element:'ELECTRIC',mass:'HEAVY',contact:'GROUND',radius:260,cameraHandled:true});}}
    if (f >= TRANSFORM.moveCancelAt) {
      if (this.tryAttack()) return;
      const ax = this.axis();
      if (ax.x !== 0 || ax.y !== 0) {
        if (ax.x !== 0) this.facing = ax.x > 0 ? 1 : -1;
        if (this.changeState('WALK')) { this.kickStart(ax); this.transformCd = TRANSFORM.cooldown; return; }
      }
    }
    if (f + 1 >= TRANSFORM.frames) {
      this.transformCd = TRANSFORM.cooldown;
      this.changeState('IDLE');
    }
  }

  // ---------------------------------------------------------------- DAÑO
  /**
   * Clasifica el golpe: HIT (ligero) · HEAVY_HIT (fuerte) · HEAVY_HIT→KNOCKBACK→KNOCKDOWN (derribo).
   * Derribo: golpe con `knockdown`, muerte, o varios golpes encadenados (anti-stunlock: no se puede
   * quedar atrapado indefinidamente en HIT).
   */
  receiveHit(h: HitData, _from: Fighter): boolean {
    if (!this.canBeHit()) return false;
    const F = this.form;
    this.hp = Math.max(0, this.hp - Math.max(1, Math.round(h.damage * F.damageTakenMul * (this.cfg.dmgTakenMul ?? 1) * difficulty.cfg.dmgMul)));
    this.weaponN = 0;
    this.hitstop = victimHitstop(h, FEEL.hitstopScale, this.hp <= 0);
    this.kbWallHit = false;
    this.facing = h.dir > 0 ? -1 : 1; // mira a quien le golpeó
    this.hitChain = this.sinceHit <= KD.chainWindow ? this.hitChain + 1 : 1;
    this.sinceHit = 0;
    const heavy = h.level === 'heavy' || h.level === 'finisher' || h.damage >= 9;
    const stable = this.vividKiba && vividity.has('footing') && !heavy;
    const down = h.knockdown || this.hp <= 0 || this.hitChain >= F.knockdownChain + (stable ? 1 : 0);
    if(down)this.fallBackward=h.level==='finisher'||h.knockbackX>=560||h.knockbackY>=300;
    this.hitstunLeft = Math.max(8, Math.round((h.hitstun || KIBA.hit.defaultStun) * F.hitstunTakenMul * (this.cfg.stunMul ?? 1)));
    this.hitFlash = flashFrames(h.level);
    this.attack = null;
    this.activeHit = null;
    this.extraHits = [];
    this.curMove?.end?.(this); this.releaseMoveFx();
    this.curMove = null; this.hidden = false; this.depthBias = 0; this.shadow.setVisible(true);
    this.superMeter = Math.min(METER.superMax, this.superMeter + h.damage * METER.superPerDamageTaken);
    const resolve = this.vividKiba && !this.vividResolve && this.hp > 0 && this.hp <= this.maxHp * .25 && vividity.has('resolve');
    if (resolve) {
      this.vividResolve = true;
      this.energy = Math.min(METER.energyMax, this.energy + 28);
      this.world.effects.light(this.x, this.y - this.z - 128, 190, .3, 270, 0xffcf83);
    }
    const kb = F.knockbackTakenMul * (this.cfg.knockMul ?? 1) * (resolve ? .42 : stable ? .73 : 1);
    if (this.hp <= 0) { this.dead = true; this.dying = true; }
    if (down) {
      this.kbVx = h.dir * Math.max(KD.minKnockVx, h.knockbackX) * kb;
      this.kbVz = Math.max(KD.minKnockVz, h.knockbackY * 0.85) * (0.6 + 0.4 * kb);
      this.vx = h.dir * h.knockbackX * 0.25 * kb; this.vy = 0;
      this.hitChain = 0;
      this.changeState('HEAVY_HIT', true);
    } else {
      this.vx = h.dir * h.knockbackX * kb;
      this.vy = 0;
      if (h.knockbackY > 0 || this.z > 0) this.vz = Math.max(this.vz, h.knockbackY * 0.6);
      this.changeState(heavy ? 'HEAVY_HIT' : 'HIT', true);
    }
    this.pendingKnock = down;
    return true;
  }
  private pendingKnock = false;
  private kbWallHit = false;

  /** Lanzado contra el límite de pantalla / un bloqueador: rebota una vez (sin atravesar) con polvo y sacudida. */
  protected onWall(side: 1 | -1, speed: number): void {
    if (this.state !== 'KNOCKBACK' || this.kbWallHit || speed < COMBAT.bounce.wallMinSpeed) return;
    this.kbWallHit = true;
    this.vx = -side * speed * COMBAT.bounce.wallVxMul;
    this.vz = Math.max(this.vz, COMBAT.bounce.wallPop * 0.8);
    this.world.effects.wallImpact(this.x + side * 24, this.y, this.z, side);
    this.world.cam.hit(6, 8, -side);
    this.world.sfx.play('wall');
  }

  /** HIT y HEAVY_HIT: reacción en el sitio. Si el golpe derriba, HEAVY_HIT es solo el impacto y encadena KNOCKBACK. */
  private updateHit(): void {
    if (this.z > 0 || this.vz > 0) {
      this.vz -= KIBA.jump.gravityDown * this.grav * TICK;
      this.z += this.vz * TICK;
      if (this.z <= 0) { this.z = 0; this.vz = 0; this.world.effects.dust(this.x, (this.y - this.baseZ), 3, 30); }
    }
    this.vx = approach(this.vx, 0, KIBA.hit.recoilFriction * TICK);
    this.move(TICK);
    if (this.pendingKnock) {
      if (this.stateFrame + 1 >= KD.heavyHitFrames) {
        this.pendingKnock = false;
        this.vx = this.kbVx; this.vz = this.kbVz;
        this.changeState('KNOCKBACK');
      }
      return;
    }
    this.hitstunLeft--;
    if (this.hitstunLeft <= 0 && this.z === 0) {
      this.vx = 0;
      const a = this.axis();
      this.changeState('IDLE');
      this.invuln = KIBA.hit.invulnAfter;
      if (a.x !== 0 || a.y !== 0) { /* el IDLE del siguiente tick arranca WALK al instante */ }
    }
  }

  /** En el aire, sin control: parábola hacia atrás. */
  private updateKnockback(): void {
    this.vz -= KIBA.jump.gravityDown * 0.8 * this.grav * TICK;
    this.z += this.vz * TICK;
    this.vx = approach(this.vx, 0, 350 * TICK);
    this.move(TICK);
    if (this.z <= 0 && this.stateFrame > 1) {
      this.z = 0; this.vz = 0;
      this.vx *= 0.55;
      this.world.effects.dust(this.x, (this.y - this.baseZ), 7, 60);
      this.world.effects.shock(this.x, (this.y - this.baseZ), this.dying ? 1.3 : 1);
      this.world.sfx.play('thud');
      this.world.cam.hit(this.dying ? 9 : 6, 9, this.vx >= 0 ? 1 : -1);
      this.changeState('KNOCKDOWN');
    }
  }

  /** Impacto contra el suelo y rebote (kd_5 → kd_6). */
  private updateKnockdown(): void {
    this.vx = approach(this.vx, 0, KD.groundFriction * TICK);
    this.move(TICK);
    if (this.stateFrame === 4 && Math.abs(this.vx) > 60) this.world.effects.dust(this.x, (this.y - this.baseZ), 2, 40);
    if (this.stateFrame + 1 >= KD.impactFrames + KD.settleFrames) {
      if (this.dying) { this.vx = 0; this.changeState('DEAD', true); return; }
      this.changeState('GROUND');
    }
  }

  /** Tumbado: SIN movimiento, SIN ataques, invulnerable. Se vacía el buffer para que nada "se cuele" al levantarse. */
  private updateGround(): void {
    this.vx = approach(this.vx, 0, KD.groundFriction * TICK);
    this.vy = 0;
    this.move(TICK);
    this.input.clear();
    if (this.stateFrame + 1 >= KD.groundFrames) {
      this.getUpDur = this.ko.getUpFrames;
      this.vx = 0;
      this.changeState('GET_UP');
    }
  }

  /** Levantarse (provisional: ver KD.getUpHuman). Sigue invulnerable; al terminar da una breve ventana extra. */
  private updateGetUp(): void {
    this.vx = 0; this.vy = 0;
    if (this.stateFrame + 1 >= this.getUpDur) {
      const a = this.axis();
      this.changeState(a.x !== 0 || a.y !== 0 ? 'WALK' : 'IDLE');
      this.invuln = KD.invulnAfterGetUp;
      if (this.state === 'WALK') this.kickStart(a);
    }
  }

  private updateDead(): void {
    if (this.z > 0) {
      this.vz -= KIBA.jump.gravityDown * TICK;
      this.z = Math.max(0, this.z + this.vz * TICK);
    }
    this.vx = approach(this.vx, 0, 3000 * TICK);
    this.move(TICK);
  }

  /** Atajo de desarrollo: probar HIT sin enemigo. */
  debugHit(kind: 'light' | 'heavy' | 'down' = 'light'): void {
    const dir = (this.facing > 0 ? -1 : 1) as 1 | -1;
    this.invuln = 0;
    const d = { light: [6, 'medium', false, 300], heavy: [10, 'heavy', false, 420], down: [14, 'finisher', true, 700] }[kind] as [number, HitData['level'], boolean, number];
    this.receiveHit({
      damage: d[0], hitstun: KIBA.hit.defaultStun + (kind === 'heavy' ? 8 : 0), hitstop: 5, knockbackX: d[3], knockbackY: kind === 'down' ? 420 : 0, knockdown: d[2],
      level: d[1], shake: { amp: 3, frames: 6 }, dir, px: this.x, py: 150, attackId: 'debug',
    }, this);
    this.world.effects.spark(this.x, this.y, 150, 'medium', dir);
    this.world.cam.hit(3, 6, dir);
  }

  // ===================================================================
  //  Hurtbox / debug
  // ===================================================================
  getHurtbox(): Box | null {
    if (this.dead || this.hidden) return null;
    const collidablePose = this.runHurtboxPose ?? this.frameId;
    const rel = this.isWolf ? WOLF_HURTBOX[this.frameId] ?? WOLF_HURTBOX.default : this.cfg.hurtbox(collidablePose);
    return this.toWorld(rel);
  }

  private attackPhase(): string {
    const d = this.attack!;
    const f = this.atkFrame;
    return f < d.startup ? `startup ${f}/${d.startup}` : f < d.startup + d.active ? `ACTIVE ${f - d.startup + 1}/${d.active}` : `recovery ${f - d.startup - d.active + 1}/${d.recovery}`;
  }

  debugLines(): string[] {
    const sp = Math.hypot(this.vx, this.vy).toFixed(0);
    const buf = this.input.snapshot();
    const b = (v: number) => (v > 100 ? '-' : String(v));
    return [
      `${this.cfg.name.toUpperCase()}  STATE ${this.state} (f${this.stateFrame})  FORMA ${this.formId}  cadena ${this.hitChain}`,
      `ANIM   ${this.frameId}  (${this.attack ? this.attackPhase() : this.curMove ? this.curMove.id + ' f' + this.mf : '-'})`,
      `HITSTUN ${Math.max(0, this.hitstunLeft)}  KB vx ${this.kbVx.toFixed(0)} vz ${this.kbVz.toFixed(0)}  hitbox ${this.activeHit || this.extraHits.length ? 'ACTIVA' : '-'}  ${this.canBeHit() ? 'golpeable' : 'INVULNERABLE'}`,
      `VEL    vx ${this.vx.toFixed(0)} vy ${this.vy.toFixed(0)} vz ${this.vz.toFixed(0)}  |v| ${sp}`,
      `POS    x ${this.x.toFixed(0)} y ${this.y.toFixed(0)} z ${this.z.toFixed(0)}`,
      `BUFFER atk ${b(buf.attack)}  jump ${b(buf.jump)}  esp ${b(buf.special)}  s1 ${b(buf.super1)}  s2 ${b(buf.super2)}`,
      `ENERGÍA ${this.energy.toFixed(0)}  SUPER ${this.superMeter.toFixed(0)}  mov ${this.curMove ? this.curMove.id + ' f' + this.mf : '-'}`,
      `COMBO  ${this.comboIndex}/${this.comboLen}  atkF ${this.attack ? this.atkFrame : '-'}  hitstop ${this.hitstop}`,
      `HP ${this.hp}  invuln ${this.invuln}  rechazos ${this.warnings} ${this.lastRejected}`,
    ];
  }

  // ===================================================================
  //  VISUAL (pose + animación procedural)
  // ===================================================================
  private chainPose:'contact'|'tension'|null=null;
  showChainPose(pose:'contact'|'tension'|null):void {
    this.chainPose=pose;
    if(pose)this.hitFlash=0;
    this.updateVisual();
  }

  private updateVisual(): void {
    const fx = newFx();
    const F = this.form;
    const wolf = this.isWolf;
    const C = this.cfg;
    const canonical = !wolf && C.id === 'KIBA';
    const KO = this.ko;
    const J = this.jumpSet;
    const idleFrames = wolf ? COMBAT_ART.wolf?.animations.idle.frames??['wolf_walk_3'] : C.idle.frames;
    const neutral = idleFrames[0];
    let id = neutral;
    this.runHurtboxPose = undefined;
    this.blendOverride = -1;
    const sf = this.stateFrame;
    const fallAngle=this.fallBackward?-88:88;
    switch (this.state) {
      case 'IDLE':
        if (!wolf && C.id === 'KIBA' && this.weapon && KIBA_ART.animations.objhold) {
          id = canonicalPose('objhold', this.idleTick % 36)!;
          break;
        }
        if (wolf) {
          id = idleFrames[Math.floor(this.idleTick/18)%idleFrames.length];
        } else {
          const total = C.idle.durations.reduce((n, d) => n + d, 0);
          let t = this.idleTick % total;
          id = C.idle.frames[0];
          for (let i = 0; i < C.idle.frames.length; i++) { if (t < C.idle.durations[i]) { id = C.idle.frames[i]; break; } t -= C.idle.durations[i]; }
          if (canonical && id.startsWith('k3_') && this.prevState === 'WALK' && sf < 4 && this.frames.k3_landing_2)
            id = 'k3_landing_2';
        }
        break;
      case 'DASH': {
        const poses = C.techs.run.frames;
        const i = sf < 3 ? 0 : sf < 6 ? 1 : sf < 9 ? 3 : sf < 12 ? 4 : 5;
        id = poses[Math.min(i,poses.length-1)];
        break;
      }
      case 'WALK': {
        const frames = wolf ? F.walkFrames : C.walk.frames;
        const per = (wolf ? F.walkStride : C.walk.stride) / frames.length;
        const step = this.walkPhase / per;
        id = frames[Math.floor(step) % frames.length];
        if (canonical && id.startsWith('k3_')) {
          const bridge = this.turnPoseTicks > 0 ? (this.turnPoseTicks > 3 ? 'k3_landing_1' : 'k3_walk_2')
            : this.prevState === 'RUN' && sf < 7
              ? (sf < 4 ? (this.frames.k3_vida2_6 ? 'k3_vida2_6' : 'k3_runatk_5') : 'k3_landing_2')
            : this.prevState === 'IDLE' && sf < 3 ? 'k3_walk_2' : undefined;
          if (bridge && this.frames[bridge]) id = bridge;
          else if (id === 'k3_walk_1' && step % 1 >= .55 && this.frames.k3_vida2_8) id = 'k3_vida2_8';
        }
        break;
      }
      case 'JUMP_START':
        if (!wolf && C.id === 'KIBA' && KIBA_ART.animations.jump) { id = canonicalPose('jump', sf)!; break; }
        id = J[0];
        break;
      case 'JUMP':
        id = this.vz > KIBA.jump.riseVz ? J[1] : J[2];
        if (canonical && sf < 4 && this.frames.k3_jump_2) id = 'k3_jump_2';
        break;
      case 'FALL':
        id = this.vz > KIBA.jump.dropVz ? J[3] : J[4];
        if (canonical && this.z < 46 && this.frames.k3_jump_6) id = 'k3_jump_6';
        break;
      case 'LAND':
        if (!wolf && C.id === 'KIBA' && KIBA_ART.animations.landing) { id = canonicalPose('landing', sf)!; break; }
        id = J[5];
        break;
      case 'ATTACK_1': case 'ATTACK_2': case 'ATTACK_3': case 'ATTACK_4': case 'ATTACK_5':
        if (this.attack) {
          // updateAttack advances atkFrame after producing the hitbox. Kiba's drawn
          // pose must describe the tick just simulated, including during hitstop.
          if (this.attack.anim) id = tlPick(this.attack.anim, C.id === 'KIBA' ? Math.max(0, this.atkFrame - 1) : this.atkFrame);
          else {
            id = this.attack.poses ? (this.atkFrame < this.attack.startup ? this.attack.poses[0] : this.attack.poses[1]) : this.attack.animation;
            this.attackFx(this.attack, Math.min(this.atkFrame, attackTotal(this.attack) - 1), fx);
          }
        } else id = neutral;
        break;
      case 'SPECIAL': case 'AIR_SPECIAL': case 'SUPER': {
        // updateMove also advances mf before this render pass. Preserve the other
        // characters' rendering while aligning human Kiba's impact poses and damage.
        id = this.curMove ? this.curMove.pose(this, C.id === 'KIBA' ? Math.max(0, this.mf - 1) : this.mf) : neutral;
        if (this.hidden) fx.alpha = 0;
        const tiltDive = this.curMove?.id === 'AIR_DIVE' && this.md.phase === 1;
        const p: PoseFx = id.startsWith('k3_') && !tiltDive ? {} : this.pfx;
        fx.rot += p.rot ?? 0; fx.ox += p.ox ?? 0; fx.oy += p.oy ?? 0;
        break;
      }
      case 'RUN': {
        const fr = wolf?F.walkFrames:C.techs.run.frames;
        id = fr[Math.floor(this.walkPhase / (C.techs.run.stride / fr.length)) % fr.length];
        if (canonical && fr.length === 6 && fr[0].startsWith('k3_')) {
          const phase = this.walkPhase / C.techs.run.stride % 1;
          // Retain the existing combat volume while the running cels follow their own cycle.
          const index = [.14, .24, .35, .49, .68, .82, 1].findIndex(end => phase < end);
          id = fr[Math.max(0, index - 1)];
          if ((sf < 3 || index === 1) && this.frames.k3_runatk_1) id = 'k3_runatk_1';
          this.runHurtboxPose = id;
          const running = kibaRunPose(this.walkPhase, this.frames);
          if (this.frames[running.id]) {
            id = running.id;
            fx.oy = -running.lift;
          }
        }
        if (!wolf&&!fr[0].startsWith('k3_')) { fx.rot = 7; fx.ox = 6; }
        break;
      }
      case 'SUPER_RECOVERY':
        id = this.recMove ? this.recMove.recovery!.pose(this.stateFrame) : neutral;
        break;
      case 'HIT': {
        const t = Math.min(1, sf / Math.max(6, this.hitstunLeft + sf));
        if (KO.hitSeq) id = tlPick(KO.hitSeq, sf); // arte nuevo: la reacción ya está dibujada (sin rot/escala procedural)
        else {
          id = KO.light; // legado: pose existente + retroceso
          const amp = KO.procedural ? 9 : 10;
          fx.rot = -amp * (1 - easeOut(t)) - 2 * (1 - t);
          fx.ox = -(KO.procedural ? 10 : 12) * (1 - easeOut(t));
        }
        if (this.hitFlash > 0) fx.tint = 0xffffff;
        break;
      }
      case 'HEAVY_HIT': {
        if (!wolf && C.id === 'KIBA' && KIBA_ART.animations.heavy) {
          id = canonicalPose('heavy', sf)!;
          if (this.hitFlash > 0) fx.tint = 0xffffff;
          break;
        }
        const t = Math.min(1, sf / Math.max(8, this.pendingKnock ? KD.heavyHitFrames : this.hitstunLeft + sf));
        // Kiba: kd_1 (con destello) → kd_2 (pierde el equilibrio). Procedural: pose de golpe con retroceso mayor.
        id = KO.procedural ? KO.heavy : sf < KD.heavyHitFrames || this.pendingKnock ? KO.heavy : KO.stagger;
        if (!KO.hitSeq) { fx.rot = (KO.procedural ? -15 : -4) * (1 - easeOut(t)); fx.ox = -16 * (1 - easeOut(t)); }
        if (this.hitFlash > 0) fx.tint = 0xffffff;
        break;
      }
      case 'KNOCKBACK':
        if(!wolf&&C.id==='KIBA'&&this.fallBackward&&COMBAT_ART.kibaBack.length){id=COMBAT_ART.kibaBack[sf<4?0:1];break;}
        if (!wolf && C.id === 'KIBA' && KIBA_ART.animations.knockback) {
          const f = KIBA_ART.animations.knockback.frames;
          id = sf < 4 ? f[0] : this.vz > -80 ? f[1] : f[2]; break;
        }
        if (KO.procedural) {
          id = this.vz > 0 ? KO.launch : KO.fall;
          fx.rot = fallAngle * easeOut(Math.min(1, sf / 20));
          fx.oy = -26 * Math.min(1, sf / 6);
        } else id = sf < KD.staggerFrames ? KO.stagger : this.vz > -80 ? KO.launch : KO.fall;
        break;
      case 'KNOCKDOWN':
        if(!wolf&&C.id==='KIBA'&&this.fallBackward&&COMBAT_ART.kibaBack.length){id=COMBAT_ART.kibaBack[sf<6?2:3];break;}
        if (KO.procedural) {
          id = KO.lying; fx.rot = fallAngle;
          const k = Math.max(0, 1 - sf / 9); fx.groundContact = true; fx.oy = -14 * k * Math.abs(Math.sin(sf * 0.6));
        } else if (this.dying && KO.dyingSeq) id = tlPick(KO.dyingSeq, sf);
        else if (KO.impactSeq) id = tlPick(KO.impactSeq, sf);
        else id = sf < KD.impactFrames ? KO.impact : KO.settle;
        break;
      case 'GROUND':
        if(!wolf&&C.id==='KIBA'&&this.fallBackward&&COMBAT_ART.kibaBack.length){id=COMBAT_ART.kibaBack[3];break;}
        id = KO.lying;
        if (KO.procedural) { fx.rot = fallAngle; fx.groundContact = true; }
        break;
      case 'GET_UP':
        if (KO.procedural && KO.kneel) {
          // tumbado (rotado) → rodilla (ARTE REAL) → agachado → de pie; sin cambios de escala entre tramos
          const N = KO.getUpFrames;
          const a = Math.round(N * 0.25), b = Math.round(N * 0.62), c = Math.round(N * 0.82);
          if (sf < a) { id = KO.lying; fx.rot = fallAngle * (1-30/88*easeInOut(sf/a)); fx.groundContact = true; }
          else if (sf < b) id = KO.kneel;
          else if (sf < c) id = KO.rise;
          else id = neutral;
        } else if (KO.procedural) {
          id = sf < 6 ? KO.lying : KO.rise;
          fx.rot = fallAngle * (1 - easeInOut((sf - 2) / (KO.getUpFrames - 8)));
          fx.groundContact = true;
          if (sf >= KO.getUpFrames - 6) { id = neutral; fx.rot = 0; }
        } else {
          let acc = 0; id = neutral;
          for (const k of KO.getUp) { if (sf < acc + k.f) { id = k.id; break; } acc += k.f; id = neutral; }
        }
        break;
      case 'TRANSFORM': {
        if (C.id === 'KIBA' && KIBA_ART.animations.transform) {
          const anim = KIBA_ART.animations.transform;
          const i = Math.min(11, Math.floor(sf / 3));
          id = anim.frames[this.transformTo === 'WEREWOLF' ? i : 11 - i];
          this.blendOverride = 0;
          break;
        }
        // humano ⇄ lobo SIEMPRE por una pose agachada del origen y otra del destino; el cruce ocurre bajo un destello blanco.
        const T = TRANSFORM;
        const fromCrouch = this.transformTo === 'WEREWOLF' ? C.jump[0] : FORMS.WEREWOLF.jump[0];
        const toCrouch = this.transformTo === 'WEREWOLF' ? FORMS.WEREWOLF.jump[0] : C.jump[0];
        const wolfIdle=COMBAT_ART.wolf?.animations.idle.frames[0]??'wolf_walk_3';
        const idleFrom = this.transformTo === 'WEREWOLF' ? C.idle.frames[0] : wolfIdle;
        const idleTo = this.transformTo === 'WEREWOLF' ? wolfIdle : C.idle.frames[0];
        if (sf < 5) { id = sf < 1 ? idleFrom : fromCrouch; this.blendOverride = 4; }
        else if (sf < T.swapAt) { id = fromCrouch; this.blendOverride = 4; }
        else if (sf < T.swapAt + 8) { id = toCrouch; this.blendOverride = 6; }
        else { id = idleTo; this.blendOverride = 7; }
        // vibración creciente antes del estallido, luego se asienta
        const pre = Math.min(1, sf / T.burstAt);
        if (sf < T.burstAt) fx.ox = (sf % 2 ? 1 : -1) * 3 * pre;
        if (sf >= T.whiteFrom && sf <= T.whiteTo) fx.tint = 0xffffff; // silueta blanca: oculta el cruce de formas
        break;
      }
      case 'DEAD': {
        if(!wolf&&C.id==='KIBA'&&this.fallBackward&&COMBAT_ART.kibaBack.length){id=COMBAT_ART.kibaBack[3];break;}
        id = KO.deadSeq ? tlPick(KO.deadSeq, sf) : KO.lying; // muerte: termina en el último frame y se queda
        if (KO.procedural) { fx.rot = fallAngle; fx.groundContact = true; }
        break;
      }
      default:
        id = neutral;
    }
    if(!wolf&&C.id==='SOREN'&&hasSorenArt()){
      const name = this.dying ? 'death' : 'knockdown';
      const back = this.fallBackward && SOREN_ART.animations[name + '_back'];
      const reaction = back ? name + '_back' : name;
      switch(this.state){
        case 'JUMP_START':id=sorenFrame('jump',0)!;break;
        case 'JUMP':id=sorenFrame('jump',1+Math.min(4,Math.floor(sf/5)))!;break;
        case 'FALL':id=sorenPose('fall',sf,24)!;break;
        case 'LAND':id=sorenPose('land',sf,KIBA.jump.landFrames)!;break;
        case 'HIT':id=sorenPose('hit',sf,Math.max(6,sf+this.hitstunLeft))!;break;
        case 'HEAVY_HIT':id=sorenPose('heavy_hit',sf,this.pendingKnock?KD.heavyHitFrames:Math.max(8,sf+this.hitstunLeft))!;break;
        case 'KNOCKBACK': id = sorenFrame(reaction, sf < 4 ? 0 : this.vz > -80 || back ? 1 : 2)!; break;
        case 'KNOCKDOWN': id = sorenFrame(reaction, (back ? 2 : 3) + Math.floor(sf / 6))!; break;
        case 'GROUND': id = sorenFrame(reaction, SOREN_ART.animations[reaction].frames.length - 1)!; break;
        case 'GET_UP':
          if (back && SOREN_ART.animations.get_up_back) id = sorenPose('get_up_back', sf, KO.getUpFrames)!;
          break;
        case 'DEAD': id = sorenFrame(back ? 'death_back' : 'death', 99) ?? id; break;
        case 'ATTACK_1':case 'ATTACK_2':case 'ATTACK_3':case 'ATTACK_4':if(this.attack?.anim)id=tlPick(this.attack.anim,Math.max(0,this.atkFrame-1));break;
        case 'SPECIAL':case 'AIR_SPECIAL':case 'SUPER':if(this.curMove)id=this.curMove.pose(this,Math.max(0,this.mf-1));break;
      }
      // Drawn articulation replaces legacy squash/rotation; density stays locked.
      fx.rot=fx.ox=fx.oy=0;
      // Gentle 4-tick crossfade only on the grounded idle, never on impact frames.
      this.blendOverride=this.state==='IDLE'?4:0;
    }
    if(!wolf&&productionPlayableReady(C.id)){
      const pf=(n:string,i:number)=>productionFrame(C.id,n,i)!;
      switch(this.state){
        case 'LAND':id=pf('land',Math.min(3,Math.floor(sf*4/KIBA.jump.landFrames)));break;
        case 'HIT':case 'HEAVY_HIT':id=pf('hit',Math.min(3,Math.floor(sf/4)));break;
        case 'KNOCKBACK':id=pf(this.dying?'death':'knockdown',sf<6?0:1);break;
        case 'KNOCKDOWN':id=pf(this.dying?'death':'knockdown',sf<6?2:3);break;
        case 'GROUND':id=pf(this.dying?'death':'knockdown',3);break;
        case 'DEAD':id=pf('death',3);break;
        case 'ATTACK_1':case 'ATTACK_2':case 'ATTACK_3':case 'ATTACK_4':if(this.attack?.anim)id=tlPick(this.attack.anim,Math.max(0,this.atkFrame-1));break;
        case 'SPECIAL':case 'AIR_SPECIAL':case 'SUPER':if(this.curMove)id=this.curMove.pose(this,Math.max(0,this.mf-1));break;
      }
      fx.rot=fx.ox=fx.oy=0;this.blendOverride=this.state==='IDLE'?4:0;
    }
    if (this.state === 'IDLE' && !this.hidden)
      fx.restLight = wolf ? 0xc87b67 : C.fx === 'fire' ? 0xffc082 : C.fx === 'void' ? 0xbb9adf : 0xb5dfff;
    if (C.tint !== undefined && fx.tint === null) fx.mul = C.tint;
    this.wang = (this.pfx.wang !== undefined && isMoveState(this.state)) ? this.pfx.wang : this.state === 'RUN' ? 14 : -62 + Math.sin(this.stateFrame / 14) * (this.state === 'IDLE' ? 2 : 0);
    if(canonical&&this.chainPose&&this.encounterHold&&!this.dead){
      const pose='k3_chain_'+this.chainPose;
      if(this.frames[pose]){id=pose;fx.rot=fx.oy=fx.ox=0;this.blendOverride=0;}
    }
    const style = this.vividStyle;
    const beat = this.stateFrame;
    if (!this.weapon && style !== 'original') {
      if (this.state === 'IDLE') id = poseAt(style + 'Idle', this.idleTick % 84, 84);
      const jumpClip = style + 'Jump';
      if (paintedTiming(jumpClip)) {
        if (this.state === 'JUMP_START') id = poseInPhase(jumpClip, 0, beat, KIBA.jump.startup);
        if (this.state === 'JUMP') id = poseInPhase(jumpClip, 1, beat, 12);
        if (this.state === 'FALL') id = poseInPhase(jumpClip, 2, beat, 12);
        if (this.state === 'LAND') id = poseInPhase(jumpClip, 3, beat, KIBA.jump.landFrames);
      } else {
        if (this.state === 'JUMP_START') id = poseAt(jumpClip, Math.min(2, beat), 8);
        if (this.state === 'JUMP') id = poseAt(jumpClip, 2 + Math.min(2, Math.floor(beat / 4)), 8);
        if (this.state === 'FALL') id = poseAt(jumpClip, 4 + Math.min(2, Math.floor(beat / 4)), 8);
        if (this.state === 'LAND') id = poseAt(jumpClip, 6 + Math.min(1, Math.floor(beat / 4)), 8);
      }
      if (this.state === 'WALK') {
        id = poseAt(style + 'Walk', this.walkPhase % 270, 270);
      }
      const braking = this.vividTick - this.vividBrakeAt;
      if (style === 'wolf' && braking < 12 && (this.state === 'WALK' || this.state === 'IDLE')) {
        id = poseAt('wolfBrake', braking, 12);
      }
      if (this.state === 'RUN' || this.state === 'DASH') {
        const clip = style + 'Run';
        id = this.state === 'RUN' ? poseAt(clip, this.walkPhase % 270, 270) : poseAt(clip, beat, 14);
      }
      if (this.isStorm) id = divineReactionPose(this.state, beat, this.getUpDur, this.vz > 0) ?? id;
    }
    if (this.state === 'TRANSFORM' && this.stormTransition) {
      id = transformationPose(this.stormTransition, beat);
    }
    if (kibaPhase2Enabled && C.id === 'KIBA' && !this.isStorm && !this.stormTransition
        && !this.weapon && !this.hidden && !this.encounterHold && style === 'original') {
      const preview = kibaPhase2Pose({
        state: this.state, stateFrame: beat, idleTick: this.idleTick, walkPhase: this.walkPhase,
        wolf, enteringWolf: this.transformTo === 'WEREWOLF', transformFrames: TRANSFORM.frames,
        attackFrame: this.atkFrame, attackStartup: this.attack?.startup, attackActive: this.attack?.active,
        move: this.curMove?.id, moveFrame: this.mf,
      });
      if (preview && this.frames[preview]) {
        if (this.rig.frameId !== preview) {
          playKibaPhase2Fx(this.world.scene, preview, this.x, this.y-this.z-this.baseZ, this.facing, this.y);
        }
        id = preview;
        fx.rot = fx.ox = fx.oy = 0;
        this.blendOverride = 0;
      }
    }
    if (id.startsWith('vv_')) {
      fx.rot = fx.ox = fx.oy = 0;
      this.blendOverride = 0;
    }
    const def = this.frames[id] ?? this.frames[neutral];
    const calmPose = !wolf && this.state === 'IDLE' && (C.id === 'SOREN' && hasSorenArt() || productionPlayableReady(C.id));
    this.rig.setFrame(id, def, this.blendOverride >= 0 ? this.blendOverride : this.blendFor(this.rig.frameId, id), calmPose);
    this.shadow.setVisible(!this.hidden);
    this.frameId = id;
    if (this.invuln > 0 && !this.dead && this.state !== 'HIT' && this.state !== 'HEAVY_HIT' && !isKo(this.state)) fx.alpha = this.invuln % 4 < 2 ? 0.7 : 1; // parpadeo breve
    this.fx = fx;
  }


  private blendFor(from: string, to: string): number {
    if (to.startsWith('k3_')) return 0;
    if (!from) return 0;
    if (!this.ko.procedural && (to === this.ko.light || to === this.ko.heavy || to === this.ko.impact)) return 0; // el impacto debe ser seco
    if (this.state === 'HIT' || this.state === 'HEAVY_HIT') return 0;
    // familia de animación del pack: "walk", "idle", "attack"/"combo", "jump"… (sin prefijo de personaje/forma)
    const base = (id: string) => {
      const pack = this.frames[id]?.pack ?? id;
      const parts = pack.split('_');
      if (parts[0] === 'k' && parts.length > 1) return parts[1] === 'idle' ? 'idle' : parts[1] === 'combo' ? 'combo' : parts[1];
      return parts.length > 1 && (parts[0] === 'wolf' || parts[0] === 'soren') ? parts[1] : parts[0];
    };
    const a = base(from);
    const b = base(to);
    const isAtk = (x: string) => x === 'combo' || x === 'attack';
    if (isMoveState(this.state) || this.state === 'SUPER_RECOVERY') return this.state === 'SUPER_RECOVERY' ? 3 : this.curMove?.blend ?? 0;
    if (this.state === 'KNOCKBACK' || this.state === 'KNOCKDOWN' || this.state === 'GROUND') return 2;
    if (this.state === 'GET_UP') return 4;
    if (isAtk(b)) return this.attack?.visual.blend ?? 2;
    if (isAtk(a)) return 3;
    if (a === b && a === 'idle') return 4;
    if (a === b) return 2; // walk→walk, jump→jump
    return 3;
  }

  /** Primer frame activo: capa whoosh del SFX + estela / arcos procedurales del ataque (config: AttackDefinition.fx). */
  private attackStartFx(def: AttackDefinition, box: Box): void {
    const w = this.world, electric = this.cfg.fx === 'electric' && !this.isWolf;
    const style = this.vividStyle;
    if (style === 'original') w.sfx.swing(def.level, electric ? 'blue' : this.cfg.fx === 'metal' ? 'metal' : 'plain');
    else w.sfx.play(`vv_${style}`);
    if (this.charId === 'KIBA' && electric && !this.isStorm && phase4PunchSwing(this,def.id)) return;
    if (this.charId==='KIBA' && electric && def.id==='ATTACK_4') {
      const foot=powerAnchor(this,'foot');
      const sweep=energyEffect(w,{shape:'crescent',ramp:this.isStorm?'allyDivine':'kiba',
        anchor:()=>this.attack===def?foot():null,depth:this.y+19,facing:this.facing,start:3,end:9,size:1.1});
      if(sweep){energySweep(this,sweep);return;}
    }
    this.estelaDeGolpe({x: Math.abs((this.facing > 0 ? box.x0 : box.x1) - this.x), w: box.x1 - box.x0, y: box.b - this.z, h: box.t - box.b},
      {damage:def.damage,hitstun:def.hitstun,hitstop:def.hitstop,kbX:def.knockbackX,kbY:def.knockbackY,level:def.level,shake:[def.shake.amp,def.shake.frames]},def.id);
    const fx = def.fx; if (!fx) return;
    if(this.world.fx?.disponible(this.isWolf?'prod_physical_claw':this.charId==='KIBA'?'prod_kiba_combo':this.charId==='SOREN'?'prod_soren_void_arc':this.charId==='LUNA'?'prod_luna_flame_arc':'prod_azael_radiant_arc'))return;
    const tipX = this.facing > 0 ? box.x1 - 10 : box.x0 + 10, hMid = (box.b + box.t) / 2;
    if (fx.trail) w.effects.attackTrail(tipX, this.y, hMid, this.facing, fx.len ?? FEEDBACK.trail.len, electric ? fx.trail : 'slash', def.id === 'ATTACK_4' ? -0.25 : 0);
    if (fx.arcs && electric) w.effects.arcs(tipX - this.facing * 30, this.y - hMid, fx.arcs, 46, this.facing > 0 ? 0 : Math.PI, 1.8);
  }

  /** Anticipación → impacto → asentamiento sobre la pose única del ataque. */
  private attackFx(def: AttackDefinition, f: number, fx: ReturnType<typeof newFx>): void {
    const v = def.visual;
    if (f < def.startup) {
      const t = def.startup <= 1 ? 1 : f / (def.startup - 1);
      fx.ox = v.anticipX * easeOut(t);
      fx.rot = -v.strikeRot * 0.5 * easeOut(t);
    } else {
      const since = f - def.startup;
      const settle = def.active + def.recovery * 0.75;
      const k = 1 - easeOut(since / settle);
      fx.ox = v.strikeX * k;
      fx.rot = v.strikeRot * k;
      fx.oy = -v.strikeLift * k;
    }
  }
}
