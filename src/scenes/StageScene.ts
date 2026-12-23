import Phaser from 'phaser';
import {preloadMobileCombat} from '../mobile/combatAssets';
import {isAndroidApp} from '../mobile/device';
import {texKey} from '../config/kibaFrames';
import { preloadVivid } from '../world/vivid/VividWorld';
import { FLOOR, GAME_W, GAME_H } from '../config/gameConfig';
import { Enemy } from '../entities/Enemy';
import { Boss } from '../entities/Boss';
import { BOSS_SPECS } from '../data/bosses';
import { registerTempProps } from '../world/tempProps';
import { makeZoneTextures } from '../world/zoneTextures';
import { registerTempProps23 } from '../world/tempProps23';
import type { Fighter } from '../core/Fighter';
import { Projectile } from '../entities/Projectile';
import { bus, HELP, say, showBanner } from '../ui/debugBus';
import { quote } from '../data/quotes.es';
import { unlocks } from '../arcade/unlocks';
import { difficulty } from '../arcade/difficulty';
import { WorldScene } from './WorldScene';
import {fxDeKits} from '../core/FxSequences';
import { DestructibleProp } from '../entities/DestructibleProp';
import { EnvMeta } from '../world/envConfig';
import { arcade, ARCADE } from '../arcade/ArcadeState';
import { computeRank } from '../arcade/rank';
import { Atmosphere } from '../world/Atmosphere';
import { Checkpoint, flow, session } from '../flow/session';
import { audio } from '../core/audioHooks';
import { SectorRuntime } from '../world/SectorRuntime';
import { StageBackdrop } from '../world/StageBackdrop';
import { BossLike, EncounterHost, EncounterManager } from '../world/EncounterManager';
import { ENEMY_DEFS, EnemyId } from '../config/enemyDefs';
import { EntryKind } from '../config/types';
import type { BossId } from '../data/encounters.l1';
import type { StageDef } from '../data/stage';
import { STAGE_L2 } from '../data/level2';
import { STAGE_L3 } from '../data/level3';
import { OLYMPUS_ASSETS, OLYMPUS_BACKDROP_IDS, OLYMPUS_PROPS } from '../data/level3Scenery';
import { paintingReady, stagePainting } from '../data/paintedScenery';
import { STAGE_L4 } from '../data/level4';
import { STAGE_L5 } from '../data/level5';
import { STAGE_L6 } from '../data/level6';
import {STORM_ASSETS,STORM_PROPS,STORM_RUNTIME_ASSETS} from '../data/level2Scenery';
import {stormAssetsForSector,STORM_RESIDENT_IDS} from '../world/StormAssetPlan';
import {StormAssetStreamer} from '../world/StormAssetStreamer';
import {stormTexturePort} from '../world/StormTextureLoader';
import {comodidad} from '../config/comfort';
import {campaignEnemyIds,campaignImages,loadCampaignImages,campaignImagesReady} from '../config/campaignEnemyArt';
import {LAVA_CHECKPOINT,LAVA_START_SCROLL,LavaEscape,preloadLavaArt} from '../world/LavaEscape';
import {FLIGHT_CHECKPOINT,FLIGHT_START_SCROLL,DragonFlight} from '../world/DragonFlight';
import {flightArtReady,preloadFlightArt,releaseFlightArt} from '../world/FlightArt';
import {ArcadeColossus,preloadColossusArt} from '../entities/ArcadeColossus';

/**
 * StageScene — escena GENÉRICA dirigida por un StageDef (data/stage.ts). La usan los niveles 2 y 3 (Level2Scene / Level3Scene
 * sólo pasan su StageDef). Reutiliza los sistemas existentes y no duplica ninguno:
 *   EncounterManager (encuentros) · SectorRuntime (luces, partículas, hazards, eventos) · Boss (jefes por datos) · DestructibleProp ·
 *   LootTable · ArcadeState/rank · checkpoint de session · ResultsScene · StoryScene. El fondo/clima es StageBackdrop.
 * Fluye igual que el Nivel 1: bloqueo de cámara → oleadas → "GO →"; checkpoint + Continue; vidas; resultados D–S.
 */
export class StageScene extends WorldScene {
  protected mgr!: EncounterManager;
  private startFrame = 0;
  private deadT = 0;
  protected runtime!: SectorRuntime;
  protected backdrop!: StageBackdrop;
  private fired = new Set<string>();
  private killed = new Set<Enemy>();
  protected finished = false;
  protected bossFight: Boss | null = null;
  private lastSector = '';
  private stormStreaming?:StormAssetStreamer;
  private stormInitialFailed=false;
  private stormLoading?:{shade:Phaser.GameObjects.Rectangle;text:Phaser.GameObjects.Text};
  private lava?:LavaEscape;
  private flight?:DragonFlight;
  private colossus?:ArcadeColossus;

  constructor(key: string, protected def: StageDef) { super(key); }

  preload(data?:{resume?:boolean}):void {
    preloadMobileCombat(this,this.def.id);
    const enemies = campaignEnemyIds(this.def);
    loadCampaignImages(this,enemies);
    if (isAndroidApp()) this.events.once('shutdown', () => {
      for (const [id] of campaignImages(enemies)) {
        const key = texKey(id);
        if (this.textures.exists(key)) this.textures.remove(key);
      }
    });
    preloadVivid(this,this.def.id);
    this.load.setPath(import.meta.env.BASE_URL+'assets/arcade/');
    if(this.def.id===3)preloadFlightArt(this); // el vuelo es para todo el reparto (RiderPoses compone a los jinetes)
    if(this.def.id===4){
      preloadLavaArt(this);
      const assets=['lava','plataforma'];
      if(new URLSearchParams(location.search).get('qa')==='1'){assets.push('coloso','garra');preloadColossusArt(this);}
      for(const key of assets)if(!this.textures.exists('arcade_'+key))this.load.image('arcade_'+key,key+'.png');
    }
    const paintedAssets = this.def.id === 3 ? OLYMPUS_ASSETS : stagePainting(this.def.theme.artMode)?.assets;
    if(paintedAssets){
      this.load.setPath(import.meta.env.BASE_URL+'assets/env/');
      for(const asset of Object.values(paintedAssets))
        if(!this.textures.exists(asset.key))this.load.image(asset.key,asset.file);
      return;
    }
    if(this.def.id!==2)return;
    this.load.setPath(import.meta.env.BASE_URL+'assets/env/');
    const scroll=data?.resume&&session.checkpoint?session.checkpoint.scroll:0;
    for(const id of stormAssetsForSector(scroll)){
      const m=STORM_ASSETS[id];
      if(!m)throw Error('Missing generated Level 2 asset: '+id);
      if(!this.textures.exists(m.key))this.load.image(m.key,m.file);
    }
    // Every painted prop is included above with its own level-local texture
    // key; revisiting another level cannot replace its art or global scale.
  }

  create(data?: { resume?: boolean }): void {
    const def = this.def;
    this.worldW = def.worldW;
    this.stormInitialFailed=false;
    if(!campaignImagesReady(this,campaignEnemyIds(def))){
      this.stormInitialFailed=true;
      this.add.rectangle(0,0,GAME_W,GAME_H,0x101927).setOrigin(0).setScrollFactor(0);
      this.add.text(GAME_W/2,GAME_H/2,'NO SE PUDIERON CARGAR LOS ENEMIGOS\nR: reintentar · ESC: menú',{fontFamily:'Arial, sans-serif',fontSize:'30px',color:'#dcecff',align:'center'}).setOrigin(.5).setScrollFactor(0);
      this.input.keyboard!.once('keydown-R',()=>this.scene.restart(data));
      this.input.keyboard!.once('keydown-ESC',()=>this.scene.start('Menu'));
      return;
    }
    // A damaged/missing resident PNG must never reach a Fighter constructor
    // and display Phaser's missing-texture marker. Keep the checkpoint intact.
    if(def.id===2&&!STORM_RESIDENT_IDS.every(id=>this.textures.exists(STORM_ASSETS[id].key))){
      this.stormInitialFailed=true;
      this.add.rectangle(0,0,GAME_W,GAME_H,0x101927).setOrigin(0).setScrollFactor(0);
      this.add.text(GAME_W/2,GAME_H/2,'NO SE PUDO CARGAR EL ESCENARIO\nR: reintentar · ESC: menú',{fontFamily:'Arial, sans-serif',fontSize:'30px',color:'#dcecff',align:'center'}).setOrigin(.5).setScrollFactor(0);
      this.input.keyboard!.once('keydown-R',()=>this.scene.restart(data));
      this.input.keyboard!.once('keydown-ESC',()=>this.scene.start('Menu'));
      this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{for(const m of Object.values(STORM_RUNTIME_ASSETS))if(this.textures.exists(m.key))this.textures.remove(m.key);});
      return;
    }
    this.initBase();
    if(def.id===2){
      this.stormStreaming=new StormAssetStreamer(stormTexturePort(this));
      this.stormStreaming.update(data?.resume&&session.checkpoint?session.checkpoint.scroll:0);
      this.stormLoading={
        shade:this.add.rectangle(0,0,GAME_W,GAME_H,0x101927,1).setOrigin(0).setScrollFactor(0).setDepth(90000).setVisible(false),
        text:this.add.text(GAME_W/2,GAME_H/2,'CARGANDO ESCENARIO…',{fontFamily:'Arial, sans-serif',fontSize:'30px',color:'#dcecff',align:'center'}).setOrigin(.5).setScrollFactor(0).setDepth(90001).setVisible(false),
      };
    }
    // Navegación de suelo de los enemigos (la misma del Nivel 1): sin ella, en los
    // niveles 2–6 un enemigo detrás de un destructible caminaba contra él sin fin.
    this.ctx.level1Navigation = true;
    session.level = def.id;
    const resume = !!data?.resume && !!session.checkpoint;
    arcade.newGame();
    if (!resume) { session.checkpoint = null; session.carry = null; session.campaignSolved = []; }
    this.deadT = 0; this.fired = new Set(); this.killed = new Set(); this.finished = false; this.bossFight = null; this.lastSector = '';
    this.cam.minX = 0;

    const sharedEnv=this.registry.get('env') as EnvMeta;
    const campaignArt = stagePainting(def.theme.artMode);
    const activeArt = paintingReady(campaignArt, this.textures) ? campaignArt : undefined;
    const currentProps = def.id === 2 ? STORM_PROPS : def.id === 3 ? OLYMPUS_PROPS : activeArt?.props;
    const env = currentProps ? { ...sharedEnv, ...currentProps } : sharedEnv;
    makeZoneTextures(this); // texturas TEMP_ compartidas (charco eléctrico, rejilla, farolas…)
    registerTempProps(this, env); registerTempProps23(this, env);
    // el rayo/zona con aviso que piden los jefes (world.strike) lo crea el runtime como hazard temporal
    this.ctx.strike = (x, y, o) => this.runtime.strike(x, y, o);

    const windAt = (x: number) => { let w = 0; for (const [x0, v] of def.wind) if (x >= x0) w = v; return w; };
    this.atmo = new Atmosphere(this, this.effects, { ash: false, windAt });
    const secs = def.sectors.map((s) => ({ id: s.id, x0: s.x0, x1: s.x1 }));
    this.backdrop = new StageBackdrop(this, this.effects, def.theme, secs, def.worldW, (p) => { audio.play('distant'); this.cameras.main.shake(160 + 120 * p, 0.0012 * p*(def.id===2?comodidad.sacudida:1)); },this.stormStreaming);
    const sectors=def.id===3&&[...OLYMPUS_BACKDROP_IDS].every(id=>this.textures.exists(OLYMPUS_ASSETS[id].key))
      ?def.sectors.map(sector=>({...sector,anim:sector.anim.filter(anim=>anim.kind!=='flag')}))
      :def.sectors;
    this.mountVivid(def.id, def.worldW);
    this.runtime = new SectorRuntime(this, sectors, [], {
      detailLevel: def.id,
      fx:this.fx,
      hanging: activeArt && {
        chain: { key: activeArt.assets.hanging_chain.key, height: activeArt.chainHeight },
        flag: { key: activeArt.assets.banner.key, height: activeArt.clothHeight },
      },
      hazardArt: activeArt && {
        pressHead: activeArt.assets.press_head?.key,
        pressFloor: activeArt.assets.press_floor?.key,
        warningRing: activeArt.assets.warning_ring?.key,
        vent: activeArt.assets.vent_grate?.key,
        energyColumn: activeArt.assets.energy_column?.key,
      },
      effects: this.effects, audio, fighters: () => this.fighters, player: () => this.kiba,
      playerHurt: () => arcade.playerHurt(), shake: (ms, i) => this.cameras.main.shake(ms, i),
      stageFx: (name, args) => this.backdrop.fx(name, args),
    });
    this.environmentReaction=(ev)=>{this.runtime.react(ev,def.id);if(def.id===2)this.backdrop.react(ev);};
    audio.music(`lvl${def.id}`); this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.runtime.destroy(); audio.ambient(null); });
    for (const p of def.props) this.fighters.push(new DestructibleProp(this.ctx, p.family, p.x, p.y, !!p.flip, env, p.loot, p.burst));
    this.spawnKiba(def.startX, 900);
    if (this.kiba.cfg.id !== session.char) this.kiba.setCharacter(session.char);
    this.mountCampaign(def.id);

    this.mgr = new EncounterManager(this.host(), def.encounters);
    this.cargarFxDeEncuentros(def.encounters);
    this.cargarFx(fxDeKits(Object.keys(def.bosses)));
    this.encounterDebug=()=>`ENCUENTRO ${this.mgr.current?.id??'fin'} ${this.mgr.phase} BUDGET ${this.mgr.admission.spent}/${this.mgr.admission.budget}`;
    this.mgr.reset(0);
    this.lava=this.def.id===4?new LavaEscape(this):undefined;
    this.flight=this.def.id===3&&flightArtReady(this)?new DragonFlight(this):undefined;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{this.lava?.destroy();this.lava=undefined;this.flight?.destroy();this.flight=undefined;if(def.id===3)releaseFlightArt(this);this.colossus=undefined;});
    this.startFrame = 0;
    if(this.stormStreaming){const streaming=this.stormStreaming;
      this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{this.stormLoading?.shade.destroy();this.stormLoading?.text.destroy();this.stormLoading=undefined;streaming.destroy();this.stormStreaming=undefined;});
    }
    const paintedAssets = def.id === 3 ? OLYMPUS_ASSETS : campaignArt?.assets;
    if(paintedAssets)this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{
      for(const asset of Object.values(paintedAssets))
        if(this.textures.exists(asset.key))this.textures.remove(asset.key);
    });

    const kb = this.input.keyboard!;
    kb.on('keydown-R', () => { if(this.stormStreaming&&!this.stormStreaming.readyAt(this.cam.scrollX)){this.stormStreaming.retry();return;}session.checkpoint = null; session.carry = null; session.campaignSolved = []; this.scene.restart(); });
    kb.on('keydown-ENTER', () => this.onEnter());
    // ESC: durante la partida abre la PAUSA; con la cuenta de CONTINUE en pantalla, SALIR.
    kb.on('keydown-ESC', () => this.onEsc());
    bus.onContinue = () => this.onEnter();
    bus.onQuit = () => { if (bus.gameOver?.over) this.onEnter(); else this.toGameOver(); };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { bus.onContinue = null; bus.onQuit = null; });
    bus.title = 'KIBA';
    bus.info = def.hud;
    bus.help = HELP + ' · R reiniciar · F3 sala de entrenamiento';
    bus.gameOver = null; bus.results = null; bus.boss = null; bus.bossIntro = null;

    if (resume) {
      const c = session.carry;
      if (c) { arcade.continues = c.continues; arcade.kills = c.kills; arcade.bestCombo = c.bestCombo; arcade.damageTaken = c.damage; this.startFrame = c.frames; }
      this.warpTo(session.checkpoint!.scroll, session.checkpoint!.idx);
      if(session.checkpoint!.id===LAVA_CHECKPOINT)this.startLava(false);
      else if(session.checkpoint!.id===FLIGHT_CHECKPOINT)this.startFlight(false);
      else showBanner('CHECKPOINT', 110);
    } else showBanner(def.banner, 140);
  }

  // ===================================================================
  //  Host del EncounterManager
  // ===================================================================
  private host(): EncounterHost {
    return {
      scrollX: () => this.cam.scrollX,
      lockCamera: (x) => { if (x !== null) { this.cam.minX = this.cam.maxX = x; } },
      setCamMax: (x) => { this.cam.maxX = x < 0 ? this.def.worldW - GAME_W : x; },
      playerX: () => this.kiba.x, playerDead: () => this.kiba.dead,
      enemiesAlive: () => this.fighters.filter((f) => f instanceof Enemy && !f.dead).length,
      enemiesLingering: () => this.fighters.some((f) => f instanceof Enemy),
      activeEnemies:()=>this.fighters.filter((f):f is Enemy=>f instanceof Enemy&&!f.def.boss&&!f.dead),
      onEncounterState:(locked,id)=>this.encounterState(locked,id),
      spawnEnemy: (kind: EnemyId, x: number, y: number, entry: EntryKind, hp?: number) => {
        const e = this.addEnemy(kind, x, y);
        if (hp && hp < 1) e.hp = Math.max(1, Math.round(e.maxHp * hp));
        e.beginEntry(entry);
        return e;
      },
      spawnBoss: (kind) => this.spawnBoss(kind),
      setMaxAttackers: (n) => { this.director.maxAttackers = n; },
      event: (id) => this.runtime.trigger(id),
      alarm: () => { /* sin alarma en estos niveles */ },
      banner: (t, f) => showBanner(t, f),
      popup: (t, c) => this.effects.damageText(this.kiba.x, this.kiba.y - 470, t, c),
      addScore: (n) => arcade.add(n),
      damageTaken: () => arcade.damageTaken,
      sfx: (k) => this.sfx.play(k),
      setArrow: (on) => { bus.arrow = on; },
      releaseExit: () => { /* sin puerta de salida: el final es el boss */ },
      onCleared: (enc) => { if (enc.checkpoint) this.saveCheckpoint(enc.checkpoint, this.mgr.idx + 1, this.cam.scrollX); },
      onBossDefeated: () => { /* el cierre lo gestiona el hook onDefeated del jefe */ },
      onBossIntro: (b) => { void b; },
      onBossPhase2: () => { this.slowT = 40; },
      onBossDying: () => { this.slowT = 120; },
    };
  }

  // ===================================================================
  //  Ambiente
  // ===================================================================
  /** Efectos de los destruibles: la ruina cae con polvo y esquirlas; el brasero deja brasas; el cristal destella; el tótem chispea. */
  protected onPropDestroyed(p: Fighter): void {
    super.onPropDestroyed(p);
    if (!(p instanceof DestructibleProp)) return;
    if(this.def.id===2){
      const scale=STORM_ASSETS[`prop_${p.family}_intact`]?.pixelScale??.2;
      const debris=Object.entries(STORM_ASSETS).filter(([id,m])=>id.startsWith('fragment_')&&m.family===p.family);
      debris.forEach(([,m],i)=>this.effects.parts.emit({tex:m.key,x:p.x+(i-2)*8,y:p.y-24,vx:(i-2)*65,vy:-170-(i%3)*45,grav:650,ms:1100+i*80,s0:scale,s1:scale*.85,a0:1,a1:0,depth:p.y+2,rot:i*.7,spin:(i-2)*1.3,windK:.2,category:'debris',priority:'NORMAL'}));
    }
    switch (p.family) {
      case 'column_ruin': case 'column_marble': this.effects.dust(p.x, p.y, 10, 200); this.cameras.main.shake(260, 0.004); this.backdrop.fx('columnBreak', { x: p.x - this.cam.scrollX, dx: 0 }); break;
      case 'statue_ruin': case 'statue_marble': this.effects.dust(p.x, p.y, 8, 160); this.cameras.main.shake(200, 0.003); break;
      case 'totem': this.runtime.sparkBurstAt(p.x, p.y - 150, 22); break;
      case 'brazier': this.runtime.sparkBurstAt(p.x, p.y - 100, 20); this.effects.glow(p.x, p.y - 120, 360, 400, 0.8, 9100); break;
      case 'crystal': this.effects.tintGlow(p.x, p.y - 120, 360, 0x9fe0ff, 360, 0.9, 9100); this.runtime.sparkBurstAt(p.x, p.y - 120, 18); break;
      case 'altar': this.effects.dust(p.x, p.y, 8, 160); this.effects.tintGlow(p.x, p.y - 100, 300, 0xffe49a, 300, 0.8, 9100); break;
      default: break;
    }
  }

  protected switchScene(): void { this.scene.start('Training'); }

  update(t:number,delta:number):void {
    if(this.stormInitialFailed)return;
    if(this.stormStreaming){
      this.stormStreaming.update(this.cam.scrollX);
      const ready=this.stormStreaming.readyAt(this.cam.scrollX);
      this.stormLoading?.shade.setVisible(!ready);this.stormLoading?.text.setVisible(!ready);
      if(!ready){
        this.stormLoading?.text.setText(this.stormStreaming.failed.length?'NO SE PUDO CARGAR EL ESCENARIO\nPulsa R para reintentar':'CARGANDO ESCENARIO…');
        // Do not advance combat, encounter timers or camera into absent art.
        return;
      }
    }
    super.update(t,delta);
  }

  get sceneryStreamingDebug(){return this.stormStreaming?.debug;}

  protected renderExtra(): void {
    this.backdrop.update(this.cam.scrollX, this.game.loop.delta, this.atmo.wind);
    this.runtime.update(this.cam.scrollX, this.kiba.x, this.game.loop.delta, this.atmo.wind);
  }

  // ===================================================================
  //  Flujo del nivel
  // ===================================================================
  protected onSimTick(): void {
    this.startFrame++;
    this.cam.minX = Math.max(this.cam.minX, this.cam.scrollX); // sin retroceso de cámara (clásico del género)
    const sec = this.def.sectors.find((s) => this.kiba.x >= s.x0 && this.kiba.x < s.x1) ?? this.def.sectors[0];
    const airborne=this.flight?.sequence.state==='running';
    bus.zone = airborne?'TRAVESÍA CELESTIAL':sec.name;
    if(!airborne)this.sectorDialogue(sec.id);
    if (bus.bossIntro && --bus.bossIntro.t <= 0) bus.bossIntro = null;
    this.tickKills();
    this.tickLives();
    if(!airborne)this.tickTriggers();
    this.tickWatchdog();
    void this.lastSector;
    if(this.colossus){
      if(this.colossus.removeMe){this.colossus=undefined;showBanner('¡COLOSO VENCIDO!',90);}
      return;
    }
    if(this.lava?.sequence.state==='ready'&&this.mgr.phase==='WALK'&&this.mgr.current?.id==='E2'&&this.cam.scrollX>=LAVA_START_SCROLL&&!this.kiba.dead)this.startLava(true);
    if(this.flight?.sequence.state==='ready'&&this.mgr.phase==='WALK'&&this.mgr.current?.id==='F1'&&this.cam.scrollX>=FLIGHT_START_SCROLL&&!this.kiba.dead&&!this.kiba.isWolf&&this.kiba.z<1)this.startFlight(true);
    if(this.lava?.sequence.state==='running'){
      this.lava.tick(this.kiba);
      if(this.lava.sequence.state as string==='cleared')showBanner('¡ORILLA SEGURA!',85);
      return;
    }
    if (!this.finished&&this.lava?.sequence.state!=='failed'&&this.flight?.sequence.state!=='running'&&this.flight?.sequence.state!=='failed') this.mgr.update(arcade.damageTaken);
  }

  protected handleSetpiecePlayer():boolean {
    const flight=this.flight;
    if(flight?.sequence.state!=='running')return false;
    const flying=flight.tick(this.kiba,this.inputMgr);
    if(flight.sequence.state as string==='cleared'){
      this.inputMgr.flush();
      bus.help=HELP+' · R reiniciar';
      showBanner('¡ATERRIZAJE SEGURO!',85);
    }
    return flying;
  }

  private startFlight(save:boolean):void {
    if(!this.flight)return;
    if(save)this.saveCheckpoint(FLIGHT_CHECKPOINT,this.mgr.idx,Math.max(0,this.kiba.x-560));
    this.flight.start(this.kiba);
    bus.help='DIRECCIÓN · VUELO | ATAQUE · LLAMA | SALTO · ESQUIVA';
    showBanner('TRAVESÍA CELESTIAL',95);
  }

  qaFlight():void {
    if(!this.flight||new URLSearchParams(location.search).get('qa')!=='1')return;
    this.warpTo(FLIGHT_START_SCROLL,this.def.encounters.findIndex(enc=>enc.id==='F1'));
    this.startFlight(true);
  }

  private startLava(save:boolean):void {
    if(!this.lava)return;
    if(save)this.saveCheckpoint(LAVA_CHECKPOINT,this.mgr.idx,Math.max(0,this.kiba.x-560));
    this.lava.start(this.kiba.x);
    showBanner('RÍO DEL ABISMO · SALTA ENTRE LOS APOYOS',100);
    this.sfx.play('alarm');
  }

  qaLava():void {
    if(!this.lava||new URLSearchParams(location.search).get('qa')!=='1')return;
    this.warpTo(LAVA_START_SCROLL,this.def.encounters.findIndex(enc=>enc.id==='E2'));
    this.startLava(true);
  }

  qaColossus():void {
    if(this.def.id!==4||new URLSearchParams(location.search).get('qa')!=='1'||!this.textures.exists('arcade_coloso')||!this.textures.exists('arcade_garra'))return;
    if(this.colossus&&!this.colossus.destroyed){this.colossus.destroy();const i=this.fighters.indexOf(this.colossus);if(i>=0)this.fighters.splice(i,1);}
    this.warpTo(14920,this.def.encounters.findIndex(enc=>enc.id==='F1'));
    this.colossus=new ArcadeColossus(this.ctx,this.kiba,this.kiba.x+660,this.kiba.y);
    this.fighters.push(this.colossus);
    showBanner('COLOSO · ESQUIVA Y ATACA LA GARRA',110);
  }

  /** Red de seguridad anti-softlock: un enemigo vivo fuera de cámara demasiado tiempo se reincorpora al borde. */
  private tickWatchdog(): void {
    if (this.startFrame % 60 !== 0) return;
    const lo = this.cam.scrollX - 360, hi = this.cam.scrollX + GAME_W + 360;
    for (const f of this.fighters) {
      if (!(f instanceof Enemy) || f.dead || f instanceof Boss || f.state === 'ENTER') continue;
      if (f.x < lo || f.x > hi) { f.x = f.prevX = f.x < lo ? this.cam.scrollX - 80 : this.cam.scrollX + GAME_W + 80; }
      if (f.z > 900) f.z = 0; // un enemigo que sale volando por arriba vuelve al suelo
    }
  }

  private tickKills(): void {
    for (const f of this.fighters) {
      if (!(f instanceof Enemy) || !f.dead || this.killed.has(f)) continue;
      this.killed.add(f);
      this.sfx.play('enemyDeath');
      if (f instanceof Boss) continue; // el jefe puntúa en finishLevel / su propio flujo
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
    if (this.deadT < 150) return;
    if (arcade.lives > 0) this.respawn();
    else { bus.gameOver = { t: ARCADE.continueSecs * 60, continues: arcade.continues }; bus.bannerT = 0; say(session.char, quote(session.char, 'cont'), 240); }
  }

  private respawn(): void {
    const x = Phaser.Math.Clamp(this.cam.scrollX + 420, this.cam.scrollX + 120, this.cam.scrollX + GAME_W - 200);
    this.kiba.reset(x, 900);
    if(this.colossus)this.qaColossus();
    if(this.lava?.sequence.state==='failed'&&session.checkpoint?.id===LAVA_CHECKPOINT){
      this.warpTo(session.checkpoint.scroll,session.checkpoint.idx);
      this.startLava(false);
    }
    if(this.flight?.sequence.state==='failed'&&session.checkpoint?.id===FLIGHT_CHECKPOINT){
      this.warpTo(session.checkpoint.scroll,session.checkpoint.idx);
      this.startFlight(false);
    }
    this.kiba.invuln = ARCADE.respawnInvuln;
    this.ctx.freezeEnemies(45);
    this.effects.glow(x, 780, 320, 420, 0.9);
    this.effects.groundRing(x, 900, 120, 380, this.kiba.waveElement);
    this.sfx.play('pickup');
    this.deadT = 0;
    showBanner(`¡VIDAS ×${arcade.lives}!`, 70);
  }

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
  protected campaignBossState(): { phase: number; hp: number; defeated: boolean } | null { const b = this.bossFight; return b ? { phase: b.phase, hp: b.hp / Math.max(1, b.maxHp), defeated: b.defeated } : null; }
  protected campaignNextEncounterAt(): number { return this.mgr.data[this.mgr.idx]?.at ?? Infinity; }
  protected campaignEncounterActive(): boolean { return this.mgr.phase === 'WAVE' || this.mgr.phase === 'BETWEEN' || this.mgr.phase === 'BOSS'; }

  private saveCheckpoint(id: string, idx: number, scroll: number): void {
    const cp: Checkpoint = { id, idx, scroll };
    session.checkpoint = cp;
    showBanner('CHECKPOINT', 70);
    this.sfx.play('checkpoint');
    this.effects.damageText(this.kiba.x, this.kiba.y - 440, 'CHECKPOINT', '#7fd4ff');
  }

  warpTo(scroll: number, idx: number): void {
    for (const f of [...this.fighters]) if (f instanceof Enemy || f instanceof Projectile) { f.destroy(); this.fighters.splice(this.fighters.indexOf(f), 1); }
    this.bossFight = null;
    this.cam.minX = 0; this.cam.maxX = 1e9;
    this.kiba.x = this.kiba.prevX = scroll + 560; this.kiba.y = this.kiba.prevY = 900;
    this.cam.snapTo(this.kiba.x, this.kiba.y);
    this.cam.minX = scroll;
    this.mgr.reset(idx);
    for (const t of this.def.triggers) if (t.x < this.kiba.x) this.fired.add(t.id);
    bus.arrow = false;
  }

  // ---------------------------------------------------------------- umbrales entre sectores
  private tickTriggers(): void {
    const x = this.kiba.x;
    for (const t of this.def.triggers) {
      if (x < t.x || this.fired.has(t.id)) continue;
      this.fired.add(t.id);
      this.thresholdFeel();
      const cam = this.cameras.main;
      if (t.fade) { cam.fadeOut(240, ...t.fade); cam.once('camerafadeoutcomplete', () => { cam.fadeIn(420, ...t.fade!); showBanner(t.banner, 120); }); }
      else showBanner(t.banner, 110);
    }
  }

  // ---------------------------------------------------------------- jefes
  /** Heraldo / Thor / Custodio / Zeus: un controlador genérico (entities/Boss.ts) dirigido por BOSS_SPECS. */
  private spawnBoss(kind: BossId): BossLike {
    this.cargarFx(fxDeKits([kind]));
    const spec = BOSS_SPECS[kind as EnemyId];
    if (!spec) throw new Error(`BossSpec desconocido: ${kind}`);
    const x = this.cam.scrollX + GAME_W - 520, y = 900;
    const b = new Boss(this.ctx, this.kiba, this.director, ENEMY_DEFS[kind as EnemyId], this.frames, x, y, spec);
    this.fighters.push(b);
    this.bossFight = b;
    const info = this.def.bosses[kind] ?? { name: ENEMY_DEFS[kind as EnemyId].name, sub: '' };
    const fx = this.def.bossFx, bf = (n: string | undefined, a: Record<string, unknown> = {}) => { if (n) this.backdrop.fx(n, a); };
    // Voz sonora propia del jefe. Zeus tiene ganchos dedicados (intro/fase/derrota);
    // el resto conserva los de siempre, así ningún jefe anterior cambia de sonido.
    const voice = kind === 'zeus';
    b.hooks = {
      onIntroLand: () => { audio.music(spec.mini ? 'miniboss' : voice ? 'zeusBoss' : 'thorBoss'); if (!spec.mini) this.bossPresence(b.x, b.y); bus.bossIntro = { name: info.name, sub: info.sub, t: 170, t0: 170 }; if (!spec.mini) say(session.char, quote(session.char, 'boss'), 230); if (!spec.mini) bf(fx.intro, { k: 1 }); else this.backdrop.fx('lightning', { power: 1 }); if (voice) { this.sfx.play('zeusIntro'); audio.music('zeusBoss'); } },
      onPhase: (ph) => {
        this.slowT = 36;
        const txt = spec.cutIn[ph - 1];
        if (txt) bus.bossIntro = { name: txt, sub: '', t: 110, t0: 110 };
        bf(ph === 2 ? fx.p2 : fx.p3, { k: ph === 2 ? 1.2 : 2, dark: ph === 2 ? 0.3 : 0.55 });
        if (voice) this.sfx.play('zeusPhase');
      },
      onDyingStart: () => { audio.music(spec.mini ? `lvl${this.def.id}` : null); this.slowT = 140; bus.bossIntro = null; if (voice) { this.sfx.play('zeusDefeat'); audio.music(null); } },
      onCollapse: () => { // el cielo se rompe (Zeus): relámpagos encadenados + sacudida; NO termina el nivel todavía
        for (let i = 0; i < 4; i++) this.time.delayedCall(i * 260, () => this.backdrop.fx('lightning', { power: 1.6 }));
        this.cameras.main.shake(1200, 0.006);
      },
      onDefeated: () => {
        this.defeatedBoss(String(kind), spec.mini);
        if (kind === 'azael') { this.azaelRetreats(b.x, b.y); return; }
        // BUDA: falso final. El silencio tiene que durar lo suficiente para que
        // el jugador piense "ya está" antes de que los resultados le saquen.
        if (kind === 'buda') { this.falseEnding(b.x, b.y); return; }
        this.time.delayedCall(spec.mini ? 600 : 1800, () => { if (!spec.mini) this.finishLevel(); });
      },
    };
    b.startIntro();
    return b;
  }

  /**
   * AZAEL NO MUERE. Al caer queda debilitado, mira algo que el jugador no ve,
   * suelta una frase que no explica nada y se lo traga una grieta.
   *
   * Aquí es donde se DESBLOQUEA como personaje jugable — en su preboss del
   * Nivel 4, no al final del juego: así se puede usar ya en repetición, Stage
   * Select y New Game+, que es justo lo que pide el encargo.
   */
  private azaelRetreats(x: number, y: number): void {
    const e = this.effects;
    this.slowT = 90;
    bus.boss = null; bus.bossIntro = null;
    audio.music(`lvl${this.def.id}`);
    this.sfx.play('azaelRetreat');

    // 1) se sostiene en pie a duras penas
    e.damageText(x, y - 520, '…', '#f4ece0');
    this.cameras.main.shake(600, 0.003);

    // 2) algo brilla donde él mira. NO se enseña qué es.
    this.time.delayedCall(900, () => {
      e.tintGlow(x + 260, y - 300, 300, 0xffd98a, 900, 0.5, y + 2);
      e.damageText(x, y - 560, 'Así que… estaba aquí.', '#ffe6a8');
      this.sfx.play('fragmentHum');
    });

    // 3) la grieta se lo lleva
    this.time.delayedCall(2300, () => {
      this.backdrop.fx('lightning', { power: 1.2 });
      e.tintGlow(x, y - 220, 620, 0xd8402a, 700, 0.55, y + 2);
      e.groundRing(x, y, 340, 620, 'infernal');
      this.sfx.play('riftOpen');
      const az = this.fighters.find((f) => f instanceof Boss && (f as Boss).spec.id === 'azael');
      if (az) az.dead = true;   // desaparece: no hay cadáver, no hay cuerpo que lootear
    });

    // 4) desbloqueo real, con aviso sólo la primera vez
    this.time.delayedCall(3200, () => {
      if (unlocks.unlockAzael()) {
        showBanner('AZAEL DESBLOQUEADO', 260);
        this.sfx.play('secretFound');
        say(session.char, '¿Qué era eso que miraba?', 240);
      }
    });
  }

  /**
   * FALSO FINAL (tras Buda). El encargo pide que el jugador piense "ya terminé"
   * y unos segundos después "no, esto no ha acabado". Ese segundo golpe lo da
   * la historia 'origin' después de los resultados; lo que se hace AQUÍ es el
   * primero: cortar la música, apagar el ambiente y dejar el sitio en silencio.
   *
   * Por eso este cierre tarda bastante más que el de cualquier otro jefe: si
   * encadenase a resultados al ritmo normal, no habría pausa que romper.
   */
  private falseEnding(x: number, y: number): void {
    const e = this.effects;
    bus.boss = null; bus.bossIntro = null;
    audio.music(null);                 // lo primero que nota el jugador es que la música se va
    this.sfx.play('budaDefeat');
    this.slowT = 120;
    this.screen.pulseVignette(0.5, 3000);
    this.screen.desaturate(0.35, 600, 2600, 1200);

    this.time.delayedCall(700, () => {
      e.tintGlow(x, y - 200, 700, 0xffe6b8, 1600, 0.4, y + 2);
      e.groundRing(x, y, 380, 900, 'divine');
    });
    // el ambiente del Vacío también se calla: queda el sitio, no el ruido
    this.time.delayedCall(1500, () => { audio.ambient(null); this.sfx.play('voidBreath'); });
    this.time.delayedCall(2600, () => say(session.char, '…¿ya está?', 220));
    this.time.delayedCall(4600, () => this.finishLevel());
  }

  // ---------------------------------------------------------------- fin de nivel
  protected finishLevel(): void {
    if (this.finished) return;
    this.finished = true;
    bus.arrow = false; bus.bannerT = 0; bus.boss = null;
    const noDmg = arcade.damageTaken === 0 ? 3000 : 0;
    const clear = this.def.clearBonus, lifeB = arcade.lives * 1000, noCont = arcade.continues === 0 ? 2000 : 0;
    const hiBefore = arcade.high;
    const levelScore = arcade.score;
    arcade.add(clear + lifeB + noCont + noDmg);
    const secs = Math.round(this.startFrame / 60);
    const rk = computeRank({ levelScore: levelScore / difficulty.cfg.scoreMul, hits: arcade.damageTaken, continues: arcade.continues, secs, lives: arcade.lives, maxLives: ARCADE.lives });
    session.result = {
      level: this.def.id, levelName: this.def.name, score: arcade.score, kills: arcade.kills, bestCombo: arcade.bestCombo, secs, lives: arcade.lives,
      bonus: clear + lifeB + noCont + noDmg, clear, lifeBonus: lifeB, noContinue: noCont, noDamage: noDmg, damage: arcade.damageTaken, rank: rk.rank, continues: arcade.continues,
      total: arcade.score, high: arcade.high, newHigh: arcade.score > hiBefore,
    };
    bus.results = null;
    this.wrapUp(this.def.id);
    showBanner('¡NIVEL COMPLETADO!', 200);
    session.checkpoint = null; session.carry = null; session.campaignSolved = [];
    this.time.delayedCall(2600, () => flow.go(this, 'Results', undefined, 600));
    bus.help = 'ENTER / R reiniciar · F3 sala de entrenamiento';
  }

  // ---------------------------------------------------------------- utilidades de QA
  qaWarp(scroll: number): void {
    const E = this.def.encounters;
    let idx = E.findIndex((e) => e.at >= scroll); if (idx < 0) idx = E.length;
    this.warpTo(scroll, idx);
    this.cam.maxX = E[idx]?.at ?? this.def.worldW - GAME_W;
  }
  qaState() {
    const b = this.bossFight;
    return { phase: this.mgr.phase, stage: this.mgr.idx, wave: this.mgr.waveIdx, scroll: this.cam.scrollX, kx: this.kiba.x, lives: arcade.lives, score: arcade.score, kills: arcade.kills, enemies: this.fighters.filter((f) => f instanceof Enemy && !f.dead).length, pickups: this.pickups.length, dead: this.kiba.dead, finished: this.finished, cp: session.checkpoint?.id ?? null, sector: this.backdrop.sector, rain: this.backdrop.rain, drops: this.backdrop.visibleDrops, hazards: this.runtime.hazards.list.length, boss: b ? { h: b.h, phase: b.phase, hp: b.hp, poise: Math.round(b.poise), defeated: b.defeated, staggered: b.staggered } : null };
  }
}
void FLOOR;

export class Level2Scene extends StageScene { protected weaponLevel = 2; constructor() { super('Level2', STAGE_L2); } }
export class Level3Scene extends StageScene { protected weaponLevel = 3; constructor() { super('Level3', STAGE_L3); } }
export class Level4Scene extends StageScene { protected weaponLevel = 4; constructor() { super('Level4', STAGE_L4); } }
export class Level5Scene extends StageScene { protected weaponLevel = 5; constructor() { super('Level5', STAGE_L5); } }
export class Level6Scene extends StageScene { protected weaponLevel = 6; constructor() { super('Level6', STAGE_L6); } }
