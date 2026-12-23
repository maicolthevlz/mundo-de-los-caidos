import Phaser from 'phaser';
import { quality } from '../config/quality';
import { Effects } from './Effects';

/**
 * ILUMINACIÓN 2D barata: dibuja como destellos ADITIVOS (pool fijo de 10 imágenes 'fx_glow') las luces que ya publican
 * los efectos (`Effects.light`: impactos, rayos, anillos, supers). Sin shaders ni render targets; en LOW no hace nada.
 * Intensidad por jerarquía: la da quien llama (jab ≈ 0.3, finisher ≈ 0.55, super ≈ 0.8+).
 */
const N = 10;
export class LightingFX {
  private pool: Phaser.GameObjects.Image[] = [];
  constructor(scene: Phaser.Scene, private fx: Effects) {
    for (let i = 0; i < N; i++) this.pool.push(scene.add.image(0, 0, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD).setDepth(8800).setVisible(false));
  }
  update(camX: number, viewW: number): void {
    const on = quality.q.lights;
    let n = 0;
    if (on) {
      const ls = this.fx.lights;
      for (let i = ls.length - 1; i >= 0 && n < N; i--) {
        const l = ls[i];
        if (l.x < camX - l.r || l.x > camX + viewW + l.r) continue; // fuera de cámara: no se pinta
        const k = 1 - l.t / l.ms;
        this.pool[n++].setVisible(true).setPosition(l.x, l.y).setDisplaySize(l.r * 1.7, l.r * 1.7).setTint(l.color).setAlpha(Math.min(0.7, l.a * 0.8 * k * k));
      }
    }
    for (let i = n; i < N; i++) if (this.pool[i].visible) this.pool[i].setVisible(false);
  }
  destroy(): void { for (const g of this.pool) g.destroy(); this.pool.length = 0; }
}
