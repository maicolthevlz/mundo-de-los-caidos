import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../config/gameConfig';
import { CHARACTERS } from '../config/characters';
import { FrameDef } from '../config/kibaFrames';
import { audio } from '../core/audioHooks';
import { CHAR_INFO } from '../data/characters.info';
import { STORIES } from '../data/lore.es';
import { flow, session } from '../flow/session';
import { body, imp, setPortraitCrop, UI } from '../ui/ArcadeUI';
import { StoryStage } from './StoryStage';
import type { Shot, StoryScript, StoryText } from './types';
import { registerSceneBack } from '../mobile/backNav';
import { MOBILE_HERO_PREVIEWS } from '../mobile/combatAssets';

const BAR = 74;

/**
 * StoryCinematicSystem (director): reproduce un StoryScript (datos en data/lore.es.ts) sobre StoryStage.
 *  - planos con cámara (zoom/pan suave), cortes con fundido corto
 *  - subtítulos con máquina de escribir, retrato pequeño (≤ 20 % de la pantalla), barras de cine
 *  - FX (flash / relámpago / temblor / pulso rojo), sfx, ambiente, ganchos de música y voz
 *  - saltable (ESC / ENTER / ESPACIO / clic) y sin vídeo a pantalla completa
 * Reutilizable: cualquier nivel añade su StoryScript y llama scene.start('Story', { id }).
 */
export class StoryScene extends Phaser.Scene {
  private prologueRedirect=false;
  private script!: StoryScript;
  private stage!: StoryStage;
  private started = false;
  private idx = -1; private t = 0; private total = 0;
  private fired = new Set<string>();
  private cap!: Phaser.GameObjects.Text; private spk!: Phaser.GameObjects.Text; private capBox!: Phaser.GameObjects.Rectangle; private capLine!: Phaser.GameObjects.Rectangle;
  private port!: Phaser.GameObjects.Container; private portImg!: Phaser.GameObjects.Image;
  private black!: Phaser.GameObjects.Rectangle;
  private fullText = ''; private typed = 0; private ended = false; private born = 0;
  private skipTxt!: Phaser.GameObjects.Text;
  private frames!: Record<string, FrameDef>;

  constructor() { super('Story'); }

  preload(data?: { id?: string }): void {
    if (data?.id && data.id !== 'level1') this.registry.get(MOBILE_HERO_PREVIEWS)?.(this);
  }

  create(data: { id?: string }): void {
    this.prologueRedirect=(data?.id??'level1')==='level1';
    if(this.prologueRedirect){this.scene.start('Prologue');return;}
    flow.busy = false;
    this.script = STORIES[data?.id ?? 'level1'];
    this.frames = this.registry.get('frames') as Record<string, FrameDef>;
    this.idx = -1; this.t = 0; this.ended = false; this.fired = new Set(); this.born = this.time.now;
    this.total = this.script.shots.reduce((n, s) => n + s.dur, 0);
    audio.ambient(this.script.ambient ?? null); audio.music(this.script.music ?? 'story');
    if (!this.scene.get('StoryStage')) this.scene.add('StoryStage', StoryStage, false);
    this.scene.launch('StoryStage');
    this.stage = this.scene.get('StoryStage') as StoryStage;

    this.add.rectangle(0, 0, GAME_W, BAR, 0x000000).setOrigin(0).setDepth(10);
    this.add.rectangle(0, GAME_H - BAR, GAME_W, BAR, 0x000000).setOrigin(0).setDepth(10);
    this.capBox = this.add.rectangle(GAME_W / 2, GAME_H - 190, 1500, 170, 0x04050a, 0).setDepth(11);
    this.capLine = this.add.rectangle(GAME_W / 2 - 750, GAME_H - 206, 0, 3, UI.red).setOrigin(0, 0.5).setDepth(12);
    this.spk = this.add.text(GAME_W / 2 - 730, GAME_H - 198, '', imp(26, UI.emberHex, 4, 5)).setDepth(12).setAlpha(0);
    this.cap = this.add.text(GAME_W / 2, GAME_H - 132, '', { ...body(34, '#f0ebe2'), align: 'center', lineSpacing: 10, wordWrap: { width: 1400 } }).setOrigin(0.5).setDepth(12);
    // retrato pequeño (cut-in ≤ 20 % de la pantalla)
    this.port = this.add.container(0, 0).setDepth(13).setAlpha(0);
    const frame = this.add.rectangle(0, 0, 220, 220, 0x000000, 0.85).setStrokeStyle(4, 0xffffff, 0.85);
    this.portImg = this.add.image(0, 0, 'shadow');
    this.port.add([frame, this.portImg]);
    this.black = this.add.rectangle(0, 0, GAME_W, GAME_H, 0x000000, 1).setOrigin(0).setDepth(100);
    this.skipTxt = this.add.text(GAME_W - 40, 24, 'ENTER · SALTAR', body(20, UI.steelHex)).setOrigin(1, 0).setDepth(20).setAlpha(0.8);

    const skip = () => { if (this.time.now - this.born > 600) this.finish(); };
    for (const k of ['ESC', 'ENTER', 'SPACE']) this.input.keyboard!.on('keydown-' + k, skip);
    this.input.on('pointerdown', skip);
    registerSceneBack(this, () => { skip(); return true; });   // BACK salta la cinemática, no cierra la app
    this.events.once('shutdown', () => { if (this.scene.isActive('StoryStage')) this.scene.stop('StoryStage'); });
    this.started = false;
  }

  private resolve(t: StoryText): string { return typeof t === 'string' ? t : (t[session.char] ?? t.KIBA); }

  private nextShot(): void {
    this.idx++; this.t = 0; this.fired = new Set();
    if (this.idx >= this.script.shots.length) { this.finish(); return; }
    const s = this.script.shots[this.idx];
    this.stage.build(s.stage, session.char, s.title);
    this.black.setAlpha(1);
    this.tweens.add({ targets: this.black, alpha: 0, duration: s.fadeIn ?? 280 });
    this.cap.setText(''); this.spk.setAlpha(0); this.capLine.width = 0; this.fullText = ''; this.typed = 0;
    this.port.setAlpha(0);
    if (s.voice) audio.voice(s.voice);
  }

  private applyCam(s: Shot): void {
    const u = Phaser.Math.Easing.Sine.InOut(Math.min(1, this.t / s.dur));
    const c = s.cam ?? {}, lerp = (r: [number, number] | undefined, d: number) => (r ? r[0] + (r[1] - r[0]) * u : d);
    const z = lerp(c.zoom, 1), cam = this.stage.cameras.main;
    const lim = (GAME_W / 2) * (1 - 1 / z), limY = (GAME_H / 2) * (1 - 1 / z);
    cam.setZoom(z).centerOn(GAME_W / 2 + Phaser.Math.Clamp(lerp(c.x, 0), -lim, lim), GAME_H / 2 + Phaser.Math.Clamp(lerp(c.y, 0), -limY, limY));
  }

  update(_t: number, dt: number): void {
    if(this.prologueRedirect)return;
    if (!this.started) {
      if (!this.stage.ready) return;
      this.started = true; this.scene.sendToBack('StoryStage'); this.nextShot(); return;
    }
    if (this.ended || this.idx < 0 || this.idx >= this.script.shots.length) return;
    const s = this.script.shots[this.idx];
    this.t += dt;
    this.applyCam(s);
    const once = (k: string, at: number, fn: () => void) => { if (this.t >= at && !this.fired.has(k)) { this.fired.add(k); fn(); } };
    s.fx?.forEach((f, i) => once('fx' + i, f.at, () => this.stage.fx(f.kind)));
    s.sfx?.forEach((f, i) => once('sfx' + i, f.at, () => audio.play(f.kind)));
    const c = s.caption;
    if (c) {
      once('cap', c.at, () => {
        this.fullText = this.resolve(c.text); this.typed = 0;
        const who = c.speaker === 'HERO' ? CHAR_INFO.find((x) => x.id === session.char)?.name ?? '' : c.speaker ?? '';
        this.spk.setText(who).setAlpha(1);
        this.tweens.add({ targets: this.capLine, width: 1500, duration: 420, ease: 'Cubic.easeOut' });
      });
      if (this.fullText && this.t >= c.at) {
        this.typed = Math.min(this.fullText.length, this.typed + dt * 0.036);
        const n = Math.floor(this.typed);
        if (this.cap.text.length !== n) { this.cap.setText(this.fullText.slice(0, n)); if (n % 3 === 0) audio.play('tick'); }
      }
      once('capOut', c.at + c.dur, () => { this.tweens.add({ targets: [this.cap, this.spk], alpha: 0, duration: 400 }); this.tweens.add({ targets: this.capLine, width: 0, duration: 300 }); });
      if (this.t < c.at + c.dur) this.cap.setAlpha(1);
    }
    const p = s.portrait;
    if (p) {
      once('port', p.at, () => {
        const who = p.who === 'HERO' ? session.char : p.who === 'NARRATOR' ? null : p.who;
        if (!who) return;
        const id = who === 'KIBA' ? 'kiba_portrait' : CHARACTERS[who].idle.frames[0];
        setPortraitCrop(this.portImg, id, this.frames[id], 210);
        const x = p.side === 'R' ? GAME_W - 220 : 220, y = GAME_H - 440;
        this.port.setPosition(x + (p.side === 'R' ? 50 : -50), y).setAlpha(0);
        this.tweens.add({ targets: this.port, alpha: 1, x, duration: 300, ease: 'Cubic.easeOut' });
      });
      once('portOut', p.at + p.dur, () => this.tweens.add({ targets: this.port, alpha: 0, duration: 300 }));
    }
    once('fadeOut', s.dur - (s.fadeOut ?? 260), () => this.tweens.add({ targets: this.black, alpha: 1, duration: s.fadeOut ?? 260 }));
    if (this.t >= s.dur) this.nextShot();
  }

  private finish(): void {
    if (this.ended) return;
    this.ended = true;
    this.skipTxt.setVisible(false);
    this.tweens.add({ targets: this.black, alpha: 1, duration: 380, onComplete: () => this.scene.start(this.script.next.scene, this.script.next.data) });
  }
}
