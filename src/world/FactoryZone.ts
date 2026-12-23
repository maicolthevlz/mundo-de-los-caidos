import Phaser from 'phaser';
import { GAME_W } from '../config/gameConfig';
import { FACTORY_PIECES } from './sectors';
import { L1 } from './level1';
import { makeFactoryTextures } from './factoryTextures';
import { makeZoneTextures, rng } from './zoneTextures';
import {NATIVE_ENV,nativeImage,nativeKey} from './definitive/catalog';

const WALL_TOP = -140;
const WALL_BASE = 745;

/**
 * PLANTA INDUSTRIAL (sector E) — ARQUITECTURA estática: nave con muro de hormigón, cerchas y columnas, tuberías,
 * calderas, depósitos, pasarelas con barandilla, suelo con franjas de peligro, rejillas y charcos, y las dos puertas
 * (entrada desde alcantarillado / salida hacia la subida). Todo TEMP_. Lo que se mueve (ventiladores, válvulas,
 * generadores, monitores, luces, vapor, hazards) está definido por DATOS en sectors.ts y lo instancia SectorRuntime.
 */
export class FactoryZone {
  readonly wet: { x0: number; x1: number; y0: number; y1: number }[] = [];
  constructor(private scene: Phaser.Scene) {
    makeZoneTextures(scene); makeFactoryTextures(scene);
    this.build();
  }

  private tile(key: string, x: number, y: number, w: number, h: number, depth: number, tint = 0xffffff) { return this.scene.add.tileSprite(x, y, w, h, key).setOrigin(0, 0).setDepth(depth).setTint(tint); }
  private rect(x: number, y: number, w: number, h: number, color: number, a: number, depth: number) { return this.scene.add.rectangle(x, y, w, h, color, a).setOrigin(0, 0).setDepth(depth); }
  private grad(key: 'TEMP_hgrad' | 'TEMP_vgrad', x0: number, x1: number, y0: number, y1: number, color: number, a: number, depth: number, flip = false) {
    const im = this.scene.add.image(x0, y0, key).setOrigin(0, 0).setDisplaySize(x1 - x0, y1 - y0).setTint(color).setAlpha(a).setDepth(depth);
    return key === 'TEMP_hgrad' ? im.setFlipX(flip) : im.setFlipY(flip);
  }

  private build(): void {
    const s = this.scene, [x0, x1] = L1.factory, W = x1 - x0, r = rng(2718);
    // ---- muro, bóveda oscura y bandas
    this.tile('l1_concrete', x0, WALL_TOP, W, WALL_BASE - WALL_TOP, -78, 0x8f8676);
    this.grad('TEMP_vgrad', x0, x1, WALL_TOP, 380, 0x000000, 0.7, -77);
    this.grad('TEMP_vgrad', x0, x1, 560, WALL_BASE, 0x000000, 0.4, -76.95, true);
    this.rect(x0, 600, W, 14, 0x0a0c10, 0.7, -76.8);
    // cerchas (techo) y columnas con remaches
    this.tile('l1_factory_girder', x0, 6, W, 70, -76.6, 0x9a9488);
    this.tile('l1_factory_girder', x0, 150, W, 70, -76.5, 0x7a766e);
    for (let x = x0 + 200; x < x1 - 60; x += 640) {
      if(NATIVE_ENV.complete&&s.textures.exists(nativeKey('column'))){const f=NATIVE_ENV.frames.column;nativeImage(s,'column',x+37,WALL_BASE,90).setScale((WALL_BASE-WALL_TOP)/(f.h-28)).setDepth(-76.4);}
      else {this.rect(x, WALL_TOP, 74, WALL_BASE - WALL_TOP, 0x2a2f38, 1, -76.4);this.rect(x + 8, WALL_TOP, 12, WALL_BASE - WALL_TOP, 0x8a93a0, 0.35, -76.3);this.rect(x + 74, WALL_TOP, 8, WALL_BASE - WALL_TOP, 0x000000, 0.45, -76.3);}
    }
    // jamba y puertas (entrada y salida): umbral físico igual que en el resto de zonas
    this.rect(x0 - 20, WALL_TOP, 52, WALL_BASE - WALL_TOP, 0x20242c, 1, -76);
    this.rect(x0 + 32, WALL_TOP, 10, WALL_BASE - WALL_TOP, 0x6a7280, 0.6, -76);
    s.add.image(x1 - 140, WALL_BASE, 'l1_factory_door').setOrigin(0.5, 1).setDepth(-72);
    this.rect(x1 - 24, WALL_TOP, 60, WALL_BASE - WALL_TOP, 0x20242c, 1, -71.5);
    // ---- piezas de datos
    for (const p of FACTORY_PIECES) {
      const x = x0 + p.dx, py = p.y ?? 0;
      switch (p.k) {
        case 'pipeH': this.tile('TEMP_pipe_h', x, py, p.w!, p.h ?? 52, -75, p.tint ?? 0x7a8490).setTileScale(1, (p.h ?? 52) / 48); break;
        case 'pipeV': s.add.tileSprite(x, py,p.w??36,p.h??500,'TEMP_pipe_v').setOrigin(0.5, 0).setDepth(-74.5).setTint(p.tint ?? 0x7a8490); break;
        case 'boiler': s.add.image(x, 752, 'l1_factory_boiler').setOrigin(0.5, 1).setScale(p.s ?? 1.2).setDepth(752).setTint(p.tint ?? 0xc8c0b8); break;
        case 'tank': s.add.image(x, 752, 'l1_factory_tank').setOrigin(0.5, 1).setScale(p.s ?? 1.1).setDepth(751).setTint(p.tint ?? 0xc0c8d0); break;
        case 'catwalk': {
          s.add.image(x, py, 'l1_factory_catwalk').setOrigin(0, 0).setDepth(-73.5).setScale(p.s ?? 1).setTint(0xb8b2a6);
          for (let sx = 0; sx < (p.w ?? 640); sx += 320) if(s.textures.exists(nativeKey('column'))){const f=NATIVE_ENV.frames.column;nativeImage(s,'column',x+sx+40,745,30).setScale((745-py-90)/(f.h-28)).setDepth(-73.6).setTint(0x4a525e);}
          break;
        }
        case 'stripe': this.tile('TEMP_hazard_stripe', x, py, p.w!, p.h ?? 20, -57.8, 0xffffff).setAlpha(0.55); break;
        case 'drain': s.add.image(x, py, 'TEMP_drain').setDepth(8).setScale(1, 0.5); break;
        case 'puddle': { const w = p.w ?? 220; s.add.image(x, py, 'TEMP_puddle').setDisplaySize(w, 60).setAlpha(0.8).setDepth(9); this.wet.push({ x0: x - w * 0.38, x1: x + w * 0.38, y0: py - 10, y1: py + 10 }); break; }
        case 'crate': s.add.image(x, py, 'TEMP_crate').setOrigin(0.5, 1).setScale(p.s ?? 1).setDepth(py).setAngle(p.a ?? 0); break;
        case 'plate': s.add.image(x, py, 'TEMP_plate').setScale(p.s ?? 0.8).setDepth(-73).setTint(0xd0c090); break;
      }
    }
    // ---- suelo: hormigón industrial + base sombreada
    this.tile('l1_floor', x0, WALL_BASE, W, 1110 - WALL_BASE, -59, 0x8a8478).setTileScale(1, 0.62);
    s.add.image(x0, WALL_BASE, 'basegrad').setOrigin(0, 1).setDisplaySize(W, 80).setDepth(-58);
    for (let x = x0 + 260; x < x1 - 200; x += 520 + r() * 420) s.add.image(x, 800 + r() * 220, 'l1_grate').setDepth(8).setAlpha(0.95).setScale(1.0, 0.55);
    // entrada/salida: la nave se oscurece hacia los umbrales
    this.grad('TEMP_hgrad', x0, x0 + 260, WALL_TOP, 1110, 0x000000, 0.5, -57);
    this.grad('TEMP_hgrad', x1 - 260, x1, WALL_TOP, 1110, 0x000000, 0.4, -57, true);
    void GAME_W;
  }
}
