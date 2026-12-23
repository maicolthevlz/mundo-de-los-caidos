import type Phaser from 'phaser';

type Sector = { id: string; x0: number; x1: number };
type Material = { key: string; w: number; h: number; tileable?: boolean };

export function paintStageFloor(scene: Phaser.Scene, sectors: readonly Sector[], materials: Record<string, string>, assets: Record<string, Material>): void {
  const tileWidth = 1080, floorY = 740, floorHeight = 420, fade = 160, strips = 16;
  const addBand = (material: Material, sector: Sector, left: number, right: number, alpha: number, depth: number) => {
    // Sector-wide art retains one composition. The arena seal covers a
    // single span and keeps the same texture coordinates in the entry fade.
    const origin = material.tileable === false ? sector.x0 - fade : 0;
    const repeatWidth = material.tileable === false ? sector.x1 + fade - origin : tileWidth;
    const sx = repeatWidth / material.w;
    for (let i = Math.floor((left - origin) / repeatWidth); i < Math.ceil((right - origin) / repeatWidth); i++) {
      const x = origin + i * repeatWidth;
      const start = Math.max(left, x), end = Math.min(right, x + repeatWidth);
      if (end <= start) continue;
      scene.add.image(x, floorY, material.key).setOrigin(0).setScale(sx, floorHeight / material.h)
        .setCrop((start - x) / sx, 0, (end - start) / sx, material.h).setDepth(depth).setAlpha(alpha);
    }
  };
  let previous = '';
  sectors.forEach((sector, i) => {
    const id = materials[sector.id], material = assets[id];
    const changed = i > 0 && previous !== id, depth = -6 + i * .01;
    addBand(material, sector, i === 0 ? -280 : sector.x0 + (changed ? fade : 0), sector.x1 + fade, 1, depth);
    if (changed) for (let strip = 0; strip < strips; strip++) {
      const width = fade * 2 / strips, x = sector.x0 - fade + strip * width;
      addBand(material, sector, x, x + width, (strip + .5) / strips, depth);
    }
    previous = id;
  });
}
