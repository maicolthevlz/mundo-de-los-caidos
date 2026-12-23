import Phaser from 'phaser';
import { quality } from '../config/quality';
import type { Fighter } from '../core/Fighter';
import type { Rect } from './wetTypes';

/**
 * Reflejos SIMULADOS en charcos: copia espejada (solo las piernas, recortadas) del sprite actual del luchador,
 * dibujada bajo sus pies con tinte frío y alfa bajo. Sin assets nuevos y sin cambiar la escala de nadie
 * (usa la misma escala del sprite original, invertida en vertical). Solo con calidad ALTA.
 */
export class Reflections {
  private imgs = new Map<Fighter, Phaser.GameObjects.Image>();
  /** estadística QA */
  active = 0;

  constructor(private scene: Phaser.Scene, private wet: Rect[]) {}

  private inPuddle(f: Fighter): number {
    for (const r of this.wet) if (f.x > r.x0 - 30 && f.x < r.x1 + 30 && f.y > r.y0 - 22 && f.y < r.y1 + 26) return 1;
    return 0;
  }

  update(fighters: Fighter[]): void {
    let n = 0;
    const on = quality.q.reflections;
    for (const f of fighters) {
      let im = this.imgs.get(f);
      const wet = on && f.team !== 'neutral' && !f.dead && f.rig.main.visible && this.inPuddle(f);
      if (!wet || f.z > 40) { if (im) im.setVisible(false); continue; }
      const m = f.rig.main;
      if (!im) { im = this.scene.add.image(0, 0, m.texture.key).setBlendMode(Phaser.BlendModes.NORMAL); this.imgs.set(f, im); }
      n++;
      const frame = m.frame;
      im.setTexture(m.texture.key, frame.name as string).setVisible(true);
      im.setOrigin(m.originX, m.originY);
      // legs only: R px de pantalla por encima del pivote → en coords del frame
      const sy = Math.abs(m.scaleY) || 1;
      const R = Math.min(frame.realHeight * m.originY, 150 / sy);
      const piv = frame.realHeight * m.originY;
      im.setCrop(0, piv - R, frame.realWidth, R);
      // espejo sobre la línea de suelo: el pivote queda bajo el suelo a la misma distancia que el vuelo
      im.setScale(m.scaleX, -sy);
      im.setAngle(0);
      im.setPosition(m.x, f.y + f.z + 6);
      im.setDepth(11.5);
      im.setAlpha(Math.max(0, 0.36 * (1 - f.z / 40)));
      im.setTint(0x8fa6d0);
    }
    this.active = n;
    // limpia reflejos de luchadores eliminados
    if (this.imgs.size > fighters.length + 8) for (const [k, v] of this.imgs) if (!fighters.includes(k)) { v.destroy(); this.imgs.delete(k); }
  }

  destroy(): void { for (const v of this.imgs.values()) v.destroy(); this.imgs.clear(); }
}
