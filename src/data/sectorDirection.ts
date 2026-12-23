export type RouteMotion = 'paper' | 'drip' | 'water' | 'vent' | 'steam' | 'ember' | 'snow'
  | 'leaf' | 'mist' | 'dust' | 'sheen' | 'petal' | 'cloth' | 'ash' | 'chain' | 'spark' | 'shard' | 'gold' | 'fracture';

export interface SectorDirection {
  family: RouteMotion;
  density: number;
  period: number;
  drift: number;
  color: number;
  architecture: string;
  materials: string;
  light: string;
  air: string;
}

const sector = (
  family: RouteMotion, density: number, period: number, drift: number, color: number,
  architecture: string, materials: string, light: string, air: string,
): SectorDirection => ({ family, density, period, drift, color, architecture, materials, light, air });

export const SECTOR_DIRECTION: Readonly<Record<number, Readonly<Record<string, SectorDirection>>>> = {
  1: {
    street: sector('paper', 0.9, 5.6, 12, 0xb5a888, 'fachadas comerciales', 'asfalto húmedo', 'farolas ámbar', 'neblina urbana'),
    alley: sector('drip', 1.1, 3.7, 9, 0x98b1b9, 'medianeras estrechas', 'ladrillo y juntas', 'neón roto', 'húmeda y estrecha'),
    descent: sector('drip', 0.65, 4.1, 8, 0xa3c1c5, 'escalera y ductos', 'hormigón mojado', 'fluorescente frío', 'humedad creciente'),
    sewer: sector('water', 0.8, 5.1, 10, 0x92b5c4, 'colectores bajos', 'agua y piedra', 'luz rasante', 'vaho bajo'),
    factory: sector('vent', 1.0, 6.8, 8, 0xada59a, 'pasarelas y calderas', 'metal y hormigón', 'ámbar industrial', 'vapor puntual'),
    exit: sector('steam', 0.52, 7.2, 14, 0xbfc7be, 'boca de salida', 'peldaños y piedra', 'contraluz', 'paso de encierro a aire libre'),
    ruins: sector('paper', 0.9, 4.2, 14, 0xbeaa8b, 'edificios abiertos', 'escombro y asfalto', 'contraluces de humo', 'rachas y ceniza'),
    arena: sector('ember', 0.52, 6.6, 9, 0xc79473, 'arena urbana derruida', 'piedra y vehículos', 'ámbar localizado', 'aire cargado'),
  },
  2: {
    A: sector('snow', 0.73, 4.1, 16, 0xbcd0df, 'umbral entre abetos', 'piedra helada', 'reflejos fríos', 'ventisca moderada'),
    B: sector('snow', 1.06, 3.6, 20, 0xd4e4e9, 'llanura abierta', 'nieve y roca', 'contraluz azul', 'ráfagas laterales'),
    C: sector('leaf', 0.84, 5.6, 14, 0xa3a690, 'bosque partido', 'madera mojada y hielo', 'luz entre ramas', 'ráfagas entre troncos'),
    D: sector('mist', 0.74, 6.4, 9, 0xaebfce, 'garganta rocosa', 'estratos y hielo', 'sombra vertical', 'bruma a ras de suelo'),
    E: sector('dust', 0.48, 7.8, 14, 0xabbed0, 'santuario derruido', 'sillares y nieve', 'luz difusa', 'calma entre ráfagas'),
    F: sector('snow', 1.02, 3.1, 24, 0xd1e3ed, 'crestas expuestas', 'roca y nieve', 'alba fría', 'tormenta frontal'),
    G: sector('sheen', 0.66, 5.8, 14, 0xa7cde4, 'camino de monolitos', 'piedra rúnica', 'reflejos breves', 'suspensión fría'),
    H: sector('snow', 0.55, 3.8, 26, 0xd3e5f0, 'trono abierto', 'hielo y piedra', 'luz de relámpago', 'espacio de lectura'),
  },
  3: {
    A: sector('dust', 0.62, 6.8, 16, 0xe3cbac, 'escalinatas de ascenso', 'mármol erosionado', 'luz cálida', 'polvo mineral'),
    B: sector('sheen', 0.44, 8.8, 20, 0xe3d1ab, 'terrazas abiertas', 'mármol y bronce', 'luz reflejada', 'claridad de altura'),
    C: sector('dust', 0.99, 5.5, 20, 0xd4c0a9, 'columnas partidas', 'fragmentos de mármol', 'sombras verticales', 'polvo localizado'),
    D: sector('petal', 0.76, 6.9, 22, 0xd8b0a2, 'jardines', 'hojarasca y piedra', 'luz entre tallos', 'brisa irregular'),
    E: sector('cloth', 0.59, 8.7, 24, 0xc5a790, 'salón ceremonial', 'tela y relieves', 'luz rasante', 'aire interior'),
    F: sector('mist', 0.45, 7.4, 20, 0xc9d1d1, 'puentes entre nubes', 'mármol liso', 'luz suspendida', 'aire abierto'),
    G: sector('dust', 0.81, 6.1, 17, 0xe0c59e, 'palacio derruido', 'frisos y sillares', 'luz cálida sesgada', 'polvo suspendido'),
    H: sector('sheen', 0.46, 9.3, 22, 0xe1c891, 'trono monumental', 'mármol y metal', 'luz concentrada', 'silencio abierto'),
  },
  4: {
    A: sector('ember', 0.68, 5.5, 18, 0xefb68a, 'pórtico de hierro', 'sillería y placas', 'luz de brasero', 'aires calientes'),
    B: sector('ash', 0.95, 4.4, 17, 0xa49c99, 'camino abierto', 'ceniza y carbón', 'luz gris cálida', 'ráfagas opacas'),
    C: sector('chain', 0.74, 6.1, 16, 0xa99889, 'pozo vertical', 'hierro colgante', 'contraluz estrecho', 'humo bajo'),
    D: sector('vent', 0.96, 5.3, 11, 0xc1a596, 'ruinas industriales', 'chatarra y gres', 'focos puntuales', 'vapor de maquinaria'),
    E: sector('steam', 0.79, 5.7, 14, 0xc8a892, 'ribera profunda', 'roca negra', 'luz desde abajo', 'vapor concentrado'),
    F: sector('chain', 0.62, 7.3, 19, 0xbd917b, 'templo cerrado', 'metal antiguo', 'luz oblicua', 'quietud tensa'),
    G: sector('spark', 0.94, 4.2, 14, 0xeeae72, 'plataforma expuesta', 'hierro y escoria', 'filos incandescentes', 'calor y corrientes'),
    H: sector('ember', 0.49, 6.3, 23, 0xffbd7d, 'arena abierta', 'piedra y hierro', 'luz localizada', 'espacio de lectura'),
  },
  5: {
    A: sector('shard', 0.68, 8.6, 24, 0xb199c6, 'arcos cortados', 'piedra pálida y vidrio', 'bordes violetas', 'fragmentos suspendidos'),
    B: sector('mist', 0.46, 12, 26, 0xb8b2cb, 'camino abierto', 'losa suspendida', 'luz difusa', 'bruma lenta'),
    C: sector('shard', 0.86, 9.2, 30, 0xbba2d4, 'ruinas aisladas', 'roca fragmentada', 'contraluz pálido', 'piedras en suspensión'),
    D: sector('sheen', 0.65, 10.3, 22, 0xd4c3ee, 'mar de espejos', 'vidrio y losa', 'reflejo móvil', 'silencio reflectante'),
    E: sector('chain', 0.58, 10.5, 23, 0xaca2c1, 'santuario invertido', 'piedra y eslabones', 'luz recortada', 'oscilación lenta'),
    F: sector('gold', 0.50, 9.6, 26, 0xe2c9a0, 'camino ceremonial', 'piedra blanca', 'luz marfil', 'brillos aislados'),
    G: sector('shard', 0.69, 10.2, 21, 0xb5a0cb, 'umbral suspendido', 'piedra cortada', 'contraluz tenue', 'espacio de espera'),
    H: sector('sheen', 0.39, 12.6, 31, 0xd9c1ac, 'arena despejada', 'losa pulida', 'luz serena', 'suspensión casi inmóvil'),
  },
  6: {
    A: sector('shard', 0.83, 6.5, 23, 0xd9b17a, 'barrios quebrados', 'mampostería y roca', 'bordes dorados', 'materia suspendida'),
    B: sector('fracture', 0.91, 5.8, 20, 0xe5bd86, 'restos de rutas anteriores', 'sillares y grietas', 'luz inestable', 'pasos entre fragmentos'),
    C: sector('gold', 0.48, 8.2, 28, 0xffdcab, 'arena del origen', 'materia oscura y vetas', 'acentos de energía', 'espacio de lectura'),
  },
};
