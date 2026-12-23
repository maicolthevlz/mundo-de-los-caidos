import Phaser from 'phaser';
import { GAME_H, GAME_W, FEEL, KIBA } from './config/gameConfig';
import { ATTACKS } from './config/kibaMoves';
import { CHARACTERS } from './config/characters';
import { BootScene } from './scenes/BootScene';
import { LevelScene } from './scenes/LevelScene';
import { Level2Scene, Level3Scene, Level4Scene, Level5Scene, Level6Scene } from './scenes/StageScene';
import { TrainingScene } from './scenes/TrainingScene';
import { UIScene } from './scenes/UIScene';
import { SplashScene } from './scenes/SplashScene';
import { MenuScene } from './scenes/MenuScene';
import { CharSelectScene } from './scenes/CharSelectScene';
import { OptionsScene } from './scenes/OptionsScene';
import { CreditsScene } from './scenes/CreditsScene';
import { ResultsScene } from './scenes/ResultsScene';
import { StoryScene } from './story/StoryScene';
import {PrologueScene} from './prologue/PrologueScene';
import {MotionComicScene} from './prologue/MotionComicScene';
import { unlocks } from './arcade/unlocks';
import { difficulty } from './arcade/difficulty';
import { StageSelectScene } from './scenes/StageSelectScene';
import { GalleryScene } from './scenes/GalleryScene';
import { CampaignClearScene } from './scenes/CampaignClearScene';
import { session } from './flow/session';
import { audio } from './core/audioHooks';
import { bus } from './ui/debugBus';
import { PauseScene } from './scenes/PauseScene';
import { VividityScene } from './vividity/VividityScene';
import { SanctuaryScene } from './scenes/SanctuaryScene';
import { touchControls } from './mobile/TouchControls';
import { touchInput } from './mobile/TouchInput';
import { useTouchControls, isNativeApp, isAndroidApp, nativePlatform } from './mobile/device';
import { initAndroidShell } from './mobile/androidShell';
import { mobileControls, saveMobileCfg, resetMobileCfg } from './mobile/mobileConfig';
import { insets, refreshInsets } from './mobile/safeArea';
import { loadout } from './progression/loadout';
import { progression } from './progression/runtime';
import { MARKS, BLESSINGS } from './progression/data';
import { combatProg } from './progression/combat';
import { shop } from './progression/shop';
import { relics, RELICS } from './progression/relics';
import { godMoments, GOD_MOMENTS } from './progression/godMoments';
import { arcade } from './arcade/ArcadeState';
import { quality } from './config/quality';
import { COMBAT } from './core/combatPhysics';
import { installRenderPerf, physicalCanvasScale, scaleCanvasBackingStore } from './mobile/renderPerf';

// ---------------------------------------------------------------------
//  Entorno móvil. Se decide ANTES de crear el juego: el HUD se construye
//  distinto en táctil (sin ayudas de teclado y despejando la franja de los
//  botones), y la carcasa Android necesita su puente del botón BACK.
// ---------------------------------------------------------------------
bus.touch = useTouchControls();
const android = isAndroidApp();
if (android) quality.mobileDefault();
initAndroidShell();
refreshInsets();
if (bus.touch) touchControls.mount();   // montado y oculto: lo muestra cada escena de juego

installRenderPerf(android);
const game = new Phaser.Game({
  // Android: Canvas. Con WebGL, Phaser decodifica y sube a la GPU cada textura en cuanto carga (1 224 solo en el
  // nivel 1) y en un teléfono de 2 GB Android mata el WebView; Canvas solo decodifica lo que llega a dibujarse.
  type: android ? Phaser.CANVAS : Phaser.AUTO,
  parent: 'game',
  width: GAME_W,
  height: GAME_H,
  backgroundColor: '#0b0b10',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, expandParent: true },
  render: { antialias: true, antialiasGL: !android, roundPixels: false, powerPreference: android ? 'default' : 'high-performance' },
  loader: { maxParallelDownloads: android ? 2 : 32, imageLoadType: android ? 'HTMLImageElement' : 'XHR' },
  // activePointers > 1: los menús también aceptan varios dedos sin atascarse
  input: { gamepad: true, touch: true, activePointers: 3 },
  fps: { target: 60, smoothStep: true },
  callbacks: { postBoot: g => { if (android) scaleCanvasBackingStore(g, physicalCanvasScale(GAME_W, GAME_H)); } },
  scene: [BootScene, SplashScene, MenuScene, CharSelectScene, OptionsScene, CreditsScene, StoryScene, PrologueScene, MotionComicScene, TrainingScene, LevelScene, Level2Scene, Level3Scene, Level4Scene, Level5Scene, Level6Scene, ResultsScene, StageSelectScene, GalleryScene, CampaignClearScene, UIScene, PauseScene, SanctuaryScene, VividityScene],
});

// La app al fondo (llamada, cambio de app): nada de dedos "pegados" al volver.
document.addEventListener('visibilitychange', () => { if (document.hidden) touchControls.releaseAll(); });

// ---------------------------------------------------------------------
//  QA de la capa de progresión (sección 25 del encargo). Desde la consola:
//    __prog.mark('mark_asgard')      equipa la marca al personaje actual
//    __prog.bless('bless_zeus_favor')alterna una bendición
//    __prog.fury(5)                  fuerza N acumulaciones de furia
//    __prog.status('electrified')    aplica un estado al enemigo más cercano
//    __prog.shards(500)              da moneda
//    __prog.state()                  resumen del estado actual
// ---------------------------------------------------------------------
(window as unknown as Record<string, unknown>).__prog = {
  loadout, progression, MARKS, BLESSINGS,
  mark: (id: string | null) => { loadout.equipMark(session.char, id); progression.begin(session.char); return loadout.describe(session.char); },
  bless: (id: string) => { loadout.toggleBlessing(session.char, id as never); progression.begin(session.char); return loadout.describe(session.char); },
  fury: (n = 5) => { for (let i = 0; i < n; i++) progression.onPlayerDamaged(99, { fromEnemy: true, invulnerable: false }), (progression as unknown as { cdMs: number }).cdMs = 0; return progression.debug(); },
  status: (id = 'electrified', stacks = 1) => {
    const sc = game.scene.getScenes(true).find((s) => (s as unknown as { kiba?: unknown }).kiba) as unknown as { kiba: { x: number }; fighters: { team: string; x: number; status: { apply: (a: string, b: number) => void } }[] } | undefined;
    if (!sc) return 'sin escena de juego';
    const e = sc.fighters.filter((f) => f.team === 'enemy').sort((a, b) => Math.abs(a.x - sc.kiba.x) - Math.abs(b.x - sc.kiba.x))[0];
    if (!e) return 'sin enemigos';
    e.status.apply(id, stacks); return `${id} ×${stacks} aplicado`;
  },
  shards: (n = 100) => { loadout.addShards(n); return loadout.shards; },
  // --- Fase 3 (tienda y moneda)
  shop,
  buy: (id: string) => shop.buy(id) ?? `comprado: ${id}`,
  catalogo: () => shop.available().map((i) => `${i.name} ✦${i.price}`),
  // --- Fase 4
  combat: combatProg,
  od: (fill = true) => { combatProg.meter = fill ? 100 : 0; return combatProg.debug(); },
  odGo: () => (combatProg.activate() ? 'OVERDRIVE activado' : 'la barra no está llena'),
  dodge: () => { combatProg.armDodge(); return 'ventana de esquiva abierta ' + combatProg.dodgeWindowOpen; },
  combo: (n = 100) => { combatProg.setCombo(n); return combatProg.debug(); },
  // --- Fase 5 (reliquias de partida y momentos de dios)
  relics, RELICS, godMoments, GOD_MOMENTS,
  relic: (id: string) => relics.take(id) ?? `cogida: ${id}`,
  oferta: (seed = 1) => relics.rollOffer(3, seed).map((r) => `${r.icon} ${r.name}`),
  god: (boss = 'zeus', phase = 2) => {
    const sc = game.scene.getScenes(true).find((s) => (s as unknown as { kiba?: unknown }).kiba) as unknown as { ctx: never; kiba: { x: number; y: number } } | undefined;
    if (!sc) return 'sin escena de juego';
    return godMoments.play(boss, phase, sc.kiba.x, sc.kiba.y, sc.ctx) ? `momento ${boss} fase ${phase}` : 'ese jefe/fase no tiene momento';
  },
  state: () => ({ build: loadout.describe(session.char), runtime: progression.debug(), combate: combatProg.debug(), reliquias: relics.debug(), momentos: godMoments.debug(), shards: loadout.shards }),
};

// Tuning en caliente desde la consola del navegador: __kiba.KIBA.speedX = 520, __kiba.ATTACKS.ATTACK_1.hitstop = 5 ...
(window as unknown as Record<string, unknown>).__kiba = { game, KIBA, FEEL, ATTACKS, bus, CHARACTERS, arcade, quality, COMBAT, session, audio, unlocks, difficulty };
// Ajuste en caliente del pad:  __mobile.cfg.buttonSize = 1.2 ; __mobile.apply()
(window as unknown as Record<string, unknown>).__mobile = {
  cfg: mobileControls,
  apply: () => { saveMobileCfg(); touchControls.layout(); },
  reset: () => { resetMobileCfg(); touchControls.layout(); },
  debug: (on = true) => { mobileControls.debug = on; saveMobileCfg(); touchControls.layout(); },
  mount: () => { touchControls.mount(); touchControls.show(); bus.touch = true; },
  unmount: () => { touchControls.destroy(); bus.touch = false; },
  input: touchInput,
  insets,
  env: { native: isNativeApp(), platform: nativePlatform(), touch: bus.touch },
};
