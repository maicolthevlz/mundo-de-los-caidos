import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../config/gameConfig';
import { audio } from '../core/audioHooks';
import { flow } from '../flow/session';
import { body, imp, makeLogo, UI } from '../ui/ArcadeUI';

/** SPLASH: tarjeta de estudio + logo con golpe de sonido. Cualquier tecla/clic pasa al menú (y desbloquea el audio). */
export class SplashScene extends Phaser.Scene {
  private done = false;
  constructor() { super('Splash'); }

  create(): void {
    this.done = false;
    this.cameras.main.setBackgroundColor(0x050509).fadeIn(500, 0, 0, 0);
    const cx = GAME_W / 2, cy = GAME_H / 2;
    const studio = this.add.text(cx, cy, 'ESTUDIO  ·  PRESENTA', body(26, UI.steelHex)).setOrigin(0.5).setAlpha(0).setLetterSpacing(8);
    this.tweens.add({ targets: studio, alpha: 1, duration: 700, hold: 900, yoyo: true, ease: 'Sine.easeInOut' });
    const logo = makeLogo(this, cx, cy - 20, 1.25).setAlpha(0).setScale(1.12);
    const prompt = this.add.text(cx, cy + 300, 'PULSA CUALQUIER TECLA', imp(30, UI.steelHex, 4, 4)).setOrigin(0.5).setAlpha(0);
    this.time.delayedCall(2300, () => {
      audio.play('logoHit');
      this.tweens.add({ targets: logo, alpha: 1, scale: 1, duration: 520, ease: 'Cubic.easeOut' });
      this.cameras.main.shake(260, 0.004);
      const f = this.add.rectangle(0, 0, GAME_W, GAME_H, 0xff7a30, 0.5).setOrigin(0).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: f, alpha: 0, duration: 600, onComplete: () => f.destroy() });
    });
    this.time.delayedCall(3300, () => this.tweens.add({ targets: prompt, alpha: { from: 0.2, to: 1 }, duration: 900, yoyo: true, repeat: -1 }));
    const go = () => { if (this.done || this.time.now < 300) return; this.done = true; audio.play('menuConfirm'); flow.go(this, 'Menu', undefined, 300); };
    this.input.keyboard!.once('keydown', go);
    this.input.once('pointerdown', go);
    this.time.delayedCall(7500, go);
  }
}
