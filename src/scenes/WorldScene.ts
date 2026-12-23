import { AirborneMarks } from '../core/AirborneMarks';
import Phaser from 'phaser';
import { strikeContact } from '../vividity/strikeArt';
import { phase4PunchImpact, phase4Rim } from '../vfx/Phase4Fx';
import { enemyEnergyRamp, energyEffect, energySparks, energySweep, rgbEnergy, type EnergyRamp } from '../vfx/ReactiveEnergy';
import {HazardManager} from '../world/ambient/Hazard';
import {Projectile} from '../entities/Projectile';
import {playerContact} from '../core/PlayerProductionFx';
import { ScreenFX } from '../core/ScreenFX';
import { LightingFX } from '../core/LightingFX';
import { hitFeedback } from '../core/ImpactFX';
import { attackerHitstop, FEEDBACK, kibaStrikeImpact, shakeFor } from '../config/feedback';
import { FEEL, FLOOR, GAME_H, GAME_W, TICK_MS } from '../config/gameConfig';
import { FrameDef } from '../config/kibaFrames';
import { Box } from '../config/types';
import { CameraRig } from '../core/CameraRig';
import { Sfx } from '../core/Sfx';
import { audio } from '../core/audioHooks';
import { Effects } from '../core/Effects';
import { Blocker, Fighter, WorldCtx } from '../core/Fighter';
import { InputManager } from '../core/InputManager';
import { ENEMY_DEFS, EnemyId } from '../config/enemyDefs';
import { Enemy, EnemyDirector } from '../entities/Enemy';
import { Boss } from '../entities/Boss';
import { Hercules } from '../entities/Hercules';
import { BOSS_SPECS } from '../data/bosses';
import {tickStatusArt} from '../entities/StatusArt';
import { enemyVariant, COMBAT_ART } from '../config/combatExpansion';
import { opposingBodies, separateSolidBodies, bodyBounds, bodyInterpolationSafe } from '../core/bodyCollision';
import { METER } from '../entities/KibaSpecials';
import { Kiba } from '../entities/Kiba';
import { bus, showBanner } from '../ui/debugBus';
import { CinematicPlayer, CINEMATICS } from '../core/Cinematics';
import { arcade, ARCADE } from '../arcade/ArcadeState';
import { LOOT, makePickupTextures, PICKUPS, PickupId, PickupItem, rollLoot } from '../arcade/loot';
import { DestructibleProp } from '../entities/DestructibleProp';
import { COMBAT } from '../core/combatPhysics';
import { quality } from '../config/quality';
import { Atmosphere } from '../world/Atmosphere';
import { makeWeaponTextures, ThrownWeapon, WeaponPickup } from '../entities/Weapon';
import { WEAPON_SPAWNS, WeaponSpawn, WeaponId } from '../data/weapons';
import { difficulty } from '../arcade/difficulty';
import type { HitData } from '../config/types';
import { unlocks } from '../arcade/unlocks';
import { SECRETS, SecretSpawn } from '../data/secrets';
import { session } from '../flow/session';
import { say } from '../ui/debugBus';
import { quote } from '../data/quotes.es';
import { touchControls } from '../mobile/TouchControls';
import { useTouchControls } from '../mobile/device';
import { registerSceneBack } from '../mobile/backNav';
import { haptic } from '../mobile/haptics';
import { progression } from '../progression/runtime';
import { PROGRESSION_CAPS } from '../progression/types';
import { combatProg, DODGE } from '../progression/combat';
import { loadout } from '../progression/loadout';
import { shop, SHARDS } from '../progression/shop';
import { relics } from '../progression/relics';
import { godMoments } from '../progression/godMoments';
import { FxPlayer } from '../core/FxPlayer';
import { FX, FX_BY_CHAR, FX_ENEMIES, FX_STATUS, fxDeKits, FX_HERCULES_SET } from '../core/FxSequences';
import type { EncounterData } from '../data/encounters.l1';
import type { SocketName } from '../core/Sockets';
import { tickPresupuesto, reiniciarPresupuesto } from '../ai/attackBudget';
import { comodidad, ciclar, etiqueta } from '../config/comfort';
import { CharacterPresence } from '../world/living/CharacterPresence';
import { CombatLab } from '../dev/CombatLab';
import {loadCampaignImages,campaignImagesReady} from '../config/campaignEnemyArt';
import { LAB_ACTIVO } from '../dev/devFlags';
import { FootstepSystem } from '../world/living/FootstepSystem';
import { HitReactionSystem } from '../core/HitReactionSystem';
import { impactMaterial } from '../world/living/materials';
import { EncounterBarriers } from '../world/living/EncounterBarriers';
import { WorldReactionSystem } from '../world/living/WorldReactionSystem';
import { DebrisSystem } from '../world/living/DebrisSystem';
import type {WorldEvent} from '../world/living/types';
import {LivingAmbience} from '../world/living/LivingAmbience';
import {environmentAt} from '../world/living/environmentProfiles';
import {CombatIntensityManager} from '../world/living/CombatIntensityManager';
import {AdaptiveMusicSystem} from '../world/living/AdaptiveMusicSystem';
import {bossRange} from '../ai/BossDecision';
import {ENVIRONMENT_DIALOGUE} from '../data/environmentDialogue';
import {MicroReactionSystem} from '../world/living/MicroReactionSystem';
import {ImpactResponseSystem} from '../world/living/ImpactResponseSystem';
import { CampaignLayer } from '../campaign/CampaignLayer';
import { campaignSections } from '../campaign/sections';
import { VividWorld } from '../world/vivid/VividWorld';

/**
 * Base de las escenas jugables: bucle de simulación a paso FIJO de 60 Hz (el feel no depende
 * del refresco del monitor), render interpolado, resolución de golpes y debug draw.
 */
/** Cruce de umbral: duración del apagado de la música (ms), empuje de cámara (px) y microzoom. */
const THRESHOLD = { musicMs: 950, push: 9, zoom: 0.03 };
/** Tiempo que la barra del rival golpeado permanece tras el último golpe (ms). */
const HUD_TARGET_MS = 2600;
export abstract class WorldScene extends Phaser.Scene {
  ctx!: WorldCtx;
  private laboratoryHazards?:HazardManager;
  fighters: Fighter[] = [];
  blockers: Blocker[] = [];
  effects!: Effects;
  /** Reproductor de FX animado (PNG por frame). */
  fx!: FxPlayer;
  sfx!: Sfx;
  cam!: CameraRig;
  screen!: ScreenFX;
  lighting!: LightingFX;
  director = new EnemyDirector();
  protected inputMgr!: InputManager;
  protected kiba!: Kiba;
  /** Operación Campaña Legendaria: plataformas, fosos, mecanismos y acertijos del nivel (null = el nivel no tiene). */
  campaign: CampaignLayer | null = null;
  /** Guarda un checkpoint al empezar una secuencia de campaña (cada escena sabe cómo). */
  /** ¿Hay un encuentro del nivel en curso (oleadas/jefe)? Las persecuciones lo usan como refugio. */
  protected campaignEncounterActive(): boolean { return false; }
  /** Scroll del próximo encuentro del nivel aún sin despejar (las arenas de campaña no deben saltárselo). */
  protected campaignNextEncounterAt(): number { return Infinity; }
  /** Estado del jefe del nivel (para el ambiente que reacciona: fases, vida, victoria). */
  protected campaignBossState(): { phase: number; hp: number; defeated: boolean } | null { return null; }
  /** Vividez ambiental (bandas SVG + eventos de trasfondo). */
  protected vivid?: VividWorld;
  protected mountVivid(level: number, worldW: number): void {
    this.vivid?.destroy();
    // Zonas de respiración: arena final, arenas de bestia y escapes/persecuciones (el combate manda).
    const clean: [number, number][] = [[worldW - 2300, worldW + 400]];
    for (const s of campaignSections(level)) {
      for (const b of s.beasts ?? []) clean.push([b.camX - 100, b.camX + 2020]);
      for (const l of s.lavaAscents ?? []) clean.push([l.x0 - 100, l.x1 + 100]);
      for (const a of s.avalanches ?? []) clean.push([a.x0, a.x1]);
    }
    this.vivid = new VividWorld(this, level, worldW, { effects: this.effects, sfx: (k) => this.sfx.play(k), cleanZones: clean, playerX: () => this.kiba?.x ?? 0, playerY: () => this.kiba?.y ?? 900, boss: () => this.campaignBossState(), fighting: () => this.campaignEncounterActive() });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.vivid?.destroy(); this.vivid = undefined; });
  }
  protected campaignCheckpoint(_id: string): void {}
  protected campaignEnemiesReady(_kinds: readonly EnemyId[]): boolean { return true; }
  /** Monta la capa de campaña del nivel (llamar tras crear a Kiba). */
  protected mountCampaign(level: number): void {
    this.campaign?.destroy(); this.campaign = null;
    const sections = campaignSections(level);
    if (!sections.length) return;
    let camSaved: [number, number] | null = null;
    const layer = new CampaignLayer({
      scene: this, ctx: this.ctx, fighters: this.fighters, player: () => this.kiba,
      banner: (t) => showBanner(t, 90),
      enemiesReady: (kinds) => this.campaignEnemiesReady(kinds),
      spawn: (kind, x, y, entry) => { const e = this.addEnemy(kind, x, y); e.beginEntry(entry); return e; },
      enemiesAlive: () => this.fighters.filter((f) => f instanceof Enemy && !f.dead).length,
      encounterActive: () => this.campaignEncounterActive(),
      nextEncounterAt: () => this.campaignNextEncounterAt(),
      lockCamera: (x) => { if (x === null) { if (camSaved) { this.cam.minX = camSaved[0]; this.cam.maxX = camSaved[1]; camSaved = null; } } else { camSaved ??= [this.cam.minX, this.cam.maxX]; this.cam.minX = this.cam.maxX = x; } },
      checkpoint: (id) => this.campaignCheckpoint(id),
      pickup: (id, x, y) => this.spawnPickup(id, x, y),
      hurt: (dmg, lethal) => {
        const k = this.kiba;
        if (lethal) { k.forceDeath(); arcade.playerHurt(); return; }
        k.hp = Math.max(1, k.hp - dmg); arcade.playerHurt(); this.effects.damageText(k.x, k.y - k.baseZ - 300, '¡LAVA!', '#ffb060');
      },
      hurtPlayer: (dmg) => { const k = this.kiba; k.hp = Math.max(1, k.hp - dmg); arcade.playerHurt(); this.effects.damageText(k.x, k.y - 300, '¡CAÍDA!', '#9fe0ff'); },
    }, sections);
    this.campaign = layer;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { layer.destroy(); if (this.campaign === layer) this.campaign = null; });
  }
  protected frames!: Record<string, FrameDef>;
  protected simFrames = 0;
  protected worldW = GAME_W;
  private acc = 0;
  private airMarks?: AirborneMarks;
  /** Frames de cámara lenta restantes (remate del último enemigo / finisher). */
  slowT = 0;
  private bossZoomT = 0;
  /** PRESENCIA DE BOSS al aterrizar su intro: zoom suave, viñeta, luz fría, onda de choque, aberración mínima y un temblor controlado. */
  bossPresence(x: number, y: number): void {
    const e = this.effects;
    this.cam.setBaseZoom(1.045); this.bossZoomT = 170;
    this.screen.pulseVignette(0.36, 2900);
    this.screen.desaturate(0.22, 300, 1500, 900);
    this.screen.aberration(0.006, 240);
    e.shockwave(x, y - 120, 2, 0xffd9a0, y); e.shock(x, y, 1.4); e.dust(x, y, 8, 140);
    e.light(x, y - 160, 600, 0.6, 700, 0xffc890);
    this.cam.hit(6, 14, 0); this.sfx.play('bossIntro');
  }
  private slowScale = COMBAT.slowmo.scale;
  /** Último delta real (ms) del render. */
  protected lastDelta = 16.7;
  cine!: CinematicPlayer;
  atmo!: Atmosphere;
  pickups: PickupItem[] = [];
  weaponPickups: WeaponPickup[] = [];
  thrownW: ThrownWeapon[] = [];
  /** Plan de armas del nivel (WEAPON_SPAWNS[nivel]); las subclases fijan `weaponLevel`. */
  protected weaponLevel = 0;
  private secretPlan: (SecretSpawn & { done?: boolean })[] = [];
  private weaponPlan: (WeaponSpawn & { done?: boolean })[] = [];
  private dbgGfx!: Phaser.GameObjects.Graphics;
  private footsteps!:FootstepSystem;
  private barriers!:EncounterBarriers;
  protected encounterActive=false;
  protected reactions!:WorldReactionSystem;
  protected micro!:MicroReactionSystem;
  protected debris!:DebrisSystem;
  protected environmentReaction?:(ev:WorldEvent)=>void;
  private scars!:Phaser.GameObjects.Graphics;
  private lastKillSlow=-9999;
  private living!:LivingAmbience;
  protected intensity=new CombatIntensityManager();
  private adaptiveMusic!:AdaptiveMusicSystem;
  protected encounterDebug?:()=>string;
  private debugModes={ai:false,combat:false,world:false,anclajes:false};
  private spokenZones=new Set<string>();private dialogueAt=-9999;
  private trail: { box: Box; y: number; ttl: number }[] = [];

  protected initBase(): void {
    this.fighters = [];
    this.blockers = [];
    this.acc = 0;
    this.slowT = 0;
    this.simFrames = 0;
    this.trail = [];
    this.pickups = [];
    this.weaponPickups = []; this.thrownW = [];
    this.weaponPlan = (WEAPON_SPAWNS[this.weaponLevel] ?? []).map((w) => ({ ...w }));
    this.secretPlan = (SECRETS[this.weaponLevel] ?? []).filter((x) => !unlocks.data.secrets.includes(x.id)).map((x) => ({ ...x }));
    this.director = new EnemyDirector();
    this.frames = this.registry.get('frames');
    this.effects = new Effects(this);
    // FX animado: se registra solo lo que realmente se cargo en Boot, asi una
    // familia ausente no revienta nada (play() devuelve un mando vacio).
    this.fx = new FxPlayer(this);
    for (const f of Object.keys(FX)) this.fx.registrar(f);
    // Los FX de enemigos entran al empezar el nivel, no en Boot.
    this.cargarFx([...new Set([...FX_ENEMIES, ...(FX_BY_CHAR[session.char] ?? [])])]);
    reiniciarPresupuesto();
    makePickupTextures(this); makeWeaponTextures(this);
    audio.setPaused(false);
    audio.setPresentationGain(1);
    this.intensity.reset();this.adaptiveMusic=new AdaptiveMusicSystem(audio,this.weaponLevel);
    this.debugModes={ai:false,combat:false,world:false,anclajes:false};this.encounterDebug=undefined;bus.microHurt=0;
    this.spokenZones.clear();this.dialogueAt=-9999;
    this.events.once('shutdown',()=>this.adaptiveMusic.destroy());
    this.sfx = (this.registry.get('sfx') as Sfx) ?? audio.sfx;
    this.registry.set('sfx', this.sfx);
    this.cam = new CameraRig(this.cameras.main);
    this.airMarks = new AirborneMarks(this);
    this.screen = new ScreenFX(this); this.screen.setVignette(0.2);
    this.lighting = new LightingFX(this, this.effects);
    this.cine = (this.registry.get('cine') as CinematicPlayer | undefined) ?? new CinematicPlayer(this.game.canvas, import.meta.env.BASE_URL);
    this.registry.set('cine', this.cine);
    // mientras la franja está en pantalla el juego queda CONGELADO (sim + render): el último frame se ve de fondo y el vídeo arranca sin competir por CPU/GPU
    this.cine.hooks = { onCover: () => this.game.loop.sleep(), onUncover: () => { if (!this.game.loop.running) this.game.loop.wake(); } };
    this.cine.cancel(); // reinicio / cambio de escena: nunca queda una cinemática huérfana
    this.cine.preload(Object.values(CINEMATICS));
    this.events.once('shutdown', () => this.cine.cancel());
    this.inputMgr = new InputManager(this);
    const self = this;
    this.ctx = {
      environmentAt:(x)=>{const p=environmentAt(this.weaponLevel,x),s=this.micro?.environment;return {...p,windStrength:p.windStrength+(s?.windStrength??0),rainIntensity:Math.min(1,p.rainIntensity+(s?.stormIntensity??0))};},
      // Un único punto de escucha: todos los jefes (Boss genérico y Hércules)
      // ya emiten BOSS_PHASE, así que el "momento dios" no toca ninguna clase.
      emitWorld:(ev)=>{
        this.reactions?.emit(ev);godMoments.onWorldEvent(ev,this.ctx);this.vivid?.observe(ev);
        if(ev.kind==='BOSS_PHASE'){
          const point={x:ev.x,y:ev.y};
          const ramp=enemyEnergyRamp((ev.source as Enemy|undefined)?.def?.id ?? '') ?? 'bossDivine';
          if(energyEffect(this.ctx,{shape:'pillar',ramp,anchor:()=>point,depth:ev.y-3,size:2.7})){
            this.effects.light(ev.x,ev.y,580,.68,270,rgbEnergy(ramp,2));
            this.effects.flash(.16,1000/30,rgbEnergy(ramp,1));
            energySparks(this.ctx,{x:ev.x,y:ev.y-146},ev.y+27,ramp,23);
          }
        }
      },
      emitImpact:(impact)=>this.publishImpact(impact),hasMicroReactions:true,
      get fx(){return self.fx;},
      // La atmosfera se crea DESPUES del contexto en varias escenas, de ahi
      // el getter: resolverla al construir dejaria el campo en undefined.
      get atmo(){return self.atmo;},
      slowmo:(frames,scale)=>{if(this.slowT<=0)this.slowScale=scale;else this.slowScale=Math.min(this.slowScale,scale);this.slowT=Math.max(this.slowT,frames);},
      debris:(x,y,material,power)=>this.debris.burst(x,y,material,power),
      hasFootsteps:true,
      scene: this,
      fighters: this.fighters,
      blockers: this.blockers,
      effects: this.effects,
      sfx: this.sfx,
      cam: this.cam,
      screen: this.screen,
      minX: () => this.cam.scrollX + FLOOR.edgePad,
      maxX: () => Math.min(this.worldW - 60, this.cam.scrollX + GAME_W - FLOOR.edgePad),
      minY: () => FLOOR.top,
      maxY: () => FLOOR.bottom,
      propDestroyed: (p: Fighter) => this.onPropDestroyed(p),
      directHit: (a, d, h) => this.directHit(a, d, h),
      throwWeapon: (def, x, y, z, dir, dmg, dur) => { this.thrownW.push(new ThrownWeapon(this.ctx, def, x, y, z + 40, dir, dmg, dur)); },
      weaponAt: (x, y) => this.weaponPickups.find(p => !p.removeMe && p.near(x, y)),
      tryPickWeapon: (x, y, expected) => this.pickWeaponAt(x, y, expected),
      freezeEnemies: (n: number) => { for (const f of this.fighters) if (f.team === 'enemy') f.freezeT = Math.max(f.freezeT, n); },
      cinematic: (id: string, onCut: () => void) => {
        const spec = CINEMATICS[id];
        if (!spec) return false;
        return this.cine.play(spec, () => { this.inputMgr.flush(); this.acc = 0; onCut(); });
      },
    };
    this.laboratoryHazards?.destroy();
    const hazards=this.laboratoryHazards=new HazardManager(this,[],{effects:this.effects,fx:this.fx,sfx:this.sfx,fighters:()=>this.fighters,player:()=>this.kiba,playerHurt:()=>arcade.playerHurt(),shake:(amp,frames)=>this.cam.hit(amp,frames,0)});
    this.ctx.strike=(x,y,o)=>{
      const kind=o.kind??'bolt',active=kind==='aether'?(o.life??2600):380;
      hazards.addTemp({id:`lab_strike_${this.simFrames}_${x}_${y}`,kind,x,y:Fighter.clampFloor(y),w:o.r*2,d:Math.max(46,o.r*.42),cycle:[o.warn,active,1e9],damage:o.dmg,phase:1e9,fx:o.fx},o.warn+active+700);
    };
    this.events.once('shutdown',()=>hazards.destroy());
    arcade.onComboBanner = (t) => { bus.comboBonus = t; bus.comboBonusT = 100; };
    this.footsteps=new FootstepSystem(this.weaponLevel);
    this.encounterActive=false;
    this.barriers=new EncounterBarriers(this,this.weaponLevel);
    this.lastKillSlow=-9999;
    this.scars=this.add.graphics().setDepth(9.8);
    this.debris=new DebrisSystem(this.effects.parts,quality.level==='low'?16:32);
    this.living=new LivingAmbience(this.add.graphics(),this.effects,this.weaponLevel);
    this.micro=new MicroReactionSystem(this,this.effects,this.weaponLevel,{fighters:()=>this.fighters,camera:(amp,frames)=>this.cam.hit(amp,frames,0),audio:(ev)=>this.microAudio(ev),debris:(ev,material)=>this.debris.burst(ev.x,ev.y-(ev.contactHeight??0),material,ev.power??.8,this.micro.surfaces.response(ev).tint)},this.add.graphics());
    this.environmentReaction=undefined;
    this.reactions=new WorldReactionSystem({
      micro:(ev)=>this.micro.onEvent(ev),
      visible:(x,r)=>x+r>this.cam.scrollX&&x-r<this.cam.scrollX+GAME_W,
      light:(ev,color)=>this.effects.light(ev.x,ev.y-(ev.contactHeight??0),Math.min(600,300+(ev.power??1)*100),0.3,ev.element==='ELECTRIC'?75:180,color),
      debris:(ev,color,scar)=>{this.debris.burst(ev.x,ev.y,ev.material??'stone',Math.min(1.5,ev.power??.6));if(scar)this.debris.scar(ev.x,ev.y,ev.kind==='PLAYER_ELECTRIC_IMPACT'?0x405b73:0x19151f,ev.kind==='PLAYER_ELECTRIC_IMPACT');},
      props:(ev)=>{const radius=ev.radius??450;for(const f of this.fighters)if(f instanceof DestructibleProp&&!f.dead){const d=Math.hypot(f.x-ev.x,(f.y-ev.y)*2);if(d<radius)f.reactToImpulse((ev.power??1)*(1-d/radius));}},
      environment:(ev)=>{this.environmentReaction?.(ev);this.living.react(ev);},
      enemies:(ev)=>this.director.coordination.onEvent(ev),
      // Existing impact cues already occupy the foreground. Ambient replies yield to them.
      audio:(ev)=>{if(ev.kind==='ENEMY_ENTRY')this.sfx.play('footstepStone');},
    });
    this.events.once('shutdown',()=>{this.reactions.clear();this.debris.clear();this.living.destroy();this.micro.destroy();audio.clearDucking();});
    this.events.once('shutdown',()=>this.barriers.destroy());
    arcade.onSound = kind => this.sfx.play(kind);
    arcade.popup = (t, c, x, y) => this.effects.damageText(x ?? this.kiba.x, y ?? this.kiba.y - 330, t, c);
    this.cameras.main.setBounds(-200, -200, this.worldW + 400, GAME_H + 400).setBackgroundColor(0x0b0b10);
    this.dbgGfx = this.add.graphics().setDepth(99999);

    const kb = this.input.keyboard!;
    const stop = (e: KeyboardEvent) => e.preventDefault();
    kb.on('keydown-F1', (e: KeyboardEvent) => { stop(e); bus.debug = !bus.debug; });
    kb.on('keydown-BACKTICK', () => { bus.debug = !bus.debug; });
    kb.on('keydown-H', () => this.kiba?.debugHit());
    kb.on('keydown-ONE', () => { if (!this.cine.active) { this.kiba?.setCharacter('KIBA'); this.asegurarFx('KIBA'); } });
    kb.on('keydown-TWO', () => { if (!this.cine.active) { this.kiba?.setCharacter('SOREN'); this.asegurarFx('SOREN'); } });
    kb.on('keydown-THREE', () => { if (!this.cine.active) { this.kiba?.setCharacter('BRANN'); this.asegurarFx('BRANN'); } });
    kb.on('keydown-FOUR', () => { if (!this.cine.active) { this.kiba?.setCharacter('LUNA'); this.asegurarFx('LUNA'); } });
    kb.on('keydown-FIVE', () => { if (!this.cine.active) { this.kiba?.setCharacter('AZAEL'); this.asegurarFx('AZAEL'); } });
    kb.on('keydown-G', () => this.kiba?.debugHit('heavy'));
    kb.on('keydown-N', () => this.kiba?.debugHit('down'));
    kb.on('keydown-Y', () => { if (this.kiba) { this.kiba.energy = METER.energyMax; this.kiba.superMeter = METER.superMax; } }); // rellenar medidores (pruebas)
    kb.on('keydown-F3', (e: KeyboardEvent) => { stop(e); this.switchScene(); });
    kb.on('keydown-F5', (e: KeyboardEvent) => { stop(e); FEEL.hitstopScale = FEEL.hitstopScale >= 1.5 ? 0.5 : FEEL.hitstopScale + 0.25; });
    kb.on('keydown-F7', (e: KeyboardEvent) => { stop(e); const l = quality.cycle(); this.effects.damageText(this.cam.scrollX + GAME_W / 2, 140, `CALIDAD: ${l.toUpperCase()}`, '#9fd8ff'); });
    kb.on('keydown-F6', (e: KeyboardEvent) => { stop(e); ciclar('sacudida'); }); // misma preferencia que el menu
    for(const [key,mode] of [['F8','ai'],['F9','combat'],['F10','world'],['F11','anclajes']] as const)kb.on(`keydown-${key}`,(e:KeyboardEvent)=>{stop(e);this.debugModes[mode]=!this.debugModes[mode];bus.debug=true;});

    if (!this.scene.isActive('UI')) this.scene.launch('UI');
    this.scene.bringToTop('UI');
    bus.banner = ''; bus.bannerT = 0; bus.arrow = false;

    this.initTouch();
    // BUILD del jugador (1 marca + 2 bendiciones). Si no hay nada equipado,
    // todos los multiplicadores valen 1 y el combate es idéntico al de siempre.
    progression.begin(session.char);
    combatProg.reset();
    godMoments.reset();   // las reliquias NO: duran toda la partida, no el nivel
  }

  /**
   * ESQUIVA PERFECTA. Se comprueba justo ANTES de aplicar un golpe enemigo al
   * jugador: si la ventana (abierta al arrancar la carrera) sigue viva, el
   * golpe se anula y se paga la recompensa. Tiene cooldown propio, así que
   * correr NO es invulnerabilidad.
   */
  private tryDodge(a: Fighter, d: Fighter): boolean {
    if (d !== this.kiba || a.team !== 'enemy') return false;
    const r = combatProg.tryPerfectDodge();
    if (!r.ok) return false;
    const k = this.kiba;
    k.onVividPerfectDodge();
    this.ctx.emitWorld?.({kind:'PERFECT_DODGE',x:k.x,y:k.y,source:k,force:'MEDIUM',priority:'IMPORTANT',durationMs:180});
    if (this.slowT <= 0) this.slowScale = DODGE.slowScale;
    this.slowT = Math.max(this.slowT, combatProg.pendingSlow);
    combatProg.pendingSlow = 0;
    this.effects.damageText(k.x, k.y - 400, '¡ESQUIVA PERFECTA!', '#9fd8ff');
    this.effects.tintGlow(k.x, k.y - 150, 300, 0x9fd8ff, 320, 0.6, k.y + 2);
    this.effects.shockwave(k.x, (k.y - k.baseZ) - 40, 0.9, 0x9fd8ff, k.y);
    this.screen.aberration(0.004, 160);
    this.sfx.play('whoosh');
    haptic('heavy');
    if (r.energy > 0) { k.energy = Math.min(METER.energyMax, k.energy + r.energy); this.effects.damageText(k.x, k.y - 330, `+${r.energy} EN`, '#9fd8ff'); }
    if (progression.echoArmed) this.effects.damageText(k.x, k.y - 270, 'ECO LISTO', '#ffe14d');
    return true;
  }

  // ===================================================================
  //  CAPA DE PROGRESIÓN — un solo punto de entrada desde la resolución de
  //  golpes. Nada de efectos sueltos repartidos por las escenas.
  // ===================================================================
  /** Ajusta un golpe según marca, bendiciones y estados de la víctima. */
  private progressHit(a: Fighter, d: Fighter, h: HitData): HitData {
    const playerAtk = a === this.kiba, playerVic = d === this.kiba;
    const statusMul = d.status.damageTakenMul;
    let dmg = h.damage;
    if (playerAtk) {
      const heavy = h.level === 'heavy' || h.level === 'finisher';
      // El TOPE se aplica al producto de TODAS las capas (marca + bendiciones +
      // overdrive + combo), no a cada una por separado: si no, tres capas de
      // ×1.2 se multiplican y el tope declarado sería mentira.
      const build = Math.min(PROGRESSION_CAPS.outgoingDamage, progression.outgoingDamageMul({ heavy }) * combatProg.damageMul());
      dmg *= build * statusMul;   // los estados del enemigo van aparte: son debilidad suya, no poder del jugador
      if (d instanceof DestructibleProp) dmg *= progression.propDamageMul();
      const kb = progression.outgoingKnockbackMul();
      if (kb !== 1) return { ...h, damage: Math.max(1, Math.round(dmg)), knockbackX: h.knockbackX * kb };
    } else if (playerVic) {
      dmg *= progression.incomingDamageMul(this.kiba.hp / Math.max(1, this.kiba.maxHp));
    }
    if (Math.round(dmg) === h.damage) return h;          // sin cambios: no se clona
    return { ...h, damage: Math.max(1, Math.round(dmg)) };
  }

  /**
   * Un tick de la capa: caduca la furia y los estados, y aplica el daño por
   * quemadura. Los JEFES resisten los estados (nunca quedan anulados).
   */
  private tickProgression(): void {
    progression.tick(TICK_MS);
    combatProg.tick(TICK_MS);
    combatProg.setCombo(arcade.combo);
    // OVERDRIVE: sólo responde con la barra llena; si no, la pulsación se descarta
    if (this.inputMgr.consume('overdrive', 10) && combatProg.activate()) {
      const k = this.kiba;
      this.effects.damageText(k.x, k.y - 420, '¡OVERDRIVE!', '#ffe14d');
      this.effects.shockwave(k.x, (k.y - k.baseZ) - 60, 1.6, 0xffe14d, k.y);
      this.effects.groundRing(k.x, (k.y - k.baseZ), 300, 520, k.waveElement);
      this.effects.arcs(k.x, k.y - 150, 8, 150, 0, Math.PI * 2);
      this.cam.hit(9, 14, 0); this.sfx.play('morph'); this.screen.pulseVignette(0.3, 900);
      haptic('super');
      this.ctx.freezeEnemies(26);
    }
    tickStatusArt(this.ctx,this.simFrames);
    for (const f of this.fighters) {
      if (!f.status.needsTick) continue;
      if (f.dead) { f.status.clear(); continue; }
      if (this.simFrames % 6 === 0) this.pulsoEstado(f);
      const burn = f.status.tick(TICK_MS);
      if(burn>0&&f.team==='player')f.hp=Math.max(1,f.hp-burn);
      if (burn > 0 && f.team === 'enemy') {
        const lethal=f.hp<=burn;
        f.hp = Math.max(1, f.hp - burn);
        if(lethal&&f.canBeHit()&&f.receiveHit({damage:1,hitstun:10,hitstop:0,knockbackX:80,knockbackY:0,knockdown:true,level:'light',shake:{amp:0,frames:0},dir:1,px:f.x,py:100,attackId:'BURNING_TICK',fire:true},this.kiba)&&f.dead&&f instanceof Enemy){combatProg.onKill();this.onEnemyKilled(f);}
        if (this.simFrames % 18 === 0) this.effects.damageText(f.x, f.y - 260, `${burn}`, '#ff7a30');
      }
    }
  }

  /** Tras conectar: estados elementales y disparadores de la marca. */
  private progressAfterHit(a: Fighter, d: Fighter, h: HitData): void {
    for(const status of h.statuses??[])d.status.apply(status);
    // ELECTRIFICADO: lo aplican los golpes eléctricos (el motor ya los marca con fxBlue)
    if (a === this.kiba && h.fxBlue && d.team === 'enemy') {
      d.status.apply('electrified', 1, progression.electrifiedDurationMul());
    }
    if (d === this.kiba) {
      const subio = progression.onPlayerDamaged(h.damage, { fromEnemy: a.team === 'enemy', invulnerable: false });
      if (subio) {
        const m = progression.markDef;
        this.effects.damageText(this.kiba.x, this.kiba.y - 380, `${m?.name ?? 'FURIA'} ×${progression.stacks}`, '#ff9a3a');
        this.effects.tintGlow(this.kiba.x, this.kiba.y - 140, 260, 0xff7a30, 300, 0.5, this.kiba.y + 2);
        this.sfx.play('zap');
      }
    }
  }

  // ===================================================================
  //  CONTROLES TÁCTILES (Android) — el pad sólo existe durante el juego.
  //  Alimenta el MISMO InputManager que teclado y mando: ni Kiba ni los
  //  enemigos saben de dónde viene el input.
  // ===================================================================
  protected initTouch(): void {
    bus.touch = useTouchControls();
    if (bus.touch) {
      if (!touchControls.mounted) touchControls.mount();
      touchControls.show();
      touchControls.setOnPause(() => this.openPause());
      // una cinemática a pantalla completa no debe quedar tapada por el pad
      const cine = this.cine;
      const prevCover = cine.hooks?.onCover, prevUncover = cine.hooks?.onUncover;
      cine.hooks = {
        onCover: () => { touchControls.hide(); prevCover?.(); },
        onUncover: () => { prevUncover?.(); if (!this.scene.isPaused(this.scene.key)) touchControls.show(); },
      };
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { touchControls.setOnPause(null); touchControls.hide(); });
    // BACK de Android durante el juego = PAUSA (nunca salir de golpe)
    registerSceneBack(this, () => {
      if (this.cine?.active) return true;        // se ignora durante una cinemática
      if (this.scene.isPaused(this.scene.key)) return false;
      this.openPause();
      return true;
    });
  }

  /** Abre la pausa congelando mundo + HUD. */
  openPause(): void {
    if (this.scene.isPaused(this.scene.key) || this.scene.isActive('Pause')) return;
    if (this.cine?.active || bus.gameOver) return;   // ni en cinemática ni en la cuenta de CONTINUE
    touchControls.releaseAll();
    this.inputMgr.flush();
    audio.setPaused(true);
    this.scene.pause(this.scene.key);
    this.scene.pause('UI');
    this.scene.launch('Pause', { from: this.scene.key });
    this.scene.bringToTop('Pause');
  }

  /** Vuelta de la pausa: sin pulsaciones fantasma ni un salto de simulación. */
  onResumed(): void {
    audio.setPaused(false);
    this.acc = 0;
    this.inputMgr.flush();
    touchControls.releaseAll();
    if (bus.touch) { touchControls.setOnPause(() => this.openPause()); touchControls.show(); }
  }

  protected abstract switchScene(): void;
  protected onSimTick(): void {}
  /**
   * CRUCE DE UMBRAL entre zonas (puerta, escalera, compuerta, barrera): rótulo de paso, la
   * música se apaga un instante y se abre al otro lado, el ambiente se funde con el de la
   * zona nueva (SampleMixer) y la cámara acompaña el avance con un empuje breve.
   */
  protected thresholdPassage(msg: string): void {
    this.game.events.emit('vividity-passage', msg);
    this.thresholdFeel();
  }
  /** Lo físico y sonoro del cruce, sin rótulo (los niveles 2-6 ponen el suyo). */
  protected thresholdFeel(): void {
    this.sfx.playDetail('whoosh', .21);
    this.sfx.playDetail('cloth', .14);
    audio.musicPassage(THRESHOLD.musicMs);
    this.cam.impulse(this.kiba.facing, 0, THRESHOLD.push);
    this.cam.punchZoom(THRESHOLD.zoom, 10, 18, 36);
  }

  /** HUD: vida del rival marcado y enemigos que se acercan fuera de cámara. */
  private publishHudTracking(): void {
    const T = bus.target;
    if (T) { const e = T.ref as Enemy; T.hp = Math.max(0, e.dead ? 0 : e.hp); T.t -= this.lastDelta; if (T.t <= 0) bus.target = null; }
    const view = this.cameras.main.worldView, O = bus.offscreen;
    let ln = 0, ly = 0, rn = 0, ry = 0;
    for (const f of this.fighters) {
      if (!(f instanceof Enemy) || f.dead || f.def.boss || f.state === 'DEAD') continue;
      const sy = (f.y - f.z - 150 - view.y) / view.height;
      if (f.x < view.x - 20) { ln++; ly += sy; } else if (f.x > view.right + 20) { rn++; ry += sy; }
    }
    O.left.n = ln; O.left.y = ln ? ly / ln : 0.5; O.right.n = rn; O.right.y = rn ? ry / rn : 0.5;
  }

  /** Golpe resuelto (arcade: combo/score; el jugador herido rompe el combo). */
  protected onHitResolved(a: Fighter, d: Fighter, projectileId?: string): void {
    if (a === this.kiba && d.team === 'enemy') {
      arcade.hit();
      // barra del rival golpeado (los jefes tienen la suya propia)
      if (d instanceof Enemy && !d.def.boss) bus.target = { ref: d, name: d.def.name, hp: Math.max(0, d.hp), max: d.maxHp, t: HUD_TARGET_MS };
      // OVERDRIVE: pegar carga la barra; variar de movimiento carga algo más
      combatProg.onHitLanded(projectileId ?? this.kiba.curMove?.id ?? this.kiba.state);
      if (d.dead && d instanceof Enemy) {
        combatProg.onKill();
        // FRAGMENTOS DIVINOS: moneda de la tienda. Se gana jugando, nunca se compra.
        const base = d.def.boss ? SHARDS.perBoss : (d.def.tier ?? 1) >= 3 ? SHARDS.perElite : SHARDS.perKill;
        loadout.addShards(Math.round(base * relics.shardsMul));
        this.onEnemyKilled(d);
      }
    }
    else if (d === this.kiba) { arcade.playerHurt(); combatProg.breakCombo(); }
  }
  /** Remate: freeze extra y cámara lenta si es el último enemigo vivo o el jefe. */
  protected onEnemyKilled(e: Enemy): void {
    if(e.tactics.role==='elite')this.reactions.emit({kind:'ELITE_DEFEATED',x:e.x,y:e.y,source:e});
    const alive = this.fighters.filter((f) => f instanceof Enemy && f !== e && !f.dead).length;
    if ((alive === 0 || e.def.boss)&&(e.def.boss||this.simFrames-this.lastKillSlow>=480)) { this.lastKillSlow=this.simFrames;this.slowT = COMBAT.slowmo.frames * (e.def.boss ? 2 : 1); this.slowScale = COMBAT.slowmo.scale; }
  }

  /** Más enemigos en pantalla → un atacante más a la vez (más presión sin saturar). */
  private tuneDirector(): void {
    let n = 0;
    for (const f of this.fighters) if (f instanceof Enemy && !f.dead) n++;
    this.director.maxAttackers = difficulty.id==='MANIAC'&&n>=6?4:2+difficulty.cfg.extraAttackers;
  }

  /** Cuerpos lanzados que chocan con otros enemigos: los golpean una vez por lanzamiento ("bolos"). */
  private resolveBowling(): void {
    const B = COMBAT.bowling;
    for (const a of this.fighters) {
      if (!(a instanceof Enemy) || !a.projectile || a.hitstop > 0) continue;
      for (const b of this.fighters) {
        if (b === a || !(b instanceof Enemy) || a.bowled.has(b) || !b.canBeHit()) continue;
        if (Math.abs(b.y - a.y) > 42 || Math.abs(b.z - a.z) > 160) continue;
        if (Math.abs(b.x - a.x) > (a.bodyR + b.bodyR) * 0.95) continue;
        a.bowled.add(b);
        const dir = (b.x >= a.x ? 1 : -1) as 1 | -1;
        const pw = a.thrownT > 0 ? a.throwPower : 1;
        const electric = a.thrownElectric;
        const hit: HitData = { damage: Math.round(B.damage * pw * (a.thrownT > 0 ? 1.6 : 1)), hitstun: B.hitstun, hitstop: 5, knockbackX: B.kbX * (0.8 + 0.3 * pw), knockbackY: B.kbY, knockdown: pw >= 1.4, level: 'heavy',
          shake: { amp: 4, frames: 7 }, dir, px: (a.x + b.x) / 2, py: b.baseZ + b.z + 150,
          attackId: electric ? 'ELECTRIC_BOWLING' : 'BOWLING',fxBlue:electric };
        if (b.receiveHit(hit, a)) {
          a.vx *= 0.7; a.hitstop = 3;
          this.effects.spark(hit.px, b.y, hit.py, 'heavy', dir, electric);
          if (electric) {
            a.thrownElectric = false;
            b.status.apply('electrified');
            this.emitImpact(this.kiba,b,hit);
            this.impactoAnimado(hit,hit.px,b.y,hit.py);
            this.onHitResolved(this.kiba,b);
            this.sfx.hit('heavy','blue',impactMaterial(b));
          } else this.effects.shock(hit.px, b.y, 0.6);
          this.cam.hit(4, 7, dir);
          this.sfx.play('bowl');
        }
      }
    }
  }

  /**
   * Objetos pesados en vuelo o rodando (barril, bidón, caja): arrollan a cada enemigo
   * una vez por lanzamiento con la contundencia de su masa, y chocan con otros objetos.
   * Mismo camino de resolución que un golpe de Kiba (puntuación, combo, FX, vibración).
   */
  private resolveThrownProps(): void {
    for (const p of this.fighters) {
      if (!(p instanceof DestructibleProp) || !p.dangerous) continue;
      const S = p.carrySpec!, dir = p.flightDir, half = p.def.hurt.w * 0.5, top = p.z + p.def.hurt.h;
      for (const b of this.fighters) {
        if (b === p || p.struck.has(b) || b.dead) continue;
        if (b instanceof DestructibleProp) {
          // contra otro objeto del escenario: lo daña y rebota
          const hb = b.getHurtbox(); if (!hb || Math.abs(b.y - p.y) > b.hitDepth || p.z > hb.t) continue;
          if (p.x + half < hb.x0 || p.x - half > hb.x1) continue;
          p.struck.add(b);
          b.receiveHit({ damage: 1, hitstun: 0, hitstop: 0, knockbackX: 0, knockbackY: 0, knockdown: false, level: S.mass >= 1.2 ? 'finisher' : 'heavy', shake: { amp: 3, frames: 6 }, dir, px: b.x, py: 100, attackId: 'THROWN_PROP' }, p);
          p.struckFighter();
          this.cam.hit(3, 6, dir); this.sfx.play('wall');
          continue;
        }
        if (!(b instanceof Enemy) || !b.canBeHit()) continue;
        if (Math.abs(b.y - p.y) > 46 || b.z > top || b.z + b.def.hurtbox.h < p.z) continue;
        if (Math.abs(b.x - p.x) > half + b.bodyR * 0.8) continue;
        p.struck.add(b);
        const speed = Math.min(1.25, p.flightSpeed / S.throwVx);
        const hit: HitData = { damage: Math.round(S.damage * (0.7 + 0.3 * speed)), hitstun: 34, hitstop: 7, knockbackX: S.kbX * (0.75 + 0.25 * speed), knockbackY: S.kbY,
          knockdown: true, level: 'heavy', shake: { amp: 5, frames: 8 }, dir, px: (p.x + b.x) / 2, py: b.baseZ + b.z + Math.min(160, p.z + 70), attackId: 'THROWN_PROP' };
        if (!b.receiveHit(hit, this.kiba)) continue;
        p.struckFighter();
        this.effects.spark(hit.px, b.y, hit.py, 'heavy', dir, false, false, S.material === 'metal');
        this.effects.shock(hit.px, b.y, 0.7);
        this.emitImpact(this.kiba, b, hit);
        this.onHitResolved(this.kiba, b);
        this.sfx.hit('heavy', S.material === 'metal' ? 'metal' : 'plain', impactMaterial(b));
        this.sfx.play('bowl');
        this.cam.hit(5, 8, dir);
        this.hapticFor(this.kiba, b, hit);
      }
    }
  }

  /** Destrucción contextual: un cuerpo lanzado con fuerza que choca con una caja/barril/columna/etc. la daña (y rompe). */
  private resolveImpactProps(): void {
    const T = COMBAT.thrown;
    for (const a of this.fighters) {
      if (!(a instanceof Enemy) || a.hitstop > 0) continue;
      const fallSpeed = a.state === 'KNOCKDOWN' && a.z > 0 ? Math.max(0, -a.vz) : 0;
      if (!a.projectile && fallSpeed < 630) continue;
      const speed = Math.max(Math.abs(a.vx), fallSpeed);
      if (speed < T.propMinSpeed) continue;
      for (const p of this.fighters) {
        if (!(p instanceof DestructibleProp) || p.dead || a.bowled.has(p)) continue;
        const hb = p.getHurtbox(); if (!hb) continue;
        if (Math.abs(p.y - a.y) > p.hitDepth * 0.9 || a.z + a.baseZ > hb.t
            || a.z + a.baseZ + a.def.hurtbox.h < hb.b) continue;
        if (a.x < hb.x0 - a.bodyR * 0.5 || a.x > hb.x1 + a.bodyR * 0.5) continue;
        a.bowled.add(p);
        const pw = a.thrownT > 0 ? a.throwPower : 1, dir = (p.x >= a.x ? 1 : -1) as 1 | -1;
        const level = pw >= 1.6 || speed > 800 ? 'finisher' as const : pw >= 1.2 || speed > 520 ? 'heavy' as const : 'medium' as const;
        const hit: HitData = { damage: 1, hitstun: 0, hitstop: 0, knockbackX: 0, knockbackY: 0, knockdown: false, level, shake: { amp: 3, frames: 6 }, dir, px: p.x, py: 120, attackId: 'IMPACT_PROP' };
        p.receiveHit(hit, a);
        a.vx *= 0.55; a.hitstop = 4;
        this.effects.shock(p.x, p.y, 0.7); this.effects.dust(p.x, p.y, 4, 60); this.cam.hit(4, 7, dir); this.sfx.play('wall');
        if (a.thrownT > 0 || speed > 500) a.applyDirect({ ...hit, damage: 3 });
      }
    }
  }

  /** Jefe derrotado: desbloquea su arte, lo suma a la campaña y el héroe hace su pose. */
  protected defeatedBoss(id: string, mini = false): void {
    unlocks.bossDefeated(id);
    if (session.mode === 'CAMPAIGN' && !session.campaign.bosses.includes(id)) session.campaign.bosses.push(id);
    if (!mini) this.time.delayedCall(1300, () => this.kiba.queueVictory());
  }

  /** Cierre común de nivel: guarda progreso (rango, nivel limpio, personaje), acumula la campaña, frase y pose de victoria. */
  protected wrapUp(levelId: number): void {
    const r = session.result; if (!r) return;
    // recompensa de fragmentos por cerrar el nivel (score + rango)
    shop.rewardLevel(r.total, r.rank);
    // Nivel superado: se ofrecen 3 reliquias. La ELECCIÓN se hace en el
    // Santuario (no aquí): así el jugador decide con calma y sin otra escena.
    if (!relics.full) relics.rollOffer(3);
    unlocks.levelCleared(levelId, r.rank ?? 'D', r.total, difficulty.id !== 'NORMAL');
    unlocks.charUsed(session.char);
    if (session.mode === 'CAMPAIGN') {
      const c = session.campaign;
      if (levelId === 1) { c.secs = 0; c.score = 0; c.bosses = []; c.ranks = []; c.kills = 0; }
      c.secs += r.secs; c.score += r.total; c.kills += r.kills; c.ranks.push(r.rank ?? 'D'); c.char = session.char;
    }
    this.kiba.queueVictory();
    say(session.char, quote(session.char, 'win'), 260);
  }

  /**
   * Vibración puntual (Android): sólo golpes FUERTES del jugador, supers y daño
   * recibido. Nada de vibrar en cada golpecito de combo (ver haptics.ts, que
   * además impone un tiempo mínimo entre vibraciones del mismo tipo).
   */
  private hapticFor(a: Fighter, d: Fighter, hit: HitData): void {
    if (!bus.touch) return;
    if (d === this.kiba) { if (hit.level === 'heavy' || hit.level === 'finisher' || hit.knockdown) haptic('hurt'); return; }
    if (a !== this.kiba) return;
    if (hit.super || hit.level === 'finisher') haptic('super');
    else if (hit.level === 'heavy') haptic('heavy');
  }

  /** Daño directo (agarres / lanzamientos): mismos FX, puntuación y combo que un golpe normal. */
  protected directHit(a: Fighter, d: Fighter, h: HitData): boolean {
    // The playable fighter resolves damage through receiveHit; it has no enemy grab applyDirect.
    if (!(d===this.kiba?d.receiveHit(h,a):d.applyDirect(h))) return false;
    a.hitstop = Math.max(a.hitstop, attackerHitstop(h, FEEL.hitstopScale));
    a.onHitConnected(d, h);
    this.onHitResolved(a, d);
    HitReactionSystem.apply(h,d);
    if(d===this.kiba&&(h.level==='finisher'||h.level==='heavy'&&h.knockdown))bus.microHurt=160;
    const punchVfx = this.emitImpact(a,d,h);
    this.sfx.hit(h.level, h.fxBlue ? 'blue' : 'plain',impactMaterial(d));
    if (!punchVfx) {
      this.effects.spark(h.px, d.y, h.py, h.level, h.dir, !!h.fxBlue);
      if (h.fxBlue) this.impactoAnimado(h,h.px,d.y,h.py);
    }
    const sk = shakeFor(h); this.cam.hit(sk.amp, sk.frames, h.dir);
    this.hapticFor(a, d, h);
    return true;
  }

  // ------------------------------------------------------------------ armas
  private pickWeaponAt(x: number, y: number, expected?: object): { id: WeaponId; dur: number } | null {
    const p = this.weaponPickups.find(w => !w.removeMe && (!expected || expected === w) && w.near(x, y));
    if (!p) return null;
    p.removeMe = true;
    return { id: p.id, dur: p.dur ?? p.def.dur };
  }
  spawnWeapon(id: WeaponId, x: number, y: number, dur?: number, vx = 0): void {
    this.weaponPickups.push(new WeaponPickup(this, id, x, Math.max(FLOOR.top + 20, Math.min(FLOOR.bottom - 10, y)), vx, dur));
  }
  private tickWeapons(): void {
    const k = this.kiba;
    // plan del nivel: aparece cuando la cámara se acerca (y no si ya se pasó)
    for (const w of this.weaponPlan) {
      if (w.done) continue;
      if (this.cam.scrollX + GAME_W * 0.85 >= w.x) {
        w.done = true;
        if (w.x < this.cam.scrollX - 100) continue;
        this.spawnWeapon(w.id, w.x, w.y ?? 840 + Math.random() * 130);
      }
    }
    for (let i = this.weaponPickups.length - 1; i >= 0; i--) {
      const p = this.weaponPickups[i];
      p.tick(k.x, k.y);
      if (p.removeMe) { p.destroy(); this.weaponPickups.splice(i, 1); }
    }
    for (let i = this.thrownW.length - 1; i >= 0; i--) {
      const t = this.thrownW[i];
      const r = t.tick((f, hit) => {
        if (!f.receiveHit(hit, k)) return false;
        this.onHitResolved(k, f);
        const metal = t.def.kind !== 'rock' && t.def.id !== 'bat' && t.def.id !== 'log' && t.def.id !== 'bone';
        this.sfx.hit('heavy', metal ? 'metal' : 'plain', impactMaterial(f));
        this.effects.spark(hit.px, f.y, hit.py, 'heavy', hit.dir, false, false, metal);
        this.emitImpact(k,f,hit);
        this.cam.hit(4,7,hit.dir);
        this.hapticFor(k,f,hit);
        return true;
      });
      if (r === 'fly') continue;
      if (r === 'land' && t.dur > 1 && t.def.kind !== 'rock') {
        this.sfx.playDetail(t.def.id === 'bat' || t.def.id === 'log' || t.def.id === 'bone' ? 'footstepWood' : 'footstepMetal',.24);
        this.effects.dust(t.x,t.y,2,25);
        this.spawnWeapon(t.def.id,t.x,t.y,Math.max(1,t.dur-2),t.vx*.09);
      }
      else { this.effects.dust(t.x, t.y, 4, 50); this.sfx.play('weaponBreak'); }
      t.destroy(); this.thrownW.splice(i, 1);
    }
  }

  protected onPropDestroyed(p: Fighter): void {
    this.reactions?.emit({kind:'PROP_DESTROYED',x:p.x,y:p.y,power:1,material:impactMaterial(p)});
    if (!(p instanceof DestructibleProp)) return;
    arcade.add(p.def.score);
    this.effects.damageText(p.x, p.y - 140, `+${p.def.score}`, '#ffe14d');
    this.spawnLoot(p.lootTable, p.x, p.y);
  }
  protected encounterState(locked:boolean,id:string):void {
    const seAbre=this.encounterActive&&!locked;
    this.encounterActive=locked;this.barriers.setLocked(locked);
    this.reactions.emit({kind:locked?'ENCOUNTER_START':'ENCOUNTER_CLEAR',x:this.cam.scrollX+GAME_W/2,y:920,id});
    // Oleada superada: la furia baja y las reliquias curan. Sólo en la
    // TRANSICIÓN de cerrado a abierto, no cada vez que se repinta el estado.
    if (!seAbre) return;
    const cura=progression.onEncounterCleared();
    if (cura>0&&this.kiba.hp<this.kiba.maxHp) {
      const antes=this.kiba.hp;
      this.kiba.hp=Math.min(this.kiba.maxHp,this.kiba.hp+cura);
      const d=Math.round(this.kiba.hp-antes);
      if (d>0) { this.effects.damageText(this.kiba.x,this.kiba.y-460,`+${d}`,'#7fe08a'); this.sfx.play('heal'); progression.onPlayerHealed(); }
    }
  }
  protected sectorDialogue(id:string):void {
    const text=ENVIRONMENT_DIALOGUE[this.weaponLevel]?.[id];
    if(!text||this.spokenZones.has(id)||this.simFrames-this.dialogueAt<1200||bus.quote||this.kiba.dead)return;
    this.spokenZones.add(id);this.dialogueAt=this.simFrames;say(session.char,text,190);
  }
  private emitImpact(a:Fighter,d:Fighter,h:HitData,lane=d.y):boolean {
    if(h.guardFxHandled){this.publishImpact(ImpactResponseSystem.fromHit(a,d,h));return true;}
    if (a === this.kiba) strikeContact(this, a, d, h);
    const punch = a === this.kiba && this.kiba.charId === 'KIBA' &&
      !this.kiba.isWolf && !this.kiba.isStorm && phase4PunchImpact(a,d,h,lane);
    this.publishImpact(ImpactResponseSystem.fromHit(a,d,h));
    if(punch)return true;
    if((a instanceof Enemy||a instanceof Projectile)&&a.ownImpactFx)return false;
    const ramp:EnergyRamp = a.team==='enemy' ?
      (h.fxBlue||h.super?'enemyStorm':h.fire?'enemyInfernal':h.vfxElement==='void'?'enemyVoid':'physical') :
      h.claw?'wolf':a===this.kiba&&this.kiba.isStorm?'allyDivine':h.fxBlue?'kiba':
      h.fire?'allyFire':h.vfxElement==='void'?'allyVoid':h.vfxElement==='divine'?'allyDivine':'physical';
    const point={x:h.px,y:lane-h.py};
    const heavy=h.level==='heavy'||h.level==='finisher';
    const isKick=h.attackId==='ATTACK_4'&&h.fxBlue;
    if(isKick)energySweep(a);
    const shape=h.fxBlue&&!isKick&&h.attackId!=='VV_DIVINE_RUSH'?'bolt':'burst';
    if(!energyEffect(this.ctx,{shape,ramp,anchor:()=>point,depth:d.y+20,facing:h.dir,start:3,size:heavy?1.12:.65}))return false;
    energySparks(this.ctx,point,d.y+24,ramp,heavy?14:8);
    this.effects.light(point.x,point.y,heavy?280:185,.49,190,rgbEnergy(ramp,2));
    if(ramp!=='physical'){
      phase4Rim(a,rgbEnergy(ramp,2),120,h.dir);
      phase4Rim(d,rgbEnergy(ramp,1),160,-h.dir);
    }
    return true;
  }
  private publishImpact(impact: ReturnType<typeof ImpactResponseSystem.fromHit>):void {
    const event = ImpactResponseSystem.event(impact);
    this.reactions.emit(event);
    this.vivid?.observe(event);
  }
  private microAudio(ev:WorldEvent):void {
    if(ev.id==='status-electric')this.sfx.playDetail('zap',.12);
    if(ev.kind==='ULTIMATE_WINDUP')audio.duck('ultimate',180,.3);
    if(ev.kind==='PERFECT_DODGE')audio.duck('dodge',180,.5);
    if(ev.kind==='BOSS_PHASE')audio.duck('god',260,.4);
    if(ev.kind==='TIME_STOP')audio.duck('time',Math.min(2000,ev.durationMs??1000),.3);
    if(ev.kind==='TIME_RESUME'){audio.duck('resume',80,.8);this.sfx.play('warp');}
    if(ev.kind==='TRANSFORMATION_COMPLETE')audio.duck('morph',100,.5);
    if(ev.id==='anticipation')this.sfx.playMass('footstepStone',ev.mass??'GIANT');
  }
  protected renderExtra(_alpha: number): void {}

  protected spawnKiba(x: number, y: number): void {
    this.kiba = new Kiba(this.ctx, this.inputMgr, this.frames, x, y);
    this.fighters.unshift(this.kiba);
    this.cam.snapTo(x, y);
    // El laboratorio se monta despues del jugador porque lo necesita. Si el
    // modo desarrollo esta apagado NO se crea nada: ni panel, ni teclas.
    if (LAB_ACTIVO && !this.lab) this.lab = new CombatLab(this);
  }

  /** Tira la tabla de loot y suelta los items con un pequeño salto. */
  spawnLoot(tableId: string, x: number, y: number): void {
    const t = LOOT[tableId];
    if (!t) return;
    rollLoot(t).forEach((id, i, a) => this.spawnPickup(id, x + (i - (a.length - 1) / 2) * 50, y + 6));
  }
  spawnPickup(id: PickupId, x: number, y: number): void {
    this.pickups.push(new PickupItem(this, id, x, Math.max(FLOOR.top, Math.min(FLOOR.bottom, y)), (Math.random() - 0.5) * 220));
  }
  private tickPickups(): void {
    const k = this.kiba;
    for (const sp of this.secretPlan) {
      if (sp.done || this.cam.scrollX + GAME_W * 0.8 < sp.x) continue;
      sp.done = true;
      const it = new PickupItem(this, sp.item, sp.x, sp.y, 0); it.secret = sp.id; this.pickups.push(it);
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i];
      if (p.tick(k.x, k.y, k.z, !k.dead)) this.collect(p);
      if (p.removeMe) { p.destroy(); this.pickups.splice(i, 1); }
    }
  }
  private collect(p: PickupItem): void {
    const d = PICKUPS[p.id], k = this.kiba;
    let amt = d.amount;
    if (p.secret && unlocks.secretFound(p.secret)) { showBanner('¡SECRETO ENCONTRADO!', 120); arcade.add(1000); this.sfx.play('secretFound'); }
    // curarse CONSUME furia: cierra el bucle "quedarse a 1 HP y curarse" de la Marca de Asgard
    if (d.kind === 'hp') { const before = k.hp; k.hp = Math.min(k.maxHp, k.hp + d.amount); amt = Math.max(1, Math.round(k.hp - before)); if (amt > 0) progression.onPlayerHealed(); }
    else if (d.kind === 'en') { const before = k.energy; k.energy = Math.min(METER.energyMax, k.energy + d.amount); amt = Math.max(1, Math.round(k.energy - before)); }
    else arcade.add(d.amount);
    this.effects.damageText(k.x, k.y - 300, d.popup(amt), d.popupColor);
    this.effects.glow(k.x, k.y - 120, 200, 260, 0.6);
    this.sfx.play(d.kind === 'pts' ? 'coin' : d.kind === 'hp' ? 'heal' : 'energyPickup');
  }

  protected addEnemy(kind: EnemyId, x: number, y: number): Enemy {
    this.cargarFx(fxDeKits([kind]));
    const e = new Enemy(this.ctx, this.kiba, this.director, enemyVariant(ENEMY_DEFS[kind]), this.frames, x, y);
    if (difficulty.cfg.hpMul !== 1 && !e.def.boss) { e.maxHp = Math.round(e.maxHp * difficulty.cfg.hpMul); e.hp = e.maxHp; }
    this.fighters.push(e);
    return e;
  }

  // =================================================================
  //  GANCHOS DEL LABORATORIO DE COMBATE (solo desarrollo).
  //  Viven en la escena porque son estado de la simulacion, pero NADA del
  //  juego los enciende: solo el panel de depuracion. Con todo apagado el
  //  comportamiento es exactamente el de siempre.
  // =================================================================
  /** Pausa la SIMULACION sin congelar el render ni el audio. */
  labPausa = false;
  /** Ticks de simulacion pendientes de ejecutar estando en pausa. */
  labPasos = 0;
  /** El jugador no recibe dano. */
  labInvulnerable = false;
  /** Medidores siempre llenos. */
  labEnergiaInfinita = false;
  /** Los enemigos pueden encadenar sus poderes sin esperar enfriamiento. */
  labSinEnfriamientos = false;
  /** Multiplicador de velocidad del laboratorio (1 = normal). */
  labVelocidad = 1;
  /**
   * Presencia del personaje: lo que hace que no parezca una ilustracion
   * pegada estando quieto. No deforma el sprite; EMITE desde sus sockets.
   */
  protected presencia?: CharacterPresence;

  /** Panel de pruebas. Solo se crea si el modo desarrollo esta activo. */
  protected lab?: CombatLab;
  /**
   * Acceso de solo lectura al jugador para el laboratorio. `kiba` sigue
   * protegido para el resto del juego: no se abre la encapsulacion entera
   * por una herramienta de desarrollo.
   */
  get labJugador(): Kiba | undefined { return this.kiba; }

  update(_t: number, delta: number): void {
    this.lastDelta = delta;
    const dtFx = Math.min(delta, 100) * (this.slowT > 0 ? this.slowScale : 1) * this.labVelocidad;
    // Refresh attachment transforms here; playback advances in fixed simulation
    // ticks, including exactly one VFX tick when stepping the laboratory.
    let n = 0;
    if (this.labPausa) {
      // Paso a paso: exactamente un tick de simulacion por pulsacion, para
      // poder mirar un frame concreto de un impacto o de una transicion.
      while (this.labPasos > 0 && n < 5) { this.simTick(); this.labPasos--; n++; }
      this.acc = 0;
    } else {
      this.acc += dtFx;
      while (this.acc >= TICK_MS && n < 5) {
        this.simTick();
        this.acc -= TICK_MS;
        n++;
      }
    }
    if (n === 5) this.acc = 0;
    const alpha = this.acc / TICK_MS;
    const fighterAlpha=bodyInterpolationSafe(this.fighters,alpha)?alpha:1;
    for (const f of this.fighters) f.render(fighterAlpha);
    this.airMarks?.render(this.fighters, fighterAlpha);
    this.fx.tick(0); // same interpolated pose/matrix as the body drawn this frame
    this.cam.render(alpha);
    this.publishHudTracking();
    this.effects.update(delta);
    this.screen.update(delta);
    this.lighting.update(this.cam.scrollX, GAME_W / this.cameras.main.zoom);
    this.atmo?.update(this.cam.scrollX, delta);
    this.vivid?.update(this.cam.scrollX, delta);
    this.barriers.update(this.cam.scrollX,delta);
    this.debris.draw(this.scars,this.cam.scrollX);
    this.micro.update(delta,this.cam.scrollX);audio.setAmbientPresentationGain(1-this.micro.environment.calm*.7);audio.updateDucking(delta);
    this.living.update(delta,this.cam.scrollX,this.fighters,this.intensity.value);
    this.renderExtra(alpha);
    this.publish();
    this.drawDebug();
    this.lab?.refrescar();
  }

  private simTick(): void {
    if (this.cine?.active) return; // cinemática en curso: simulación congelada (nadie recibe daño, no hay inputs)
    this.fx.tick(TICK_MS);
    this.laboratoryHazards?.update(TICK_MS,this.cam.scrollX);
    tickPresupuesto(); // ventana del limite global de poderes simultaneos
    this.labTick();
    this.tickPresencia();
    this.director.update(this.fighters.filter((f):f is Enemy=>f instanceof Enemy),this.kiba);
    this.separateBodies();
    this.inputMgr.poll();
    this.campaign?.preTick(TICK_MS);
    for (const f of [...this.fighters]) {
      if(f===this.kiba&&this.handleSetpiecePlayer()){f.holdFrame();f.invuln=Math.max(2,f.invuln);continue;}
      if(f===this.kiba&&this.holdPlayerForSetpiece()){this.inputMgr.flush();f.holdFrame();f.invuln=Math.max(2,f.invuln);continue;}
      if(f.encounterHoldImmunity>0)f.encounterHoldImmunity--;
      if(f.encounterHold&&!f.dead){if(f===this.kiba)this.inputMgr.flush();f.holdFrame();continue;}
      if (f.freezeT > 0 && f.team !== 'player') { f.freezeT--; f.holdFrame(); continue; } // pausa dramática
      if(f.hitReaction&&--f.hitReaction.until<=0)f.hitReaction=null;
      f.tick();
    }
    this.separate();
    this.campaign?.postTick();
    this.resolveHits();
    this.resolveBowling();
    this.resolveImpactProps();
    this.resolveThrownProps();
    this.footsteps.update(this.fighters,TICK_MS,this.cam.scrollX,GAME_W);
    this.reactions.update(TICK_MS);this.debris.update(TICK_MS);
    this.tuneDirector();
    if (this.slowT > 0) this.slowT--;
    if (this.bossZoomT > 0 && --this.bossZoomT === 0) this.cam.setBaseZoom(1);
    this.tickPickups();
    this.tickWeapons();
    arcade.tick();
    this.tickProgression();
    for (let i = this.fighters.length - 1; i >= 0; i--) {
      const f = this.fighters[i];
      if ((f as { removeMe?: boolean }).removeMe) { f.destroy(); this.fighters.splice(i, 1); }
    }
    this.tickPresentation();
    this.cam.tick(this.kiba.x, this.kiba.y, this.kiba.facing);
    this.simFrames++;
    this.onSimTick();
  }

  /** A drawn boss transformation advances while the hero holds a safe pose. */
  protected holdPlayerForSetpiece():boolean {return false;}
  protected handleSetpiecePlayer():boolean {return false;}

  /** New spawns/get-up/materialisation cannot begin a tick inside the player. */
  private tickPresentation():void {
    const live=this.fighters.filter((f):f is Enemy=>f instanceof Enemy&&!f.dead);
    const boss=live.find(e=>['hercules','thor','zeus'].includes(e.def.id)) as (Enemy&{phase?:number;h?:string;spec?:{phaseAt:number[]}})|undefined;
    const elites=live.filter(e=>e.tactics.role==='elite'||e.def.boss&&e!==boss);
    this.intensity.update({enemies:live.length,elites:elites.length,bossPhase:boss?.phase??0,combo:arcade.combo,hpRatio:this.kiba.hp/this.kiba.maxHp,incoming:live.filter(e=>e.state==='ATTACK').length,encounter:this.encounterActive},TICK_MS);
    const dyingBoss=this.fighters.some(f=>f instanceof Enemy&&f.def.boss&&(f as Enemy&{h?:string}).h==='DYING');
    const blocked=this.weaponLevel===0||this.kiba.dead||!!bus.gameOver||!!bus.results||this.cine.active||dyingBoss||boss?.h==='INTRO';
    this.adaptiveMusic.update({intensity:this.intensity.value,encounter:this.encounterActive,elite:elites.length>0,bossId:boss?.def.id,bossPhase:boss?.phase,finalPhase:!!boss&&(boss.phase??1)>=(boss.spec?boss.spec.phaseAt.length+1:2),blocked},TICK_MS);
    const partner = this.kiba.airPartner;
    const focal = partner ?? boss ?? elites[0];
    this.cam.frameCombat(focal && Math.abs(focal.x - this.kiba.x) < 1300 ? focal.x : null,
      partner ? Math.max(this.kiba.z, partner.z) : 0);
  }
  private separateBodies():void {
    separateSolidBodies(this.fighters);
  }

  /** Enemy crowds retain soft separation; opposing bodies use the hard sweep. */
  private separate(): void {
    this.separateBodies();
    const fs=this.fighters;
    for (let i = 0; i < fs.length; i++) {
      const a = fs[i];
      if (!a.softBody()) continue;
      for (let j = i + 1; j < fs.length; j++) {
        const b = fs[j];
        if(opposingBodies(a,b))continue;
        if (!b.softBody()) continue;
        const dy = b.y - a.y;
        if (Math.abs(dy) > 30) continue;
        const dx = b.x - a.x;
        const min = a.bodyR + b.bodyR;
        const ov = min - Math.abs(dx);
        if (ov <= 0) continue;
        const dir = dx === 0 ? (i % 2 ? 1 : -1) : Math.sign(dx);
        const push = Math.min(3.2, ov * 0.16);
        // el jugador cede menos que los enemigos (el jugador no debe sentirse "empujado" por la IA)
        const wa = a.team === 'player' ? 0.35 : 0.5, wb = b.team === 'player' ? 0.35 : 0.5;
        a.nudge(-dir * push * wa * 2, -Math.sign(dy || 1) * push * 0.15);
        b.nudge(dir * push * wb * 2, Math.sign(dy || 1) * push * 0.15);
      }
    }
  }

  private resolveHits(): void {
    for (const a of this.fighters) {
     const hits = a.activeHit ? [a.activeHit, ...a.extraHits] : a.extraHits;
     for (const ah of hits) {
      if (bus.debug) this.trail.push({ box: ah.box, y: ah.y ?? a.y, ttl: 16 });
      for (const d of this.fighters) {
        const gh = !!ah.hit.ground;
        if (d === a || d.team === a.team || a.hitList.has(d) || !(gh ? d.canBeGroundHit() : d.canBeHit()) || !d.acceptsHitFrom(a)) continue;
        if (Math.abs((ah.y ?? a.y) - d.y) > d.hitDepth) continue;
        const hb = gh ? d.groundBox() : d.getHurtbox();
        if (!hb) continue;
        if (ah.box.x0 < hb.x1 && ah.box.x1 > hb.x0 && ah.box.b < hb.t && ah.box.t > hb.b) {
          a.hitList.add(d);
          // golpes radiales: el empuje sale del atacante hacia fuera, no según su orientación
          const point=ImpactResponseSystem.contact(ah.box,hb,ah.y??a.y);
          const base = {...ah.hit,dir:ah.hit.radial?(d.x>=a.x?1:-1) as 1|-1:ah.hit.dir,px:point.x,py:point.height};
          if (this.tryDodge(a, d)) { a.hitList.add(d); continue; }   // esquivado: el golpe no llega a aplicarse
          const source = a instanceof Projectile && a.team === 'player' ? a.source : a;
          const progressed = this.progressHit(source, d, base);
          const hit = a === this.kiba && this.kiba.charId === 'KIBA' && !this.kiba.isWolf && d instanceof Enemy
            ? kibaStrikeImpact(progressed) : progressed;
          if (gh ? d.receiveGroundHit(hit, a) : d.receiveHit(hit, a)) {
            this.progressAfterHit(source, d, hit);
            a.hitstop = Math.max(a.hitstop, attackerHitstop(hit, FEEL.hitstopScale));
            a.onHitConnected(d, hit);
            if (source !== a && source === this.kiba) this.kiba.onProjectileConnected(d, hit);
            this.onHitResolved(source, d, source === a ? undefined : hit.attackId);
            const reaction=HitReactionSystem.apply(hit,d);
            if(d===this.kiba&&(hit.level==='finisher'||hit.level==='heavy'&&hit.knockdown))bus.microHurt=160;
            const punchVfx = this.emitImpact(a,d,hit,ah.y ?? a.y);
            this.sfx.hit(hit.level, hit.fxBlue ? 'blue' : hit.claw ? 'claw' : hit.metal ? 'metal' : 'plain',reaction.material);
            if (!punchVfx) this.effects.spark(hit.px, ah.y ?? a.y, hit.py, hit.level, hit.dir, !!hit.fxBlue, !!hit.claw, !!hit.metal);
            const sk = shakeFor(hit); this.cam.hit(sk.amp, sk.frames, hit.dir);
            if (hit.super && hit.level === 'finisher') { // SUPER: cámara lenta + destello breve (config/feedback.ts → FEEDBACK.super)
              if (this.slowT <= 0) this.slowScale = FEEDBACK.super.slowmo.scale; this.slowT = Math.max(this.slowT, FEEDBACK.super.slowmo.frames);
              this.effects.flash(FEEDBACK.super.screenFlash.alpha, FEEDBACK.super.screenFlash.ms);
            }
            // feedback escalonado: los golpes normales no añaden nada; heavy = polvo; finisher = onda + polvo + anillo
            if (hit.level === 'heavy') this.effects.dust(hit.px, (ah.y ?? a.y)-hit.py, 2, 46);
            else if (hit.level === 'finisher') { this.effects.shock(hit.px, (ah.y ?? a.y)-hit.py, 0.9); this.effects.dust(hit.px, (ah.y ?? a.y)-hit.py, 5, 80); }
            const layeredStrike = punchVfx && a===this.kiba && this.kiba.charId==='KIBA'
              && !this.kiba.isWolf && !this.kiba.isStorm && hit.fxBlue && /^ATTACK_[1-4]$/.test(hit.attackId);
            hitFeedback(this.ctx, hit, hit.px, ah.y ?? a.y, hit.py, layeredStrike);
            if(!punchVfx&&!((a instanceof Enemy||a instanceof Projectile)&&a.ownImpactFx))this.impactoAnimado(hit, hit.px, ah.y ?? a.y, hit.py);
            this.hapticFor(a, d, hit);
            if (a instanceof Projectile) break;
          }
        }
      }
     }
    }
  }

  /**
   * IMPACTO ANIMADO. Se dispara en el MISMO frame en que el golpe conecta, con
   * las mismas coordenadas que usa hitFeedback, asi que el PNG nace justo donde
   * el ataque toca y no 30 px por delante.
   *
   * La familia se elige por ELEMENTO primero y por FUERZA despues: un golpe
   * electrico debe leerse como electrico aunque sea flojo.
   */
  private impactoAnimado(h: HitData, x: number, y: number, h0: number): void {
    if (!this.fx) return;
    // Un golpe carga la presencia del personaje: tras pelear emite mas, y al
    // rato vuelve solo a la calma. Es lo que da el contraste.
    this.presencia?.excitar(h.level === 'finisher' ? 0.5 : h.level === 'heavy' ? 0.3 : 0.14);
    const py = y - h0;
    let fam: string;
    // ELEMENTO primero (un golpe de hielo debe leerse como hielo aunque sea
    // flojo), FUERZA despues. Los estados que lleva el golpe mandan sobre el
    // tinte del personaje: es lo que el jugador necesita anticipar.
    const st = h.statuses ?? [];
    const production=playerContact(h);
    if(production&&this.fx.disponible(production.family)){
      this.fx.play(production.family,x,py,{phase:production.phase,scale:production.scale,facing:h.dir,depth:y+24,holdMs:h.hitstop*TICK_MS});
      return;
    }
    if (h.vfxElement==='divine' && this.fx.disponible('prod_azael_fracture')) {
      this.fx.play('prod_azael_fracture',x,py,{phase:'impact',scale:h.level==='light'?.45:h.level==='medium'?.65:1,depth:y+24,holdMs:h.hitstop*TICK_MS});
      return;
    }
    // RECETA por elemento. Cada una es una composicion de capas (nucleo
    // luminoso + escombro + polvo), no una sola estampa: es lo que hace que
    // un golpe tenga nacimiento, expansion y residuo en vez de aparecer y
    // desaparecer. Ver FX_RECETAS.
    let receta: string;
    if (st.includes('frozen') || st.includes('slowed')) receta = 'golpe_hielo';
    else if (st.includes('cursed') || st.includes('voidMarked') || h.vfxElement==='void') receta = 'golpe_vacio';
    else if (h.fxBlue) receta = 'golpe_electrico';
    else if (h.fire || st.includes('burning')) receta = 'golpe_fuego';
    else if (h.metal) receta = 'golpe_divino';
    else if (h.level === 'finisher') receta = 'golpe_remate';
    else if (h.level === 'heavy') receta = 'golpe_fuerte';
    else if (h.level === 'medium') receta = 'golpe_medio';
    else receta = 'golpe_ligero';
    // Un finisher pide mas presencia; un roce, menos. Sin tocar el arte.
    const esc = h.level === 'finisher' ? 1.25 : h.level === 'heavy' ? 1.0 : h.level === 'medium' ? 0.9 : 0.8;
    // Los golpes electricos de combo de Kiba conservan su impacto PROPIO por
    // encima de la receta: es su firma y no puede ser el destello generico.
    if (h.fxBlue && /ATTACK_[34]/.test(h.attackId ?? '') && this.fx.disponible('kiba_electric_punch_impact')) {
      this.fx.play('kiba_electric_punch_impact', x, py, { scale: esc, facing: h.dir, depth: y + 24, holdMs: h.hitstop * TICK_MS });
      return;
    }
    if (this.fx.recetaDisponible(receta)) {
      this.fx.receta(receta, x, py, { scale: esc, facing: h.dir, depth: y + 24, holdMs: h.hitstop * TICK_MS,groundY:y });
      return;
    }
    // Sin capas cargadas: destello neutro del nivel correcto, nunca nada.
    fam = h.level === 'light' ? 'universal_light_impact'
      : h.level === 'medium' ? 'universal_medium_impact' : 'universal_heavy_impact';
    if (this.fx.disponible(fam)) this.fx.play(fam, x, py, { scale: esc, facing: h.dir, depth: y + 24 });
  }

  /**
   * Carga en caliente los atlas de FX que le faltan a un personaje. Boot solo
   * trae los del personaje inicial (la VRAM no da para las 61 familias), asi
   * que al cambiar de personaje en marcha hay que traer los suyos.
   * Si ya estan, no hace nada y no toca el loader.
   */
  /**
   * Aplica los interruptores del laboratorio una vez por tick. Separado del
   * resto para que se vea de un vistazo TODO lo que el modo pruebas toca.
   */
  private labTick(): void {
    if (this.labInvulnerable && this.kiba) this.kiba.invuln = Math.max(this.kiba.invuln, 4);
    if (this.labEnergiaInfinita && this.kiba) this.kiba.rellenarMedidores();
    if (this.labSinEnfriamientos) {
      reiniciarPresupuesto();
      for (const f of this.fighters) if (f instanceof Enemy) f.labSinEnfriamiento();
    }
  }

  /**
   * Un tick de presencia. Se monta aqui, con los sistemas de efectos que ya
   * existen, en vez de crear una capa de particulas aparte.
   */
  private tickPresencia(): void {
    const k = this.kiba;
    if (!k || k.dead) return;
    if (!this.presencia) {
      const e = this.effects;
      this.presencia = new CharacterPresence({
        arcos: (x, y, n, d, dir, spread, pal) => e.arcs(x, y, n, d, dir, spread, pal),
        particula: (o) => { e.parts.emit({ tex: 'fx_px', x: o.x, y: o.y, vx: o.vx, vy: o.vy,
          grav: o.add ? 40 : 240, drag: 0.6, ms: o.ms, w: o.tam, h: o.tam,
          a0: 0.95, a1: 0, tint: o.tint, add: o.add, depth: o.depth }); },
        luz: (x, y, r, a, ms, c) => e.light(x, y, r, a, ms, c),
      });
    }
    // En combate = hay enemigos vivos cerca. Sin eso, el personaje respira
    // tranquilo y casi no emite nada, que es justo el contraste buscado.
    // Lanzar una tecnica tambien carga, aunque falle: la energia se nota
    // cuando el personaje la usa, no solo cuando acierta.
    if (k.curMove && k.mf === 1) this.presencia.excitar(k.curMove.meter === 'super' ? 0.65 : 0.4);
    const cerca = this.fighters.some((f) => f instanceof Enemy && !f.dead && Math.abs(f.x - k.x) < 900);
    // Transformado tiene su propia presencia: la forma lobo no se comporta
    // como Kiba humano aunque sea el mismo personaje.
    this.presencia.tick(k, k.isWolf ? 'LOBO' : k.charId, k.energy / METER.energyMax,
      k.superMeter / METER.superMax, cerca);
  }

  /** Crea enemigos al momento. Lo usa el laboratorio. */
  labCrear(kind: EnemyId, cuantos = 1, lado: 1 | -1 = 1): Enemy[] {
    if(!campaignImagesReady(this,[kind])){
      loadCampaignImages(this,[kind]);
      const cancel=()=>this.load.off(Phaser.Loader.Events.COMPLETE,complete);
      const complete=()=>{
        this.events.off(Phaser.Scenes.Events.SHUTDOWN,cancel);
        if(campaignImagesReady(this,[kind]))this.labCrear(kind,cuantos,lado);
        else bus.info='No se pudo cargar el enemigo. Vuelve a intentarlo.';
      };
      this.load.once(Phaser.Loader.Events.COMPLETE,complete);
      this.events.once(Phaser.Scenes.Events.SHUTDOWN,cancel);
      if(!this.load.isLoading())this.load.start();
      return [];
    }
    const out: Enemy[] = [];
    const base = this.kiba.x + lado * 520;
    for (let i = 0; i < cuantos; i++) {
      const x = Math.max(this.cam.scrollX + 80, Math.min(this.cam.scrollX + GAME_W - 80, base + lado * i * 160));
      // Reparto en PROFUNDIDAD: probar un ataque solo en la misma linea del
      // jugador oculta errores de alineacion en Y.
      const y = Math.max(FLOOR.top + 30, Math.min(FLOOR.bottom - 30, this.kiba.y + (i - (cuantos - 1) / 2) * 90));
      this.cargarFx(fxDeKits([kind]));
      let e: Enemy;
      if (kind === 'hercules') {
        this.cargarFx(FX_HERCULES_SET);
        e = new Hercules(this.ctx, this.kiba, this.director, ENEMY_DEFS[kind], this.frames, x, y);
        this.fighters.push(e);
      } else if (BOSS_SPECS[kind]) {
        e = new Boss(this.ctx, this.kiba, this.director, ENEMY_DEFS[kind], this.frames, x, y, BOSS_SPECS[kind]!);
        this.fighters.push(e);
      } else { e = this.addEnemy(kind, x, y); e.beginEntry('smoke'); }
      out.push(e);
    }
    return out;
  }

  /** Quita a todos los enemigos sin tocar al jugador ni al escenario. */
  labVaciar(): void {
    this.fx.limpiar();
    this.laboratoryHazards?.destroy();
    for (const f of this.fighters) if (f instanceof Enemy) { f.removeMe = true; f.destroy(); }
    this.fighters = this.fighters.filter((f) => !(f instanceof Enemy));
  }

  asegurarFx(charId: string): void {
    this.cargarFx(FX_BY_CHAR[charId] ?? []);
  }

  /**
   * Carga los poderes animados de los enemigos que ESTE nivel va a sacar,
   * leidos de sus propios encuentros. Nada de listas por numero de nivel: si
   * manana un encuentro cambia de enemigo, el FX le sigue solo.
   */
  protected cargarFxDeEncuentros(encs: readonly EncounterData[], sceneFx:readonly string[]=[]): void {
    const ids = new Set<string>();
    for (const e of encs) for (const w of e.waves) for (const s of w.spawns) ids.add(s.kind);
    this.cargarFx([...new Set([...fxDeKits(ids),...sceneFx])]);
  }

  /** Trae en caliente las familias que falten y las registra al terminar. */
  cargarFx(quiere: string[],ready?:()=>void): void {
    const faltan = quiere.filter((f) => !this.textures.exists(`fx_${f}`));
    if (!faltan.length) { for (const f of quiere) this.fx.registrar(f); ready?.(); return; }
    this.load.setPath(import.meta.env.BASE_URL + 'assets/fx/');
    for (const f of faltan) this.load.atlas(`fx_${f}`, `${f}.png`, `${f}.json`);
    this.load.once('complete', () => {
      for (const f of quiere) {
        if (this.textures.exists(`fx_${f}`)) {
          this.textures.get(`fx_${f}`).setFilter(Phaser.Textures.FilterMode.LINEAR);
          this.fx.registrar(f);
        }
      }
      ready?.();
    });
    this.load.start();
  }

  /**
   * Pulso visual de los estados. Se dispara cada N frames con un desfase por
   * luchador (derivado de su X) para que seis enemigos envenenados no destellen
   * todos a la vez como un semaforo.
   */
  private pulsoEstado(f: Fighter): void {
    if (!this.fx||f.dead||f.destroyed) return;
    // hud() reserva un array; llamarlo por luchador y por frame generaba basura
    // suficiente para costar ~20 FPS con varios estados activos.
    for (const s of f.status.hud()) {
      const cfg = FX_STATUS[s.id];
      if (!cfg || !this.fx.disponible(cfg.fam)) continue;
      const desfase = Math.abs(Math.round(f.x)) % cfg.cada;
      if ((this.simFrames + desfase) % cfg.cada !== 0) continue;
      const ground=FX[cfg.fam]?.anchor==='ground';
      this.fx.attach(cfg.fam,f,{anchor:ground?'ground':'chest',scale:cfg.escala,depth:f.y+(ground?-2:14),maxLoops:1,maxDurationMs:900});
    }
  }

  /** Rotura de guardia: destello propio en el pecho del que la pierde. */
  fxGuardBreak(x: number, y: number, h: number): void {
    this.fx?.play('universal_guard_break', x, y - h * 0.55, { depth: y + 30 });
  }

  /** Impacto contra el SUELO: caidas pesadas y derribos. Polvo, no destello. */
  fxGolpeSuelo(x: number, y: number, fuerza = 1): void {
    this.fx?.play('universal_ground_impact', x, y, { depth: y + 18, scale: 0.8 + fuerza * 0.5 });
  }

  private publish(): void {
    bus.interfaceTheme = this.kiba.isStorm ? 'STORM' : this.kiba.isWolf ? 'WOLF' : this.kiba.cfg.id;
    bus.vivid = this.kiba.vividHUD;
    bus.costs.energy=this.kiba.isWolf?[22,28,30]:[20,25,35];
    if (bus.touch) {
      // estado de los botones: SPECIAL/SUPER se atenúan sin recurso (no se ocultan)
      const specials = this.kiba.cfg.specials;
      const canSuper = !this.kiba.isWolf && Boolean(specials.super1);
      touchControls.setMeters(this.kiba.energy, this.kiba.superMeter, Math.min(...bus.costs.energy),
        canSuper ? bus.costs.super[0] : undefined,
        canSuper && (specials.super2 || this.kiba.isStorm) ? bus.costs.super[1] : undefined);
      touchControls.setTheme(bus.interfaceTheme, bus.vivid);
      const canTransform = this.kiba.isStorm || this.kiba.isWolf || (bus.vivid?.equipped ? bus.vivid.charge >= 1 : this.kiba.energy >= 45);
      touchControls.setTransformAvailable(this.kiba.cfg.hasForms, canTransform);
      // el botón de OVERDRIVE sólo existe mientras se pueda gastar
      touchControls.setOverdriveReady(combatProg.ready);
      touchControls.debugTick();
    }
    bus.hp = this.kiba.hp;
    bus.maxHp = this.kiba.maxHp;
    bus.energy = this.kiba.energy;
    bus.superMeter = this.kiba.superMeter;
    bus.score = arcade.score; bus.high = arcade.high; bus.lives = arcade.lives; bus.combo = arcade.combo; bus.comboT = arcade.comboT;
    bus.airCombo = this.kiba.z > 0 && !!this.kiba.airPartner;
    bus.electricGrab = this.kiba.charId === 'KIBA' && this.kiba.curMove?.id === 'GRAB' && this.kiba.md.phase === 'hold';
    // iconos de la build: furia de la marca + estados que lleve encima el jugador
    bus.marks = [...progression.hud(), ...combatProg.hud(), ...this.kiba.status.hud().map((s) => ({ icon: s.icon, label: '', stacks: s.stacks, color: s.color }))];
    bus.portrait = this.kiba.isStorm ? 'vv_storm_portrait' : this.kiba.charId === 'SOREN' && this.registry.get('frames')?.vv_soren_portrait ? 'vv_soren_portrait' : this.kiba.isWolf ? COMBAT_ART.wolf?.animations.idle.frames[0]??'wolf_walk_1' : this.kiba.cfg.id === 'KIBA' ? 'kiba_portrait' : this.kiba.cfg.idle.frames[0];
    bus.wolfSeconds=this.kiba.isWolf?Math.ceil(Math.min(this.kiba.wolfTicksLeft/60,this.kiba.energy/4)):0;
    bus.charName = this.kiba.cfg.name + (this.kiba.isWolf ? ' · LOBO' : '');
    const boss = this.fighters.find((f) => f instanceof Enemy && f.def.boss && !f.dead && (f.def.id !== 'hercules' || f.hp > 0)) as Enemy | undefined;
    const hb = boss as (Enemy & { phase?: number; poise?: number; poiseMax?: number; staggered?: boolean }) | undefined;
    bus.boss = boss ? { name: boss.def.name, hp: boss.hp, max: boss.maxHp, big: (boss as Enemy & { big?: boolean }).big ?? boss.def.id === 'hercules', phase: hb?.phase, poise: hb?.poise, poiseMax: hb?.poiseMax, staggered: hb?.staggered } : null;
    if (!bus.debug) return;
    const lines = [...this.kiba.debugLines()];
    lines.push('F8 IA | F9 COMBATE | F10 MUNDO | F11 ANCLAJES | F1 HITBOXES');
    const enemies=this.fighters.filter((f):f is Enemy=>f instanceof Enemy&&!f.dead);
    if(this.debugModes.world){lines.push(`INTENSIDAD ${this.intensity.value.toFixed(2)} MUSICA ${this.adaptiveMusic.state}`,this.encounterDebug?.()??'ENCUENTRO libre',`EVENTOS ${this.reactions.recent.slice(-3).join(', ')} cola ${this.reactions.pending} omitidos ${this.reactions.dropped}`,this.micro.debug(),`AUDIO ${JSON.stringify(audio.debugState)}`);}
    if(this.debugModes.ai){lines.push(`TURNOS ${this.director.slotsUsed}/${this.director.maxAttackers} SALTOS ${this.director.coordination.jumpPressure.toFixed(2)}`);for(const e of enemies.slice(0,4))lines.push(`${e.def.name} ${e.tactics.role} ${e.state} turno ${e.hasToken} d=${Math.round(Math.abs(e.x-this.kiba.x))} rep ${e.repertorio.resumen} ${e.def.boss?bossRange(Math.abs(e.x-this.kiba.x)):''}`);}
    if(this.debugModes.combat)for(const e of enemies.slice(0,3))lines.push(`${e.def.name} guard ${e.guardT}/${e.guardHits} armor ${e.resilience.armor} stagger ${e.resilience.stagger} juggle ${e.juggle} W/G ${+e.resilience.wallUsed}/${+e.resilience.groundUsed} ${e.status.active.join(',')}`);
    if(!Object.values(this.debugModes).some(Boolean))for(const f of this.fighters)if(f!==this.kiba)lines.push(...f.debugLines().slice(0,2));
    lines.push('F1: VERDE hurtbox jugador · CIAN hurtbox enemigo · NARANJA invulnerable · ROJO/AMARILLO golpe · MAGENTA volumen corporal sólido');
    lines.push(`HITSTOP x${FEEL.hitstopScale.toFixed(2)} (F5)   SACUDIDA ${etiqueta(comodidad.sacudida)} (F6)   DESTELLOS ${etiqueta(comodidad.destellos)}`);
    bus.lines = lines.slice(0, 18);
  }

  /**
   * F11 — ANCLAJES. Dibuja, para cada luchador, los puntos de anclaje del
   * FRAME que esta mostrando ahora, y la posicion real de cada efecto activo
   * unida por una linea a su anfitrion.
   *
   * Existe para no corregir un efecto desplazado a base de probar offsets:
   * aqui se ve si el problema es el socket, el anclaje elegido o la escala.
   * Un circulo HUECO en la mano avisa de que ese frame no tiene la mano
   * medida sobre la luz del dibujo y el punto es aproximado.
   */
  private dibujarAnclajes(g: Phaser.GameObjects.Graphics): void {
    if (!this.debugModes.anclajes) return;
    const COL: [SocketName, number][] = [
      ['hand', 0xff4d4d], ['chest', 0x4dc8ff], ['head', 0x9bff6a],
      ['foot', 0xff6aff], ['weapon', 0xffd24d], ['front', 0x7aa0ff],
    ];
    for (const f of this.fighters) {
      if (!f.getHurtbox()) continue;
      for (const [n, c] of COL) {
        const s = f.socket(n);
        if (!s) continue;
        const fiable = n !== 'hand' || f.manoFiable;
        if (fiable) g.fillStyle(c, 0.95).fillCircle(s.x, s.y, 5);
        else g.lineStyle(2, c, 0.9).strokeCircle(s.x, s.y, 6);
      }
    }
    // Cada efecto vivo, con una linea a quien lo generó: si la linea es larga
    // o apunta al suelo, el efecto esta despegado y se ve al instante.
    for (const n of this.fx.activos()) {
      g.fillStyle(0xffffff, 0.9).fillCircle(n.x, n.y, 4);
      g.lineStyle(1, 0xffffff, 0.45).strokeCircle(n.x, n.y, n.r);
      if (n.hx !== undefined) g.lineStyle(1, 0x00ffc8, 0.7).lineBetween(n.hx, n.hy!, n.x, n.y);
    }
  }

  private drawDebug(): void {
    const g = this.dbgGfx;
    g.clear();
    if (!bus.debug) { this.trail.length = 0; return; }
    // estela de hitboxes recientes (para ver el alcance real)
    for (const t of this.trail) {
      const a = t.ttl / 16;
      g.fillStyle(0xff3030, 0.1 + 0.35 * a).fillRect(t.box.x0, t.y - t.box.t, t.box.x1 - t.box.x0, t.box.t - t.box.b);
      g.lineStyle(2, 0xff5050, 0.4 + 0.6 * a).strokeRect(t.box.x0, t.y - t.box.t, t.box.x1 - t.box.x0, t.box.t - t.box.b);
      t.ttl--;
    }
    this.trail = this.trail.filter((t) => t.ttl > 0);
    g.lineStyle(1, 0xffffff, 0.25).lineBetween(this.cam.scrollX - 50, FLOOR.top, this.cam.scrollX + GAME_W + 50, FLOOR.top);
    g.lineBetween(this.cam.scrollX - 50, FLOOR.bottom, this.cam.scrollX + GAME_W + 50, FLOOR.bottom);
    // hitboxes ACTIVAS este tick (relleno sólido): el frame exacto en que el golpe puede conectar
    for (const f of this.fighters) {
      for (const ah of f.activeHit ? [f.activeHit, ...f.extraHits] : f.extraHits) {
        g.fillStyle(0xff2a2a, 0.5).fillRect(ah.box.x0, (ah.y ?? f.y) - ah.box.t, ah.box.x1 - ah.box.x0, ah.box.t - ah.box.b);
        g.lineStyle(3, 0xffe14d, 1).strokeRect(ah.box.x0, (ah.y ?? f.y) - ah.box.t, ah.box.x1 - ah.box.x0, ah.box.t - ah.box.b);
      }
    }
    for (const f of this.fighters) {
      const hb = f.getHurtbox();
      if (hb) g.lineStyle(3, !f.canBeHit() ? 0xff9a2a : f.team === 'player' ? 0x35ff7a : 0x35c8ff, 1).strokeRect(hb.x0, f.y - hb.t, hb.x1 - hb.x0, hb.t - hb.b);
      g.lineStyle(2, 0xff00ff, 1).lineBetween(f.x - 14, f.y - f.z, f.x + 14, f.y - f.z).lineBetween(f.x, f.y - f.z - 14, f.x, f.y - f.z + 14);
      const body=bodyBounds(f);
      g.lineStyle(2,f.bodySolid()?0xe84dff:0x6a3a80,.85).strokeRect(body.x0,body.y0,body.x1-body.x0,body.y1-body.y0);
      if(f.bodySolid())g.lineStyle(1,0xe84dff,.35).strokeRect(body.x0,f.y-f.z-f.bodyHeight,body.x1-body.x0,f.bodyHeight);
      g.lineStyle(1, 0xffff00, 0.5).lineBetween(f.x, f.y - FLOOR.hitDepth, f.x, f.y + FLOOR.hitDepth);
      if (f.hitstop > 0) { g.fillStyle(0xffffff, 0.6).fillCircle(f.x, f.y - f.z - 300, 8); }
    }
    this.dibujarAnclajes(g);
  }
}
