import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../config/gameConfig';
import { audio } from '../core/audioHooks';
import { unlocks } from '../arcade/unlocks';
import { difficulty, DIFFS, DiffId } from '../arcade/difficulty';
import { flow, LEVELS, session } from '../flow/session';
import { body, imp, makeLogo, MenuList, UI } from '../ui/ArcadeUI';
import { CityBackdrop } from '../ui/CityBackdrop';
import { registerSceneBack } from '../mobile/backNav';

/** STAGE SELECT: se desbloquea al terminar la campaña. Elegir nivel → personaje → jugar. No toca el progreso principal. */
const SLOTS: { id: number; name: string }[] = [
  { id: 1, name: 'CALLE DE CENIZA' }, { id: 2, name: 'TIERRAS DE LA TORMENTA' }, { id: 3, name: 'OLIMPO CAÍDO' },
  { id: 4, name: 'INFIERNO DEL YOMI' }, { id: 5, name: 'EL TRONO DEL FIN' }, { id: 6, name: 'EL ORIGEN ROTO' },
];
export class StageSelectScene extends Phaser.Scene {
  private bg!: CityBackdrop; private menu!: MenuList;
  constructor() { super('StageSelect'); }
  create(): void {
    flow.busy = false;
    this.cameras.main.fadeIn(300, 0, 0, 0);
    audio.ambient('menu'); audio.music('menu');
    this.bg = new CityBackdrop(this, { dim: 0.5, lamp: false });
    makeLogo(this, GAME_W / 2, 130, 0.45);
    this.add.text(GAME_W / 2, 250, 'STAGE SELECT', imp(66, UI.bone, 8, 4)).setOrigin(0.5).setDepth(1000);
    const best = unlocks.data.bestRank;
    const items = SLOTS.map((s) => {
      const exists = LEVELS.some((l) => l.id === s.id);
      return {
        label: `${s.id}  ${s.name}`, disabled: !exists,
        sub: exists ? (best[s.id] ? `MEJOR RANGO ${best[s.id]}` : 'SIN RANGO') : 'PRÓXIMAMENTE',
        onSelect: () => this.pick(s.id),
      };
    });
    items.push({ label: `DIFICULTAD:  ${DIFFS[difficulty.id].label}`, sub: '', disabled: false, onSelect: () => { this.cycleDiff(); } });
    items.push({ label: 'VOLVER', sub: '', disabled: false, onSelect: () => { this.menu.lock(); flow.go(this, 'Menu', undefined, 260); } });
    this.menu = new MenuList(this, GAME_W / 2 - 480, 360, items, { size: 40, gap: 66, width: 960, onBack: () => { this.menu.lock(); flow.go(this, 'Menu', undefined, 260); } });
    registerSceneBack(this, () => { this.menu.lock(); flow.go(this, 'Menu', undefined, 260); return true; });
    this.add.text(GAME_W / 2, GAME_H - 80, 'Modo práctica: no cambia tu progreso de campaña. Tus rangos y récords sí se guardan.', body(20, UI.steelHex)).setOrigin(0.5).setDepth(1000);
  }
  private cycleDiff(): void {
    const order: DiffId[] = ['NORMAL', 'HARD', ...(unlocks.maniac ? ['MANIAC' as DiffId] : [])];
    difficulty.set(order[(order.indexOf(difficulty.id) + 1) % order.length]);
    this.menu.setLabel(SLOTS.length, `DIFICULTAD:  ${DIFFS[difficulty.id].label}`);
  }
  private pick(id: number): void {
    this.menu.lock(); session.mode = 'STAGE'; session.level = id;
    flow.go(this, 'CharSelect', undefined, 300);
  }
  update(t: number, dt: number): void { this.bg.update(t, dt); this.menu.update(); }
}
