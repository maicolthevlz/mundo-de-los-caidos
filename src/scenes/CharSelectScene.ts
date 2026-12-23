import Phaser from 'phaser';
import { interfaceTexture, portraitTexture, queueInterfaceImages, THEMES, themeHex } from '../ui/InterfaceArt';
import type { CharId } from '../config/characters';
import { GAME_W, GAME_H } from '../config/gameConfig';
import { CHARACTERS } from '../config/characters';
import { FrameDef } from '../config/kibaFrames';
import { audio } from '../core/audioHooks';
import { CHAR_INFO, CharInfo, charPlayable } from '../data/characters.info';
import { flow, session, startLevel } from '../flow/session';
import { body, imp, placeFrame, UI } from '../ui/ArcadeUI';
import { CityBackdrop } from '../ui/CityBackdrop';
import { registerSceneBack } from '../mobile/backNav';
import { MOBILE_HERO_PREVIEWS } from '../mobile/combatAssets';

const STAT_LABEL: [keyof CharInfo['stats'], string][] = [['vel', 'VELOCIDAD'], ['fuerza', 'FUERZA'], ['alcance', 'ALCANCE'], ['control', 'CONTROL']];
const FEET_X = 1010, FEET_Y = 905;

/**
 * SELECCIÓN DE PERSONAJE: tarjetas con retrato, vista previa en idle a ESCALA OFICIAL (la misma que el juego),
 * nombre, descripción, estrellas de estadísticas, estilo de combate y slot bloqueado (BRANN / futuros).
 */
export class CharSelectScene extends Phaser.Scene {
  private bg!: CityBackdrop;
  private sel = 0;
  private frames!: Record<string, FrameDef>;
  private cards: { box: Phaser.GameObjects.Rectangle; frame: Phaser.GameObjects.Rectangle; name: Phaser.GameObjects.Text; sub: Phaser.GameObjects.Text; port?: Phaser.GameObjects.Image }[] = [];
  private preview!: Phaser.GameObjects.Image;
  private shadow!: Phaser.GameObjects.Ellipse;
  private spot!: Phaser.GameObjects.Image;
  private lock!: Phaser.GameObjects.Text;
  private nameT!: Phaser.GameObjects.Text; private titleT!: Phaser.GameObjects.Text; private descT!: Phaser.GameObjects.Text; private styleT!: Phaser.GameObjects.Text;
  private stars: Phaser.GameObjects.Star[][] = [];
  private confirmT!: Phaser.GameObjects.Text;
  private idleT = 0; private idleI = 0;
  private busy = false;
  private pad = { l: false, r: false, a: false, b: false };

  constructor() { super('CharSelect'); }

  preload(): void {
    this.registry.get(MOBILE_HERO_PREVIEWS)?.(this);
    queueInterfaceImages(this, ['locked', ...CHAR_INFO.filter(charPlayable).map(char => 'portrait-' + char.id.toLowerCase())]);
  }

  create(): void {
    audio.music('select'); audio.ambient('menu');
    flow.busy = false; this.busy = false;
    this.cards = [];
    this.stars = [];
    this.frames = this.registry.get('frames') as Record<string, FrameDef>;
    this.cameras.main.fadeIn(350, 0, 0, 0);
    this.bg = new CityBackdrop(this, { dim: 0.5, lamp: false });
    this.add.image(0, 0, interfaceTexture('sanctuary')).setOrigin(0).setDisplaySize(GAME_W, GAME_H).setDepth(700).setAlpha(.82);
    this.sel = Math.max(0, CHAR_INFO.findIndex((c) => c.id === session.char));
    this.add.text(90, 62, 'SELECCIÓN DE PERSONAJE', imp(64, UI.bone, 8, 3)).setDepth(1000);
    this.add.rectangle(94, 140, 560, 5, UI.red).setOrigin(0).setDepth(1000);

    // --- tarjetas
    CHAR_INFO.forEach((c, i) => {
      const compact=CHAR_INFO.length>3,h=compact?138:190,size=compact?96:142;
      const y = 172 + i * (compact ? 147 : 220), x = 90;
      this.add.image(x + 250, y + h / 2, interfaceTexture('plaque')).setDisplaySize(515, h + 9).setDepth(999).setTint(THEMES[c.id].accent);
      const box = this.add.rectangle(x, y, 500, h, 0x07080d, 0.72).setOrigin(0).setDepth(1000);
      const frame = this.add.rectangle(x, y, 500, h).setOrigin(0).setStrokeStyle(4, UI.dim).setDepth(1001);
      const name = this.add.text(x + (compact?150:210), y + (compact?22:40), c.name, imp(compact?40:60, UI.steelHex, 6, 2)).setDepth(1001);
      const sub = this.add.text(x + (compact?152:212), y + (compact?86:118), charPlayable(c) ? c.title : 'BLOQUEADO', body(compact?15:19, UI.dimHex)).setDepth(1001);
      let port: Phaser.GameObjects.Image | undefined;
      if (charPlayable(c)) {
        this.add.rectangle(x + 24, y + 20, size, size, 0x000000, 0.8).setOrigin(0).setStrokeStyle(3, c.accent, 0.8).setDepth(1001);
        port = this.add.image(x + 24 + size / 2, y + 20 + size / 2, portraitTexture(c.id)).setDepth(1002).setDisplaySize(size - 5, size - 5);
      } else {
        this.add.rectangle(x + 24, y + 20, size, size, 0x000000, 0.8).setOrigin(0).setStrokeStyle(3, UI.dim, 0.8).setDepth(1001);
        this.add.image(x + 24 + size / 2, y + 20 + size / 2, interfaceTexture('locked')).setDisplaySize(size * .56, size * .56).setDepth(1002);
      }
      const hit = this.add.rectangle(x, y, 500, h, 0xffffff, 0.001).setOrigin(0).setDepth(1003).setInteractive({ useHandCursor: true });
      hit.on('pointerover', () => this.choose(i)); hit.on('pointerdown', () => { this.choose(i); this.confirm(); });
      this.cards.push({ box, frame, name, sub, port });
    });

    // --- escenario de la vista previa
    this.spot = this.add.image(FEET_X, FEET_Y - 20, 'fx_glow').setDisplaySize(900, 260).setTint(0xff8a40).setAlpha(0.32).setBlendMode(Phaser.BlendModes.ADD).setDepth(800);
    this.shadow = this.add.ellipse(FEET_X, FEET_Y + 4, 330, 46, 0x000000, 0.6).setDepth(801);
    this.preview = this.add.image(FEET_X, FEET_Y, 'shadow').setDepth(900);
    this.lock = this.add.text(FEET_X, FEET_Y - 260, '?', imp(380, '#15161d', 0)).setOrigin(0.5).setDepth(900).setVisible(false);

    // --- panel de datos
    const px = 1370;
    this.add.rectangle(px - 30, 190, 540, 760, 0x07080d, 0.72).setOrigin(0).setStrokeStyle(3, UI.dim, 0.9).setDepth(1000);
    this.nameT = this.add.text(px, 214, '', imp(96, UI.bone, 8, 3)).setDepth(1001);
    this.titleT = this.add.text(px + 4, 322, '', imp(26, UI.emberHex, 3, 3)).setDepth(1001);
    this.descT = this.add.text(px + 2, 378, '', { ...body(21, '#c4c9d6'), wordWrap: { width: 480 } }).setDepth(1001);
    STAT_LABEL.forEach(([, label], r) => {
      const y = 625 + r * 52;
      this.add.text(px + 2, y, label, imp(26, UI.steelHex, 3, 2)).setOrigin(0, 0.5).setDepth(1001);
      const row: Phaser.GameObjects.Star[] = [];
      for (let k = 0; k < 5; k++) row.push(this.add.star(px + 240 + k * 50, y, 5, 8, 20, UI.dim).setDepth(1001));
      this.stars.push(row);
    });
    this.add.text(px + 2, 840, 'ESTILO', body(17, UI.dimHex)).setDepth(1001);
    this.styleT = this.add.text(px + 2, 864, '', { ...body(19, UI.goldHex), wordWrap: { width: 490 } }).setDepth(1001);
    this.confirmT = this.add.text(GAME_W - 96, GAME_H - 56, '', imp(38, UI.bone, 5, 3)).setOrigin(1, 0.5).setDepth(1002);
    this.add.text(90, GAME_H - 56, '←→ ↑↓ elegir   ·   ENTER confirmar   ·   ESC volver', body(20, UI.steelHex)).setOrigin(0, 0.5).setDepth(1002);
    this.tweens.add({ targets: this.confirmT, alpha: { from: 0.55, to: 1 }, duration: 800, yoyo: true, repeat: -1 });

    const kb = this.input.keyboard!;
    for (const k of ['LEFT', 'A', 'UP', 'W']) kb.on('keydown-' + k, () => this.step(-1));
    for (const k of ['RIGHT', 'D', 'DOWN', 'S']) kb.on('keydown-' + k, () => this.step(1));
    for (const k of ['ENTER', 'SPACE', 'J', 'Z']) kb.on('keydown-' + k, () => this.confirm());
    for (const k of ['ESC', 'BACKSPACE']) kb.on('keydown-' + k, () => this.back());
    registerSceneBack(this, () => { this.back(); return true; });
    this.applyInfo(true);
  }

  private step(d: number): void { this.choose((this.sel + d + CHAR_INFO.length) % CHAR_INFO.length); }
  private choose(i: number): void {
    if (this.busy || i === this.sel) return;
    this.sel = i; audio.play('menuMove');
    this.applyInfo(false);
  }

  private applyInfo(instant: boolean): void {
    const c = CHAR_INFO[this.sel];
    this.cards.forEach((card, i) => {
      const on = i === this.sel, a = CHAR_INFO[i].accent;
      card.frame.setStrokeStyle(on ? 6 : 4, on ? a : UI.dim);
      card.box.setFillStyle(on ? 0x10121a : 0x07080d, on ? 0.9 : 0.72);
      card.name.setColor(on ? UI.bone : UI.steelHex);
      card.sub.setColor(on ? UI.emberHex : UI.dimHex);
      this.tweens.add({ targets: [card.box, card.frame, card.name, card.sub], x: (v: number) => v, duration: 0 });
      card.port?.setAlpha(on ? 1 : 0.55);
    });
    this.nameT.setText(c.name); this.titleT.setText(c.title).setColor(themeHex(THEMES[c.id].accent)); this.descT.setText(c.desc); this.styleT.setText(c.style);
    this.confirmT.setText(charPlayable(c) ? 'ENTER ▶ CONFIRMAR' : 'NO DISPONIBLE');
    this.confirmT.setColor(charPlayable(c) ? UI.bone : UI.dimHex);
    STAT_LABEL.forEach(([key], r) => {
      for (let k = 0; k < 5; k++) {
        const on = k < c.stats[key];
        this.stars[r][k].setFillStyle(charPlayable(c) ? (on ? UI.gold : 0x2a2d38) : 0x1c1e26);
        if (!instant && on) this.tweens.add({ targets: this.stars[r][k], alpha: { from: 0.2, to: 1 }, duration: 160, delay: k * 50 });
      }
    });
    this.spot.setTint(c.accent === UI.dim ? 0x444455 : c.id === 'KIBA' ? 0x5fa8ff : c.id === 'BRANN' ? 0xe0a04a : 0xff6a30);
    this.preview.setTint(c.id === 'BRANN' ? 0xf0c8a0 : 0xffffff);
    // transición de la vista previa: deslizamiento + fundido (sin tocar la escala del personaje)
    const show = () => {
      this.idleI = 0; this.idleT = 0;
      this.lock.setVisible(!charPlayable(c));
      this.preview.setVisible(charPlayable(c)); this.shadow.setVisible(charPlayable(c));
      if (charPlayable(c)) this.drawIdle();
    };
    if (instant) { show(); return; }
    this.tweens.killTweensOf(this.preview);
    this.tweens.add({ targets: this.preview, alpha: 0, x: FEET_X - 50, duration: 120, onComplete: () => {
      show(); this.preview.x = FEET_X + 60; this.preview.alpha = 0;
      this.tweens.add({ targets: this.preview, alpha: 1, x: FEET_X, duration: 240, ease: 'Cubic.easeOut' });
    } });
    const fl = this.add.rectangle(0, 0, GAME_W, GAME_H, c.accent, 0.22).setOrigin(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(950);
    this.tweens.add({ targets: fl, alpha: 0, duration: 320, onComplete: () => fl.destroy() });
  }

  private drawIdle(): void {
    const c = CHAR_INFO[this.sel]; if (!charPlayable(c)) return;
    const cfg = CHARACTERS[c.id as CharId];
    const id = cfg.idle.frames[this.idleI % cfg.idle.frames.length];
    placeFrame(this.preview, this.frames[id], this.preview.x === 0 ? FEET_X : this.preview.x, FEET_Y);
  }

  private confirm(): void {
    const c = CHAR_INFO[this.sel];
    if (this.busy) return;
    if (!charPlayable(c)) { audio.play('menuBack'); this.cameras.main.shake(120, 0.004); return; }
    this.busy = true; audio.play('menuConfirm');
    session.char = c.id as CharId; session.viaMenu = true; const lv = session.mode === 'STAGE' ? session.level : startLevel();
    const f = this.add.rectangle(0, 0, GAME_W, GAME_H, 0xffffff, 0.35).setOrigin(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(2000);
    this.tweens.add({ targets: f, alpha: 0, duration: 500, onComplete: () => f.destroy() });
    this.tweens.add({ targets: this.cards[this.sel].frame, alpha: { from: 0.2, to: 1 }, duration: 90, repeat: 3 });
    this.time.delayedCall(520, () => { this.busy = false; flow.go(this, 'Story', { id: `level${lv}` }, 420); });
  }
  private back(): void { if (this.busy) return; audio.play('menuBack'); this.busy = true; this.time.delayedCall(60, () => { this.busy = false; flow.go(this, session.mode === 'STAGE' ? 'StageSelect' : 'Menu', undefined, 260); }); }

  update(t: number, dt: number): void {
    this.bg.update(t, dt);
    const c = CHAR_INFO[this.sel];
    if (charPlayable(c)) {
      const cfg = CHARACTERS[c.id as CharId];
      this.idleT += dt / (1000 / 60);
      const dur = cfg.idle.durations[this.idleI % cfg.idle.frames.length];
      if (this.idleT >= dur) { this.idleT -= dur; this.idleI = (this.idleI + 1) % cfg.idle.frames.length; }
      this.drawIdle();
    }
    this.spot.setAlpha(0.28 + 0.06 * Math.sin(t * 0.002));
    const p = this.input.gamepad?.gamepads.find((g) => g && g.connected);
    if (p) {
      const l = p.left || p.leftStick.x < -0.5 || p.up, r = p.right || p.leftStick.x > 0.5 || p.down;
      if (l && !this.pad.l) this.step(-1);
      if (r && !this.pad.r) this.step(1);
      if (p.A && !this.pad.a) this.confirm();
      if (p.B && !this.pad.b) this.back();
      this.pad = { l, r, a: p.A, b: p.B };
    }
  }
}
