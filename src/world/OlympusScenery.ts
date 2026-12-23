import type Phaser from 'phaser';
import { GAME_W } from '../config/gameConfig';
import { OLYMPUS_ARCHITECTURE, OLYMPUS_ASSETS, OLYMPUS_BANNERS, OLYMPUS_MATERIALS } from '../data/level3Scenery';
import { paintStageFloor } from './PaintedFloor';

type Sector = { id: string; x0: number; x1: number };
const BANNER_CYCLE = [0, 0, 1, 1, 0, 0, 2, 0];

export class OlympusScenery {
  private readonly horizon: Phaser.GameObjects.Image;
  private readonly island: Phaser.GameObjects.Image;
  private readonly doors: Phaser.GameObjects.Image[];
  private readonly banners: Phaser.GameObjects.Image[] = [];
  private doorsOpened = false;
  private time = 0;

  constructor(private scene: Phaser.Scene, sectors: readonly Sector[], worldWidth: number) {
    const horizon = OLYMPUS_ASSETS.horizon;
    const horizonW = GAME_W + (worldWidth - GAME_W) * .075 + 240;
    this.horizon = scene.add.image(-120, 757, horizon.key).setOrigin(0, 1)
      .setDisplaySize(horizonW, 940).setScrollFactor(.075, 0).setDepth(-118);
    this.island = this.place('floating_island', 16530 * .42, 630, 1040, -85)
      .setScrollFactor(.42, 1).setAlpha(.68);
    for (const piece of OLYMPUS_ARCHITECTURE) {
      this.place(piece.id, piece.x, piece.y, piece.width, piece.depth);
    }
    for (const [x, y] of OLYMPUS_BANNERS) {
      this.place('banner_mount', x, y, 118, -34);
      this.banners.push(this.place('banner_0', x, y, 189, -33));
    }

    paintStageFloor(scene, sectors, OLYMPUS_MATERIALS, OLYMPUS_ASSETS);

    this.doors = [-1, 1].map(side => this.place('door_leaf', 19910 + side * 117, 658, 235, -36)
      .setFlipX(side === 1).setTint(0xb4b8c7));
  }

  private place(id: string, x: number, y: number, width: number, depth: number): Phaser.GameObjects.Image {
    const asset = OLYMPUS_ASSETS[id];
    return this.scene.add.image(x, y, asset.key).setOrigin(asset.px / asset.w, asset.py / asset.h)
      .setScale(width / asset.w).setDepth(depth);
  }

  update(light: number, dark: number, dtMs: number, scroll: number): void {
    this.horizon.setAlpha(Math.max(.46, Math.min(1, .88 + (light - 1) * .18 - dark * .28)));
    this.time += dtMs;
    this.banners.forEach((banner, i) => {
      if (banner.x < scroll - 180 || banner.x > scroll + GAME_W + 180) return;
      const frame = BANNER_CYCLE[(Math.floor(this.time / (175 + i * 13)) + i * 3) % BANNER_CYCLE.length];
      const key = OLYMPUS_ASSETS['banner_' + frame].key;
      if (banner.texture.key !== key) banner.setTexture(key);
      banner.setRotation(Math.sin(this.time / 820 + i * 1.71) * .02);
    });
  }

  dropStatue(scroll: number, localX: number, done: () => void): void {
    const statue = this.place('falling_statue', scroll + localX, 703, 158, -41).setTint(0xa9b3c9);
    this.scene.tweens.add({ targets: statue, y: 1120, rotation: 1.14, alpha: 0,
      duration: 2800, ease: 'Quad.easeIn', onComplete: () => { statue.destroy(); done(); } });
  }

  detachIsland(): void {
    this.scene.tweens.add({ targets: this.island, x: this.island.x - 160, y: this.island.y + 28,
      duration: 6000, ease: 'Sine.easeInOut' });
  }

  openDoors(): void {
    if (this.doorsOpened) return;
    this.doorsOpened = true;
    this.doors.forEach((door, i) => this.scene.tweens.add({
      targets: door, x: door.x + (i ? 215 : -215), alpha: 0, duration: 1650, ease: 'Cubic.easeInOut',
    }));
  }
}
