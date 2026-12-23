import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../config/gameConfig';
import { arcade, ArcadeState, ARCADE } from '../arcade/ArcadeState';
import { unlocks } from '../arcade/unlocks';
import { difficulty } from '../arcade/difficulty';
import { loadout } from '../progression/loadout';
import { blessingById, markById } from '../progression/data';
import { audio } from '../core/audioHooks';
import { CHAR_INFO } from '../data/characters.info';
import { flow, session } from '../flow/session';
import { body, imp, UI } from '../ui/ArcadeUI';
import { CityBackdrop } from '../ui/CityBackdrop';
import { registerSceneBack } from '../mobile/backNav';

const RANKS = ['D', 'C', 'B', 'A', 'S'];
const fmtTime = (s: number) => `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** CAMPAIGN CLEAR: tiempo total, score total, jefes derrotados, rango medio y personaje. Tras ella se abre STAGE SELECT (y MANIAC). */
export class CampaignClearScene extends Phaser.Scene {
  private bg!: CityBackdrop; private t = 0; private out = false;
  constructor() { super('CampaignClear'); }
  create(): void {
    flow.busy = false; this.t = 0; this.out = false;
    const c = session.campaign;
    const first = unlocks.campaignCleared();
    const avg = c.ranks.length ? RANKS[Math.round(c.ranks.reduce((a, r) => a + RANKS.indexOf(r), 0) / c.ranks.length)] : 'D';
    this.cameras.main.fadeIn(600, 0, 0, 0);
    audio.ambient('menu');
    audio.music('results'); audio.play('victory');
    this.bg = new CityBackdrop(this, { dim: 0.55, lamp: false });
    const t = this.add.text(GAME_W / 2, 150, 'CAMPAIGN CLEAR', imp(120, UI.goldHex, 12, 6)).setOrigin(0.5).setDepth(1000).setAlpha(0).setScale(2);
    this.tweens.add({ targets: t, alpha: 1, scale: 1, duration: 500, ease: 'Back.easeOut', onStart: () => audio.play('logoHit') });
    // Resumen completo de la partida (sección "CAMPAIGN CLEAR" del encargo).
    const marca = loadout.for(c.char).mark;
    const bendiciones = loadout.for(c.char).blessings;
    const rows: [string, string][] = [
      ['TIEMPO TOTAL', fmtTime(c.secs)], ['SCORE TOTAL', ArcadeState.fmt(c.score)],
      ['ENEMIGOS DERROTADOS', String(c.kills)],
      ['COMBO MÁXIMO', String(arcade.bestCombo)],
      ['MUERTES', String(Math.max(0, ARCADE.lives - arcade.lives + arcade.continues * ARCADE.lives))],
      ['DIFICULTAD', difficulty.id],
      ['JEFES DERROTADOS', `${c.bosses.length}  ${c.bosses.map((b) => b.toUpperCase()).join(' · ')}`],
      ['MARCA', marca ? markById(marca)?.name ?? marca : '—'],
      ['BENDICIONES', bendiciones.length ? bendiciones.map((b) => blessingById(b)?.name ?? b).join(' + ') : '—'],
      ['RANGO MEDIO', avg], ['PERSONAJE', CHAR_INFO.find((x) => x.id === c.char)?.name ?? c.char],
    ];
    const RANGO = rows.findIndex(([l]) => l === 'RANGO MEDIO');
    // Con 11 filas el paso de 96 px se salía de pantalla: se reparte el alto real.
    const step = Math.min(96, (GAME_H - 560) / rows.length);
    rows.forEach(([l, v], i) => {
      const y = 300 + i * step;
      const destacada = i === RANGO;
      const a = this.add.text(GAME_W / 2 - 520, y, l, imp(34, UI.steelHex, 5, 3)).setDepth(1000).setAlpha(0);
      const b = this.add.text(GAME_W / 2 + 520, y, v, imp(destacada ? 64 : 40, destacada ? UI.goldHex : UI.bone, 6, 2)).setOrigin(1, 0.5).setDepth(1000).setAlpha(0);
      this.tweens.add({ targets: [a, b], alpha: 1, delay: 700 + i * 230, duration: 220, onStart: () => audio.play('menuMove') });
    });
    const extra = first ? '\nCRÉDITOS DESBLOQUEADOS' : '';
    const un = this.add.text(GAME_W / 2, GAME_H - 170, (first ? '¡STAGE SELECT DESBLOQUEADO!\nDIFICULTAD MANIAC DESBLOQUEADA' : 'STAGE SELECT Y MANIAC YA DISPONIBLES') + extra, imp(34, UI.emberHex, 5, 3)).setOrigin(0.5).setDepth(1000).setAlpha(0).setAlign('center');
    this.tweens.add({ targets: un, alpha: 1, delay: 700 + rows.length * 230 + 200, duration: 300, yoyo: false });
    this.add.text(GAME_W / 2, GAME_H - 80, 'ENTER  continuar', body(24, UI.steelHex)).setOrigin(0.5).setDepth(1000);
    const exit = () => { if (this.out || this.t < 1500) return; this.out = true; audio.play('menuConfirm'); flow.go(this, 'Menu', undefined, 500); };
    for (const k of ['ENTER', 'SPACE', 'ESC']) this.input.keyboard!.on('keydown-' + k, exit);
    this.input.on('pointerdown', exit);
    registerSceneBack(this, () => { exit(); return true; });
  }
  update(t: number, dt: number): void { this.t += dt; this.bg.update(t, dt); }
}
