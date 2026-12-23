import { LooseLitter } from '../world/ambient/LooseLitter';
import { CeilingDrips } from '../world/ambient/CeilingDrips';
import { FX_HERCULES_SET,fxDeKits } from '../core/FxSequences';
import { preloadVivid } from '../world/vivid/VividWorld';
import Phaser from 'phaser';
import { FLOOR, GAME_W } from '../config/gameConfig';
import { Enemy } from '../entities/Enemy';
import { registerTempProps } from '../world/tempProps';
import type { Fighter } from '../core/Fighter';
import { Hercules } from '../entities/Hercules';
import { Projectile } from '../entities/Projectile';
import { bus, HELP, say, showBanner } from '../ui/debugBus';
import { quote } from '../data/quotes.es';
import { unlocks } from '../arcade/unlocks';
import { difficulty } from '../arcade/difficulty';
import { WorldScene } from './WorldScene';
import { CalleDeCeniza } from '../world/CalleDeCeniza';
import { Level1Zones } from '../world/Level1Zones';
import { DestructibleProp } from '../entities/DestructibleProp';
import { EnvMeta, PROP_LAYOUT } from '../world/envConfig';
import { L1, PROPS_L1, ZONES_L1, zoneAt } from '../world/level1';
import { arcade, ARCADE } from '../arcade/ArcadeState';
import { computeRank } from '../arcade/rank';
import { Atmosphere } from '../world/Atmosphere';
import { Reflections } from '../world/Reflections';
import { Checkpoint, flow, session } from '../flow/session';
import { audio } from '../core/audioHooks';
import { FactoryZone } from '../world/FactoryZone';
import { SectorRuntime } from '../world/SectorRuntime';
import { FARLIFE_L1, SECTORS_L1 } from '../world/sectors';
import { ENCOUNTERS_L1 } from '../data/encounters.l1';
import { BossLike, EncounterHost, EncounterManager } from '../world/EncounterManager';
import { ENEMY_DEFS, HERCULES } from '../config/enemyDefs';
import { EnemyId } from '../config/enemyDefs';
import { EntryKind } from '../config/types';
import {HerculesArena} from '../apocalypse/HerculesArena';
import {HERCULES_ARENA} from '../apocalypse/HerculesSetpiece';
import {APOCALYPSE_ART,loadApocalypse,apocalypseReady} from '../apocalypse/art';
import {loadPursuitArt,pursuitArtReady,PURSUIT_ART} from '../apocalypse/pursuitArt';
import {loadMotorcycleArt,motorcycleReady} from '../apocalypse/MotorcycleArt';
import {VehiclePursuitStage} from '../apocalypse/VehiclePursuitStage';
import {VehiclePursuit,PURSUIT_STAGES} from '../apocalypse/VehiclePursuit';
import {NativeEnvironment} from '../world/definitive/NativeEnvironment';
import {preloadNativeEnvironment} from '../world/definitive/catalog';
import {loadL1Recovery,installL1Recovery,L1_RECOVERY} from '../config/l1RecoveryArt';
import {preloadMobileCombat} from '../mobile/combatAssets';
import {L1_SECTOR_ASSETS,level1WaveEnemies} from '../mobile/level1Plan';
import {texKey} from '../config/kibaFrames';
import type {FacadeImpact} from '../world/definitive/FacadeCollapse';
import {emitFacadeImpact} from '../world/definitive/FacadeEffects';

/** Largo de la calle original (el tramo que NO se toca): su decorado se construye con este ancho. */
const STREET_BUILD_W = 5760;
type SectorAssets = {
  ready(scene: Phaser.Scene, enemies: ReadonlySet<string>): boolean;
  queue(scene: Phaser.Scene, enemies: ReadonlySet<string>): void;
};
type LevelStart = { resume?: boolean; fromPrologue?: boolean; apocalypsePhase?: 1|2|3; transformation?: boolean; pursuit?: boolean; pursuitCase?: string; qaSector?: string };

/**
 * NIVEL 1 — CALLE DE CENIZA, completo. La escena sólo orquesta: los ENCUENTROS son datos (data/encounters.l1.ts) gobernados por
 * EncounterManager; el ambiente por SectorRuntime; el boss por entities/Hercules.ts.
 * Arcade: 3 vidas, score, high score, combo, loot de destruibles, checkpoint, Game Over / Continue, rango D–S.
 */
export class LevelScene extends WorldScene {
  private mgr!: EncounterManager;
  private startFrame = 0;
  private deadT = 0;
  private street!: CalleDeCeniza;
  private zones!: Level1Zones;
  private factory!: FactoryZone;
  private runtime!: SectorRuntime;
  reflect!: Reflections;
  private fired = new Set<string>();
  private killed = new Set<Enemy>();
  private finished = false;
  private bossFight: Hercules | null = null;
  private apocalypse:HerculesArena|null=null;
  private pursuit:VehiclePursuitStage|null=null;
  private nativeEnvironment:NativeEnvironment|null=null;
  private sectorAssets?: SectorAssets;
  private nextSectorLoad = 0;
  private sectorHintAt = 0;

  protected weaponLevel = 1;
  constructor() { super('Level'); }

  preload(data?: LevelStart): void {
    const query = new URLSearchParams(location.search);
    const checkpoint = data?.resume ? session.checkpoint : null;
    const eager = query.get('qa') === '1' || data?.qaSector || data?.apocalypsePhase || data?.pursuit || checkpoint?.id === 'H1-PURSUIT';
    this.sectorAssets = eager ? undefined : this.registry.get(L1_SECTOR_ASSETS) as SectorAssets | undefined;
    this.nextSectorLoad = this.sectorHintAt = 0;
    const enemies = this.sectorAssets ? new Set(level1WaveEnemies(checkpoint?.idx ?? 0)) : undefined;
    if (this.sectorAssets && checkpoint) {
      // A checkpoint can resume beyond campaign event triggers and their optional enemies.
      for (let i = 0; i <= checkpoint.idx; i++) {
        for (const [wave] of ENCOUNTERS_L1[i]?.waves.entries() ?? []) {
          for (const enemy of level1WaveEnemies(i, wave)) enemies!.add(enemy);
        }
      }
    }
    preloadMobileCombat(this,1,enemies);
    preloadVivid(this,1);
    this.load.setPath('');
    if (!this.sectorAssets || enemies?.has('hercules')) this.queueFinale();
    preloadNativeEnvironment(this);
    loadL1Recovery(this,enemies);
  }

  create(data?: LevelStart): void {
    if(!this.sectorAssets&&!apocalypseReady(this))throw Error('Faltan PNG de Operación Apocalipsis; ejecuta assets:apocalypse y reconstruye.');
    this.worldW = L1.worldW;
    this.initBase();
    this.ctx.level1Navigation=true;
    const releaseRecovery=installL1Recovery(this,this.frames,!!this.sectorAssets);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,releaseRecovery);
    this.apocalypse=null;
    this.pursuit=null;
    this.nativeEnvironment=null;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{
      this.apocalypse?.destroy();this.apocalypse=null;
      this.pursuit?.destroy();this.pursuit=null;
      this.nativeEnvironment?.destroy();this.nativeEnvironment=null;
      for(const id of Object.keys(APOCALYPSE_ART.frames))if(this.textures.exists('apoc_'+id))this.textures.remove('apoc_'+id);
      for(const id of Object.keys(PURSUIT_ART.frames))if(this.textures.exists('ride_'+id))this.textures.remove('ride_'+id);
    });
    if(data?.fromPrologue)this.cameras.main.fadeIn(520,0,0,0);
    const resume = !!data?.resume && !!session.checkpoint;
    const resumePursuit=resume&&session.checkpoint?.id==='H1-PURSUIT',savedPursuitHp=session.checkpoint?.pursuitHp;
    arcade.newGame();
    if (!resume) { session.checkpoint = null; session.carry = null; session.campaignSolved = []; }
    this.deadT = 0; this.fired = new Set(); this.killed = new Set(); this.finished = false; this.bossFight = null;
    this.cam.minX = 0;

    // --- tramo original de la calle (intacto) + zonas nuevas
    this.street = new CalleDeCeniza(this, this.registry.get('env') as EnvMeta, STREET_BUILD_W);
    this.zones = new Level1Zones(this, this.registry.get('env') as EnvMeta, this.street);
    this.zones.fx = this.effects;
    this.factory = new FactoryZone(this);
    this.reflect = new Reflections(this, [...this.zones.wet, ...this.factory.wet]);
    // viento por zona (px/s; negativo = hacia la izquierda)
    const wind = (x: number) => (x < L1.alley[0] ? -45 : x < L1.descent[0] ? -25 : x < L1.exitStairs[0] ? -8 : x < L1.ruins[0] ? -60 : x < L1.arena[0] ? -150 : -200);
    this.atmo = new Atmosphere(this, this.effects, {
      ash: true, windAt: wind,
      stormAt: (x) => Math.max(0, Math.min(1, (x - (L1.ruins[0] + 1500)) / 2500)),
      indoorAt: () => this.street.indoor,
    });
    this.mountVivid(1, L1.worldW);
    this.runtime = new SectorRuntime(this, SECTORS_L1, FARLIFE_L1, {
      detailLevel: 1,
      fx:this.fx,
      effects: this.effects, audio, fighters: () => this.fighters, player: () => this.kiba,
      playerHurt: () => arcade.playerHurt(), shake: (ms, i) => this.cameras.main.shake(ms, i),
    });
    this.environmentReaction=(ev)=>{this.runtime.react(ev,1);this.nativeEnvironment?.react(ev);};
    audio.music('lvl1'); this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.runtime.destroy(); audio.ambient(null); });
    this.mountStreetLife();
    this.buildProps();
    this.spawnKiba(220, 900);
    if (this.kiba.cfg.id !== session.char) this.kiba.setCharacter(session.char);
    this.mountCampaign(1);

    this.mgr = new EncounterManager(this.host(), ENCOUNTERS_L1);
    this.cargarFxDeEncuentros(this.sectorAssets ? ENCOUNTERS_L1.slice(0,1) : ENCOUNTERS_L1,['bestiario_explosion_vehiculo','bestiario_vidrio_vehiculo']);
    this.encounterDebug=()=>`ENCUENTRO ${this.mgr.current?.id??'fin'} ${this.mgr.phase} BUDGET ${this.mgr.admission.spent}/${this.mgr.admission.budget}`;
    this.mgr.reset(0);
    this.nativeEnvironment=new NativeEnvironment(this,()=>this.runtime.machinesOn,()=>this.fighters.filter((f):f is DestructibleProp=>f instanceof DestructibleProp),this.registry.get('env') as EnvMeta,e=>this.facadeImpact(e));
    this.startFrame = 0;

    const kb = this.input.keyboard!;
    kb.on('keydown-R', () => { session.checkpoint = null; session.carry = null; session.campaignSolved = []; this.scene.restart(); });
    kb.on('keydown-ENTER', () => this.onEnter());
    // ESC: durante la partida abre la PAUSA (antes saltaba directo al menú y se perdía la
    // partida de un toque). Con la cuenta de CONTINUE en pantalla mantiene su papel de SALIR.
    kb.on('keydown-ESC', () => this.onEsc());
    // acciones de GAME OVER / ¿CONTINUAR? para los botones tocables del HUD
    bus.onContinue = () => this.onEnter();
    bus.onQuit = () => { if (bus.gameOver?.over) this.onEnter(); else this.toGameOver(); };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { bus.onContinue = null; bus.onQuit = null; });
    bus.title = 'KIBA';
    bus.info = 'NIVEL 1 · CALLE DE CENIZA';
    bus.help = HELP + ' · R reiniciar · F3 sala de entrenamiento';
    bus.gameOver = null; bus.results = null; bus.boss = null; bus.bossIntro = null;

    if (resume&&!resumePursuit) {
      const c = session.carry;
      if (c) { arcade.continues = c.continues; arcade.kills = c.kills; arcade.bestCombo = c.bestCombo; arcade.damageTaken = c.damage; this.startFrame = c.frames; }
      this.warpTo(session.checkpoint!.scroll, session.checkpoint!.idx);
      showBanner('CHECKPOINT', 110);
    }
    const query=new URLSearchParams(location.search);
    const qaSector=data?.qaSector??(query.get('qa')==='1'&&!data?.apocalypsePhase&&!data?.pursuit&&!data?.resume?query.get('sector'):null);
    if(qaSector)this.labSector(qaSector);
    else if (query.get('qa') === '1' && query.get('streetLife') === 'swat' && !resume && !data?.pursuit && !data?.apocalypsePhase) this.qaWarp(1930);
    const qaPhase=data?.apocalypsePhase??(query.get('qa')==='1'&&query.get('boss')==='hercules'?Number(query.get('phase')??1):0);
    if (!resume && !qaSector && !qaPhase && !data?.pursuit && !query.has('pursuit'))
      this.time.delayedCall(380,()=>this.game.events.emit('vividity-passage','Calle de Ceniza'));
    if(!qaSector){
    if(resumePursuit)this.labApocalypsePursuit(savedPursuitHp);
    else if(data?.pursuit||!data?.apocalypsePhase&&query.get('qa')==='1'&&query.get('pursuit')==='1')this.labApocalypsePursuit();
    else if(qaPhase>=1&&qaPhase<=3)this.labApocalypse(qaPhase as 1|2|3,!!data?.transformation||query.get('transform')==='1');
    const pursuitCase=data?.pursuitCase??(query.get('qa')==='1'&&query.get('pursuit')==='1'?query.get('pursuit_case'):null);
    if(pursuitCase&&this.pursuit)this.labPursuitCase(pursuitCase);
    }
    kb.on('keydown-ENTER',()=>this.apocalypse?.model.skip());
    this.input.on('pointerdown',()=>{if(this.apocalypse?.model.mode==='TRANSFORM')this.apocalypse.model.skip();});
  }

  // ===================================================================
  //  Host del EncounterManager (la escena implementa; el manager no conoce Phaser)
  // ===================================================================
  private host(): EncounterHost {
    return {
      scrollX: () => this.cam.scrollX,
      lockCamera: (x) => { if (x !== null) { this.cam.minX = this.cam.maxX = x; } },
      setCamMax: (x) => { this.cam.maxX = x < 0 ? L1.worldW - GAME_W : x; },
      playerX: () => this.kiba.x, playerDead: () => this.kiba.dead,
      enemiesAlive: () => this.fighters.filter((f) => f instanceof Enemy && !f.dead).length,
      enemiesLingering: () => this.fighters.some((f) => f instanceof Enemy),
      activeEnemies:()=>this.fighters.filter((f):f is Enemy=>f instanceof Enemy&&!f.def.boss&&!f.dead),
      canStartWave:(encounter,wave)=>this.waveReady(encounter,wave,true),
      onEncounterState:(locked,id)=>this.encounterState(locked,id),
      spawnEnemy: (kind: EnemyId, x: number, y: number, entry: EntryKind, hp?: number) => {
        const e = this.addEnemy(kind, x, y);
        if (hp && hp < 1) e.hp = Math.max(1, Math.round(e.maxHp * hp));
        e.beginEntry(entry);
        return e;
      },
      spawnBoss: () => this.spawnHercules(),
      setMaxAttackers: (n) => { this.director.maxAttackers = n; },
      event: (id) => this.runtime.trigger(id),
      alarm: (on) => { this.zones.setAlarm(on); },
      banner: (t, f) => showBanner(t, f),
      popup: (t, c) => this.effects.damageText(this.kiba.x, this.kiba.y - 470, t, c),
      addScore: (n) => arcade.add(n),
      damageTaken: () => arcade.damageTaken,
      sfx: (k) => this.sfx.play(k),
      setArrow: (on) => { bus.arrow = on; },
      releaseExit: () => this.zones.releaseExit(),
      onCleared: (enc) => { if (enc.checkpoint) this.saveCheckpoint(enc.checkpoint, this.mgr.idx + 1, this.cam.scrollX); },
      onBossDefeated: () => { /* el cierre lo gestiona el hook onDefeated */ },
      onBossIntro: (b) => this.bossIntro(b),
      onBossPhase2: () => { this.slowT = 40; },
      onBossDying: () => { this.slowT = 120; },
    };
  }

  /** Destruibles: calle original (PROP_LAYOUT) + zonas nuevas. Loot según LootTable de cada familia. */
  private buildProps(): void {
    const env = this.registry.get('env') as EnvMeta;
    registerTempProps(this, env);
    for (const p of [...PROP_LAYOUT, ...PROPS_L1]) {
      // HerculesArena owns the two throwable cars here, including their collisions and damage.
      if(p.family==='car'&&p.x>=L1.arena[0])continue;
      this.fighters.push(new DestructibleProp(this.ctx, p.family, p.x, p.y, !!p.flip, env, p.loot, p.burst));
    }
  }

  /** Efectos ambientales de los destruibles nuevos (panel → chispas + apagón; tubería → vapor; máquina → chispas y temblor). */
  protected onPropDestroyed(p: Fighter): void {
    super.onPropDestroyed(p);
    if (!(p instanceof DestructibleProp)) return;
    switch (p.family) {
      case 'panel': this.runtime.sparkBurstAt(p.x, p.y - 150); this.runtime.blackout(p.x, 1800); break;
      case 'pipe_leak': this.runtime.steamLeak(p.x, p.y, 4200); break;
      case 'machine': this.runtime.sparkBurstAt(p.x, p.y - 120, 24); this.cameras.main.shake(300, 0.004); break;
      case 'sign': this.sfx.play('thud'); break;
      case 'car':
        this.fx.play('bestiario_explosion_vehiculo',p.x,p.y,{phase:'impact',depth:p.y+5});
        this.fx.play('bestiario_vidrio_vehiculo',p.x,p.y-105,{phase:'impact',depth:p.y+6});
        this.micro.decals.add({kind:'PROP_DESTROYED',x:p.x,y:p.y,element:'FIRE',contact:'GROUND',power:2.6},
          this.micro.surfaces.at(p.x,p.y),'burn');
        break;
      default: break;
    }
  }

  protected switchScene(): void { this.scene.start('Training'); }

  protected renderExtra(_alpha:number): void {
    this.street.update(this.cam.scrollX, this.game.loop.delta);
    this.zones.update(this.cam.scrollX, this.game.loop.delta);
    this.runtime.update(this.cam.scrollX, this.kiba.x, this.game.loop.delta, this.atmo.wind);
    this.reflect.update(this.fighters);
    this.nativeEnvironment?.syncHercules(this.apocalypse?.model??null);
    this.nativeEnvironment?.update(this.cam.scrollX,this.labPausa?0:this.game.loop.delta);
    this.apocalypse?.render();
    this.pursuit?.render(_alpha);
  }

  protected holdPlayerForSetpiece():boolean {return this.apocalypse?.model.mode==='TRANSFORM';}
  private facadeImpact(e:FacadeImpact):void {
    emitFacadeImpact({scene:this,effects:this.effects,sfx:this.sfx,camera:this.cam,blackout:(x,ms)=>this.runtime.blackout(x,ms)},e);
  }
  protected handleSetpiecePlayer():boolean {
    if(!this.pursuit?.model.holdsHero)return false;
    this.pursuit.input(this.inputMgr);return true;
  }

  // ===================================================================
  //  Flujo del nivel
  // ===================================================================
  protected onSimTick(): void {
    if(this.pursuit?.model.state==='VICTORY')this.pursuit.tick();
    this.startFrame++;
    this.cam.minX = Math.max(this.cam.minX, this.cam.scrollX); // sin retroceso de cámara (clásico del género)
    bus.zone = zoneAt(this.kiba.x).name;
    this.sectorDialogue(zoneAt(this.kiba.x).id);
    if (bus.bossIntro && --bus.bossIntro.t <= 0) bus.bossIntro = null;
    this.tickKills();
    this.tickLives();
    this.tickZoneTriggers();
    this.tickWatchdog();
    if (this.sectorAssets && this.startFrame % 30 === 0) this.prefetchEncounter();
    if (!this.finished) this.mgr.update(arcade.damageTaken);
  }

  private queueFinale(): void {
    const path = this.load.path;
    this.load.setPath('');
    loadApocalypse(this); loadPursuitArt(this); loadMotorcycleArt(this);
    this.load.setPath(path);
  }

  private waveReady(encounter: number, wave: number, blocking = false): boolean {
    return this.sectorEnemiesReady(level1WaveEnemies(encounter,wave),blocking);
  }

  protected override campaignEnemiesReady(ids: readonly EnemyId[]): boolean {
    return this.sectorEnemiesReady(ids);
  }

  private sectorEnemiesReady(ids: readonly EnemyId[], blocking = false): boolean {
    const assets = this.sectorAssets;
    if (!assets) return true;
    const enemies = new Set<string>(ids);
    const finale = enemies.has('hercules');
    const bodies = assets.ready(this,enemies);
    const recovery = Object.entries(L1_RECOVERY.frames).every(([id,f]) => !enemies.has(f.pack.split('_')[1]) || this.textures.exists(texKey(id)));
    if (bodies && recovery && (!finale || apocalypseReady(this) && pursuitArtReady(this) && motorcycleReady(this))) return true;
    if (blocking && this.time.now >= this.sectorHintAt) {
      showBanner('PREPARANDO EL SIGUIENTE COMBATE', 100);
      this.sectorHintAt = this.time.now + 1700;
    }
    if (!this.load.isLoading() && this.time.now >= this.nextSectorLoad) {
      this.nextSectorLoad = this.time.now + 2000;
      assets.queue(this,enemies);
      loadL1Recovery(this,enemies);
      if (finale) this.queueFinale();
      const fx = fxDeKits(new Set(ids));
      this.cargarFx(finale ? [...new Set([...FX_HERCULES_SET,...fx])] : fx);
      if (this.load.list.size && !this.load.isLoading()) this.load.start();
    }
    return false;
  }

  private prefetchEncounter(): void {
    const e = this.mgr.current;
    if (!e) return;
    const {idx,waveIdx,phase} = this.mgr;
    if (phase === 'WALK') {
      if (e.at - this.cam.scrollX < 2600) this.waveReady(idx,0);
    } else if (phase === 'WAVE') {
      if (waveIdx + 1 < e.waves.length) this.waveReady(idx,waveIdx+1);
      else this.waveReady(idx+1,0);
    }
  }

  /** Red de seguridad anti-softlock: un enemigo vivo fuera de cámara demasiado tiempo se reincorpora al borde. */
  private tickWatchdog(): void {
    if (this.startFrame % 60 !== 0) return;
    const lo = this.cam.scrollX - 360, hi = this.cam.scrollX + GAME_W + 360;
    for (const f of this.fighters) {
      if (!(f instanceof Enemy) || f.dead || f instanceof Hercules || f.state === 'ENTER') continue;
      if (f.x < lo || f.x > hi) { f.x = f.prevX = f.x < lo ? this.cam.scrollX - 80 : this.cam.scrollX + GAME_W + 80; }
    }
  }

  // ---------------------------------------------------------------- bajas, vidas, game over
  private tickKills(): void {
    for (const f of this.fighters) {
      if (!(f instanceof Enemy) || !f.dead || this.killed.has(f)) continue;
      this.killed.add(f);
      this.sfx.play('enemyDeath');
      arcade.kill(f.def.scoreValue, f.x, f.y - f.def.hurtbox.h - 40);
      if (f.def.drop) this.spawnLoot(f.def.drop, f.x, f.y);
    }
  }

  private tickLives(): void {
    const k = this.kiba;
    if (!k.dead) { this.deadT = 0; return; }
    if (this.finished) return;
    if (this.deadT === 0) { arcade.loseLife(); this.sfx.play('lifeLost'); }
    this.deadT++;
    if (bus.gameOver) {
      if (!bus.gameOver.over && --bus.gameOver.t <= 0) this.toGameOver();
      return;
    }
    if (this.deadT < 150) return; // deja ver la caída
    if (arcade.lives > 0) this.respawn();
    else { bus.gameOver = { t: ARCADE.continueSecs * 60, continues: arcade.continues }; bus.bannerT = 0; say(session.char, quote(session.char, 'cont'), 240); }
  }

  /** Reaparición controlada: dentro de la pantalla bloqueada, invulnerable un rato, el flujo del nivel sigue. */
  private respawn(): void {
    const retryPursuit=!!this.pursuit;
    if(this.pursuit){this.pursuit.destroy();this.pursuit=null;}
    if(this.apocalypse&&this.bossFight&&!retryPursuit){
      const phase=this.apocalypse.model.phase;
      this.apocalypse.restart(phase);this.bossFight.phase=phase;this.bossFight.h='IDLE';this.bossFight.hf=0;this.bossFight.invuln=30;this.bossFight.hitstop=0;
      this.worldW=phase===3?HERCULES_ARENA.end:L1.worldW;
      this.cam.minX=21300;this.cam.maxX=phase===3?HERCULES_ARENA.end-GAME_W:21300;this.cam.snapTo(21300+650,900);
    }
    const x = retryPursuit?HERCULES_ARENA.ruinsStart+560:Phaser.Math.Clamp(this.cam.scrollX + 420, this.cam.scrollX + 120, this.cam.scrollX + GAME_W - 200);
    this.kiba.reset(x, retryPursuit?945:900);
    this.kiba.invuln = ARCADE.respawnInvuln;
    this.ctx.freezeEnemies(45);
    this.effects.glow(x, 780, 320, 420, 0.9);
    this.effects.groundRing(x, 900, 120, 380, this.kiba.waveElement);
    this.sfx.play('pickup');
    this.deadT = 0;
    if(retryPursuit&&this.bossFight){
      this.bossFight.phase=3;this.bossFight.hp=session.checkpoint?.pursuitHp??this.bossFight.maxHp*.1;this.bossFight.h='IDLE';this.bossFight.invuln=0;
      this.bossFight.hf=0;this.bossFight.hitstop=0;
      this.apocalypse!.model.phase=3;this.apocalypse!.model.mode='RUINS';this.apocalypse!.beginPursuit();
    }
    showBanner(`¡VIDAS ×${arcade.lives}!`, 70);
  }

  /** CONTINUE: con checkpoint (configurable) retoma desde él; si no, reaparece en el sitio. */
  /** Fin de la cuenta atrás (o SALIR): pantalla GAME OVER con score y opciones. */
  private toGameOver(): void {
    if (!bus.gameOver || bus.gameOver.over) return;
    bus.gameOver.over = true; bus.gameOver.t = 0;
    audio.music(null); this.sfx.play('gameOver');
    say(session.char, quote(session.char, 'over'), 600);
    this.sfx.play('explode');
  }

  /** ESC: cuenta de CONTINUE → SALIR · GAME OVER → menú · resto → PAUSA. */
  private onEsc(): void {
    if (this.cine.active) return;
    if (bus.gameOver) { if (bus.gameOver.over) this.onEnter(); else this.toGameOver(); return; }
    this.openPause();
  }

  private onEnter(): void {
    if (!bus.gameOver) return;
    if (bus.gameOver.over) { bus.gameOver = null; session.checkpoint = null; session.carry = null; session.campaignSolved = []; flow.go(this, session.mode === 'STAGE' ? 'StageSelect' : 'Menu', undefined, 500); return; }
    say(session.char, quote(session.char, 'cont'), 170);
    if (ARCADE.continueAtCheckpoint && session.checkpoint) {
      session.carry = { continues: arcade.continues + 1, kills: arcade.kills, bestCombo: arcade.bestCombo, frames: this.startFrame, damage: arcade.damageTaken };
      bus.gameOver = null;
      this.scene.restart({ resume: true });
      return;
    }
    arcade.continueGame();
    bus.gameOver = null;
    this.respawn();
  }

  // ---------------------------------------------------------------- checkpoint
  protected campaignCheckpoint(id: string): void { this.saveCheckpoint(id, this.mgr.idx, Math.max(0, this.kiba.x - 560)); }

  private saveCheckpoint(id: string, idx: number, scroll: number): void {
    const cp: Checkpoint = { id, idx, scroll };
    session.checkpoint = cp;
    showBanner('CHECKPOINT', 70);
    this.sfx.play('checkpoint');
    this.effects.damageText(this.kiba.x, this.kiba.y - 440, 'CHECKPOINT', '#7fd4ff');
  }

  /**
   * Componentes de escenario que reaccionan: basura suelta en las zonas al aire libre (se
   * levanta al paso, con las rachas de viento) y goteo en el descenso y el alcantarillado.
   */
  /** Componentes de escenario vivos (expuestos para QA). */
  streetLife?: { litter: LooseLitter; drips: CeilingDrips };
  private mountStreetLife(): void {
    const outdoor = ZONES_L1.filter((z) => !z.indoor).map((z) => [z.x0, z.x1] as [number, number]);
    const wet = ZONES_L1.filter((z) => z.id === 'descent' || z.id === 'sewer').map((z) => [z.x0, z.x1] as [number, number]);
    const litter = new LooseLitter(this, { ranges: outdoor, density: 7, burnt: 0.35, wind: -1 });
    const drips = new CeilingDrips(this, { ranges: wet, spots: 5, period: [1.1, 3.4], tint: 0xcfe6f2 }, () => this.sfx.playDetail('footstepWet', .07));
    const tick = (_t: number, dt: number) => {
      const view = this.cameras.main.worldView;
      litter.update(dt, view.x, view.width, this.fighters);
      drips.update(dt, view.x, view.width);
    };
    this.events.on(Phaser.Scenes.Events.POST_UPDATE, tick);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.events.off(Phaser.Scenes.Events.POST_UPDATE, tick); litter.destroy(); drips.destroy(); });
    this.streetLife = { litter, drips };
  }

  /** Coloca al jugador en un punto del nivel (checkpoint / QA): limpia enemigos, ajusta cámara y encuentro. */
  labSector(id:string):void {
    const index=SECTORS_L1.findIndex(s=>s.id===id);
    if(index<0)throw Error('Sector inválido: street, alley, descent, sewer, factory, exit, ruins o arena.');
    const zone=SECTORS_L1[index],letter='ABCDEFGH'[index],encounter=ENCOUNTERS_L1.findIndex(e=>e.sector===letter);
    this.warpTo(Math.max(0,zone.x0-140),Math.max(0,encounter));
    if(id==='factory')this.runtime.trigger('machineStart');showBanner('QA · '+zone.name,130);
  }

  warpTo(scroll: number, idx: number): void {
    this.pursuit?.destroy();this.pursuit=null;
    this.apocalypse?.destroy();this.apocalypse=null;this.worldW=L1.worldW;
    for (const f of [...this.fighters]) if (f instanceof Enemy || f instanceof Projectile) { f.destroy(); this.fighters.splice(this.fighters.indexOf(f), 1); }
    this.bossFight = null;
    this.cam.minX = 0; this.cam.maxX = 1e9;
    this.kiba.x = this.kiba.prevX = scroll + 560; this.kiba.y = this.kiba.prevY = 900;
    this.cam.snapTo(this.kiba.x, this.kiba.y);
    this.cam.minX = scroll;
    this.mgr.reset(idx);
    for (const t of this.triggers()) if (t.x < this.kiba.x) this.fired.add(t.id);
    bus.arrow = false;
  }

  // ---------------------------------------------------------------- umbrales (transiciones físicas)
  private triggers(): { id: string; x: number; fn: () => void }[] {
    const passage = (msg:string) => () => this.thresholdPassage(msg);
    return [
      { id:'gate', x:2800, fn:passage('Distrito 7 · Zona prohibida') },
      { id:'door', x:L1.door+70, fn:passage('Descenso · Mantenimiento') },
      { id:'exit', x:L1.exitStairs[1]-240, fn:passage('Superficie · Zona destruida') },
    ];
  }

  private tickZoneTriggers(): void {
    const x = this.kiba.x;
    for (const t of this.triggers()) if (x >= t.x && !this.fired.has(t.id)) { this.fired.add(t.id); t.fn(); }
    // checkpoint de ENTRADA a la planta (sólo caminando, nunca en pleno combate)
    if (x >= L1.factory[0] + 120 && !this.fired.has('cp_factoryIn') && this.mgr.phase === 'WALK') {
      this.fired.add('cp_factoryIn');
      const idx = ENCOUNTERS_L1.findIndex((e) => e.id === 'E1');
      if (this.mgr.idx <= idx) this.saveCheckpoint('factoryIn', idx, this.cam.scrollX);
      // Las 8 familias del titan (7,7 MB, 2,4 solo del momento de dios) entran
      // AQUI, en la puerta de la planta, no durante todo el nivel.
      this.cargarFx([...FX_HERCULES_SET,...fxDeKits(['hercules'])]);
    }
  }

  // ---------------------------------------------------------------- boss
  private spawnHercules(): Hercules {
    this.cargarFx([...FX_HERCULES_SET,...fxDeKits(['hercules'])]);
    const x = this.cam.scrollX + GAME_W - 520, y = 900;
    const h = new Hercules(this.ctx, this.kiba, this.director, HERCULES, this.frames, x, y);
    this.fighters.push(h);
    this.bossFight = h;
    this.apocalypse?.destroy();
    this.apocalypse=new HerculesArena({world:this.ctx,boss:h,player:this.kiba,nativeCity:true,
      pursuit:()=>this.startVehiclePursuit(h),drivePursuit:()=>{this.pursuit?.tick();this.notePursuitMid(h);},
      banner:text=>showBanner(text,160),
      chase:()=>{
        this.worldW=HERCULES_ARENA.end;this.cam.minX=21300;this.cam.maxX=HERCULES_ARENA.end-GAME_W;
        this.cameras.main.setBounds(-200,-200,this.worldW+400,1480);
        this.encounterState(false,'H1-chase');this.cam.setBaseZoom(1);
      },
      ruins:()=>{
        this.cam.minX=this.cam.maxX=HERCULES_ARENA.ruinsStart;this.cam.snapTo(HERCULES_ARENA.ruinsStart+960,900);
        this.encounterState(true,'H1-ruins');
      }
    });h.apocalypse=this.apocalypse;
    h.hooks = {
      onIntroLand: () => { audio.music('herculesBoss'); this.bossPresence(h.x, h.y); bus.bossIntro = { name: 'HÉRCULES', sub: 'EL TITÁN DE LA CENIZA', t: 170, t0: 170 }; say(session.char, quote(session.char, 'boss'), 230); },
      onPhase2: () => { this.slowT = 36; audio.music('herculesDemon'); },
      onDyingStart: () => { audio.music(null); this.slowT = 140; bus.bossIntro = null; },
      onDefeated: () => { this.defeatedBoss('hercules'); this.time.delayedCall(900, () => this.finishLevel()); },
    };
    h.startIntro();
    return h;
  }
  /** F12/QA entry enters the actual arena, with the selected hero and full setpiece. */
  labApocalypse(phase:1|2|3,transformation=false):void {
    const idx=ENCOUNTERS_L1.findIndex(e=>e.id==='H1');this.warpTo(21300,idx);
    this.cam.minX=this.cam.maxX=21300;this.cam.snapTo(21950,900);this.kiba.reset(21950,900);this.kiba.invuln=120;
    const h=this.spawnHercules();this.mgr.boss=h;this.mgr.phase='BOSS';
    h.h='IDLE';h.hf=0;h.invuln=0;h.z=h.prevZ=0;h.vz=0;h.phase=phase;
    h.hp=h.maxHp*(phase===1?1:phase===2?.64:.3);
    this.apocalypse!.restart(phase);
    if(phase===3){this.kiba.x=this.kiba.prevX=23450;this.cam.snapTo(this.kiba.x,900);}
    if(transformation){
      h.phase=2;h.hp=h.maxHp*.3;this.apocalypse!.restart(2);
      this.worldW=L1.worldW;this.cam.minX=this.cam.maxX=21300;this.kiba.reset(21950,900);this.kiba.invuln=120;this.cam.snapTo(21950,900);
      this.apocalypse!.model.beginTransformation();
    }
    audio.music(phase===1?'herculesBoss':'herculesDemon');
  }
  labApocalypseThrow():void {if(!this.apocalypse)this.labApocalypse(2);this.apocalypse!.model.requestThrow();}
  labApocalypseSkip():void {this.apocalypse?.model.skip();}
  private startVehiclePursuit(h:Hercules):void {
    if(this.pursuit)return;
    if(!pursuitArtReady(this))throw Error('Faltan PNG de la persecución.');
    const mid=session.checkpoint?.id==='H1-PURSUIT'?session.checkpoint.pursuitMid:undefined;
    session.checkpoint={id:'H1-PURSUIT',idx:this.mgr.idx,scroll:HERCULES_ARENA.ruinsStart,pursuitHp:mid?mid.startHp:h.hp,pursuitMid:mid};
    if(mid)h.hp=Math.min(h.hp,mid.hp);
    this.cam.minX=this.cam.maxX=HERCULES_ARENA.ruinsStart;this.cam.snapTo(HERCULES_ARENA.ruinsStart+960,900);this.cam.setBaseZoom(1);
    this.encounterState(false,'H1-vehicle');this.kiba.mountSetpiece();
    for(const f of this.fighters){
      if(f instanceof Projectile)f.removeMe=true;
      if(f instanceof Enemy&&f!==h){f.activeHit=null;f.extraHits=[];f.removeMe=true;this.director.release(f);}
    }
    this.pursuit=new VehiclePursuitStage({world:this.ctx,boss:h,player:this.kiba,frames:this.frames,env:this.registry.get('env') as EnvMeta,
      vehicleFailed:()=>{
        if(this.kiba.dead)return;
        this.kiba.invuln=0;const hit={damage:9999,hitstun:30,hitstop:6,knockbackX:0,knockbackY:80,knockdown:true,level:'heavy' as const,shake:{amp:6,frames:12},dir:1 as const,px:this.kiba.x,py:100,attackId:'VEHICLE_DESTROYED'};
        if(this.ctx.directHit)this.ctx.directHit(h,this.kiba,hit);else this.kiba.receiveHit(hit,h);
      }
    });
    if(mid){this.pursuit.model.resumeFrom(PURSUIT_STAGES[VehiclePursuit.MID_STAGE-1].until,mid.startHp);showBanner('CHECKPOINT · MITAD DE LA PERSECUCIÓN',120);}
    bus.help='PERSECUCIÓN · WASD/Flechas maniobrar · J rayos · mantener/soltar L carga · K saltar · Shift esquivar';
  }
  /** Al llegar a la mitad de la ruta, un fallo posterior reanuda desde ahí y no desde la salida de la arena. */
  private notePursuitMid(h:Hercules):void {
    const m=this.pursuit?.model,c=session.checkpoint;
    if(!m||!m.midReached||c?.id!=='H1-PURSUIT'||c.pursuitMid||m.startBossHp<0)return;
    c.pursuitMid={driveTime:PURSUIT_STAGES[VehiclePursuit.MID_STAGE-1].until,hp:h.hp,startHp:m.startBossHp};
  }
  labApocalypsePursuit(hp?:number):void {
    this.labApocalypse(3);this.cam.minX=this.cam.maxX=HERCULES_ARENA.ruinsStart;this.kiba.reset(HERCULES_ARENA.ruinsStart+560,945);this.cam.snapTo(this.kiba.x,900);
    this.bossFight!.hp=hp??this.bossFight!.maxHp*.1;this.apocalypse!.model.mode='RUINS';this.apocalypse!.beginPursuit();
  }
  labPursuitCase(name:string):void {
    if(!this.pursuit)this.labApocalypsePursuit();
    const m=this.pursuit!.model;
    if(name==='critico'){m.vehicle.hp=30;return;}
    if(name==='final'){this.bossFight!.hp=1;m.debugAction('RUN');return;}
    if(name==='emboscada'){m.driveTime=16;return;}
    const actions={salto:'JUMP',carro:'CAR',poste:'POST',derrumbe:'COLLAPSE',contraataque:'COUNTER'} as const,action=actions[name as keyof typeof actions];
    if(action)m.debugAction(action);
  }
  labPursuitState():object|null {return this.pursuit?.model.snapshot()??null;}
  labEnvironmentState():object|null {return this.nativeEnvironment?.stats??null;}
  labEnvironmentInventory():object|null {return this.nativeEnvironment?.inventory()??null;}
  labCityState():object|null {return this.nativeEnvironment?.citySnapshot??null;}
  private bossIntro(b: BossLike): void { void b; this.effects.damageText(this.cam.scrollX + GAME_W / 2, 260, '', '#fff'); }

  // ---------------------------------------------------------------- fin de nivel
  private finishLevel(): void {
    if (this.finished) return;
    this.finished = true;
    bus.arrow = false; bus.bannerT = 0; bus.boss = null;
    const noDmg = arcade.damageTaken === 0 ? 3000 : 0;
    const clear = 5000, lifeB = arcade.lives * 1000, noCont = arcade.continues === 0 ? 2000 : 0;
    const hiBefore = arcade.high;
    const levelScore = arcade.score;
    arcade.add(clear + lifeB + noCont + noDmg);
    const secs = Math.round(this.startFrame / 60);
    const rk = computeRank({ levelScore: levelScore / difficulty.cfg.scoreMul, hits: arcade.damageTaken, continues: arcade.continues, secs, lives: arcade.lives, maxLives: ARCADE.lives });
    session.result = {
      level: 1, levelName: 'CALLE DE CENIZA', score: arcade.score, kills: arcade.kills, bestCombo: arcade.bestCombo, secs, lives: arcade.lives,
      bonus: clear + lifeB + noCont + noDmg, clear, lifeBonus: lifeB, noContinue: noCont, noDamage: noDmg, damage: arcade.damageTaken, rank: rk.rank, continues: arcade.continues,
      total: arcade.score, high: arcade.high, newHigh: arcade.score > hiBefore,
    };
    bus.results = null;
    this.wrapUp(1);
    showBanner('¡NIVEL COMPLETADO!', 200);
    session.checkpoint = null; session.carry = null; session.campaignSolved = [];
    this.time.delayedCall(2200, () => flow.go(this, 'Results', undefined, 600));
    bus.help = 'ENTER / R reiniciar · F3 sala de entrenamiento';
  }

  // ---------------------------------------------------------------- utilidades de QA (no se usan en juego)
  /** Salta al scroll indicado limpiando enemigos y reajustando el encuentro siguiente (solo pruebas visuales). */
  qaWarp(scroll: number): void {
    let idx = ENCOUNTERS_L1.findIndex((e) => e.at >= scroll); if (idx < 0) idx = ENCOUNTERS_L1.length;
    this.warpTo(scroll, idx);
    this.cam.maxX = ENCOUNTERS_L1[idx]?.at ?? L1.worldW - GAME_W;
  }
  qaState() {
    return { phase: this.mgr.phase, stage: this.mgr.idx, wave: this.mgr.waveIdx, scroll: this.cam.scrollX, kx: this.kiba.x, lives: arcade.lives, score: arcade.score, kills: arcade.kills, enemies: this.fighters.filter((f) => f instanceof Enemy && !f.dead).length, pickups: this.pickups.length, dead: this.kiba.dead, finished: this.finished, cp: session.checkpoint?.id ?? null, boss: this.bossFight ? { h: this.bossFight.h, phase: this.bossFight.phase, hp: this.bossFight.hp, poise: Math.round(this.bossFight.poise) } : null };
  }
}
void ENEMY_DEFS; void FLOOR;
