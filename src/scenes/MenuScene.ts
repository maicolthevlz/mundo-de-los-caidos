import Phaser from 'phaser';
import { interfaceTexture, portraitTexture, THEMES } from '../ui/InterfaceArt';
import { GAME_W, GAME_H } from '../config/gameConfig';
import { arcade, ArcadeState } from '../arcade/ArcadeState';
import { audio } from '../core/audioHooks';
import { CHAR_INFO } from '../data/characters.info';
import { flow, session, startLevel } from '../flow/session';
import { unlocks } from '../arcade/unlocks';
import { difficulty, DIFFS, DiffId } from '../arcade/difficulty';
import { body, imp, makeLogo, MenuItem, MenuList, UI } from '../ui/ArcadeUI';
import { CityBackdrop } from '../ui/CityBackdrop';

/** MENÚ PRINCIPAL: fondo de ciudad animado + logo + lista de opciones. CONTINUAR queda deshabilitado (no hay guardado aún). */
export class MenuScene extends Phaser.Scene {
  private bg!: CityBackdrop;
  private menu!: MenuList;
  constructor() { super('Menu'); }

  create(): void {
    flow.busy = false;
    this.cameras.main.fadeIn(450, 0, 0, 0);
    audio.ambient('menu'); audio.music('menu');
    this.bg = new CityBackdrop(this, { dim: 0.12 });
    this.add.image(0, 0, interfaceTexture('sanctuary')).setOrigin(0).setDisplaySize(GAME_W, GAME_H).setAlpha(.86).setDepth(700);
    const portrait = this.add.image(1440, 591, portraitTexture(session.char)).setDisplaySize(790, 790).setAlpha(0).setDepth(750);
    this.add.image(1405, 569, interfaceTexture('halo')).setDisplaySize(820, 820).setTint(THEMES[session.char].accent).setAlpha(.25).setDepth(740);
    this.tweens.add({ targets: portrait, alpha: .85, x: { from: 1490, to: 1440 }, duration: 780, ease: 'Cubic.easeOut' });
    const logo = makeLogo(this, 560, 190, 0.78);
    logo.setAlpha(0).y += 20; this.tweens.add({ targets: logo, alpha: 1, y: 190, duration: 700, ease: 'Cubic.easeOut' });

    const charName = CHAR_INFO.find((c) => c.id === session.char)?.name ?? '';
    const items: MenuItem[] = [
      { label: 'JUGAR', sub: charName, onSelect: () => this.play() },
      { label: 'SELECCIÓN DE PERSONAJE', onSelect: () => { session.mode = 'CAMPAIGN'; this.go('CharSelect'); } },
      { label: `DIFICULTAD:  ${DIFFS[difficulty.id].label}`, sub: DIFFS[difficulty.id].sub.slice(0, 40), onSelect: () => this.cycleDiff() },
      { label: 'STAGE SELECT', sub: unlocks.stageSelect ? '' : 'TERMINA LA CAMPAÑA', disabled: !unlocks.stageSelect, onSelect: () => { session.mode = 'STAGE'; this.go('StageSelect'); } },
      { label: 'SANTUARIO', sub: 'marca · bendiciones · tienda', onSelect: () => this.go('Sanctuary') },
      { label: 'GALERÍA', onSelect: () => this.go('Gallery') },
      { label: 'OPCIONES', onSelect: () => this.go('Options') },
      // Los créditos NO se ven antes de terminar: enseñarlos antes destriparía
      // que después de Buda todavía queda juego.
      { label: 'CRÉDITOS', sub: unlocks.creditsAvailable ? '' : 'TERMINA LA CAMPAÑA', disabled: !unlocks.creditsAvailable, onSelect: () => this.go('Credits') },
    ];
    this.menu = new MenuList(this, 150, 440, items, { size: 42, gap: 68, width: 860 });
    this.menu.update();

    this.add.text(GAME_W - 50, GAME_H - 46, `HI-SCORE  ${ArcadeState.fmt(arcade.high)}`, imp(30, UI.goldHex, 4, 2)).setOrigin(1, 0.5).setDepth(1000);
    this.add.text(50, GAME_H - 46, '↑↓ elegir   ·   ENTER aceptar   ·   M silenciar   ·   F7 calidad', body(20, UI.steelHex)).setOrigin(0, 0.5).setDepth(1000);
    this.input.keyboard!.on('keydown-F7', () => { import('../config/quality').then((m) => m.quality.cycle()); });
  }

  private cycleDiff(): void {
    const order: DiffId[] = ['NORMAL', 'HARD', ...(unlocks.maniac ? ['MANIAC' as DiffId] : [])];
    difficulty.set(order[(order.indexOf(difficulty.id) + 1) % order.length]);
    this.menu.setLabel(2, `DIFICULTAD:  ${DIFFS[difficulty.id].label}`);
  }
  private go(key: string): void { this.menu.lock(); flow.go(this, key, undefined, 300); }
  private play(): void { session.mode = 'CAMPAIGN'; this.menu.lock(); flow.go(this, 'Story', { id: `level${startLevel()}` }, 420); }

  update(t: number, dt: number): void { this.bg.update(t, dt); this.menu.update(); }
}
