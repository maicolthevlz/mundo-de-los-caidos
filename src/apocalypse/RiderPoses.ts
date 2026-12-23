import type Phaser from 'phaser';
import type { FrameDef } from '../config/kibaFrames';
import type { CharacterConfig } from '../config/characters';

// =====================================================================
//  Operación Campaña Legendaria · poses de JINETE para todo el reparto.
//
//  Kiba tiene poses pintadas de moto y de dragón (Codex). Brann usa el arte de
//  Kiba teñido en todo el juego, así que hereda esas mismas poses con su tinte.
//  Soren, Luna y Azael montan con SUS propios dibujos: se elige, por estado,
//  la pose agachada/recogida de su animación de salto o de aterrizaje (rodillas
//  flexionadas, torso adelantado), con un giro de inclinación por estado.
//
//  Contrato de sustitución (Codex): `moto-<char>-<estado>.png` y
//  `<char>-<pose-de-dragón>.png` con el mismo pivote que las de Kiba; cuando
//  existan, `paintedRider()` las prefiere sin tocar este módulo.
// =====================================================================

export type RideState = 'base' | 'lean' | 'brake' | 'air' | 'hurt' | 'attack' | 'drift';
interface PoseSpec { frame: string; rot?: number; dx?: number; dy?: number }
type Table = Partial<Record<RideState, PoseSpec>> & { base: PoseSpec };

const TABLE: Record<string, Table> = {
  SOREN: {
    base: { frame: 'soren_jump_1', rot: -0.05 },
    lean: { frame: 'soren_jump_1', rot: -0.14, dx: 10 },
    brake: { frame: 'soren_jump_6', rot: 0.08, dx: -8 },
    air: { frame: 'soren_jump_3', rot: -0.08, dy: -10 },
    drift: { frame: 'soren_jump_6', rot: -0.16 },
    hurt: { frame: 'soren_jump_6', rot: 0.2, dx: -14 },
  },
  LUNA: {
    base: { frame: 'luna_land_02', rot: -0.03 },
    lean: { frame: 'luna_land_02', rot: -0.12, dx: 10 },
    brake: { frame: 'luna_land_01', rot: 0.06 },
    air: { frame: 'luna_jump_03', rot: -0.06, dy: -8 },
    drift: { frame: 'luna_land_01', rot: -0.14 },
  },
  AZAEL: {
    base: { frame: 'azael_jump_01', rot: -0.03 },
    lean: { frame: 'azael_jump_02', rot: -0.1, dx: 10 },
    brake: { frame: 'azael_land_02', rot: 0.07 },
    air: { frame: 'azael_jump_02', rot: -0.06, dy: -8 },
    drift: { frame: 'azael_land_02', rot: -0.14 },
  },
};

/** Personajes con poses pintadas de Kiba (Kiba y Brann, que usa su arte teñido). */
export const usesKibaRiderArt = (charId: string): boolean => charId === 'KIBA' || charId === 'BRANN';

export interface RiderPose { tex: string; ox: number; oy: number; scale: number; rot: number; dx: number; dy: number }

/** Pose de jinete compuesta con los dibujos del propio personaje. `size` = escala relativa a su altura de juego. */
export function riderPose(scene: Phaser.Scene, frames: Record<string, FrameDef>, cfg: CharacterConfig, state: RideState, size: number): RiderPose | null {
  const t = TABLE[cfg.id]; if (!t) return null;
  let spec: PoseSpec = t[state] ?? t.base, id = spec.frame;
  if (state === 'hurt' && !t.hurt) { id = cfg.ko.light; spec = { frame: id, rot: 0.18, dx: -12 }; }
  if (state === 'attack') { id = cfg.attacks.ATTACK_1?.animation ?? t.base.frame; spec = { frame: id, rot: -0.04, dx: 8 }; }
  const f = frames[id] ?? frames[t.base.frame]; if (!f || !scene.textures.exists(f.tex)) return null;
  const src = scene.textures.get(f.tex).getSourceImage() as HTMLImageElement;
  return { tex: f.tex, ox: f.pivotX * (f.rasterDensity ?? 1) / src.width, oy: f.pivotY * (f.rasterDensityY ?? f.rasterDensity ?? 1) / src.height, scale: f.scale * size / (f.rasterDensity ?? 1), rot: spec.rot ?? 0, dx: spec.dx ?? 0, dy: spec.dy ?? 0 };
}

export function applyRiderPose(img: Phaser.GameObjects.Image, p: RiderPose, x: number, y: number, extraRot = 0): void {
  img.setTexture(p.tex).setOrigin(p.ox, p.oy).setScale(p.scale).setRotation(p.rot + extraRot).setPosition(x + p.dx, y + p.dy).clearTint();
}

export const BRANN_TINT = 0xf0c8a0;
