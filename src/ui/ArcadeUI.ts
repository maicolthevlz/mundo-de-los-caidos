import Phaser from 'phaser';
import { interfaceTexture } from './InterfaceArt';
import { audio } from '../core/audioHooks';

/** Paleta y tipografías de los menús (oscuro, acero y rojo ceniza; sin blancos puros). */
export const UI = {
  red: 0xd8402a, redHex: '#d8402a', ember: 0xff7a30, emberHex: '#ff7a30', gold: 0xffd966, goldHex: '#ffd966',
  steel: 0x8d93a3, steelHex: '#8d93a3', dim: 0x4a4e5a, dimHex: '#4a4e5a', bone: '#ece6dc', ink: 0x07080d,
  blue: 0x6fc0ff, blueHex: '#6fc0ff',
};
export const imp = (size: number, color = UI.bone, stroke = 6, spacing = 0): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: 'Impact, "Haettenschweiler", "Arial Black", sans-serif', fontSize: `${size}px`, color, stroke: '#05060a', strokeThickness: stroke, letterSpacing: spacing,
});
export const body = (size: number, color = '#b9bfcc'): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: '"Trebuchet MS", Verdana, sans-serif', fontSize: `${size}px`, color, stroke: '#05060a', strokeThickness: 3, lineSpacing: 6,
});

export interface MenuItem { label: string; sub?: string; disabled?: boolean; onSelect: () => void }
export interface MenuOpts { size?: number; gap?: number; width?: number; align?: 'left' | 'center'; onBack?: () => void }

/**
 * MenuList — lista vertical con teclado (↑↓ / W S, Enter/Espacio/J/Z, Esc), ratón y mando.
 * La opción activa se desplaza, se ilumina y lleva marcador; las deshabilitadas se atenúan con su subtítulo.
 * Sonidos vía audioHooks: menuMove / menuConfirm / menuBack.
 */
export class MenuList {
  sel = 0;
  private rows: { c: Phaser.GameObjects.Container; txt: Phaser.GameObjects.Text; sub?: Phaser.GameObjects.Text; bar: Phaser.GameObjects.Image; mark: Phaser.GameObjects.Triangle; x0: number }[] = [];
  private locked = false;
  private pad = { up: false, down: false, a: false, b: false };
  private keyHandlers: [string, () => void][] = [];
  readonly size: number; readonly gap: number;

  constructor(private scene: Phaser.Scene, x: number, y: number, private items: MenuItem[], private o: MenuOpts = {}) {
    this.size = o.size ?? 44; this.gap = o.gap ?? 74;
    const W = o.width ?? 520, center = o.align === 'center';
    items.forEach((it, i) => {
      const cx = center ? x : x;
      const c = scene.add.container(cx, y + i * this.gap).setDepth(1000);
      const bar = scene.add.image(center ? -W / 2 : -20, 0, interfaceTexture('plaque')).setDisplaySize(W, this.size + 18).setOrigin(0, .5).setAlpha(0);
      const mark = scene.add.triangle(center ? -W / 2 - 4 : -36, 0, 0, -12, 0, 12, 18, 0, UI.red).setAlpha(0);
      const txt = scene.add.text(center ? 0 : 0, 0, it.label, imp(this.size, UI.dimHex, 6, 3)).setOrigin(center ? 0.5 : 0, 0.5);
      c.add([bar, mark, txt]);
      let sub: Phaser.GameObjects.Text | undefined;
      if (it.sub) { sub = scene.add.text(center ? W / 2 - 10 : txt.width + 22, this.size * 0.18, it.sub, body(18, UI.dimHex)).setOrigin(center ? 1 : 0, 0.5); c.add(sub); }
      // zona de ratón
      const hit = scene.add.rectangle(center ? -W / 2 : -40, 0, W + 40, this.gap - 6, 0xffffff, 0.001).setOrigin(0, 0.5).setInteractive({ useHandCursor: !it.disabled });
      hit.on('pointerover', () => { if (!this.locked && this.sel !== i) this.move(i); });
      hit.on('pointerdown', () => { if (!this.locked) { this.move(i, true); this.confirm(); } });
      c.add(hit);
      this.rows.push({ c, txt, sub, bar, mark, x0: cx });
    });
    const kb = scene.input.keyboard!;
    const bind = (ev: string, fn: () => void) => { kb.on(ev, fn); this.keyHandlers.push([ev, fn]); };
    bind('keydown-UP', () => this.step(-1)); bind('keydown-W', () => this.step(-1));
    bind('keydown-DOWN', () => this.step(1)); bind('keydown-S', () => this.step(1));
    for (const k of ['ENTER', 'SPACE', 'J', 'Z']) bind('keydown-' + k, () => this.confirm());
    for (const k of ['ESC', 'BACKSPACE']) bind('keydown-' + k, () => this.back());
    scene.events.once('shutdown', () => this.destroy());
    this.sel = Math.max(0, items.findIndex((i) => !i.disabled));
    this.refresh(true);
  }

  private step(d: number): void {
    if (this.locked) return;
    const n = this.items.length;
    let i = this.sel;
    for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (!this.items[i].disabled || k === n - 1) break; }
    this.move(i);
  }
  private move(i: number, silent = false): void {
    if (i === this.sel) return;
    this.sel = i; if (!silent) audio.play('menuMove'); this.refresh();
  }
  /** Reaplica estilo/animación a todas las filas. */
  private refresh(instant = false): void {
    this.rows.forEach((r, i) => {
      const on = i === this.sel, dis = !!this.items[i].disabled;
      r.txt.setColor(dis ? UI.dimHex : on ? UI.bone : UI.steelHex);
      r.sub?.setColor(dis ? UI.dimHex : on ? UI.emberHex : UI.dimHex);
      const tx = r.x0 + (on ? 20 : 0);
      this.scene.tweens.killTweensOf(r.c); this.scene.tweens.killTweensOf(r.bar); this.scene.tweens.killTweensOf(r.mark);
      if (instant) { r.c.x = tx; r.bar.setAlpha(on ? .84 : .25); r.mark.setAlpha(on ? 1 : 0); }
      else {
        this.scene.tweens.add({ targets: r.c, x: tx, duration: 140, ease: 'Cubic.easeOut' });
        this.scene.tweens.add({ targets: r.bar, alpha: on ? .84 : .25, duration: 160 });
        this.scene.tweens.add({ targets: r.mark, alpha: on ? 1 : 0, duration: 120 });
      }
    });
  }
  private confirm(): void {
    const it = this.items[this.sel];
    if (this.locked) return;
    if (it.disabled) { audio.play('menuBack'); this.shake(this.rows[this.sel].c); return; }
    audio.play('menuConfirm');
    const r = this.rows[this.sel];
    this.scene.tweens.add({ targets: r.bar, alpha: { from: 1, to: .84 }, duration: 260 });
    this.scene.tweens.add({ targets: r.c, scale: { from: 1.06, to: 1 }, duration: 200, ease: 'Back.easeOut' });
    it.onSelect();
  }
  private back(): void { if (this.locked || !this.o.onBack) return; audio.play('menuBack'); this.o.onBack(); }
  private shake(c: Phaser.GameObjects.Container): void {
    const x = c.x; this.scene.tweens.add({ targets: c, x: { from: x - 8, to: x }, duration: 220, ease: 'Elastic.easeOut' });
  }
  lock(v = true): void { this.locked = v; }
  setDisabled(i: number, v: boolean): void { this.items[i].disabled = v; this.refresh(true); }
  setLabel(i: number, s: string): void { this.rows[i].txt.setText(s); }

  /** Llamar cada frame: lectura de mando (cruceta/stick + A/B). */
  update(): void {
    const pads = this.scene.input.gamepad?.gamepads ?? [];
    const p = pads.find((g) => g && g.connected);
    if (!p) return;
    const up = p.up || p.leftStick.y < -0.5, down = p.down || p.leftStick.y > 0.5, a = p.A, b = p.B;
    if (up && !this.pad.up) this.step(-1);
    if (down && !this.pad.down) this.step(1);
    if (a && !this.pad.a) this.confirm();
    if (b && !this.pad.b) this.back();
    this.pad = { up, down, a, b };
  }

  destroy(): void {
    const kb = this.scene.input.keyboard;
    if (kb) for (const [ev, fn] of this.keyHandlers) kb.off(ev, fn);
    this.keyHandlers.length = 0;
  }
}

// ------------------------------------------------------------------ utilidades de render con ESCALA OFICIAL
import type { FrameDef } from '../config/kibaFrames';

/**
 * Coloca una pose con EXACTAMENTE el mismo origen y escala que SpriteRig.place (pivote en los pies, scale = def.scale):
 * menú de selección, cinemáticas y juego comparten escala bloqueada. `mul` sólo para efectos puntuales (nunca por defecto).
 */
export function placeFrame(img: Phaser.GameObjects.Image, def: FrameDef, x: number, y: number, facing: 1 | -1 = 1): void {
  img.setTexture(def.tex);
  const f = img.frame;
  const dx = def.rasterDensity ?? 1, dy = def.rasterDensityY ?? dx;
  img.setOrigin(def.pivotX * dx / f.realWidth, def.pivotY * dy / f.realHeight);
  img.setPosition(x + facing * (def.offX ?? 0), y + (def.offY ?? 0));
  img.setScale(facing * def.scale / dx, def.scale / dy);
}

/** Retrato (cabeza/pecho) recortado de la pose, igual que el del HUD pero a tamaño `size`. */
export function setPortraitCrop(img: Phaser.GameObjects.Image, id: string, def: FrameDef, size: number): void {
  img.setTexture(def.tex);
  const f = img.frame, wolf = id.startsWith('wolf');
  if (id === 'kiba_portrait') { // retrato dedicado: cara y hombros (cuadrado 300 px)
    const c = def.portraitCrop ?? { x: 18, y: 6, side: 300 };
    const dx = def.rasterDensity ?? 1, dy = def.rasterDensityY ?? dx;
    img.setCrop(c.x * dx, c.y * dy, c.side * dx, c.side * dy);
    img.setOrigin((c.x + c.side / 2) * dx / f.realWidth, (c.y + c.side / 2) * dy / f.realHeight);
    img.setScale(size / (c.side * dx), size / (c.side * dy)); return;
  }
  const side = Math.min(f.realWidth, f.realHeight * (wolf ? 0.55 : 0.5));
  const x0 = Math.max(0, Math.min(f.realWidth - side, def.pivotX * (def.rasterDensity ?? 1) - side * (wolf ? 0.12 : 0.55)));
  img.setCrop(x0, 0, side, side);
  img.setOrigin((x0 + side / 2) / f.realWidth, side / 2 / f.realHeight);
  img.setScale(size / side);
}

/** Logo del juego (también usado por créditos / pantalla de lore). */
export function makeLogo(scene: Phaser.Scene, x: number, y: number, k = 1, depth = 1000): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y).setDepth(depth);
  const small = scene.add.text(0, -86 * k, 'E L   M U N D O', imp(46 * k, UI.steelHex, 6)).setOrigin(0.5);
  const glow = scene.add.text(0, 0, 'DE LOS CAÍDOS', imp(150 * k, '#ff5a2a', 0)).setOrigin(0.5).setAlpha(0.45).setBlendMode(Phaser.BlendModes.ADD).setShadow(0, 0, '#ff4a10', 40 * k, false, true);
  const big = scene.add.text(0, 0, 'DE LOS CAÍDOS', imp(150 * k, UI.bone, 10 * k, 2)).setOrigin(0.5);
  big.setShadow(0, 6 * k, '#000000', 0, false, true);
  const bar = scene.add.rectangle(0, 92 * k, 780 * k, 5 * k, UI.red).setOrigin(0.5);
  const bar2 = scene.add.rectangle(0, 92 * k, 780 * k, 5 * k, UI.ember, 0.6).setOrigin(0.5).setBlendMode(Phaser.BlendModes.ADD);
  const tag = scene.add.text(0, 124 * k, 'U N   B E A T   ’ E M   U P   E N   L A   C I U D A D   R O T A', body(20 * k, UI.steelHex)).setOrigin(0.5);
  c.add([glow, small, big, bar, bar2, tag]);
  scene.tweens.add({ targets: glow, alpha: { from: 0.28, to: 0.55 }, duration: 1900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  scene.tweens.add({ targets: bar2, alpha: { from: 0.15, to: 0.8 }, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return c;
}
