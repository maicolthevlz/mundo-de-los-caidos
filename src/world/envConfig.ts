// =====================================================================
//  Calle de Ceniza — configuración del entorno. Todas las escalas viven aquí.
//  Los PNG se hornean con tools/prep_env.py (campo `t` = factor de remuestreo ya aplicado).
// =====================================================================
export interface EnvAsset {
  file: string; w: number; h: number; kind: string;
  px?: number; py?: number; t?: number; family?: string; state?: string; tile?: boolean; pixelScale?:number; textureKey?:string;
}
export type EnvMeta = Record<string, EnvAsset>;
export const envKey = (id: string) => `env_${id}`;

/** Escala de pantalla de las texturas de suelo ortográficas: 1 tile de 4 m (2048 px de origen) = 748 px de mundo.
 *  Las texturas de suelo se ven en perspectiva: se comprimen en Y por GROUND_SY. */
export const GROUND_SX = 0.73;
export const GROUND_SY = GROUND_SX * 0.55;
export const SIDEWALK_SX = 0.44;

/** Escala de los edificios (px de pantalla por px ORIGINAL del PNG de 1536). */
export const BUILDING_SCALE = 0.86;
export const BUILDING_PARALLAX = 0.82;
export const FAR_PARALLAX = 0.4;

/** Líneas de mundo (y) de la composición. */
export const STREET = {
  buildingBase: 696,
  sidewalkTop: 690,
  curbBottom: 770,
  roadTop: 764,
  roadBottom: 1110,
};

export const ASH_STREET_END = 3360;
export const ASH_STREET_LAMP = { x: 544, y: 755 };
export const ASH_STREET_MARKET = { x: 1973, y: 434 };
export const ASH_STREET_STEAM_DRAIN = { x: 2375, y: 778 };

export type PropFamily = 'streetlamp' | 'car' | 'barrel' | 'crate_wood' | 'crate_ind' | 'drum' | 'panel' | 'pipe_leak' | 'machine' | 'sign' | 'barricade'
  // NIVEL 2 (TEMP_LEVEL2_)
  | 'log_broken' | 'barrel_wood' | 'statue_ruin' | 'column_ruin' | 'urn_old' | 'barricade_wood' | 'totem' | 'cart' | 'wood_struct'
  // NIVEL 3 (TEMP_LEVEL3_)
  | 'amphora' | 'urn_marble' | 'bench_marble' | 'column_marble' | 'statue_marble' | 'altar' | 'brazier' | 'relic_crate' | 'planter' | 'barricade_divine' | 'crystal';
export type PropState = 'intact' | 'damage1' | 'damage2' | 'critical' | 'destroyed';
export const PROP_STATES: PropState[] = ['intact', 'damage1', 'damage2', 'critical', 'destroyed'];

export interface PropDef {
  /** px de pantalla por px ORIGINAL (2048). Es UNA sola escala para los 5 estados. */
  scale: number;
  hp: number;
  /** Hurtbox relativa al pivote (px mundo). */
  hurt: { w: number; h: number };
  /** Bloqueador de movimiento por estado (ancho, profundidad, alto); null = sin colisión. */
  block: Record<PropState, { w: number; d: number; h: number } | null>;
  hitDepth: number;
  shadowW: number;
  /** Debris (clave fx_*) y color de esquirlas. */
  debris: string; shard: number[];
  /** Punto de humo / glow relativo al pivote en px mundo (ya escalado), por estado. */
  glow?: Partial<Record<PropState, [number, number]>>;
  smokeAt?: [number, number];
  /** Puntos al destruirlo (pocos). */
  score: number;
  /** Tabla de loot por defecto (arcade/loot.ts). */
  loot: string;
}

export const PROPS = {
  streetlamp: {
    scale: 0.42, hp: 5, score: 100, loot: 'streetlamp', hurt: { w: 70, h: 560 }, hitDepth: 44, shadowW: 120,
    block: { intact: { w: 34, d: 14, h: 420 }, damage1: { w: 34, d: 14, h: 420 }, damage2: { w: 34, d: 14, h: 420 }, critical: { w: 34, d: 14, h: 420 }, destroyed: null },
    debris: 'fx_streetlamp_glass_debris_01', shard: [0xffe9b0, 0x8a8f9c, 0x3b3f4a],
    glow: { intact: [163, -599], damage1: [190, -590], damage2: [237, -583], critical: [255, -421] },
  },
  car: {
    scale: 0.38, hp: 8, score: 250, loot: 'car', hurt: { w: 530, h: 240 }, hitDepth: 64, shadowW: 660,
    block: { intact: { w: 560, d: 34, h: 170 }, damage1: { w: 560, d: 34, h: 170 }, damage2: { w: 540, d: 34, h: 170 }, critical: { w: 520, d: 32, h: 150 }, destroyed: { w: 440, d: 26, h: 60 } },
    debris: 'fx_car_metal_debris_01', shard: [0x8d96a8, 0x5a6172, 0xbcd0e0, 0x2c2f38],
    // Capó/motor: ambos artes del coche (env y l1-definitive) tienen el morro a la derecha.
    smokeAt: [175, -115],
  },
  barrel: {
    scale: 0.21, hp: 4, score: 50, loot: 'barrel', hurt: { w: 112, h: 172 }, hitDepth: 40, shadowW: 150,
    block: { intact: { w: 84, d: 20, h: 130 }, damage1: { w: 84, d: 20, h: 130 }, damage2: { w: 90, d: 20, h: 120 }, critical: { w: 96, d: 20, h: 90 }, destroyed: null },
    debris: 'fx_barrel_metal_debris_01', shard: [0xa03a2c, 0x6e2218, 0xd8d4cc, 0x3a1a14],
  },
} as unknown as Record<PropFamily, PropDef>;

/** Orden de los edificios en la calle (de intacto a colapsado). Añadir aquí los que falten del pack 01. */
export const BUILDING_ORDER = [
  'corner_market_06', 'artdeco_09', 'fireescape_apartments_07', 'brutalist_08', 'partial_collapse_10',
];

export interface PropSpawn {
  family: PropFamily; x: number; y: number; flip?: boolean; loot?: string;
  /** Perfil de explosión de ESTA instancia (solo objetos autorizados a explotar). */
  burst?: import('./living/Explosions').ExplosionId;
}

/** Destruibles de la calle (pocos y legibles: gameplay > decoración). */
export const PROP_LAYOUT: PropSpawn[] = [
  { family: 'streetlamp', ...ASH_STREET_LAMP },
  { family: 'barrel', x: 1150, y: 823 },
  // Coche piloto de explosión (Operación Caos Ambiental): el de x 4380 solo se rompe.
  { family: 'car', x: 2955, y: 816, burst: 'vehicle' },
  { family: 'barrel', x: 3560, y: 975 }, { family: 'barrel', x: 3640, y: 935 },
  { family: 'car', x: 4380, y: 816 },
  { family: 'streetlamp', x: 4760, y: 778 },
  { family: 'barrel', x: 5180, y: 930 },
];

