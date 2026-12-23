import { PropSpawn } from './envConfig';

// =====================================================================
//  NIVEL 1 — CALLE DE CENIZA · layout de zonas, destruibles y ENCUENTROS (todo datos).
//  Ruta física (8 sectores):  A CALLE PRINCIPAL → B CALLEJÓN → puerta de mantenimiento → C DESCENSO (escaleras)
//                → D ALCANTARILLADO → E PLANTA INDUSTRIAL / CÁMARA DE VÁLVULAS → F SALIDA A SUPERFICIE (escaleras)
//                → G CALLE DESTRUIDA → H ARENA FINAL.
//  Las coordenadas son de MUNDO (x). `at` de un encuentro = scroll de cámara en el que se bloquea la pantalla.
// =====================================================================
export const L1 = {
  worldW: 23220,
  streetEnd: 5700,
  alley: [5700, 8400] as const,
  door: 8250,
  descent: [8400, 9900] as const,
  sewer: [9900, 13000] as const,
  factory: [13000, 16200] as const,
  exitStairs: [16200, 17600] as const,
  ruins: [17600, 21300] as const,
  arena: [21300, 23220] as const,
};

export interface ZoneInfo { id: string; name: string; x0: number; x1: number; indoor: boolean }
export const ZONES_L1: ZoneInfo[] = [
  { id: 'street', name: 'CALLE PRINCIPAL', x0: 0, x1: L1.alley[0], indoor: false },
  { id: 'alley', name: 'CALLEJÓN', x0: L1.alley[0], x1: L1.alley[1], indoor: false },
  { id: 'descent', name: 'DESCENSO', x0: L1.descent[0], x1: L1.descent[1], indoor: true },
  { id: 'sewer', name: 'ALCANTARILLADO', x0: L1.sewer[0], x1: L1.sewer[1], indoor: true },
  { id: 'factory', name: 'PLANTA INDUSTRIAL', x0: L1.factory[0], x1: L1.factory[1], indoor: true },
  { id: 'exit', name: 'SUBIDA A SUPERFICIE', x0: L1.exitStairs[0], x1: L1.exitStairs[1], indoor: true },
  { id: 'ruins', name: 'ZONA DESTRUIDA', x0: L1.ruins[0], x1: L1.ruins[1], indoor: false },
  { id: 'arena', name: 'ARENA FINAL', x0: L1.arena[0], x1: L1.arena[1], indoor: false },
];
export const zoneAt = (x: number): ZoneInfo => ZONES_L1.find((z) => x >= z.x0 && x < z.x1) ?? ZONES_L1[ZONES_L1.length - 1];

// Los ENCUENTROS (oleadas, entradas, eventos) viven en data/encounters.l1.ts.

// ---------------------------------------------------------------- destruibles de las zonas nuevas
/** (La calle usa PROP_LAYOUT de envConfig.) En túnel solo barriles: nada de coches ni farolas bajo tierra. */
export const PROPS_L1: PropSpawn[] = [
  // B callejón
  { family: 'barrel', x: 6150, y: 935 }, { family: 'barrel', x: 6225, y: 985 },
  { family: 'barrel', x: 6980, y: 905 }, { family: 'barrel', x: 7600, y: 960 }, { family: 'barrel', x: 7680, y: 915 },
  // C descenso
  { family: 'barrel', x: 9150, y: 940 }, { family: 'barrel', x: 9560, y: 905 },
  // D alcantarillado
  { family: 'barrel', x: 10250, y: 935 }, { family: 'barrel', x: 10330, y: 990 },
  { family: 'barrel', x: 11150, y: 905 }, { family: 'barrel', x: 11950, y: 955 }, { family: 'barrel', x: 12030, y: 910 }, { family: 'barrel', x: 12650, y: 985 },
  // E planta industrial
  { family: 'barrel', x: 13400, y: 930 }, { family: 'barrel', x: 13480, y: 895 }, { family: 'barrel', x: 13560, y: 970 },
  { family: 'barrel', x: 14250, y: 935 }, { family: 'barrel', x: 14420, y: 990 }, { family: 'barrel', x: 14980, y: 905 }, { family: 'barrel', x: 15500, y: 960 }, { family: 'barrel', x: 15580, y: 915 },
  // F subida
  { family: 'barrel', x: 16900, y: 935 },
  // G calle destruida
  // Un solo coche explosivo por tramo (legible); 19150/20250 y los de la arena solo se rompen.
  { family: 'car', x: 18050, y: 820, burst: 'vehicle' }, { family: 'barrel', x: 18260, y: 940 }, { family: 'streetlamp', x: 18640, y: 778 },
  { family: 'car', x: 19150, y: 822, flip: true }, { family: 'barrel', x: 19450, y: 930 }, { family: 'barrel', x: 19530, y: 985 },
  { family: 'car', x: 20250, y: 818 }, { family: 'streetlamp', x: 20700, y: 778 }, { family: 'barrel', x: 20930, y: 960 },
  // ---- destruibles nuevos (TEMP_, 5 estados): cada sector enseña/usa los suyos ----
  { family: 'crate_wood', x: 1570, y: 824 }, { family: 'sign', x: 2520, y: 790 }, { family: 'barricade', x: 3540, y: 800 }, { family: 'crate_wood', x: 4100, y: 795 }, { family: 'crate_wood', x: 4190, y: 845 },
  { family: 'crate_wood', x: 6450, y: 800 }, { family: 'crate_wood', x: 6525, y: 790 }, { family: 'drum', x: 7120, y: 990 }, { family: 'crate_ind', x: 7380, y: 800 },
  { family: 'drum', x: 9300, y: 935 }, { family: 'crate_wood', x: 9720, y: 795 },
  { family: 'drum', x: 10500, y: 800 }, { family: 'pipe_leak', x: 11300, y: 790 }, { family: 'crate_ind', x: 11700, y: 985 }, { family: 'panel', x: 12300, y: 782 }, { family: 'drum', x: 12720, y: 935 },
  { family: 'machine', x: 13420, y: 792 }, { family: 'crate_ind', x: 13900, y: 985 }, { family: 'panel', x: 14120, y: 782 }, { family: 'drum', x: 14520, y: 815 },
  { family: 'pipe_leak', x: 15130, y: 782 }, { family: 'machine', x: 15420, y: 792 }, { family: 'crate_ind', x: 15720, y: 990 },
  { family: 'barricade', x: 16520, y: 800 }, { family: 'crate_wood', x: 17020, y: 990 },
  { family: 'barricade', x: 18000, y: 800 }, { family: 'sign', x: 19020, y: 790 }, { family: 'barricade', x: 19820, y: 990 }, { family: 'crate_ind', x: 20520, y: 800 },
  { family: 'sign', x: 21720, y: 790 }, { family: 'drum', x: 22320, y: 800 }, { family: 'crate_ind', x: 22920, y: 990 },
  // H arena
  { family: 'car', x: 21640, y: 815 }, { family: 'barrel', x: 22060, y: 880 }, { family: 'barrel', x: 22140, y: 990 },
  { family: 'car', x: 22720, y: 820, flip: true }, { family: 'barrel', x: 23050, y: 940 },
];
