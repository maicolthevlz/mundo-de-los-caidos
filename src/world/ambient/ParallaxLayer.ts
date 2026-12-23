import Phaser from 'phaser';

/**
 * Las 6 capas de profundidad del nivel (de lejos a cerca). `depth` ordena el render; `sf` es el factor de scroll.
 *   FAR         ciudad lejana / cielo (se mueve muy poco)
 *   MID         bloques medios
 *   ARCH        arquitectura jugable (fachadas, muros de túnel, estructuras de fábrica)
 *   GAMEPLAY    suelo, personajes, enemigos, props destruibles (depth = y)
 *   FOREGROUND  ocasional, sólo en los bordes y NUNCA encima de la banda de combate
 *   ATMOSPHERE  humo / ceniza / viñeta / tintes de sector (encima de todo, bajo la UI)
 */
export const LAYERS = {
  FAR: { depth: -100, sf: 0.4 },
  MID: { depth: -90, sf: 0.65 },
  ARCH: { depth: -78, sf: 1 },
  GAMEPLAY: { depth: 0, sf: 1 },
  FOREGROUND: { depth: 50000, sf: 1.22 },
  ATMOSPHERE: { depth: 60000, sf: 1 },
} as const;
export type LayerName = keyof typeof LAYERS;

export class ParallaxLayer {
  readonly objs: Phaser.GameObjects.GameObject[] = [];
  constructor(private scene: Phaser.Scene, readonly name: LayerName, private sfOverride?: number) {}
  get sf(): number { return this.sfOverride ?? LAYERS[this.name].sf; }
  /** Registra un objeto en la capa: aplica scrollFactor y suma `dz` (sub-orden) a la profundidad de la capa. */
  add<T extends Phaser.GameObjects.GameObject & { setScrollFactor(x: number, y?: number): unknown; setDepth(d: number): unknown }>(o: T, dz = 0): T {
    o.setScrollFactor(this.sf, 1); o.setDepth(LAYERS[this.name].depth + dz);
    this.objs.push(o); return o;
  }
  setVisible(v: boolean): void { for (const o of this.objs) (o as unknown as Phaser.GameObjects.Image).setVisible(v); }
  destroy(): void { for (const o of this.objs) o.destroy(); this.objs.length = 0; }
}
