import { loadCampaignArt } from '../campaign/art/loader';
import { L1_PACK_KEYS } from '../data/l1pack';
import Phaser from 'phaser';
import { queueInterface, queueInterfaceImages } from '../ui/InterfaceArt';
import { configureDivineBossArt, type DivineBossManifest } from '../config/divineBossArt';
import { configureBossArt } from '../config/bossArt';
import { SKILLS } from '../vividity/tree';
import { buildVividityFrames, queueVividity } from '../vividity/art';
import { buildKibaPhase2, queueKibaPhase2 } from '../vividity/kibaPhase2';
import { queuePhase4Punch } from '../vfx/Phase4Fx';
import { queueStrikeArt } from '../vividity/strikeArt';
import { passageUrl } from '../vividity/urls';
import { configureVividitySoren } from '../vividity/soren';
import { AssetsMeta, buildFrames, texKey } from '../config/kibaFrames';
import { generateTextures } from './textures';
import { envKey, EnvMeta } from '../world/envConfig';
import { audio } from '../core/audioHooks';
import { session } from '../flow/session';
import { CanonicalManifest, configureCanonicalKiba } from '../config/kibaCanonical';
import { RosterManifest, configureEnemyArt, restoreNordicLegacy } from '../config/enemyArt';
import { ExpansionManifest, configureCombatExpansion } from '../config/combatExpansion';
import {configureCanonicalSoren} from '../config/sorenCanonical';
import type {SorenManifest} from '../config/sorenArt';
import {configureProductionArt,type ProductionManifest} from '../config/productionArt';
import { FX_BY_CHAR, FX_CORE, cargarMedidasFx } from '../core/FxSequences';
import { cargarSockets } from '../core/Sockets';
import {configureProductionPlayables,type PlayableProductionManifest} from '../config/productionPlayables';
import {productionPlayableReady} from '../config/productionAvailability';
import {configureTacticalArt,type TacticalManifest} from '../config/tacticalArt';
import {configureL1Expansion} from '../config/l1ExpansionArt';
import {configureL1Motion} from '../config/l1MotionArt';
import {configureEnemyRework} from '../config/enemyReworkArt';
import {installQaLevels} from '../dev/qaLevels';
import {configureCampaignEnemies,campaignFrames,campaignSockets,type CampaignManifest} from '../config/campaignEnemyArt';
import {configureReactionArt,type ReactionArtManifest} from '../config/bestiarioReactions';
import BOOT_MANIFESTS from '../mobile/bootManifests.json';
import {isAndroidApp} from '../mobile/device';
import {MOBILE_COMBAT_ASSETS, MOBILE_HERO_PREVIEWS, MOBILE_KIBA_STYLES, MOBILE_LEVEL1_WARMUP, needsMobileFrame} from '../mobile/combatAssets';
import {CHARACTERS} from '../config/characters';
import type {FrameDef} from '../config/kibaFrames';
import {vividity} from '../vividity/progress';
import type {Slot} from '../vividity/tree';
import {L1_SECTOR_ASSETS,level1PackOwner,level1WaveEnemies} from '../mobile/level1Plan';

const bootManifestUrl = (file: string) => new URL(import.meta.env.BASE_URL+'assets/game/'+file,document.baseURI).href;

const menuEnvironment = new Set(['asphalt_dark','bld_partial_collapse_10','bld_brutalist_08',
  'bld_fireescape_apartments_07','bld_artdeco_09','bld_corner_market_06','prop_streetlamp_damage2','prop_streetlamp_intact']);

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload(): void {
    this.load.setPath(import.meta.env.BASE_URL + 'assets/game/');
    this.load.image('vividity_sector_ink', passageUrl);
    const q = new URLSearchParams(location.search);
    if (isAndroidApp() && !q.has('scene') && q.get('qa') !== '1') {
      const char = q.get('char')?.toLowerCase();
      queueInterfaceImages(this, ['sanctuary','plaque','halo','portrait-kiba',
        ...(['soren','brann','luna','azael'].includes(char ?? '') ? ['portrait-' + char] : [])]);
    } else queueInterface(this, SKILLS);
    if (isAndroidApp() && document.querySelector('meta[name="el-mundo-mobile-pack"]')) {
      const bundle = 'mobileBootManifests';
      this.load.once('filecomplete-json-' + bundle, (_key: string, _type: string, data: Record<string, unknown>) => {
        for (const [key, file] of Object.entries(BOOT_MANIFESTS)) {
          if (data[key]) this.cache.json.add(key, data[key]);
          else this.load.json(key, bootManifestUrl(file));
        }
        this.cache.json.remove(bundle);
      });
      const fallback = (file: Phaser.Loader.File) => {
        if (file.key !== bundle) return;
        this.load.off('loaderror', fallback);
        this.load.off('filecomplete-json-' + bundle);
        for (const [key, url] of Object.entries(BOOT_MANIFESTS)) this.load.json(key, bootManifestUrl(url));
      };
      this.load.on('loaderror', fallback);
      this.load.once('complete', () => this.load.off('loaderror', fallback));
      this.load.json(bundle, new URL(import.meta.env.BASE_URL+'assets/mobile/boot.json',document.baseURI).href);
    } else {
      for (const [key, file] of Object.entries(BOOT_MANIFESTS)) this.load.json(key, bootManifestUrl(file));
    }
    // ---- FX ANIMADO: atlas por familia. Solo los impactos universales y los
    // del personaje activo; cargar las 61 familias serian ~150 MB de VRAM.
    const fxWanted = new Set<string>([...FX_CORE, ...(FX_BY_CHAR[session.char] ?? [])]);
    this.load.setPath(import.meta.env.BASE_URL + 'assets/fx/');
    if (!isAndroidApp()) for (const f of fxWanted) this.load.atlas(`fx_${f}`, `${f}.png`, `${f}.json`);
    this.load.setPath(import.meta.env.BASE_URL + 'assets/game/');
    this.load.image('kiba_portrait', '../ui/kiba_portrait.png');
    this.load.image('azael_portrait', '../ui/azael_portrait.png'); // retrato canónico de Azael (de su hoja de personaje)
    if (!isAndroidApp()) loadCampaignArt(this);
    const w = this.scale.width, h = this.scale.height;
    const bar = this.add.rectangle(w / 2 - 200, h / 2, 0, 12, 0xd8402a).setOrigin(0, 0.5);
    this.add.text(w / 2, h / 2 - 40, 'EL MUNDO DE LOS CAÍDOS', { fontFamily: 'Impact, sans-serif', fontSize: '42px', color: '#ffffff' }).setOrigin(0.5);
    this.load.on('progress', (p: number) => bar.setSize(400 * p, 12));
  }

  create(): void {
    const campaign=this.cache.json.get('campaignEnemies') as CampaignManifest|undefined;
    if(!campaign||campaign.status!=='integrated_keyframes'){
      this.add.text(this.scale.width/2,this.scale.height/2,'NO SE PUDIERON CARGAR LOS ENEMIGOS\nR: reintentar',{fontFamily:'Arial, sans-serif',fontSize:'30px',color:'#ffffff',align:'center'}).setOrigin(.5);
      this.input.keyboard!.once('keydown-R',()=>location.reload());
      return;
    }
    if (!isAndroidApp()) void audio.preload();
    const meta = this.cache.json.get('assets') as AssetsMeta;
    const k2 = this.cache.json.get('kiba2') as AssetsMeta | undefined;
    if (k2) { Object.assign(meta.frames, k2.frames); Object.assign(meta.packs, k2.packs); }
    const k3 = this.cache.json.get('kiba3') as CanonicalManifest | undefined;
    if (k3) { Object.assign(meta.frames, k3.frames); Object.assign(meta.packs, k3.packs); }
    const roster = this.cache.json.get('roster') as RosterManifest | undefined;
    if (roster) { Object.assign(meta.frames, roster.frames); Object.assign(meta.packs, roster.packs); }
    const divineBosses = this.cache.json.get('divineBosses') as DivineBossManifest | undefined;
    if (divineBosses) {
      Object.assign(meta.frames, divineBosses.frames);
      Object.assign(meta.packs, divineBosses.packs);
      configureDivineBossArt(divineBosses);
    }
    const expansion=this.cache.json.get('expansion') as ExpansionManifest|undefined;
    if(expansion){Object.assign(meta.frames,expansion.frames);Object.assign(meta.packs,expansion.packs);}
    const soren=this.cache.json.get('sorenCanonical') as SorenManifest|undefined;
    if(soren?.status==='reviewed_and_integrated'){for(const id of Object.keys(soren.aliases))delete meta.frames[id];Object.assign(meta.frames,soren.frames);Object.assign(meta.packs,soren.packs);}
    const loader = this.load;
    const production=this.cache.json.get('production') as ProductionManifest|undefined;
    if(production?.status==='reviewed_and_integrated'){Object.assign(meta.frames,production.frames);Object.assign(meta.packs,production.packs);}
    const playableArt=this.cache.json.get('productionPlayables') as PlayableProductionManifest|undefined;
    if(playableArt?.status==='reviewed_and_integrated'){
      for(const id of Object.keys(meta.frames))if(id.startsWith('luna_')||id.startsWith('azael_'))delete meta.frames[id];
      Object.assign(meta.frames,playableArt.frames);Object.assign(meta.packs,playableArt.packs);
    }
    loader.setPath(import.meta.env.BASE_URL + 'assets/game/');
    const tactical=this.cache.json.get('enemyTactics') as TacticalManifest;
    if(tactical?.status==='reviewed_and_integrated'){Object.assign(meta.frames,tactical.frames);Object.assign(meta.packs,tactical.packs);}
    const l1Expansion=this.cache.json.get('l1Expansion') as TacticalManifest;
    if(l1Expansion?.status==='reviewed_and_integrated'){Object.assign(meta.frames,l1Expansion.frames);Object.assign(meta.packs,l1Expansion.packs);}
    const l1Motion=this.cache.json.get('l1Motion') as TacticalManifest;
    if(l1Motion?.status==='reviewed_and_integrated'){Object.assign(meta.frames,l1Motion.frames);Object.assign(meta.packs,l1Motion.packs);}
    const enemyRework=this.cache.json.get('enemyRework') as TacticalManifest;
    if(enemyRework?.status==='reviewed_and_integrated'){Object.assign(meta.frames,enemyRework.frames);Object.assign(meta.packs,enemyRework.packs);}
    const reactions=this.cache.json.get('bestiarioReactions') as ReactionArtManifest|undefined;
    if(reactions?.status==='reviewed_and_integrated'){Object.assign(meta.frames,reactions.frames);Object.assign(meta.packs,reactions.packs);}
    const env = this.cache.json.get('env') as EnvMeta;
    const mobile = isAndroidApp();
    const built = buildFrames(meta);
    const registerRaster = (frame: FrameDef, textures: Phaser.Textures.TextureManager) => {
      if (!frame.width || !frame.height || !textures.exists(frame.tex)) return;
      const image = textures.getFrame(frame.tex);
      frame.rasterDensity = image.realWidth / frame.width;
      frame.rasterDensityY = image.realHeight / frame.height;
    };
    const registerMobileRasters = (textures: Phaser.Textures.TextureManager) => {
      for (const frame of new Set(Object.values(built))) registerRaster(frame,textures);
    };
    const l1Enemies = Object.entries(meta.frames).flatMap(([id,f]) => {
      const owner = meta.packs[f.pack].kind === 'enemy' ? level1PackOwner(f.pack) : undefined;
      return owner ? [{owner, key:texKey(id), file:f.file, frame:built[id]}] : [];
    });
    const queueImages = (scene: Phaser.Scene, mode: 'menu' | 'preview' | 'combat', level: number, enemies?: ReadonlySet<string>) => {
      const target = scene.load, path = target.path;
      const previews = mode === 'preview' ? new Set(Object.values(CHARACTERS).flatMap(c => c.idle.frames)) : undefined;
      const portrait = built.kiba_portrait?.tex;
      if (portrait?.startsWith('g_')) previews?.add(portrait.slice(2));
      target.setPath(import.meta.env.BASE_URL + 'assets/game/');
      for (const [id, f] of Object.entries(meta.frames)) {
        if (mode === 'menu' && texKey(id) !== portrait) continue;
        if (previews && !previews.has(id)) continue;
        if (mobile && mode === 'combat' && !needsMobileFrame(f.pack, session.char, level)) continue;
        if (enemies && (f.pack.startsWith('tact_fx_') || f.pack.startsWith('rw_fx_'))) continue;
        if (enemies && meta.packs[f.pack].kind === 'enemy' && !enemies.has(level1PackOwner(f.pack) ?? '')) continue;
        if (!scene.textures.exists(texKey(id))) target.image(texKey(id), f.file);
      }
      target.setPath(import.meta.env.BASE_URL + 'assets/env/');
      for (const [id, f] of Object.entries(env)) {
        if (mode !== 'combat' && !menuEnvironment.has(id)) continue;
        if (!scene.textures.exists(envKey(id))) target.image(envKey(id), f.file);
      }
      if (mode === 'combat' && (!mobile || level === 1)) {
        target.setPath(import.meta.env.BASE_URL + 'assets/env/l1pack/');
        for (const k of L1_PACK_KEYS) if (!scene.textures.exists(k)) target.image(k, k + '.png');
      }
      target.setPath(path);
    };
    const queueCoreCombat = (scene: Phaser.Scene, level: number, enemies?: ReadonlySet<string>) => {
      queueImages(scene, 'combat', level, enemies);
      if (!mobile) queueVividity(scene.load);
      queueKibaPhase2(scene.load);
      queuePhase4Punch(scene.load);
      if (!mobile) queueStrikeArt(scene.load);
    };
    const installCombatFrames = (frames: Record<string, FrameDef>, textures: Phaser.Textures.TextureManager) => {
      if (mobile) registerMobileRasters(textures);
      buildVividityFrames(textures, frames, mobile ? (session.char === 'SOREN' ? 'soren' : 'kiba') : undefined);
      buildKibaPhase2(textures, frames);
      if (!mobile || session.char === 'SOREN') configureVividitySoren(frames);
    };
    const install = () => {
      this.textures.get('kiba_portrait').setFilter(Phaser.Textures.FilterMode.LINEAR);
      built['kiba_portrait'] = { tex: 'kiba_portrait', pivotX: 166, pivotY: 474, scale: 1, pack: 'portrait' };
      const az = this.textures.get('azael_portrait'); az.setFilter(Phaser.Textures.FilterMode.LINEAR);
      built['azael_portrait'] = { tex: 'azael_portrait', pivotX: az.getSourceImage().width / 2, pivotY: az.getSourceImage().height, scale: 1, pack: 'portrait' };
      if (k3) configureCanonicalKiba(k3, built);
      if (roster) configureEnemyArt(roster);
      if (expansion) configureCombatExpansion(expansion);
      if(soren)configureCanonicalSoren(soren,built);
      if (!mobile) installCombatFrames(built, this.textures);
      if(production)configureProductionArt(production);
      if(playableArt)configureProductionPlayables(playableArt,built);
      if(tactical)configureTacticalArt(tactical);
      if(l1Expansion)configureL1Expansion(l1Expansion);
      if(l1Motion)configureL1Motion(l1Motion);
      if(enemyRework)configureEnemyRework(enemyRework);
      restoreNordicLegacy();
      configureCampaignEnemies(campaign);Object.assign(built,campaignFrames());
      if(reactions)configureReactionArt(reactions);
      if (divineBosses) configureBossArt(divineBosses);
      const sockets=this.cache.json.get('sockets') as {frames?:Record<string,unknown>}|undefined;
      cargarSockets({frames:{...sockets?.frames,...campaignSockets(),...divineBosses?.sockets}});
      cargarMedidasFx(this.cache.json.get('fxManifest'));
      if (mobile) {
        this.registry.set(L1_SECTOR_ASSETS, {
          ready: (scene: Phaser.Scene, enemies: ReadonlySet<string>) => l1Enemies.every(f => {
            if (!enemies.has(f.owner)) return true;
            if (!scene.textures.exists(f.key)) return false;
            if (f.frame.rasterDensity === undefined) registerRaster(f.frame,scene.textures);
            return true;
          }),
          queue: (scene: Phaser.Scene, enemies: ReadonlySet<string>) => {
            const count = scene.load.list.size;
            for (const f of l1Enemies) if (enemies.has(f.owner) && !scene.textures.exists(f.key)) {
              scene.load.image(f.key,new URL(import.meta.env.BASE_URL+'assets/game/'+f.file,document.baseURI).href);
            }
            if (scene.load.list.size > count) scene.load.once('complete', () => registerMobileRasters(scene.textures));
          },
        });
        const artReady = new Set<string>();
        let combatReady = false;
        const queueCharacterArt = (scene: Phaser.Scene, art: 'kiba' | 'soren') => {
          if (artReady.has(art)) return;
          queueVividity(scene.load, art);
          if (art === 'kiba') queueStrikeArt(scene.load);
          scene.load.once('complete', () => {
            buildVividityFrames(scene.textures, built, art);
            if (art === 'soren') configureVividitySoren(built);
            artReady.add(art);
          });
        };
        this.registry.set(MOBILE_KIBA_STYLES, (scene: Phaser.Scene) => queueCharacterArt(scene, 'kiba'));
        this.registry.set(MOBILE_HERO_PREVIEWS, (scene: Phaser.Scene) => {
          queueImages(scene, 'preview', 0);
          if (scene.load.list.size) scene.load.once('complete', () => registerMobileRasters(scene.textures));
        });
        this.registry.set(MOBILE_LEVEL1_WARMUP, (scene: Phaser.Scene) => {
          queueImages(scene, 'combat', 1, new Set(level1WaveEnemies(0)));
          if (scene.load.list.size) scene.load.once('complete', () => registerMobileRasters(scene.textures));
        });
        this.registry.set(MOBILE_COMBAT_ASSETS, (scene: Phaser.Scene, level: number, enemies?: ReadonlySet<string>) => {
          queueInterface(scene, SKILLS);
          const target = scene.load, path = target.path;
          const slots: Slot[] = ['neutral','upper','down','air','ultimate'];
          const qa = new URLSearchParams(location.search);
          if (session.char === 'SOREN') queueCharacterArt(scene, 'soren');
          if (session.char === 'KIBA' && (vividity.ascension || vividity.style !== 'original' || slots.some(slot => vividity.move(slot)) || qa.get('qa')==='1' || qa.get('qaKiba')==='1')) {
            queueCharacterArt(scene, 'kiba');
          }
          if (!combatReady) queueCoreCombat(scene, level, enemies);
          else queueImages(scene, 'combat', level, enemies);
          if (level > 0) loadCampaignArt(scene, level);
          target.setPath(import.meta.env.BASE_URL + 'assets/fx/');
          for (const family of new Set([...FX_CORE, ...(FX_BY_CHAR[session.char] ?? [])])) {
            if (!scene.textures.exists('fx_' + family)) target.atlas('fx_' + family, family + '.png', family + '.json');
          }
          target.setPath(path);
          if (!combatReady) target.once('complete', () => {
            registerMobileRasters(scene.textures);
            buildKibaPhase2(scene.textures, built);
            combatReady = true;
            void audio.preload();
          });
          else if (target.list.size) target.once('complete', () => registerMobileRasters(scene.textures));
        });
        const query = new URLSearchParams(location.search);
        queueImages(this, query.has('scene') || query.get('qa') === '1' ? 'preview' : 'menu', 0);
      }
      this.registry.set('frames', built);
      this.registry.set('env', env);
      generateTextures(this);
      this.registry.set('sfx', audio.sfx);
      // Arranque normal: Splash → Menú. Atajos de desarrollo: ?scene=Training|Level|Menu|CharSelect|Story|Results (&char=SOREN)
      const q = new URLSearchParams(location.search);
      installQaLevels(this.game);
      const ch = q.get('char'); if (ch === 'KIBA' || ch === 'SOREN' || ch === 'BRANN' || (ch === 'LUNA' || ch === 'AZAEL')&&productionPlayableReady(ch)) session.char = ch;
      const start = () => {
        if (mobile) registerMobileRasters(this.textures);
        this.scene.start(q.get('scene') ?? (mobile ? 'Menu' : 'Splash'));
      };
      if (mobile && loader.list.size) { loader.once('complete', start); loader.start(); }
      else start();
    };
    if (mobile) install();
    else { queueCoreCombat(this, 1); loader.once('complete', install); loader.start(); }
  }
}
