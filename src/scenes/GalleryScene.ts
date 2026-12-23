import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../config/gameConfig';
import { audio } from '../core/audioHooks';
import { unlocks } from '../arcade/unlocks';
import { GALLERY, GALLERY_CATS } from '../data/gallery';
import { flow } from '../flow/session';
import { body, imp, makeLogo, UI } from '../ui/ArcadeUI';
import { CityBackdrop } from '../ui/CityBackdrop';
import { registerSceneBack } from '../mobile/backNav';

/** GALERÍA: personajes, enemigos, jefes, escenarios e ilustraciones; se abren con el progreso. ←/→ categoría · ↑/↓ entrada · ESC volver. */
export class GalleryScene extends Phaser.Scene {
  private bg!: CityBackdrop; private cat = 0; private sel = 0;
  private tabs: Phaser.GameObjects.Text[] = []; private rows: Phaser.GameObjects.Text[] = [];
  private nameT!: Phaser.GameObjects.Text; private descT!: Phaser.GameObjects.Text; private cnt!: Phaser.GameObjects.Text; private card!: Phaser.GameObjects.Rectangle;
  constructor() { super('Gallery'); }
  private open(e: { need: string }): boolean { return e.need === 'secret:any' ? unlocks.data.secrets.length > 0 : unlocks.has(e.need); }
  create(): void {
    audio.music('menu'); audio.ambient('menu');
    flow.busy = false; this.cat = 0; this.sel = 0; this.tabs = []; this.rows = [];
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.bg = new CityBackdrop(this, { dim: 0.55, lamp: false });
    makeLogo(this, GAME_W / 2, 110, 0.4);
    this.add.text(GAME_W / 2, 215, 'GALERÍA', imp(60, UI.bone, 8, 4)).setOrigin(0.5).setDepth(1000);
    GALLERY_CATS.forEach((c, i) => this.tabs.push(this.add.text(160 + i * 340, 300, c, imp(30, UI.steelHex, 4, 2)).setDepth(1000)));
    for (let i = 0; i < 8; i++) this.rows.push(this.add.text(160, 380 + i * 62, '', imp(34, UI.steelHex, 5, 2)).setDepth(1000));
    this.card = this.add.rectangle(1180, 380, 600, 520, 0x07080d, 0.8).setOrigin(0).setStrokeStyle(4, UI.dim).setDepth(999);
    this.nameT = this.add.text(1210, 410, '', imp(42, UI.gold === undefined ? UI.goldHex : UI.goldHex, 5, 2)).setDepth(1000).setWordWrapWidth(540);
    this.descT = this.add.text(1210, 490, '', body(26, '#d0d4de')).setDepth(1000).setWordWrapWidth(540).setLineSpacing(8);
    this.cnt = this.add.text(GAME_W - 80, GAME_H - 60, '', imp(30, UI.goldHex, 4, 2)).setOrigin(1, 0.5).setDepth(1000);
    this.add.text(60, GAME_H - 60, '←→ categoría   ·   ↑↓ elegir   ·   ESC / BACK volver', body(20, UI.steelHex)).setDepth(1000);
    // --- táctil: pestañas y filas tocables + botón VOLVER (antes sólo había teclado)
    this.tabs.forEach((t, i) => {
      t.setInteractive({ useHandCursor: true }).on('pointerdown', () => { if (i !== this.cat) { this.cat = i; this.sel = 0; audio.play('menuMove'); this.draw(); } });
    });
    this.rows.forEach((r, i) => {
      r.setInteractive({ useHandCursor: true }).on('pointerdown', () => { if (i < this.list().length && i !== this.sel) { this.sel = i; audio.play('menuMove'); this.draw(); } });
    });
    this.add.text(GAME_W - 80, 296, '◀ VOLVER', imp(30, UI.emberHex, 4, 2)).setOrigin(1, 0).setDepth(1000)
      .setInteractive({ useHandCursor: true }).on('pointerdown', () => this.exit());
    const kb = this.input.keyboard!;
    for (const k of ['LEFT', 'A']) kb.on('keydown-' + k, () => this.mv(-1, 0));
    for (const k of ['RIGHT', 'D']) kb.on('keydown-' + k, () => this.mv(1, 0));
    for (const k of ['UP', 'W']) kb.on('keydown-' + k, () => this.mv(0, -1));
    for (const k of ['DOWN', 'S']) kb.on('keydown-' + k, () => this.mv(0, 1));
    for (const k of ['ESC', 'BACKSPACE']) kb.on('keydown-' + k, () => this.exit());
    registerSceneBack(this, () => { this.exit(); return true; });
    this.draw();
  }

  private exit(): void { audio.play('menuBack'); flow.go(this, 'Menu', undefined, 260); }
  private list() { return GALLERY.filter((g) => g.cat === GALLERY_CATS[this.cat]); }
  private mv(dc: number, ds: number): void {
    if (dc) { this.cat = (this.cat + dc + GALLERY_CATS.length) % GALLERY_CATS.length; this.sel = 0; }
    if (ds) { const n = this.list().length; this.sel = (this.sel + ds + n) % n; }
    audio.play('menuMove'); this.draw();
  }
  private draw(): void {
    this.tabs.forEach((t, i) => t.setColor(i === this.cat ? UI.emberHex : UI.steelHex).setScale(i === this.cat ? 1.12 : 1));
    const L = this.list();
    this.rows.forEach((r, i) => {
      const e = L[i]; if (!e) { r.setText(''); return; }
      const ok = this.open(e);
      r.setText(`${i === this.sel ? '▶ ' : '   '}${ok ? e.name : '? ? ?  (BLOQUEADO)'}`).setColor(i === this.sel ? UI.bone : ok ? UI.steelHex : UI.dimHex);
    });
    const e = L[this.sel], ok = e && this.open(e);
    this.nameT.setText(ok ? e.name : '???');
    this.descT.setText(ok ? `${e.desc}\n\n[ARTE TEMP — se sustituye sin cambiar la jugabilidad]` : `Bloqueado.\n\n${e?.hint ?? ''}`);
    this.card.setStrokeStyle(4, ok ? UI.ember : UI.dim);
    const total = GALLERY.length, got = GALLERY.filter((g) => this.open(g)).length;
    this.cnt.setText(`DESBLOQUEADO  ${got} / ${total}`);
  }
  update(t: number, dt: number): void { this.bg.update(t, dt); }
}
