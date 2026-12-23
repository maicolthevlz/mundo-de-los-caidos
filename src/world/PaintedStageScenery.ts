import type Phaser from 'phaser';
import { GAME_W } from '../config/gameConfig';
import type { SceneryPiece, StagePainting } from '../data/paintedScenery';
import { paintStageFloor } from './PaintedFloor';

type Sector = { id: string; x0: number; x1: number };

export class PaintedStageScenery {
  private readonly horizon: Phaser.GameObjects.Image;
  private readonly floating: { image: Phaser.GameObjects.Image; y: number; distance: number }[] = [];
  private readonly doors = new Map<number, Phaser.GameObjects.Image[]>();
  private time = 0;

  constructor(private scene: Phaser.Scene, private art: StagePainting, sectors: readonly Sector[], worldWidth: number) {
    const parallax = .056;
    this.horizon = scene.add.image(-120, 768, art.assets.horizon.key).setOrigin(0, 1)
      .setDisplaySize(GAME_W + (worldWidth - GAME_W) * parallax + 240, 890)
      .setScrollFactor(parallax, 0).setDepth(-119.5);
    for (const piece of art.pieces) {
      const image = this.place(piece);
      if (piece.drift) this.floating.push({ image, y: piece.y, distance: piece.drift });
    }
    for (const { x, y, leafWidth } of art.doors) {
      const pair = [-1, 1].map(side => this.place({
        id: 'door_leaf', x: x + side * leafWidth / 2, y, width: leafWidth, depth: -37,
      }).setFlipX(side > 0));
      this.doors.set(x, pair);
    }
    paintStageFloor(scene, sectors, art.materials, art.assets);
  }

  private place(piece: SceneryPiece): Phaser.GameObjects.Image {
    const asset = this.art.assets[piece.id];
    const scale = Math.min(piece.width / asset.w, (piece.height ?? Infinity) / asset.h);
    return this.scene.add.image(piece.x, piece.y, asset.key)
      .setOrigin(asset.px / asset.w, asset.py / asset.h).setScale(scale)
      .setDepth(piece.depth ?? -39).setAlpha(piece.alpha ?? 1);
  }

  update(light: number, dark: number, dtMs: number): void {
    this.time += dtMs;
    this.horizon.setAlpha(Math.max(.48, Math.min(1, .92 + (light - 1) * .15 - dark * .27)));
    this.floating.forEach(({ image, y, distance }, i) => {
      image.setY(y + Math.sin(this.time / 1800 + i * 1.7) * distance);
    });
  }

  openDoors(x: number): boolean {
    const pair = this.doors.get(x);
    if (!pair) return false;
    for (const [i, leaf] of pair.entries()) {
      if (this.scene.tweens.isTweening(leaf) || !leaf.visible) continue;
      this.scene.tweens.add({ targets: leaf, x: leaf.x + (i ? 1 : -1) * leaf.displayWidth,
        alpha: 0, duration: 1800, ease: 'Cubic.easeInOut', onComplete: () => { leaf.setVisible(false); } });
    }
    return true;
  }

  dropStatue(x: number): boolean {
    if (!this.art.assets.falling_guardian) return false;
    const image = this.place({ id: 'falling_guardian', x, y: 635, width: 139, depth: -40 });
    this.scene.tweens.add({ targets: image, y: 1070, rotation: 1.08, alpha: 0,
      duration: 2700, ease: 'Quad.easeIn', onComplete: () => image.destroy() });
    return true;
  }

  shakeIslands(): void {
    for (const { image } of this.floating) {
      if (this.scene.tweens.isTweening(image)) continue;
      this.scene.tweens.add({ targets: image, x: image.x - 105, duration: 3600, ease: 'Sine.easeInOut', yoyo: true });
    }
  }
}
