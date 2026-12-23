import Phaser from 'phaser';
import { THEMES, interfaceTexture, nativeIcon, portraitTexture, themeHex, type InterfaceTheme } from '../ui/InterfaceArt';
import { CHARACTERS } from '../config/characters';
import { bus, HELP_TOUCH } from '../ui/debugBus';
import { ArcadeState } from '../arcade/ArcadeState';
import { loadout } from '../progression/loadout';
import { touchControls } from '../mobile/TouchControls';

/** HUD arcade + overlay de debug. Vive en su propia escena/cámara: el screen shake del mundo no la afecta. */
/** Ancho de la barra del rival marcado (px de HUD): más corta que la del héroe para no competir con ella. */
const TARGET_BAR_W = 300;

export class UIScene extends Phaser.Scene {
  private vividOutline!: Phaser.GameObjects.Graphics;
  private hudPlate!: Phaser.GameObjects.Image;
  private portraitRim!: Phaser.GameObjects.Image;
  private comboPlate!: Phaser.GameObjects.Image;
  private paintedMeters: Phaser.GameObjects.Image[] = [];
  private activeTheme?: InterfaceTheme;
  private vividStatus!: Phaser.GameObjects.Text;
  private vividCharge!: Phaser.GameObjects.Graphics;
  private vividCurrency!: Phaser.GameObjects.Container;
  private vividWallet!: Phaser.GameObjects.Text;
  private vividRoster!: Phaser.GameObjects.Container;
  private vividSlots: { box: Phaser.GameObjects.Graphics; icon: Phaser.GameObjects.Image; time: Phaser.GameObjects.Text }[] = [];
  private hpBack!: Phaser.GameObjects.Rectangle;
  private hpBar!: Phaser.GameObjects.Rectangle;
  private hpLag!: Phaser.GameObjects.Rectangle;
  private name!: Phaser.GameObjects.Text;
  private dbg!: Phaser.GameObjects.Text;
  private help!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private arrow!: Phaser.GameObjects.Text;
  private info!: Phaser.GameObjects.Text;
  private enBar!: Phaser.GameObjects.Rectangle;
  private spBar!: Phaser.GameObjects.Rectangle;
  private enBack!: Phaser.GameObjects.Rectangle;
  private spBack!: Phaser.GameObjects.Rectangle;
  private spText!: Phaser.GameObjects.Text;
  private enText!: Phaser.GameObjects.Text;
  private portrait!: Phaser.GameObjects.Image;
  private livesTxt!: Phaser.GameObjects.Text;
  private scoreTxt!: Phaser.GameObjects.Text;
  private highTxt!: Phaser.GameObjects.Text;
  private zoneTxt!: Phaser.GameObjects.Text;
  private sectorCard!: Phaser.GameObjects.Container;
  private sectorCaption!: Phaser.GameObjects.Text;
  private passageInk!: Phaser.GameObjects.Image;
  private lastSector = '';
  private pendingSector = '';
  private sectorDwell = 0;
  private passageUntil = 0;
  private comboTxt!: Phaser.GameObjects.Text;
  private comboBar!: Phaser.GameObjects.Rectangle;
  private comboBanner!: Phaser.GameObjects.Text;
  private bossName!: Phaser.GameObjects.Text;
  private bossBack!: Phaser.GameObjects.Rectangle;
  private bossBar!: Phaser.GameObjects.Rectangle;
  private big!: { back: Phaser.GameObjects.Rectangle; bar: Phaser.GameObjects.Rectangle; lag: Phaser.GameObjects.Rectangle; poise: Phaser.GameObjects.Rectangle; poiseBack: Phaser.GameObjects.Rectangle; name: Phaser.GameObjects.Text; tag: Phaser.GameObjects.Text; mark: Phaser.GameObjects.Rectangle };
  private bigLag = 1;
  private intro!: { top: Phaser.GameObjects.Rectangle; bot: Phaser.GameObjects.Rectangle; name: Phaser.GameObjects.Text; sub: Phaser.GameObjects.Text };
  private goBack!: Phaser.GameObjects.Rectangle;
  private goTxt!: Phaser.GameObjects.Text;
  private goSub!: Phaser.GameObjects.Text;
  private qTxt!: Phaser.GameObjects.Text;
  private microBossPhase=0;private microBossPulse=0;
  private qPortrait!:Phaser.GameObjects.Image;
  private qPortraitId='';
  private resTxt!: Phaser.GameObjects.Text;
  private lastCombo = 0;
  private lastLives = 3;
  private lag = 100;
  private fpsAcc = 0;
  /** Botones tocables de GAME OVER / ¿CONTINUAR? (sólo en móvil). */
  private goBtns: { c: Phaser.GameObjects.Container; txt: Phaser.GameObjects.Text }[] = [];
  /** Anchura de la barra del boss final: menor en móvil para no cruzarse con ATTACK. */
  private bigW = 1240;
  private touchHelpT = 0;
  private deskHelpT = 0;
  private deskHelpSrc = '';
  /** Fila de iconos de la build (marca + estados). */
  private markTxt!: Phaser.GameObjects.Text;
  /** Última colocación del HUD respecto al pad táctil (ver adaptToPad). */
  private padLayout = -1;

  constructor() { super('UI'); }

  create(): void {
    const mono = { fontFamily: 'Consolas, "Courier New", monospace', fontSize: '22px', color: '#d7ffd9', backgroundColor: '#000000aa', padding: { x: 8, y: 6 } };
    const imp = (size: number, color = '#ffffff', st = 6) => ({ fontFamily: 'Impact, sans-serif', fontSize: `${size}px`, color, stroke: '#000', strokeThickness: st });
    const X = 172; // columna de barras (a la derecha del retrato)
    // --- retrato + vidas (arcade): recuadro pequeño, cabeza recortada del idle oficial del personaje activo
    this.activeTheme = undefined;
    this.hudPlate = this.add.image(352, 101, interfaceTexture('plaque')).setDisplaySize(690, 190).setAlpha(.7);
    this.vividOutline = this.add.graphics();
    const hud = this.vividOutline;
    hud.fillStyle(0x07101e, .64).fillPoints([
      { x: 25, y: 40 }, { x: 49, y: 11 }, { x: 151, y: 11 }, { x: 166, y: 31 },
      { x: 653, y: 31 }, { x: 673, y: 65 }, { x: 638, y: 101 }, { x: 565, y: 101 },
      { x: 545, y: 173 }, { x: 157, y: 173 }, { x: 142, y: 146 }, { x: 25, y: 146 },
    ], true);
    hud.lineStyle(2, 0xb9a176, .75).strokePoints([
      { x: 26, y: 146 }, { x: 26, y: 37 }, { x: 49, y: 10 }, { x: 152, y: 10 },
      { x: 166, y: 30 }, { x: 653, y: 30 }, { x: 672, y: 65 }, { x: 637, y: 100 },
    ]);
    hud.lineStyle(2, 0x7f9eb4, .55).strokePoints([
      { x: 165, y: 173 }, { x: 546, y: 173 }, { x: 567, y: 103 },
    ]);
    hud.fillStyle(0x23324b, .82).fillRoundedRect(37, 16, 121, 119, 7);
    this.portraitRim = this.add.image(98, 75, interfaceTexture('rim')).setDisplaySize(126, 126);
    this.portrait = this.add.image(98, 73, 'shadow').setVisible(false);
    this.add.rectangle(90, 108, 67, 34, 0x191b26, 0.95).setOrigin(0).setStrokeStyle(2, 0xd8b477, 0.9);
    this.livesTxt = this.add.text(124, 125, '×3', imp(28, '#ffe14d', 4)).setOrigin(0.5);
    this.name = this.add.text(X, 10, 'KIBA', imp(36));
    this.hpBack = this.add.rectangle(X, 72, 470, 26, 0x000000, 0.7).setOrigin(0, 0.5).setStrokeStyle(3, 0xffffff, 0.9);
    this.hpLag = this.add.rectangle(X + 2, 72, 466, 20, 0xffd23f).setOrigin(0, 0.5);
    this.hpBar = this.add.rectangle(X + 2, 72, 466, 20, 0xd55c51).setOrigin(0, 0.5);
    // --- medidores: ENERGÍA (especiales normales, azul) y SUPER (dorado → blanco azulado al llenarse)
    const W = 380;
    this.enText = this.add.text(X, 90, 'ENERGÍA', imp(17, '#9fd8ff', 3));
    this.enBack = this.add.rectangle(X, 120, W + 4, 16, 0x000000, 0.7).setOrigin(0, 0.5).setStrokeStyle(2, 0x9fd8ff, 0.8);
    this.enBar = this.add.rectangle(X + 2, 120, W, 10, 0x3aa0ff).setOrigin(0, 0.5);
    for (const c of bus.costs.energy) this.add.rectangle(X + 2 + (W * c) / 100, 120, 2, 14, 0xffffff, 0.55).setOrigin(0.5);
    this.spText = this.add.text(X, 132, 'SUPER', imp(17, '#ffd966', 3));
    this.spBack = this.add.rectangle(X, 162, W + 4, 16, 0x000000, 0.7).setOrigin(0, 0.5).setStrokeStyle(2, 0xffd966, 0.8);
    this.spBar = this.add.rectangle(X + 2, 162, 0, 10, 0xffc233).setOrigin(0, 0.5);
    for (const c of bus.costs.super) this.add.rectangle(X + 2 + (W * c) / 100, 162, 2, 14, 0xffffff, 0.7).setOrigin(0.5);
    this.paintedMeters = [
      [174, 72, 466, 20], [174, 120, W, 10], [174, 162, W, 10], [692, 104.5, 246, 5],
    ].map(([x, y, width, height], i) => {
      this.add.image(x - 3, y, interfaceTexture('channel')).setOrigin(0, .5).setDisplaySize(width + 6, height + 6).setAlpha(i === 3 ? 0 : .22);
      return this.add.image(x, y, interfaceTexture('fill')).setOrigin(0, .5).setDisplaySize(width, height).setAlpha(0);
    });
    this.vividCharge = this.add.graphics();
    this.children.moveAbove(this.paintedMeters[3], this.vividCharge);
    this.vividStatus = this.add.text(691, 78, '', imp(17, '#f1d59d', 3));
    this.vividWallet = this.add.text(28, 0, '', imp(20, '#f9d998', 3)).setOrigin(0, .5);
    this.vividCurrency = this.add.container(bus.touch ? 40 : 1400, bus.touch ? 220 : 45,
      [this.add.image(12, 0, interfaceTexture('coin')).setDisplaySize(28, 28), this.vividWallet]);
    this.vividRoster = this.add.container(691, 119);
    this.vividSlots = Array.from({ length: 5 }, (_, i) => {
      const x = i * 52;
      const box = this.add.graphics().setX(x);
      const icon = this.add.image(x + 21, 20, 'vv_icon_special').setDisplaySize(27, 27);
      const time = this.add.text(x + 21, 45, '', imp(12, '#eadbc3', 3)).setOrigin(.5, 0);
      this.vividRoster.add([box, icon, time]);
      return { box, icon, time };
    });
    // --- score arcade (centro-arriba)
    this.scoreTxt = this.add.text(1130, 14, 'SCORE 000000', imp(42, '#ffffff', 7)).setOrigin(0.5, 0);
    this.highTxt = this.add.text(1130, 62, 'HI 000000', imp(26, '#ffd966', 5)).setOrigin(0.5, 0);
    // En móvil la esquina superior derecha es del botón de PAUSA: el nombre de
    // nivel y de zona bajan a la columna izquierda, justo debajo de los medidores.
    this.zoneTxt = bus.touch
      ? this.add.text(172, 212, '', imp(22, '#bfc6ff', 4)).setOrigin(0, 0)
      : this.add.text(1876, 64, '', imp(22, '#bfc6ff', 4)).setOrigin(1, 0);
    const brush = this.add.image(0,0,'vividity_sector_ink').setOrigin(0,.5).setDisplaySize(680,140);
    this.sectorCaption = this.add.text(70,0,'',imp(38,'#fff1cb',3)).setOrigin(0,.5);
    this.sectorCard = this.add.container(32,312,[brush,this.sectorCaption]).setVisible(false);
    this.passageInk = this.add.image(0,0,'vividity_sector_ink').setOrigin(.5).setDisplaySize(2200,320)
      .setAngle(-15).setVisible(false).setDepth(-1);
    this.game.events.on('vividity-passage',this.showPassage);
    this.events.once('shutdown',()=>this.game.events.off('vividity-passage',this.showPassage));
    this.lastSector = this.pendingSector = '';
    this.sectorDwell = 0;
    this.passageUntil = 0;
    // --- combo (derecha)
    this.comboPlate = this.add.image(1872, 300, interfaceTexture('combo')).setOrigin(1, .5).setDisplaySize(535, 160).setAlpha(0);
    this.comboTxt = this.add.text(1850, 300, '', imp(72, '#ffe14d', 8)).setOrigin(1, 0.5).setAlpha(0);
    this.comboBar = this.add.rectangle(1850, 350, 200, 8, 0xffe14d).setOrigin(1, 0.5).setAlpha(0);
    this.comboBanner = this.add.text(1850, 240, '', imp(34, '#ff9a3a', 6)).setOrigin(1, 0.5).setAlpha(0);
    // --- barra de jefe
    this.bossBack = this.add.rectangle(1330, 128, 704, 24, 0x000000, 0.75).setStrokeStyle(3, 0xc9a0ff, 0.95).setVisible(false);
    this.bossBar = this.add.rectangle(980, 128, 700, 18, 0xb04adf).setOrigin(0, 0.5).setVisible(false);
    this.bossName = this.add.text(1330, 100, '', imp(26, '#e6ccff', 5)).setOrigin(0.5).setVisible(false);
    // --- barra de BOSS FINAL (distinta del HUD de enemigos): ancha, abajo-centro, con poise y fase
    // En móvil se acorta: el grupo de botones ocupa la franja inferior derecha.
    const BW = bus.touch ? 1040 : 1240;
    this.bigW = BW;
    const BX = 960 - BW / 2, BY = bus.touch ? 952 : 972;
    this.big = {
      back: this.add.rectangle(960, BY, BW + 10, 34, 0x000000, 0.82).setStrokeStyle(4, 0xe8c46a, 1).setVisible(false),
      lag: this.add.rectangle(BX, BY, BW, 24, 0xffffff, 0.55).setOrigin(0, 0.5).setVisible(false),
      bar: this.add.rectangle(BX, BY, BW, 24, 0xd8402a).setOrigin(0, 0.5).setVisible(false),
      mark: this.add.rectangle(BX + BW / 2, BY, 3, 34, 0xffffff, 0.8).setVisible(false),
      poiseBack: this.add.rectangle(960, BY + 30, BW * 0.452, 10, 0x000000, 0.8).setStrokeStyle(2, 0x9fd8ff, 0.7).setVisible(false),
      poise: this.add.rectangle(960 - BW * 0.224, BY + 30, 0, 6, 0x9fd8ff).setOrigin(0, 0.5).setVisible(false),
      name: this.add.text(960, BY - 44, 'HÉRCULES', imp(38, '#ffe9b0', 6)).setOrigin(0.5).setVisible(false),
      // en móvil la etiqueta de fase va a la IZQUIERDA de la barra (la derecha es zona de botones)
      tag: this.add.text(bus.touch ? BX : BX + BW, BY - 40, 'FASE 1', imp(22, '#ffb090', 4)).setOrigin(bus.touch ? 0 : 1, 0.5).setVisible(false),
    };
    // --- presentación del boss al entrar (breve, sin cinemática de pantalla completa)
    this.intro = {
      top: this.add.rectangle(960, 0, 1920, 90, 0x000000, 0.85).setOrigin(0.5, 0).setVisible(false).setDepth(40),
      bot: this.add.rectangle(960, 1080, 1920, 90, 0x000000, 0.85).setOrigin(0.5, 1).setVisible(false).setDepth(40),
      name: this.add.text(960, 520, '', imp(150, '#ffe9b0', 14)).setOrigin(0.5).setVisible(false).setDepth(41).setShadow(0, 0, '#ff5a10', 36, false, true),
      sub: this.add.text(960, 630, '', imp(40, '#ffb090', 6)).setOrigin(0.5).setVisible(false).setDepth(41),
    };
    this.dbg = this.add.text(44, bus.touch ? 256 : 214, '', mono).setVisible(false);
    // En móvil la ayuda de teclado no pinta nada y además caería DEBAJO de los botones:
    // se sustituye por un recordatorio del pad, centrado arriba y que se desvanece.
    this.help = bus.touch
      // columna central libre: ni bajo el grupo de botones ni bajo TRANSFORM/PAUSA
      ? this.add.text(900, 250, '', { ...mono, color: '#cfe4ff', fontSize: '22px', wordWrap: { width: 1020 }, align: 'center' }).setOrigin(0.5, 0).setAlpha(0)
      : this.add.text(1876, 1052, '', { ...mono, color: '#ffffff', fontSize: '18px', wordWrap: { width: 1500 }, align: 'right' }).setOrigin(1, 1);
    if (bus.touch) this.touchHelpT = 6200;
    this.info = bus.touch
      ? this.add.text(172, 184, '', { ...mono, color: '#ffe9a8', fontSize: '20px' }).setOrigin(0, 0)
      : this.add.text(1876, 28, '', { ...mono, color: '#ffe9a8', fontSize: '24px' }).setOrigin(1, 0);
    this.banner = this.add.text(960, 360, '', imp(84, '#ffffff', 10)).setOrigin(0.5).setAlpha(0).setAlign('center');
    this.arrow = this.add.text(1780, 480, 'GO ▶', imp(80, '#ffe14d', 10)).setOrigin(0.5).setVisible(false);
    // --- GAME OVER / CONTINUE y resultados
    this.goBack = this.add.rectangle(960, 540, 1920, 1080, 0x000000, 0.72).setVisible(false).setDepth(50);
    this.goTxt = this.add.text(960, 470, '', imp(96, '#ff5a4a', 12)).setOrigin(0.5).setVisible(false).setDepth(51).setAlign('center');
    this.goSub = this.add.text(960, 700, '', imp(40, '#e8ecf4', 6)).setOrigin(0.5).setVisible(false).setDepth(51).setAlign('center').setLineSpacing(12);
    // la frase de personaje se acota en móvil: sin límite se extendía hasta
    // debajo del grupo de botones
    this.qTxt = this.add.text(960, bus.touch ? 906 : 930, '', imp(bus.touch ? 36 : 40, '#ffe9b0', 7)).setOrigin(0.5).setDepth(40).setAlpha(0).setAlign('center');
    this.qPortraitId='';
    this.qPortrait=this.add.image(0,0,this.portrait.texture.key).setDepth(40).setVisible(false);
    if (bus.touch) this.qTxt.setWordWrapWidth(1100);
    this.resTxt = this.add.text(960, 520, '', imp(46, '#ffffff', 8)).setOrigin(0.5).setVisible(false).setDepth(51).setAlign('center').setLineSpacing(10);
    // --- iconos de la capa de progresión (marca/estados): fila pequeña bajo los medidores
    this.markTxt = this.add.text(172, bus.touch ? 236 : 186, '', { fontFamily: 'Impact, sans-serif', fontSize: '22px', color: '#ff9a3a', stroke: '#05060a', strokeThickness: 4 }).setOrigin(0, 0);
    if (bus.touch) this.buildGameOverButtons();
    this.lastLives = bus.lives;
    this.buildTrackingHud(imp);
  }

  // ------------------------------------------------------------------ rival marcado y enemigos fuera de cámara
  private tgt!: { name: Phaser.GameObjects.Text; back: Phaser.GameObjects.Rectangle; lag: Phaser.GameObjects.Rectangle; bar: Phaser.GameObjects.Rectangle };
  private tgtLag = 1; private tgtRef: object | null = null;
  private edge!: Record<'left' | 'right', { g: Phaser.GameObjects.Graphics; n: Phaser.GameObjects.Text }>;
  /** Barra del último enemigo golpeado (bajo la del héroe) y chevrones de los que llegan por los lados. */
  private buildTrackingHud(imp: (size: number, color?: string, st?: number) => Phaser.Types.GameObjects.Text.TextStyle): void {
    const X = 172, Y = bus.touch ? 282 : 222, W = TARGET_BAR_W;
    this.tgt = {
      name: this.add.text(X, Y - 26, '', imp(20, '#ffd2c2', 4)).setAlpha(0),
      back: this.add.rectangle(X, Y, W + 4, 14, 0x000000, 0.72).setOrigin(0, 0.5).setStrokeStyle(2, 0xffb49a, 0.85).setAlpha(0),
      lag: this.add.rectangle(X + 2, Y, W, 8, 0xffffff, 0.6).setOrigin(0, 0.5).setAlpha(0),
      bar: this.add.rectangle(X + 2, Y, W, 8, 0xe0603a).setOrigin(0, 0.5).setAlpha(0),
    };
    const mk = (side: 'left' | 'right') => ({
      g: this.add.graphics().setAlpha(0),
      n: this.add.text(0, 0, '', imp(26, '#ffe14d', 5)).setOrigin(0.5).setAlpha(0),
    });
    this.edge = { left: mk('left'), right: mk('right') };
  }
  private updateTrackingHud(): void {
    const T = bus.target, G = this.tgt, W = TARGET_BAR_W;
    if (T) {
      const pct = T.max > 0 ? T.hp / T.max : 0;
      if (T.ref !== this.tgtRef) { this.tgtRef = T.ref; this.tgtLag = pct; }
      this.tgtLag += (pct - this.tgtLag) * 0.07;
      const a = Math.min(1, T.t / 300);
      G.name.setText(pct <= 0 ? T.name.toUpperCase() + '  ✕' : T.name.toUpperCase()).setAlpha(a);
      G.back.setAlpha(a); G.bar.setAlpha(a).width = W * pct; G.lag.setAlpha(a * 0.9).width = W * Math.max(pct, this.tgtLag);
    } else for (const o of [G.name, G.back, G.lag, G.bar]) o.setAlpha(Math.max(0, o.alpha - 0.08));
    const pulse = 0.65 + 0.35 * Math.sin(this.time.now / 160);
    for (const side of ['left', 'right'] as const) {
      const o = bus.offscreen[side], E = this.edge[side];
      if (!o.n || bus.gameOver || bus.results || bus.bossIntro) { E.g.setAlpha(0); E.n.setAlpha(0); continue; }
      const x = side === 'left' ? 34 : 1886, d = side === 'left' ? -1 : 1;
      const y = Math.max(bus.touch ? 300 : 260, Math.min(bus.touch ? 660 : 860, o.y * 1080));
      E.g.clear().fillStyle(0xffe14d, 1).lineStyle(4, 0x000000, 1);
      for (const k of [0, 1]) {
        const cx = x - d * k * 18;
        E.g.beginPath(); E.g.moveTo(cx + d * 14, y); E.g.lineTo(cx - d * 8, y - 18); E.g.lineTo(cx - d * 8, y + 18); E.g.closePath(); E.g.strokePath(); E.g.fillPath();
      }
      E.g.setAlpha(pulse);
      E.n.setText(o.n > 1 ? `×${o.n}` : '').setPosition(x - d * 22, y + 36).setAlpha(o.n > 1 ? pulse : 0);
    }
  }

  /**
   * GAME OVER / ¿CONTINUAR? con dedos: dos botones grandes y centrados (en PC
   * siguen funcionando ENTER y ESC, que es lo que ya hacía la escena de nivel).
   * Las acciones las publica la escena de nivel en bus.onContinue / bus.onQuit.
   */
  private buildGameOverButtons(): void {
    const mk = (x: number, label: string, color: number, run: () => void) => {
      const c = this.add.container(x, 880).setDepth(52).setVisible(false);
      const back = this.add.rectangle(0, 0, 520, 128, 0x05070d, 0.9).setStrokeStyle(5, color, 0.95);
      const txt = this.add.text(0, 0, label, { fontFamily: 'Impact, sans-serif', fontSize: '54px', color: '#f0ebe2', stroke: '#05060a', strokeThickness: 6 }).setOrigin(0.5);
      c.add([back, txt]);
      back.setInteractive({ useHandCursor: true });
      back.on('pointerdown', () => {
        if (!c.visible) return;
        back.setFillStyle(color, 0.35);
        this.tweens.add({ targets: c, scale: { from: 0.95, to: 1 }, duration: 140 });
        this.time.delayedCall(70, () => { back.setFillStyle(0x05070d, 0.9); run(); });
      });
      this.goBtns.push({ c, txt });
      return c;
    };
    mk(600, 'CONTINUAR', 0xffd966, () => bus.onContinue?.());
    mk(1320, 'SALIR', 0xd8402a, () => bus.onQuit?.());
  }

  /**
   * HUD ↔ PAD: recoloca los textos que podrían caer debajo de un control táctil
   * (subtítulo de personaje, recordatorio del pad, zona e info) usando la columna
   * libre que publica el pad. Se ejecuta sólo cuando el pad cambia de layout
   * (arranque, rotación, cambio de tamaño en opciones), no cada frame.
   */
  private adaptToPad(): void {
    if (!bus.touch) return;
    const epoch = touchControls.hudEpoch();
    if (epoch === this.padLayout) return;
    this.padLayout = epoch;
    // banda baja: donde vive la frase de personaje (hasta 3 líneas)
    const low = touchControls.freeColumn(820, 1010);
    if (low && low.x1 > low.x0 + 320) {
      const w = Math.max(320, low.x1 - low.x0 - 50);
      this.qTxt.setPosition((low.x0 + low.x1) / 2, 906).setWordWrapWidth(w);
    }
    // banda alta: el recordatorio del pad, centrado en lo que quede libre
    // (zona e info ya viven en la columna izquierda cuando hay pad).
    const top = touchControls.freeColumn(210, 350);
    if (top && top.x1 > 760) {
      this.help.setPosition((620 + top.x1) / 2, 250).setWordWrapWidth(Math.max(420, top.x1 - 660));
    }
  }

  private updateInterfaceTheme(): void {
    const key = bus.interfaceTheme;
    if (key === this.activeTheme) return;
    this.activeTheme = key;
    const theme = THEMES[key];
    this.portrait.setTexture(portraitTexture(key)).setOrigin(.5).setDisplaySize(117, 117).setVisible(true);
    this.hudPlate.setTint(theme.accent);
    this.portraitRim.setTint(theme.accent);
    this.comboPlate.setTint(theme.accent);
  }

  private paintMeter(index: number, fraction: number, color: number): void {
    const image = this.paintedMeters[index];
    const ratio = Phaser.Math.Clamp(fraction, 0, 1);
    const { realWidth, realHeight } = image.frame;
    image.setAlpha(ratio > 0 ? 1 : 0).setTint(color).setCrop(0, 0, Math.round(realWidth * ratio), realHeight);
  }

  private showPassage = (name: string): void => {
    if (bus.gameOver || bus.results || bus.bossIntro) return;
    this.passageUntil = this.time.now + 1400;
    this.showSector(name);
    const ink = this.passageInk;
    this.tweens.killTweensOf(ink);
    ink.setPosition(-740,210).setVisible(true).setAlpha(.88);
    this.tweens.add({ targets:ink,x:1560,y:-100,alpha:0,duration:530,ease:'Cubic.easeOut',
      onComplete:()=>ink.setVisible(false) });
  };

  private showSector = (name: string): void => {
    this.tweens.killTweensOf(this.sectorCard);
    this.sectorCaption.setText(name.toUpperCase());
    this.sectorCaption.setScale(Math.min(1,530/this.sectorCaption.width));
    this.sectorCard.setVisible(true).setX(-200).setAlpha(0);
    this.tweens.add({targets:this.sectorCard,x:32,alpha:1,duration:190,ease:'Cubic.easeOut',
      onComplete:()=>this.tweens.add({targets:this.sectorCard,x:68,alpha:0,delay:950,duration:230,
        onComplete:()=>this.sectorCard.setVisible(false)})});
  };

  private updateVividity(): void {
    this.vividWallet.setText(String(loadout.shards));
    this.vividCharge.clear();
    this.paintedMeters[3].setAlpha(0);
    const form = bus.vivid;
    this.vividStatus.setVisible(Boolean(form?.visible && (form.equipped || form.skills.length || form.style !== 'Estilo original')));
    if (form?.visible && form.equipped) {
      const charge = form.storm ? form.seconds / 22 : form.charge;
      this.vividCharge.fillStyle(0x151b2c, .92).fillRect(691, 101, 248, 7);
      this.paintMeter(3, charge, form.storm || charge >= 1 ? 0xffd68b : THEMES[bus.interfaceTheme].accent);
    }
    if (form?.visible) this.vividStatus.setText(form.storm ? `ASCENSIÓN · ${Math.ceil(form.seconds)} s` :
      form.equipped ? `${form.style.toUpperCase()} · ${form.charge >= 1 ? 'TRANSFORMA' : Math.floor(form.charge * 100) + '%'}` :
      form.style.toUpperCase());
    const theme = bus.interfaceTheme;
    const palette = THEMES[theme];
    const char = theme === 'WOLF' || theme === 'STORM' ? 'KIBA' : theme;
    const base = CHARACTERS[char].specials;
    const moves = theme === 'WOLF' ? { neutral: 'WOLF_HOWL' } :
      { neutral: base.neutral, upper: base.up, down: base.down, air: base.air, ultimate: base.super1 };
    const bindings = { neutral: 'L', upper: '↑ L', down: '↓ L', air: 'AIRE', ultimate: 'U' };
    const slots = ['neutral', 'upper', 'down', 'air', 'ultimate'] as const;
    let visibleCount = 0;
    this.vividSlots.forEach(({ box, icon, time }, i) => {
      const slot = slots[i];
      const skill = form?.skills.find(item => item.slot === slot);
      const move = moves[slot];
      box.clear();
      icon.setVisible(Boolean(skill || move));
      time.setVisible(Boolean(skill || move));
      if (!skill && !move) return;
      const x = visibleCount++ * 51;
      box.setX(x);
      icon.setX(x + 21);
      time.setX(x + 21);
      const ready = skill?.ready ?? (slot === 'ultimate' ? bus.superMeter >= bus.costs.super[0] : bus.energy >= Math.min(...bus.costs.energy));
      const left = skill?.left ?? 0;
      box.fillStyle(0x101828, .94).fillRoundedRect(0, 0, 42, 42, 6);
      box.lineStyle(1.5, ready ? palette.accent : 0x687588, .85).strokeRoundedRect(0, 0, 42, 42, 6);
      if (left > 0 && skill) box.fillStyle(palette.accent, .46).fillRect(2, 40 * (1 - skill.fraction), 38, 40 * skill.fraction);
      const art = skill && skill.id !== 'special' ? 'skill-' + skill.id :
        skill ? (slot === 'ultimate' ? palette.super : palette.special) : nativeIcon(move!);
      const texture = interfaceTexture(art);
      icon.setTexture(this.textures.exists(texture) ? texture : interfaceTexture('special')).setAlpha(ready ? 1 : .61);
      time.setText(left > 0 ? (left / 60).toFixed(1) : bindings[slot]);
    });
    this.vividRoster.setVisible(visibleCount > 0);
  }

  update(_t: number, dt: number): void {
    this.adaptToPad();
    this.updateInterfaceTheme();
    this.updateVividity();
    const theme = THEMES[bus.interfaceTheme];
    const pct = Phaser.Math.Clamp(bus.hp / bus.maxHp, 0, 1);
    bus.microHurt=Math.max(0,bus.microHurt-dt);
    const hurt=bus.microHurt/160,shake=Math.sin(this.time.now/13)*hurt*2;
    this.hpBack.x=172+shake;this.hpBar.x=174+shake;this.hpLag.x=174+shake;
    this.hpBack.setStrokeStyle(3,hurt>0?0xffb4a4:pct<.25?0xe69a95:0xcab6a2,pct<.25?.65+Math.sin(this.time.now/600)*.12:.9);
    this.hpBar.width = 466 * pct;
    this.hpBar.setFillStyle(theme.health, .58);
    this.paintedMeters[0].x = this.hpBar.x;
    this.paintMeter(0, pct, theme.health);
    this.lag += (pct * 466 - this.lag) * 0.08;
    this.hpLag.width = Math.max(this.lag, this.hpBar.width);
    this.name.setText(bus.vivid?.storm ? 'DIOS DEL RAYO' : (bus.charName || bus.title || 'KIBA').toUpperCase());
    this.name.setColor(themeHex(theme.accent));
    this.livesTxt.setText(`×${bus.lives}`);
    if (bus.lives < this.lastLives) { this.livesTxt.setScale(1.8); this.tweens.add({ targets: this.livesTxt, scale: 1, duration: 420, ease: 'Back.easeOut' }); }
    this.lastLives = bus.lives;
    this.scoreTxt.setText(`SCORE ${ArcadeState.fmt(bus.score)}`);
    this.highTxt.setText(`HI ${ArcadeState.fmt(Math.max(bus.high, bus.score))}`);
    this.zoneTxt.setText(bus.zone);
    if (bus.zone !== this.pendingSector) { this.pendingSector = bus.zone; this.sectorDwell = 0; }
    this.sectorDwell += dt;
    if (bus.zone && this.sectorDwell >= 220 && bus.zone !== this.lastSector) {
      if (this.lastSector && this.time.now >= this.passageUntil && !bus.gameOver && !bus.results) {
        this.showSector(bus.zone);
      }
      this.lastSector = bus.zone;
    }

    // energía: se tiñe de rojo si faltó recurso al pedir un especial
    const W = 380;
    this.enBar.width = W * Math.max(0, bus.energy) / 100;
    this.enText.setText(bus.wolfSeconds>0?'LOBO · '+bus.wolfSeconds+'s':'ENERGÍA');
    const ef = bus.energyFail > 0 ? bus.energyFail-- : 0;
    const energyColor = ef > 0 && ef % 6 < 3 ? 0xff4040 : theme.energy;
    this.enBar.setFillStyle(energyColor, .53);
    this.paintMeter(1, bus.energy / 100, energyColor);
    this.enBack.setStrokeStyle(2, ef > 0 ? 0xff4040 : theme.accent, .8);
    // super: ≥50 → Super 1 disponible, 100 → Super 2 disponible
    this.spBar.width = W * Math.max(0, bus.superMeter) / 100;
    const sf = bus.superFail > 0 ? bus.superFail-- : 0;
    const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 120);
    const s1 = bus.superMeter >= bus.costs.super[0], s2 = bus.superMeter >= bus.costs.super[1];
    const superColor = s2 ? (pulse > .5 ? 0xffffff : theme.accent) : s1 ? 0xffdb94 : 0xc9961f;
    this.spBar.setFillStyle(superColor, .54);
    this.paintMeter(2, bus.superMeter / 100, superColor);
    this.spBack.setStrokeStyle(2, sf > 0 && sf % 6 < 3 ? 0xff4040 : s1 ? 0xffffff : 0xffd966, s1 ? 0.5 + 0.5 * pulse : 0.8);
    if (bus.touch) this.spText.setText(s2 ? 'SUPER LISTO · MANTÉN PARA EL 2º' : s1 ? 'SUPER LISTO' : 'SUPER');
    else {
      const char = bus.interfaceTheme === 'WOLF' || bus.interfaceTheme === 'STORM' ? 'KIBA' : bus.interfaceTheme;
      const { super1, super2 } = CHARACTERS[char].specials;
      const available = s1 && super1 ? [super1.replace(/_/g, ' ') + ' [U]'] : [];
      if (s2 && super2) available.push(super2.replace(/_/g, ' ') + ' [I]');
      this.spText.setText(available.length ? 'SUPER · ' + available.join(' / ') : 'SUPER');
    }
    const superMove = bus.vivid?.skills.find(skill => skill.slot === 'ultimate');
    if (superMove) this.spText.setText(`SUPER · ${superMove.name.toUpperCase()}`);
    this.spText.setColor(s1 ? '#ffffff' : '#ffd966');

    // combo: contador discreto a la derecha; cartel de hito/resumen que se desvanece
    if (bus.combo >= 2) {
      this.comboTxt.setText(bus.airCombo ? `${bus.combo} AÉREO` : `${bus.combo} GOLPES`)
        .setColor(bus.airCombo ? '#d8f6ff' : themeHex(theme.accent)).setAlpha(1);
      this.comboPlate.setTint(theme.accent).setAlpha(.86);
      this.comboBar.setFillStyle(bus.airCombo ? 0x69bde8 : theme.accent).setAlpha(0.9)
        .setSize(200 * Math.min(1, bus.comboT / 120),8);
      if (bus.combo !== this.lastCombo) {
        this.tweens.killTweensOf(this.comboTxt);
        this.tweens.killTweensOf(this.comboPlate);
        this.tweens.add({ targets: this.comboPlate, alpha: { from: 1, to: .86 }, duration: 210 });
        this.comboTxt.setScale(1.13);
        this.tweens.add({targets:this.comboTxt,scale:1,duration:140,ease:'Quad.easeOut'});
      }
    } else { this.comboTxt.setAlpha(Math.max(0, this.comboTxt.alpha - 0.08)); this.comboBar.setAlpha(0); this.comboPlate.setAlpha(this.comboTxt.alpha * .86); }
    this.lastCombo = bus.combo;
    if (bus.comboBonusT > 0) {
      bus.comboBonusT--;
      this.comboBanner.setText(bus.comboBonus).setAlpha(Math.min(1, bus.comboBonusT / 20));
    } else this.comboBanner.setAlpha(0);

    // barra de jefe
    const b = bus.boss;
    if(b&&b.phase!==this.microBossPhase){if(this.microBossPhase>0)this.microBossPulse=230;this.microBossPhase=b.phase??0;}if(!b)this.microBossPhase=0;
    this.microBossPulse=Math.max(0,this.microBossPulse-dt);
    const phaseFlash=this.microBossPulse/230;
    const bossName=(b?.name??'').toLowerCase(),phaseColor=/zeus/.test(bossName)?0xf2f9ff:/thor/.test(bossName)?0xa9d8ff:/rcules/.test(bossName)?0xdeaa79:/susanoo/.test(bossName)?0xc4e4d4:/buda/.test(bossName)?0xd9c9a1:0xe5f4ff;
    this.bossBack.setStrokeStyle(3,phaseFlash>0?phaseColor:0xc9a0ff,.95);
    this.big.back.setStrokeStyle(4,phaseFlash>0?phaseColor:0xe8c46a,1);
    const small = !!b && !b.big, big = !!b && !!b.big;
    this.bossBack.setVisible(small); this.bossBar.setVisible(small); this.bossName.setVisible(small);
    if (b && small) { this.bossBar.width = 700 * Math.max(0, b.hp / b.max); this.bossName.setText(b.name); }
    const G = this.big;
    for (const o of [G.back, G.bar, G.lag, G.mark, G.poiseBack, G.poise, G.name, G.tag]) o.setVisible(big);
    if (b && big) {
      const BW = this.bigW, pct = Math.max(0, b.hp / b.max);
      G.name.setText(b.name);
      G.bar.width = BW * pct;
      this.bigLag += (pct - this.bigLag) * 0.05; G.lag.width = BW * Math.max(this.bigLag, pct);
      const pp = b.poiseMax ? Math.min(1, (b.poise ?? 0) / b.poiseMax) : 0;
      G.poise.width = (BW * 0.448) * pp;
      G.poise.setFillStyle(b.staggered ? (Math.floor(this.time.now / 90) % 2 ? 0xffe14d : 0xffffff) : 0x9fd8ff);
      G.tag.setText(b.staggered ? '¡STAGGER!' : `FASE ${b.phase ?? 1}`).setColor(b.staggered ? '#ffe14d' : (b.phase ?? 1) > 1 ? '#ff7a5a' : '#ffb090');
      G.bar.setFillStyle((b.phase ?? 1) > 1 ? 0xff3a1a : 0xd8402a);
      G.mark.setVisible(true);
    } else this.bigLag = 1;
    // presentación del boss
    const I = this.intro, bi = bus.bossIntro;
    for (const o of [I.top, I.bot, I.name, I.sub]) o.setVisible(!!bi);
    if (bi) {
      const k = bi.t / bi.t0, a = Math.min(1, (1 - k) * 8, k * 6);
      I.name.setText(bi.name).setAlpha(a).setScale(1 + (1 - k) * 0.08); I.sub.setText(bi.sub).setAlpha(a);
      I.top.setAlpha(0.85 * a); I.bot.setAlpha(0.85 * a);
    }

    this.dbg.setVisible(bus.debug);
    if (bus.debug) {
      this.fpsAcc = this.fpsAcc * 0.9 + (1000 / Math.max(1, dt)) * 0.1;
      this.dbg.setText([`FPS    ${this.fpsAcc.toFixed(0)}`, ...bus.lines].join('\n'));
    }
    if (bus.touch) {
      // recordatorio del pad al empezar: visible unos segundos y se va
      if (this.touchHelpT > 0) {
        this.touchHelpT -= dt;
        this.help.setText(HELP_TOUCH).setAlpha(Math.min(1, this.touchHelpT / 900));
      } else if (this.help.alpha !== 0) this.help.setText('').setAlpha(0);
    } else if (bus.debug) this.help.setText(bus.help).setAlpha(1);
    else {
      // Fuera de debug: sin atajos de desarrollo (personajes 1–5, Y, R, F1, F3) y la ayuda se va tras unos segundos.
      if (bus.help !== this.deskHelpSrc) { this.deskHelpSrc = bus.help; this.deskHelpT = 9000; }
      this.deskHelpT = Math.max(0, this.deskHelpT - dt);
      const player = bus.help.split(' · ').filter((part) => !/^(\d |[YR] |F\d)/.test(part)).join(' · ');
      this.help.setText(this.deskHelpT > 0 ? player : '').setAlpha(Math.min(1, this.deskHelpT / 900));
    }
    const grabHelp = bus.touch ? 'PROYECTA CON ELECTRICIDAD' : 'L  ·  PROYECCIÓN ELÉCTRICA';
    this.info.setText(bus.info || (bus.electricGrab ? grabHelp : ''));

    if (bus.bannerT > 0) {
      bus.bannerT--;
      this.banner.setText(bus.banner).setAlpha(Math.min(1, bus.bannerT / 20, (150 - Math.min(150, bus.bannerT)) / 8 + 0.3));
    } else this.banner.setAlpha(0);
    this.updateTrackingHud();
    this.arrow.setVisible(bus.arrow);
    if (bus.arrow) this.arrow.setAlpha(0.55 + 0.45 * Math.sin(this.time.now / 140)).setX(1780 + Math.sin(this.time.now / 140) * 14);

    // GAME OVER / CONTINUE y pantalla de resultados
    const go = bus.gameOver;
    this.goBack.setVisible(!!go || !!bus.results); this.goTxt.setVisible(!!go); this.resTxt.setVisible(!!bus.results && !go);
    this.goSub.setVisible(!!go);
    if (go) {
      const n = Math.max(0, Math.ceil(go.t / 60));
      if (go.over) {
        this.goTxt.setText('GAME OVER').setFontSize(110).setColor('#ff5a4a');
        this.goSub.setText(bus.touch
          ? `SCORE  ${ArcadeState.fmt(bus.score)}`
          : `SCORE  ${ArcadeState.fmt(bus.score)}\n\nENTER  MENÚ PRINCIPAL     ·     R  REINTENTAR NIVEL`);
      } else {
        this.goTxt.setText(`¿CONTINUAR?\n${n}`).setFontSize(go.t % 60 < 30 ? 150 : 140).setColor(n <= 3 ? '#ff3a2a' : '#ffd84a');
        this.goSub.setText(bus.touch
          ? `SCORE  ${ArcadeState.fmt(bus.score)}`
          : `▶ ENTER  CONTINUAR  (desde el checkpoint)\n    ESC  SALIR\nSCORE  ${ArcadeState.fmt(bus.score)}`);
      }
    }
    // botones tocables: en GAME OVER sólo SALIR; durante la cuenta, CONTINUAR + SALIR
    if (this.goBtns.length) {
      const showBtns = !!go;
      this.goBtns[0].c.setVisible(showBtns && !go?.over);
      this.goBtns[1].c.setVisible(showBtns);
      this.goBtns[1].txt.setText(go?.over ? 'MENÚ PRINCIPAL' : 'SALIR');
      this.goBtns[1].c.x = go?.over ? 960 : 1320;
    }
    // frase de personaje (subtítulo)
    const q = bus.quote;
    if (q && --q.t <= 0) bus.quote = null;
    if (bus.quote) { const kk = bus.quote; this.qTxt.setText(`${kk.who}: “${kk.text}”`).setAlpha(Math.min(1, kk.t / 20, (kk.t0 - kk.t) / 12)); } else this.qTxt.setAlpha(0);
    if (bus.quote && bus.interfaceTheme !== this.qPortraitId) {
      this.qPortraitId = bus.interfaceTheme;
      this.qPortrait.setTexture(portraitTexture(bus.interfaceTheme)).setDisplaySize(64, 64);
    }
    this.qPortrait.setVisible(!!bus.quote&&this.qTxt.displayWidth<1300).setAlpha(this.qTxt.alpha).setPosition(Math.max(55,this.qTxt.x-this.qTxt.displayWidth/2-45),this.qTxt.y);
    if (bus.results && !go) this.resTxt.setText(bus.results.join('\n'));
  }
}
