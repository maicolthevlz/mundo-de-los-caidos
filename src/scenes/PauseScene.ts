import Phaser from 'phaser';
import { GAME_H, GAME_W } from '../config/gameConfig';
import { audio } from '../core/audioHooks';
import { flow, session } from '../flow/session';
import { body, imp, MenuList, UI } from '../ui/ArcadeUI';
import { bus } from '../ui/debugBus';
import { registerSceneBack } from '../mobile/backNav';
import { touchControls } from '../mobile/TouchControls';
import { mobileControls, saveMobileCfg } from '../mobile/mobileConfig';
import { useTouchControls } from '../mobile/device';
import { haptic } from '../mobile/haptics';

export interface PauseData { from: string; page?: 'main' | 'controls' | 'audio' }

const pct = (v: number) => `${Math.round(v * 100)}%`;
/** Siguiente valor de una lista cíclica (el más cercano al actual como origen). */
function cycle(list: number[], cur: number): number {
  let best = 0, d = 1e9;
  list.forEach((v, i) => { const k = Math.abs(v - cur); if (k < d) { d = k; best = i; } });
  return list[(best + 1) % list.length];
}

/**
 * PAUSA real (antes ESC saltaba directo al menú y se perdía la partida).
 * Congela la escena de mundo y la del HUD, y ofrece reanudar, ajustar los
 * controles táctiles, reiniciar el nivel o salir al menú.
 * Entradas: botón ⏸ del pad · tecla ESC · botón BACK de Android.
 */
export class PauseScene extends Phaser.Scene {
  private menu!: MenuList;
  private from = 'Level';
  private page: 'main' | 'controls' | 'audio' = 'main';

  constructor() { super('Pause'); }

  create(data: PauseData): void {
    this.from = data?.from ?? 'Level';
    this.page = data?.page ?? 'main';
    const touch = useTouchControls();

    this.add.rectangle(0, 0, GAME_W, GAME_H, 0x04050a, 0.74).setOrigin(0).setDepth(900);
    this.add.rectangle(GAME_W / 2, 150, 760, 6, UI.red).setDepth(1001);
    this.add.text(GAME_W / 2, 100, this.page === 'controls' ? 'CONTROLES' : this.page === 'audio' ? 'SONIDO' : 'PAUSA', imp(84, UI.bone, 9, 6)).setOrigin(0.5).setDepth(1001);

    if (touch && this.page === 'controls') touchControls.show();
    else touchControls.hide();
    touchControls.setOnPause(null);

    if (this.page === 'audio') this.buildAudio();
    else if (this.page === 'controls') this.buildControls(touch);
    else this.buildMain(touch);

    this.add.text(GAME_W / 2, GAME_H - 54, touch ? 'Toca una opción  ·  BACK reanuda' : 'ESC / ↑↓ + ENTER', body(20, UI.steelHex)).setOrigin(0.5).setDepth(1001);
    registerSceneBack(this, () => { if (this.page !== 'main') this.openPage('main'); else this.resume(); return true; });
  }

  // ------------------------------------------------------------------ páginas
  private buildMain(touch: boolean): void {
    const items = [
      { label: 'CONTINUAR', onSelect: () => this.resume() },
      { label: 'SONIDO Y MÚSICA', onSelect: () => this.openPage('audio') },
      ...(touch ? [{ label: 'CONTROLES TÁCTILES', sub: 'tamaño · opacidad · vibración', onSelect: () => this.openPage('controls') }] : []),
      { label: 'REINICIAR NIVEL', sub: 'se pierde el progreso del nivel', onSelect: () => this.restartLevel() },
      { label: 'MENÚ PRINCIPAL', onSelect: () => this.toMenu() },
    ];
    this.menu = new MenuList(this, GAME_W / 2 - 360, 330, items, { size: 54, gap: 104, width: 720, onBack: () => this.resume() });
  }

  private buildControls(touch: boolean): void {
    const c = mobileControls;
    const L = () => [
      `OPACIDAD:  ${pct(c.opacity)}`,
      `TAMAÑO:  ${pct(c.scale)}`,
      `JOYSTICK:  ${c.floatingJoystick ? 'FLOTANTE' : 'FIJO'}`,
      `VIBRACIÓN:  ${c.haptics ? 'SÍ' : 'NO'}`,
      `BOTÓN AGARRE:  ${c.showGrab ? 'SÍ' : 'NO'}`,
      `DEPURAR PAD:  ${c.debug ? 'SÍ' : 'NO'}`,
    ];
    const apply = (i: number): void => {
      saveMobileCfg();
      touchControls.layout();
      this.menu.setLabel(i, L()[i]);
    };
    const items = [
      { label: L()[0], onSelect: () => { c.opacity = cycle([0.35, 0.45, 0.55, 0.65, 0.8, 1], c.opacity); apply(0); } },
      { label: L()[1], onSelect: () => { c.scale = cycle([0.8, 0.9, 1, 1.1, 1.25, 1.4], c.scale); apply(1); } },
      { label: L()[2], onSelect: () => { c.floatingJoystick = !c.floatingJoystick; apply(2); } },
      { label: L()[3], onSelect: () => { c.haptics = !c.haptics; if (c.haptics) haptic('heavy'); apply(3); } },
      { label: L()[4], onSelect: () => { c.showGrab = !c.showGrab; apply(4); } },
      { label: L()[5], onSelect: () => { c.debug = !c.debug; apply(5); } },
      { label: 'VOLVER', onSelect: () => this.openPage('main') },
    ];
    this.menu = new MenuList(this, GAME_W / 2 - 430, 250, items, { size: 42, gap: 82, width: 860, onBack: () => this.openPage('main') });
    this.add.text(GAME_W / 2, GAME_H - 96, touch ? 'El pad sigue en pantalla: los cambios se ven al instante.' : 'Sin pantalla táctil detectada.', body(20, UI.dimHex)).setOrigin(0.5).setDepth(1001);
  }

  private buildAudio(): void {
    const labels = () => [`SONIDO: ${audio.muted ? 'NO' : 'SÍ'}`, ...(['master','music','effects'] as const).map((c,i) => `${['GENERAL','MÚSICA','EFECTOS'][i]}: ${pct(audio.volumes[c])}`)];
    const channels = ['master','music','effects'] as const;
    this.menu = new MenuList(this, GAME_W / 2, 330, [
      { label: labels()[0], onSelect: () => { audio.muted = !audio.muted; this.menu.setLabel(0,labels()[0]); } },
      ...channels.map((c,i) => ({ label: labels()[i+1], onSelect: () => { audio.setVolume(c,cycle([0,.25,.5,.75,1],audio.volumes[c])); this.menu.setLabel(i+1,labels()[i+1]); } })),
      { label:'VOLVER',onSelect:()=>this.openPage('main') },
    ],{size:46,gap:90,width:780,align:'center',onBack:()=>this.openPage('main')});
  }

  private openPage(page: 'main' | 'controls' | 'audio'): void {
    this.menu.lock();
    audio.play('menuConfirm');
    this.scene.restart({ from: this.from, page } satisfies PauseData);
  }

  // ------------------------------------------------------------------ salidas
  private resume(): void {
    this.menu.lock();
    audio.play('menuBack');
    const world = this.scene.get(this.from) as Phaser.Scene & { onResumed?: () => void };
    this.scene.resume(this.from);
    if (this.scene.isPaused('UI')) this.scene.resume('UI');
    world?.onResumed?.();
    this.scene.stop();
  }

  private restartLevel(): void {
    audio.setPaused(false);
    this.menu.lock();
    session.checkpoint = null; session.carry = null;
    bus.gameOver = null; bus.results = null; bus.boss = null; bus.bossIntro = null;
    this.scene.resume(this.from);
    if (this.scene.isPaused('UI')) this.scene.resume('UI');
    this.scene.stop();
    this.scene.get(this.from).scene.restart();
  }

  private toMenu(): void {
    audio.setPaused(false);
    this.menu.lock();
    bus.gameOver = null; bus.results = null; bus.boss = null; bus.bossIntro = null;
    session.checkpoint = null; session.carry = null;
    const from = this.from;
    this.scene.resume(from);
    if (this.scene.isPaused('UI')) this.scene.resume('UI');
    this.scene.stop();
    flow.busy = false;
    flow.go(this.scene.get(from), 'Menu', undefined, 320);
  }

  update(): void { this.menu?.update(); }
}
