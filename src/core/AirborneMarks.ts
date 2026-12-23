import Phaser from 'phaser';
import type { Fighter } from './Fighter';

/**
 * MARCA DE SUELO EN EL AIRE.
 *
 * Calle de Ceniza es asfalto mojado casi negro (luminancia ~30/255): una sombra negra
 * apenas lo oscurece 3-5 niveles y, en un juggle, el cuerpo lanzado parecía estar de pie
 * sobre la acera del fondo. Además de la sombra, cada cuerpo en el aire proyecta un
 * brillo frío muy tenue alrededor de su sombra — el asfalto mojado que recoge la luz de
 * las farolas — que dice exactamente dónde está en profundidad.
 *
 * Una sola Graphics compartida (sin imágenes por luchador ni asignaciones por frame),
 * por debajo de todos los cuerpos y objetos y por encima de las sombras de suelo.
 */
export const AIR_MARK = {
  depth: 501,
  minZ: 28,          // por debajo de esto no hace falta: la sombra ya toca los pies
  fullZ: 120,        // altura a la que alcanza su intensidad máxima
  alpha: 0.2,
  color: 0x8fa6c8,
  widthMul: 1.12,
  aspect: 0.26,
};

type Marked = Fighter & { def?: { attack?: unknown } };

export class AirborneMarks {
  private readonly g: Phaser.GameObjects.Graphics;
  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(AIR_MARK.depth).setBlendMode(Phaser.BlendModes.ADD);
  }

  render(fighters: readonly Fighter[], alpha: number): void {
    const g = this.g, M = AIR_MARK;
    g.clear();
    for (const f of fighters as readonly Marked[]) {
      if (f.dead || !f.shadow.visible) continue;
      if (f.team !== 'player' && !f.def?.attack) continue;           // solo cuerpos de combate
      const z = f.prevZ + (f.z - f.prevZ) * alpha;
      if (z < M.minZ) continue;
      const k = Math.min(1, (z - M.minZ) / (M.fullZ - M.minZ));
      const x = f.prevX + (f.x - f.prevX) * alpha, y = f.prevY + (f.y - f.prevY) * alpha - Math.max(f.baseZ, 0);
      const w = f.shadowWidth * Math.max(0.5, 1 - z / 600) * M.widthMul, h = w * M.aspect;
      g.lineStyle(7, M.color, M.alpha * 0.3 * k).strokeEllipse(x, y + 2, w * 1.06, h * 1.18);
      g.lineStyle(2.5, M.color, M.alpha * k).strokeEllipse(x, y + 2, w, h);
    }
  }

  destroy(): void { this.g.destroy(); }
}
