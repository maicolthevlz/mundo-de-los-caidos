import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../config/gameConfig';
import { CREDITS } from '../data/lore.es';
import { audio } from '../core/audioHooks';
import { flow, session } from '../flow/session';
import { body, imp, makeLogo, UI } from '../ui/ArcadeUI';
import { CityBackdrop } from '../ui/CityBackdrop';
import { registerSceneBack } from '../mobile/backNav';

/** CRÉDITOS: texto desplazándose sobre el fondo (datos en data/lore.es.ts). ESC / ENTER vuelve. */
export class CreditsScene extends Phaser.Scene {
  private bg!: CityBackdrop; private roll!: Phaser.GameObjects.Container; private out = false; private total = 0;
  constructor() { super('Credits'); }
  create(): void {
    audio.music('credits'); audio.ambient('menu');
    flow.busy = false; this.out = false;
    this.cameras.main.fadeIn(400, 0, 0, 0);
    this.bg = new CityBackdrop(this, { dim: 0.6, lamp: false });
    this.roll = this.add.container(GAME_W / 2, GAME_H + 40).setDepth(1000);
    let y = 0;
    this.roll.add(makeLogo(this, 0, y, 0.7)); y += 260;
    for (const blk of CREDITS) {
      this.roll.add(this.add.text(0, y, blk.head, imp(40, UI.emberHex, 5, 5)).setOrigin(0.5, 0)); y += 66;
      for (const l of blk.lines) { this.roll.add(this.add.text(0, y, l, body(28, '#d0d4de')).setOrigin(0.5, 0)); y += 46; }
      y += 70;
    }
    this.add.text(GAME_W - 50, GAME_H - 46, 'ESC volver', body(20, UI.steelHex)).setOrigin(1, 0.5).setDepth(1001);
    const exit = () => { if (this.out) return; this.out = true; audio.play('menuBack'); flow.go(this, this.next(), undefined, 260); };
    for (const k of ['ESC', 'ENTER', 'SPACE', 'BACKSPACE']) this.input.keyboard!.on('keydown-' + k, exit);
    this.input.on('pointerdown', exit);
    registerSceneBack(this, () => { exit(); return true; });
    this.total = y;
  }
  update(t: number, dt: number): void {
    this.bg.update(t, dt);
    this.roll.y -= 64 * dt / 1000;
    if (this.roll.y < -this.total - 120 && !this.out) { this.out = true; flow.go(this, this.next(), undefined, 600); }
  }
  /** Si los créditos son el cierre de la campaña (vienen del nivel final), pasa a CAMPAIGN CLEAR. */
  private next(): string { const c = session.mode === 'CAMPAIGN' && session.campaign.ranks.length >= 3 && session.campaignEnding; session.campaignEnding = false; return c ? 'CampaignClear' : 'Menu'; }
}
