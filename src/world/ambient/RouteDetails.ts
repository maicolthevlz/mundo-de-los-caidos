import type Phaser from 'phaser';
import { GAME_W } from '../../config/gameConfig';
import { quality } from '../../config/quality';
import type { SectorDef } from '../sectors';
import type { WorldEvent } from '../living/types';
import { SECTOR_DIRECTION, type SectorDirection } from '../../data/sectorDirection';

type Motif = 'street' | 'storm' | 'marble' | 'iron' | 'rift' | 'origin';
const profiles: Record<number, { motif: Motif; shade: number; light: number; spacing: number }> = {
  1: { motif: 'street', shade: 0x22252a, light: 0x9b957b, spacing: 310 },
  2: { motif: 'storm', shade: 0x304047, light: 0x91abb1, spacing: 365 },
  3: { motif: 'marble', shade: 0x695b54, light: 0xd0b89b, spacing: 400 },
  4: { motif: 'iron', shade: 0x261f26, light: 0xa46a4c, spacing: 340 },
  5: { motif: 'rift', shade: 0x272237, light: 0x8d799a, spacing: 440 },
  6: { motif: 'origin', shade: 0x52414d, light: 0xc9af79, spacing: 460 },
};

type Point = readonly [number, number];
const outline: Record<Motif, readonly Point[]> = {
  street: [[-38, 2], [-25, -6], [2, -8], [45, -3], [32, 4], [-11, 7]],
  storm: [[-31, 3], [-19, -4], [-8, -16], [16, -10], [32, 1], [17, 6]],
  marble: [[-36, 3], [-23, -11], [15, -14], [34, -4], [29, 6], [-18, 9]],
  iron: [[-26, -7], [28, -7], [38, 6], [-35, 6]],
  rift: [[-30, 4], [-9, -6], [-4, -2], [13, -10], [25, -6], [7, 2], [2, 0], [-17, 6]],
  origin: [[-28, 3], [-11, -12], [3, -9], [9, -18], [22, -4], [31, 3], [4, 8]],
};

/** Detalles visuales bajo el combate. Coordenadas fijas, sin físicas ni RNG global. */
export class RouteDetails {
  private floor: Phaser.GameObjects.Graphics;
  private loose: Phaser.GameObjects.Graphics;
  private chunk = -1;
  private clock = 0;
  private gust?: { x: number; y: number; age: number; radius: number };
  private localClocks = new Map<number, number>();
  private visibleFamilies = new Set<string>();

  constructor(scene: Phaser.Scene, private level: number, private sectors: readonly SectorDef[],
    private sample?: (x: number, y: number) => { timeScale: number; windX: number } | undefined) {
    this.floor = scene.add.graphics().setDepth(8.1);
    this.loose = scene.add.graphics().setDepth(8.2);
  }

  react(event: WorldEvent): void {
    this.gust = { x: event.x, y: event.y, age: 0, radius: Math.max(1, event.radius ?? 280) };
  }

  update(scroll: number, dtMs: number, wind: number): void {
    const profile = profiles[this.level];
    if (!profile) return;
    const tick = Math.min(50, Math.max(0, dtMs));
    this.clock += tick;
    if (this.gust) {
      this.gust.age += dtMs;
      if (this.gust.age >= 760) this.gust = undefined;
    }
    const start = Math.floor(scroll / profile.spacing);
    const stop = start + Math.ceil(GAME_W / profile.spacing) + 2;
    const redraw = start !== this.chunk;
    if (redraw) {
      this.floor.clear();
      this.chunk = start;
    }
    this.loose.clear();
    this.visibleFamilies.clear();
    for (const key of this.localClocks.keys()) if (key < start - 1 || key > stop) this.localClocks.delete(key);
    for (let i = Math.max(0, start - 1); i <= stop; i++) {
      const x = i * profile.spacing + 108 + (i * 173 % 137);
      const sector = this.sectors.find(s => x >= s.x0 && x < s.x1);
      if (!sector) continue;
      const direction = SECTOR_DIRECTION[this.level]?.[sector.id];
      if (direction && (i * 43 % 107) / 107 > direction.density) continue;
      const y = i % 3 === 0 ? 794 + (i * 13 % 40) : 947 + (i * 17 % 54);
      if (redraw) this.drawDetail(profile, x, y, .7 + (i % 5) * .12);
      if (!direction || (quality.level === 'low' && i % 2 !== 0)) continue;
      const local = this.sample?.(x, y);
      const clock = (this.localClocks.get(i) ?? this.clock) + tick * (local?.timeScale ?? 1);
      this.localClocks.set(i, clock);
      this.visibleFamilies.add(direction.family);
      this.drawLoose(direction, x, y, i, wind + (local?.windX ?? 0), clock);
    }
  }

  get debug() { return { level: this.level, activeAnchors: this.localClocks.size, families: [...this.visibleFamilies] }; }

  private drawDetail(p: typeof profiles[number], x: number, y: number, scale: number): void {
    const g = this.floor;
    g.fillStyle(0x080a10, .27).fillEllipse(x + 1, y + 2, 85 * scale, 15 * scale);
    g.fillStyle(p.shade, .82).fillPoints(outline[p.motif].map(([a, b]) =>
      ({ x: x + a * scale, y: y + b * scale })), true);
    g.lineStyle(1.4, p.light, .48);
    if (p.motif === 'iron') {
      for (let i = -2; i <= 2; i++) g.lineBetween(x + i * 9, y - 4, x + i * 9 + 4, y + 3);
    } else {
      g.lineBetween(x - 21 * scale, y, x - 7 * scale, y - 5 * scale);
      g.lineBetween(x - 6 * scale, y - 5 * scale, x + 13 * scale, y - 3 * scale);
    }
  }

  private drawLoose(p: SectorDirection, x: number, y: number, index: number, wind: number, localClock: number): void {
    const t = localClock / 1000 + index * 1.7;
    const phase = t / p.period % 1;
    const wave = phase * Math.PI * 2;
    const gust = this.gust;
    const proximity = gust ? Math.max(0, 1 - Math.hypot(gust.x - x, (gust.y - y) * 2) / gust.radius) : 0;
    const lift = gust ? 22 * proximity * Math.sin(Math.PI * Math.min(1, gust.age / 760)) : 0;
    const g = this.loose;
    const alpha = Math.sin(Math.PI * phase);
    const drift = p.drift + Math.min(20, Math.abs(wind) * .11);
    const a = x + 18 + (phase - .5) * drift * (wind > 0 ? 1 : -1) * 2;
    const b = y - lift;
    g.fillStyle(p.color, alpha * .48);
    switch (p.family) {
      case 'paper': case 'cloth': case 'petal': case 'leaf': {
        const fold = 3 + Math.abs(Math.sin(wave * 3)) * 4;
        const hop = Math.abs(Math.sin(wave)) * 12;
        g.fillPoints([{ x: a - 9, y: b - hop }, { x: a + 2, y: b - hop - fold },
          { x: a + 10, y: b - hop - 2 }, { x: a + 1, y: b - hop + 3 }], true);
        break;
      }
      case 'drip':
        if (phase < .26) g.fillEllipse(x + 18, b - 48 + 48 * (phase / .26) ** 2, 2, 9);
        else if (phase < .54) g.lineStyle(1, p.color, .32 * (1 - (phase - .26) / .28))
          .strokeEllipse(x + 18, b, 5 + (phase - .26) * 55, 3 + (phase - .26) * 17);
        break;
      case 'water': case 'sheen': case 'fracture':
        g.lineStyle(p.family === 'fracture' ? 2 : 1, p.color, alpha * (.23 + proximity * .18));
        g.lineBetween(a - 20, b, a + 3, b - 3).lineBetween(a + 5, b - 3, a + 14, b - 5);
        break;
      case 'vent': case 'steam': case 'mist':
        g.fillStyle(p.color, .13 * alpha).fillEllipse(a, b - phase * 26, 20 + phase * 36, 5 + phase * 8);
        break;
      case 'spark': case 'ember': case 'gold':
        if (p.family !== 'spark' || phase < .26) g.fillCircle(a, b - phase * (p.family === 'gold' ? 42 : 22), 1 + alpha);
        break;
      case 'chain':
        g.lineStyle(1.2, p.color, .5 * alpha);
        for (let link = 0; link < 4; link++) {
          g.strokeEllipse(x + 18 + Math.sin(wave) * link * 1.7, b - 28 + link * 6, 5, 9);
        }
        break;
      case 'shard': {
        const y2 = b - 20 - Math.sin(wave) * 10;
        g.fillTriangle(a - 6, y2 + 3, a + Math.sin(wave) * 8, y2 - 7, a + 8, y2 + 3);
        break;
      }
      case 'snow': case 'ash': case 'dust':
        g.fillEllipse(a, b - 24 + (Math.sin(wave) + 1) * 7, p.family === 'snow' ? 8 : 4, 2);
        break;
    }
  }

  destroy(): void {
    this.floor.destroy();
    this.loose.destroy();
  }
}
