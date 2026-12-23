export const BRANCHES = [
  { name: 'Dominio marcial', color: '#ef795d', sign: 'I' },
  { name: 'Velocidad sobrenatural', color: '#80eddb', sign: 'II' },
  { name: 'Dominio del rayo', color: '#8ab9ff', sign: 'III' },
  { name: 'Instinto de combate', color: '#edaa80', sign: 'IV' },
  { name: 'Ascensión divina', color: '#f6d58b', sign: 'V' },
] as const;

export type Slot = 'neutral' | 'upper' | 'down' | 'air' | 'ultimate';
export type Style = 'original' | 'wolf' | 'flash' | 'divine';
export const STYLES: Record<Style, string> = {
  original: 'Estilo original', wolf: 'Colmillo del Lobo', flash: 'Relámpago Fugaz', divine: 'Dominio Divino',
};
export const SLOT_LABELS: Record<Slot, string> = {
  neutral: 'Especial', upper: 'Arriba + especial', down: 'Abajo + especial', air: 'Especial en el aire', ultimate: 'Super',
};

type Perk = { kind: 'passive' } | { kind: 'style'; style: Style } | { kind: 'move'; slot: Slot; divine?: true } | { kind: 'form' };
const passive = { kind: 'passive' } as const;
const move = (slot: Slot, divine?: true) => ({ kind: 'move', slot, divine } as const);

export interface Skill {
  id: string;
  name: string;
  desc: string;
  price: number;
  requires: readonly string[];
  perk: Perk;
  glyph: string;
  branch: number;
  row: number;
  lane: number;
}
type Entry = readonly [id: string, name: string, desc: string, price: number, requires: readonly string[], perk: Perk, glyph: string];
const branches: readonly Entry[][] = [
  [
    ['wolf', 'Colmillo del Lobo', 'Adopta una guardia baja. Encadena patadas y barridos, proyecta de cadera con agarre y contraataca si pulsas ataque tras una esquiva perfecta.', 24, [], { kind: 'style', style: 'wolf' }, 'M8 12l7 17 7 8 1-12 8 3 9-16-5 21-12 9L12 30Z'],
    ['crescent', 'Media Luna', 'Un giro que golpea por ambos lados. La segunda patada derriba a los rivales que intentan rodearte.', 16, ['wolf'], move('down'), 'M39 8C16 7 4 18 12 34c6 12 24 8 28-2C22 40 12 20 39 8Z'],
    ['risingfang', 'Diente Ascendente', 'Entra con el hombro y eleva al rival con una patada vertical. Salta para continuar el combo.', 18, ['wolf'], move('upper'), 'M8 38l12-11 3-12 8-9 3 14-6 14-7 7zm23-7 9-11-3 17Z'],
    ['piledriver', 'Quiebrasuelos', 'Cierra la distancia, atrapa una víctima y la proyecta al suelo. El choque abre espacio a ambos lados.', 26, ['crescent'], move('neutral'), 'M9 11l10 8 4-9 5 2-3 10 11 7-4 9-12-3-6-11zm0 22 7 7-10-1m32-3 5 1-8 6'],
    ['talon', 'Zarpa Descendente', 'Recoge las piernas en el aire y cae en diagonal con el talón. El aterrizaje derriba a los enemigos cercanos.', 28, ['risingfang'], move('air'), 'M9 7l9 6 8 13 13 7-6 7-12-9-5-10-10-5zm25 15 7 9m-20 7 5 5'],
    ['pursuit', 'Caza del Colmillo', 'Con Colmillo del Lobo, pulsa salto después de rematar para seguir a la última víctima lanzada.', 38, ['piledriver', 'talon'], passive, 'M6 33l12-20 4 13L37 8l4 7-14 21-10-3-5 7Z'],
  ],
  [
    ['flash', 'Relámpago Fugaz', 'Combate de perfil con pasos cortos, ráfagas veloces y un remate que atraviesa al rival.', 26, [], { kind: 'style', style: 'flash' }, 'M7 14h16L17 7l24 12-24 15 7-12H6zm2 18h7m-3 7h13'],
    ['cross', 'Paso de Mercurio', 'Cruza la línea del rival y regresa con un corte corto a contrapié. Puede alcanzar enemigos situados detrás.', 18, ['flash'], move('neutral'), 'M5 16h24l-6-8 18 10-18 9 6-7H5zm38 17H19l6 8-18-10 18-9-6 7h24'],
    ['skydance', 'Órbita Fugaz', 'Cambia de lado en pleno salto y enlaza dos cortes suspendidos antes de recuperar la caída.', 20, ['flash'], move('air'), 'M36 19c-12-14-29 2-20 13 6 8 16 5 20-1M27 9l13 5-1 13M18 34l-9-9-2 12'],
    ['phase', 'Salida de Fase', 'Al iniciar la carrera con Relámpago Fugaz, atraviesa durante un instante el espacio ocupado por los enemigos.', 24, ['cross'], passive, 'M8 10H25L18 20h12L15 40l3-14H8zm23 0h9l-2 9m-5 4-6 13'],
    ['backdraft', 'Retorno del Vendaval', 'Retrocede, atrae al enemigo hacia la apertura y vuelve con un corte de alcance medio.', 26, ['skydance'], move('down'), 'M40 14C28 6 13 10 9 20L5 17l2 13 12-4-5-3c7-6 18-4 25 3m-4 4 5 8H15'],
    ['afterimage', 'Rastro Gemelo', 'Una esquiva perfecta deja una descarga breve en el lugar de salida. El pulso separa a los perseguidores.', 36, ['phase', 'backdraft'], passive, 'M10 28l9-18-2 14h7L13 41l2-13zm17-6 8-15-2 12h8L28 36l3-14Z'],
  ],
  [
    ['arc', 'Lanza de Arco', 'Lanza una saeta horizontal. La descarga se mantiene a la altura de la mano y premia la alineación.', 16, [], move('neutral'), 'M5 22l23-5-4-9 19 13-20 15 4-10-22 2Z'],
    ['coil', 'Bobina Ascendente', 'Dos pulsos de contacto elevan al objetivo. El segundo se abre hacia arriba por encima del primero.', 18, ['arc'], move('upper'), 'M34 9C15 2 6 18 14 27s23 5 20-5-18-7-15-1 10 4 10 1M13 32l5 8 12-2 6-7'],
    ['chain', 'Cadena de Zeus', 'Clava la primera descarga y encadénala a los enemigos cercanos a la víctima, incluso fuera de tu línea.', 24, ['arc'], move('down'), 'M22 7l-9 7 1 9 8 3 9-7-1-8zm-4 23-8 2-2 8 8 4 8-7m9-14 8 2 2 8-8 6-7-4'],
    ['capacitor', 'Médula Conductora', 'Los golpes eléctricos que alcanzan a un rival electrificado devuelven energía.', 25, ['coil'], passive, 'M18 6h12v6h5v29H13V12h5zm8 11-9 11h7l-2 8 10-13h-7Z'],
    ['thunderfall', 'Cisma de Tormenta', 'Dispara desde el aire y siembra una descarga en el suelo por delante. Al caer, el arco revienta.', 29, ['chain'], move('air'), 'M8 13c2-7 9-8 13-4 5-5 12-3 14 2 7-1 10 6 6 10H9zm17 9L12 36h10l-4 8 16-16H23Z'],
    ['horizon', 'Horizonte Partido', 'Descarga tres columnas escalonadas, desde tu guardia hasta el borde del alcance.', 41, ['capacitor', 'thunderfall'], move('ultimate'), 'M5 35h38M8 29l7-15-1 8h5l-4 7m6 0 8-23-1 14h5l-7 9m6 0 8-14-1 8h5l-7 6'],
  ],
  [
    ['breath', 'Respiración de Ceniza', 'Recupera energía con mayor rapidez entre técnicas, incluso al caminar.', 12, [], passive, 'M7 21h16c9 0 12-10 5-13-5-2-8 2-7 5m-14 14h26c11 0 10 12 3 12-5 0-7-4-5-7m-24 1h13'],
    ['footing', 'Pie de Hierro', 'Conserva el apoyo ante golpes ligeros. Los ataques fuertes todavía pueden derribarte.', 18, ['breath'], passive, 'M19 7h13l-3 16 11 8v7H7v-8l9-7zm-9 26h28m-20-9 11 6'],
    ['feather', 'Paso de Pluma', 'Aumenta tu control horizontal durante el salto y acorta el tiempo de recuperación al aterrizar.', 18, ['breath'], passive, 'M8 39C13 17 25 3 42 7c-2 18-14 27-29 29m-6 7L32 15m-9 12-1-9m5 5 7 1'],
    ['rebound', 'Segundo Aliento', 'La primera esquiva perfecta tras una pausa de combate restaura energía y una pequeña parte de vida.', 24, ['footing'], passive, 'M9 17a16 16 0 1 1 0 15m0-15 11 1-8-10m12 11v13m-6-6h12'],
    ['flow', 'Flujo Continuo', 'Los combos largos aceleran brevemente el enfriamiento de las técnicas equipadas.', 26, ['feather'], passive, 'M7 24c7-15 13-15 20 0s12 13 15 0C34 4 29 9 21 24S9 37 7 24Z'],
    ['resolve', 'Juramento del Umbral', 'Una vez por intento, recupera energía y resiste el empuje al caer por debajo de un cuarto de vida.', 34, ['rebound', 'flow'], passive, 'M24 6l15 8v12L24 43 9 26V14zm0 10 6 7-6 8-6-8Z'],
  ],
  [
    ['conduit', 'Sello del Firmamento', 'Tus impactos eléctricos cargan antes el medidor de transformación.', 21, ['arc', 'breath'], passive, 'M24 5l16 10-1 18-15 10L9 33 8 15zm0 8-8 14h7l-2 8 11-14h-8Z'],
    ['god', 'Dios del Rayo', 'Equipa la ascensión. Con el medidor lleno, transforma a Kiba y adopta Dominio Divino durante un tiempo.', 48, ['conduit', 'coil', 'flash'], { kind: 'form' }, 'M7 20 14 8l9 11 8-12 10 13-5 15H12zm17 1-6 7h6l-3 12 10-15h-6Z'],
    ['edict', 'Edicto Celeste', 'En Dominio Divino, traza un círculo tangible y detónalo en dos direcciones.', 31, ['god'], move('neutral', true), 'M9 25a15 15 0 1 1 30 0 15 15 0 0 1-30 0zm15-17v8m0 16v9M7 25h13m8 0h13m-20 0 3-5 4 5-4 5Z'],
    ['heaven', 'Presa del Cielo', 'En Dominio Divino, sujeta a un rival frente a ti, elévalo en un salto corto y lánzalo en un arco de rayo.', 32, ['god'], move('upper', true), 'M8 32l8-8-1-12 6-4 3 12 8-12 6 4-4 13 6 9-7 6-11-11-9 12Z'],
    ['halo', 'Corona Errante', 'Mientras asciendes, las esquivas perfectas prolongan la forma y emiten un pulso defensivo.', 37, ['edict', 'heaven'], passive, 'M5 21c8-13 30-13 38 0-5 11-31 11-38 0zm4 10 5 6m11-4v10m11-12 4 6'],
    ['cataclysm', 'Cielo sin Trono', 'El definitivo de Dios del Rayo reúne tres impactos y concluye con una descarga que cubre ambos flancos.', 62, ['halo', 'horizon'], move('ultimate', true), 'M6 12l18 8 18-8-5 15-13 14L11 27zm18-8 5 10-5 4-5-4zm-4 19-4 7h8l-1 9 9-14h-8Z'],
  ],
];

export const SKILLS: readonly Skill[] = branches.flatMap((branch, index) => branch.map(
  ([id, name, desc, price, requires, perk, glyph], i) => ({
    id, name, desc, price, requires, perk, glyph, branch: index,
    row: [0, 1, 1, 2, 2, 3][i],
    lane: [0, -1, 1, -1, 1, 0][i],
  })
));

export const skillById = (id: string) => SKILLS.find(skill => skill.id === id);
