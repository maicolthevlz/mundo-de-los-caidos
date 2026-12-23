// =====================================================================
//  ARMAS TEMPORALES (PickupWeapon). Datos puros: añadir un arma = añadir una entrada aquí + ponerla en WEAPONS_BY_LEVEL.
//  Sin inventario: el jugador recoge UNA, la usa, la lanza o se rompe. Texturas procedurales TEMP_wpn_* (arte HD pendiente).
// =====================================================================
export type WeaponKind = 'blunt' | 'blade' | 'spear' | 'divine' | 'rock';
export type WeaponId =
  | 'pipe' | 'bat' | 'metal'
  | 'broken_spear' | 'log' | 'rune_arm'
  | 'olympian_sword' | 'olympian_spear' | 'statue_shard'
  | 'demon_blade' | 'bone' | 'cursed_sword'
  | 'prism' | 'rock';

export interface WeaponDef {
  id: WeaponId; name: string; kind: WeaponKind;
  /** Daño base por golpe (antes del multiplicador del personaje), durabilidad (golpes que conectan) y alcance de la caja (px). */
  dmg: number; dur: number; reach: number;
  /** Daño al lanzarla (siempre se rompe o cae al suelo si sobra durabilidad). */
  throwDmg: number; throwable: boolean;
  /** Solo se lanza (piedra): el ataque la arroja. */
  throwOnly?: boolean;
  /** Longitud del sprite (px de pantalla) y color base/acento. */
  len: number; thick: number; color: number; accent: number;
  /** Brillo (arma divina / rúnica). */
  glow?: number;
  /** Empuje extra al golpear (px/s). */
  kb: number;
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  pipe: { id: 'pipe', name: 'TUBO', kind: 'blunt', dmg: 8, dur: 12, reach: 250, throwDmg: 9, throwable: true, len: 210, thick: 16, color: 0x8a92a0, accent: 0xc9d0da, kb: 330 },
  bat: { id: 'bat', name: 'BATE', kind: 'blunt', dmg: 10, dur: 10, reach: 260, throwDmg: 8, throwable: true, len: 220, thick: 20, color: 0xb98b52, accent: 0xe0b878, kb: 380 },
  metal: { id: 'metal', name: 'BARRA METÁLICA', kind: 'blunt', dmg: 9, dur: 14, reach: 270, throwDmg: 10, throwable: true, len: 230, thick: 13, color: 0x5d6a7a, accent: 0xa7b4c4, kb: 340 },
  broken_spear: { id: 'broken_spear', name: 'LANZA ROTA', kind: 'spear', dmg: 9, dur: 10, reach: 340, throwDmg: 14, throwable: true, len: 260, thick: 12, color: 0x8b6a45, accent: 0xb8c0c8, kb: 300 },
  log: { id: 'log', name: 'TRONCO', kind: 'blunt', dmg: 13, dur: 7, reach: 250, throwDmg: 12, throwable: true, len: 200, thick: 34, color: 0x6b4a2c, accent: 0x8e6a42, kb: 460 },
  rune_arm: { id: 'rune_arm', name: 'ARMA RÚNICA', kind: 'divine', dmg: 11, dur: 9, reach: 280, throwDmg: 13, throwable: true, len: 225, thick: 18, color: 0x4a6a98, accent: 0x9fd8ff, glow: 0x5aa9ff, kb: 360 },
  olympian_sword: { id: 'olympian_sword', name: 'ESPADA OLÍMPICA', kind: 'blade', dmg: 12, dur: 12, reach: 310, throwDmg: 14, throwable: true, len: 250, thick: 16, color: 0xd9c070, accent: 0xfff2b8, glow: 0xffe49a, kb: 340 },
  olympian_spear: { id: 'olympian_spear', name: 'LANZA OLÍMPICA', kind: 'spear', dmg: 11, dur: 10, reach: 360, throwDmg: 16, throwable: true, len: 290, thick: 12, color: 0xc4a860, accent: 0xfff2b8, glow: 0xffe49a, kb: 320 },
  statue_shard: { id: 'statue_shard', name: 'FRAGMENTO DE ESTATUA', kind: 'blunt', dmg: 14, dur: 6, reach: 240, throwDmg: 16, throwable: true, len: 170, thick: 40, color: 0xb8b4a8, accent: 0xe4e0d4, kb: 480 },
  demon_blade: { id: 'demon_blade', name: 'ARMA DEMONÍACA', kind: 'blade', dmg: 13, dur: 10, reach: 300, throwDmg: 14, throwable: true, len: 240, thick: 18, color: 0x5a1a22, accent: 0xff6a4a, glow: 0xff3a20, kb: 360 },
  bone: { id: 'bone', name: 'HUESO', kind: 'blunt', dmg: 10, dur: 9, reach: 250, throwDmg: 10, throwable: true, len: 200, thick: 18, color: 0xd8d0b8, accent: 0xf4efe0, kb: 340 },
  cursed_sword: { id: 'cursed_sword', name: 'ESPADA MALDITA', kind: 'blade', dmg: 15, dur: 8, reach: 310, throwDmg: 16, throwable: true, len: 255, thick: 16, color: 0x2a1a38, accent: 0xb06aff, glow: 0x8a3aff, kb: 380 },
  prism: { id: 'prism', name: 'PRISMA DIVINO', kind: 'divine', dmg: 14, dur: 8, reach: 290, throwDmg: 16, throwable: true, len: 200, thick: 26, color: 0xe8e0ff, accent: 0xffffff, glow: 0xcfb8ff, kb: 360 },
  rock: { id: 'rock', name: 'PIEDRA', kind: 'rock', dmg: 0, dur: 1, reach: 0, throwDmg: 12, throwable: true, throwOnly: true, len: 60, thick: 46, color: 0x7a7468, accent: 0xa59e90, kb: 360 },
};

/** Armas de escenario por nivel (pocas y coherentes). El nivel elige de aquí. */
export const WEAPONS_BY_LEVEL: Record<number, WeaponId[]> = {
  1: ['pipe', 'bat', 'metal', 'rock'],
  2: ['broken_spear', 'log', 'rune_arm', 'rock'],
  3: ['olympian_sword', 'olympian_spear', 'statue_shard', 'rock'],
  4: ['demon_blade', 'bone', 'cursed_sword', 'rock'],
  5: ['prism', 'rock'],
};

/** Puntos de aparición por nivel: aparece cuando la cámara llega a (x - GAME_W * 0.7). */
export interface WeaponSpawn { x: number; y?: number; id: WeaponId }
export const WEAPON_SPAWNS: Record<number, WeaponSpawn[]> = {
  1: [{ x: 2300, id: 'pipe' }, { x: 6900, id: 'bat' }, { x: 11200, id: 'metal' }, { x: 14800, id: 'rock' }],
  2: [{ x: 3400, id: 'broken_spear' }, { x: 9000, id: 'log' }, { x: 14600, id: 'rune_arm' }, { x: 19300, id: 'rock' }],
  3: [{ x: 3200, id: 'olympian_sword' }, { x: 8600, id: 'olympian_spear' }, { x: 13800, id: 'statue_shard' }, { x: 18200, id: 'rock' }],
};
