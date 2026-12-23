import Phaser from 'phaser';
import { GAME_H, GAME_W } from '../config/gameConfig';
import { audio } from '../core/audioHooks';
import { flow, session } from '../flow/session';
import { registerSceneBack } from '../mobile/backNav';
import { CompositionClock } from './CompositionClock';
import { PrologueAssetCache } from './PrologueAssetCache';
import { prologueTexturePort } from './PrologueTexturePort';
import { MotionComicStage, type ComicView } from './MotionComicStage';
import { MOTION_COMIC_ASSETS, MOTION_COMIC_PILOT } from './motionComicPilot';
import type { ComicPage } from './motionComicTypes';

const PAGES = MOTION_COMIC_PILOT;
const CUT_MS = 850;
const STYLE = { fontFamily: 'Arial, sans-serif', fontSize: '28px', color: '#eadfc8' };
const seconds = (ms: number) => '0:' + String(Math.floor(ms / 1000)).padStart(2, '0');

const pageKeys = new Map(PAGES.map(page => [page, [...new Set(page.panels.flatMap(panel =>
  panel.layers.flatMap(layer => MOTION_COMIC_ASSETS.assets[layer.asset].frames
    .slice(0, layer.frames?.length ?? 1).map(frame => frame.key)),
))]]));

export class MotionComicScene extends Phaser.Scene {
  private clock!: CompositionClock<ComicPage>;
  private assets!: PrologueAssetCache;
  private stage!: MotionComicStage;
  private current?: ComicView;
  private outgoing?: ComicView;
  private cut = CUT_MS;
  private sounds = 0;
  private speed = 1;
  private exit = -1;
  private pauseButton!: Phaser.GameObjects.Text;
  private speedButton!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private overlay!: Phaser.GameObjects.Graphics;
  private shade!: Phaser.GameObjects.Rectangle;
  private waiting!: Phaser.GameObjects.Text;
  private retry!: Phaser.GameObjects.Text;

  constructor() { super('MotionComic'); }

  create(): void {
    if (new URLSearchParams(location.search).get('qa') !== '1') {
      this.scene.start('Prologue');
      return;
    }
    flow.busy = false;
    session.level = 1;
    session.checkpoint = null;
    session.carry = null;
    this.clock = new CompositionClock(PAGES);
    this.assets = new PrologueAssetCache(prologueTexturePort(this, MOTION_COMIC_ASSETS));
    this.stage = new MotionComicStage(this, MOTION_COMIC_ASSETS);
    this.current = this.outgoing = undefined;
    this.sounds = 0;
    this.speed = 1;
    this.cut = CUT_MS;
    this.exit = -1;
    this.cameras.main.setBackgroundColor(0x100f12);
    this.overlay = this.add.graphics().setDepth(500);
    this.shade = this.add.rectangle(0, 0, GAME_W, GAME_H, 0x100f12, 0).setOrigin(0).setDepth(700);
    this.add.rectangle(0, 984, GAME_W, 96, 0x100f12).setOrigin(0).setDepth(800);
    this.status = this.add.text(55, 1031, '', STYLE).setOrigin(0, .5).setDepth(801);
    this.waiting = this.add.text(960, 500, 'Cargando composición…', { ...STYLE, fontSize: '40px',
      backgroundColor: '#100f12', padding: { x: 20, y: 14 } }).setOrigin(.5).setDepth(810);
    this.retry = this.button(960, 584, 260, 'Reintentar', () => this.assets.retry()).setVisible(false);
    if (PAGES.length === 1) {
      this.button(914, 1030, 240, 'Desde el inicio', () => this.restart());
    } else {
      this.button(850, 1030, 115, '‹', () => this.jump(this.clock.index - 1));
      this.button(980, 1030, 115, '›', () => this.jump(this.clock.index + 1));
    }
    this.pauseButton = this.button(1156, 1030, 200, 'Pausa', () => this.pause(!this.clock.paused));
    this.speedButton = this.button(1360, 1030, 150, '1×', () => this.setSpeed(this.speed === 1 ? .5 : 1));
    this.button(1634, 1030, 330, 'Saltar al nivel', () => this.finish());
    const keyboard = this.input.keyboard;
    keyboard?.on('keydown-SPACE', (event: KeyboardEvent) => {
      event.preventDefault();
      if (!event.repeat) this.pause(!this.clock.paused);
    });
    keyboard?.on('keydown-LEFT', () => this.jump(this.clock.index - 1));
    keyboard?.on('keydown-RIGHT', () => this.jump(this.clock.index + 1));
    keyboard?.on('keydown-ESC', () => this.finish());
    registerSceneBack(this, () => { this.finish(); return true; });
    audio.setPaused(false);
    audio.music('story');
    audio.ambient('wind');

    const api = {
      page: (n: number) => this.jump(n - 1), pause: () => this.pause(true), play: () => this.pause(false),
      speed: (n: number) => this.setSpeed(n), finish: () => this.finish(),
      seek: (ms: number) => this.seekWithinPage(ms),
      snapshot: () => ({
        page: this.clock.index + 1, id: this.current?.page.id, elapsed: this.clock.elapsed,
        paused: this.clock.paused, speed: this.speed, loading: this.waiting.visible, assets: this.assets.debug,
        panels: this.current?.panels.filter(panel => panel.content.visible).map(panel => ({
          id: panel.spec.id,
          bounds: panel.bounds, revealed: panel.revealed,
          layers: panel.layers.filter(layer => layer.image.visible && layer.image.alpha > 0)
            .map(layer => ({ asset: layer.spec.asset, frame: layer.image.texture.key,
              scale: layer.image.scale, overflow: Boolean(layer.spec.overflow) })),
        })),
        lettering: this.current?.lettering.filter(({ root }) => root.alpha > .5)
          .map(({ spec }) => ({ kind: spec.kind, text: spec.text })),
        soundsTriggered: this.sounds,
      }),
    };
    const target = window as Window & { __motionComicQa?: typeof api };
    target.__motionComicQa = api;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.current) this.stage.destroy(this.current);
      if (this.outgoing) this.stage.destroy(this.outgoing);
      this.current = this.outgoing = undefined;
      this.assets.destroy();
      audio.setPaused(false);
      audio.ambient(null);
      if (target.__motionComicQa === api) delete target.__motionComicQa;
    });
  }

  private button(x: number, y: number, width: number, label: string, action: () => void): Phaser.GameObjects.Text {
    const text = this.add.text(x, y, label, { ...STYLE, align: 'center',
      backgroundColor: '#29252a', fixedWidth: width, fixedHeight: 72 })
      .setPadding(0, 18).setOrigin(.5).setDepth(801).setInteractive({ useHandCursor: true });
    text.on('pointerdown', action);
    return text;
  }

  private pause(value: boolean): void {
    if (this.exit >= 0) return;
    this.clock.paused = value;
    this.pauseButton.setText(value ? 'Reanudar' : 'Pausa');
    audio.setPaused(value);
  }

  private setSpeed(speed: number): void {
    if (this.exit >= 0 || (speed !== .5 && speed !== 1)) return;
    this.speed = speed;
    this.speedButton.setText(speed === 1 ? '1×' : '½×');
  }

  private jump(index: number): void {
    if (this.exit >= 0 || !Number.isInteger(index) || index < 0 || index >= PAGES.length || index === this.clock.index) return;
    this.clock.seek(index);
  }

  private restart(): void {
    if (this.exit >= 0) return;
    this.clock.seek(0);
    this.sounds = 0;
    this.pause(false);
  }

  private seekWithinPage(ms: number): void {
    if (this.exit >= 0 || !Number.isFinite(ms) || this.clock.current !== this.current?.page) return;
    this.pause(true);
    this.cut = CUT_MS;
    this.clock.elapsed = Math.max(0, Math.min(this.clock.current.duration - 1, ms));
    this.sounds = (this.clock.current.sounds ?? []).filter(event => event.at <= this.clock.elapsed).length;
  }

  private finish(): void {
    if (this.exit >= 0) return;
    this.exit = 0;
    this.waiting.setVisible(false);
    this.retry.setVisible(false);
    audio.setPaused(false);
  }

  private install(): void {
    if (this.outgoing) this.stage.destroy(this.outgoing);
    this.outgoing = this.current;
    if (this.outgoing) this.stage.place(this.outgoing, 0);
    this.current = this.stage.create(this.clock.current, 100);
    this.cameras.main.setBackgroundColor(this.clock.current.paper ?? 0x100f12);
    this.cut = this.outgoing && !this.clock.paused ? 0 : CUT_MS;
    this.sounds = 0;
  }

  update(_time: number, rawDt: number): void {
    if (!this.clock || document.hidden) return;
    const dt = Math.min(100, Math.max(0, rawDt));
    if (this.exit >= 0) {
      const before = this.exit;
      this.exit = Math.min(420, this.exit + dt);
      this.shade.setAlpha(this.exit / 420);
      if (before < 420 && this.exit >= 420) this.scene.start('Level', { fromPrologue: true });
      return;
    }
    const { current, next } = this.clock;
    const currentKeys = pageKeys.get(current)!;
    const nextKeys = next ? pageKeys.get(next)! : [];
    const live = [this.current?.page, this.outgoing?.page].flatMap(page => page ? pageKeys.get(page)! : []);
    this.assets.ensure([...currentKeys, ...nextKeys, ...live]);
    const missingCurrent = !this.assets.ready(currentKeys);
    const step = dt * this.speed;
    const waitingNext = !this.clock.paused && !!next && this.clock.elapsed + step >= current.duration
      && !this.assets.ready(nextKeys);
    const blocked = missingCurrent || waitingNext;
    const failed = blocked && this.assets.failed(missingCurrent ? currentKeys : nextKeys);
    this.waiting.setText(failed ? 'No se pudo cargar la composición' : 'Cargando composición…').setVisible(blocked);
    this.retry.setVisible(failed);
    this.status.setText(PAGES.length === 1
      ? seconds(this.clock.elapsed) + ' / ' + seconds(current.duration)
      : (this.clock.index + 1) + ' / ' + PAGES.length);
    if (missingCurrent) return;
    if (this.current?.page !== current) this.install();
    if (!blocked && this.clock.advance(step)) this.install();
    if (!blocked && !this.clock.paused) {
      this.cut += step;
      const events = this.clock.current.sounds ?? [];
      while (this.sounds < events.length && this.clock.elapsed >= events[this.sounds].at) {
        audio.play(events[this.sounds++].kind);
      }
    }
    const fraction = Math.min(1, this.cut / CUT_MS);
    const transition = this.clock.current.transition;
    const moving = ['diagonal', 'slide', 'page'].includes(transition);
    if (this.outgoing) {
      if (fraction >= 1) {
        this.stage.destroy(this.outgoing);
        this.outgoing = undefined;
      } else {
        this.stage.render(this.outgoing, this.outgoing.time, 1, transition === 'page' ? -GAME_W * fraction : 0);
      }
    }
    if (this.current) this.stage.render(this.current, this.clock.elapsed, fraction,
      moving ? (1 - fraction) * (transition === 'page' ? GAME_W : 720) : 0);
    this.stage.transition(this.overlay, transition, fraction);
    if (this.clock.finished) this.finish();
  }
}
