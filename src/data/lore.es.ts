import type { CharId } from '../config/characters';
import type { StoryScript } from '../story/types';

// =====================================================================
//  TEXTOS DE LORE Y CRÉDITOS (español). Todo el texto de cinemáticas vive aquí, no en el código.
//  Un caption puede ser un string o un objeto por personaje: { KIBA: '…', SOREN: '…' }.
// =====================================================================

export const CREDITS: { head: string; lines: string[] }[] = [
  { head: 'DISEÑO Y DIRECCIÓN', lines: ['Proyecto El Mundo de los Caídos'] },
  { head: 'PROGRAMACIÓN', lines: ['Phaser 3 · TypeScript · Vite', 'Gameplay, sistemas, ambiente y flujo'] },
  { head: 'ARTE', lines: ['Sprites de personajes y enemigos originales del proyecto', 'Entorno: Calle de Ceniza (pack 01)', 'Tierras de la Tormenta: arte ambiental modular generado y editado', 'Olimpo: recursos provisionales del proyecto'] },
  { head: 'AUDIO', lines: ['Efectos: Kenney · CC0 1.0', 'Música: iamoneabe, Basil, G_P, Centurion_of_war · CC0', 'Diseño sonoro original del proyecto · CC0', 'Fuentes y licencias: assets/audio/CREDITS.txt'] },
  { head: 'GRACIAS POR JUGAR', lines: ['Nivel 4 · Infierno del Yomi — próximamente'] },
];

export const LEVEL1_TITLE = { kicker: 'NIVEL 1', name: 'CALLE DE CENIZA' };

/** Introducción del Nivel 1 (≈ 45 s). */
export const STORY_LEVEL1: StoryScript = {
  id: 'level1',
  ambient: 'wind',
  next: { scene: 'Level' },
  shots: [
    {
      id: 'cielo', dur: 7200, stage: 'skyline', fadeIn: 1200,
      cam: { zoom: [1, 1.07], y: [0, -14] },
      caption: { at: 1500, dur: 5200, speaker: 'DISTRITO 7', text: 'Hace tres noches el cielo se abrió sobre la ciudad.\nNadie en las calles entendió lo que estaba mirando.' },
      fx: [{ at: 3400, kind: 'flash' }, { at: 4300, kind: 'lightning' }],
      sfx: [{ at: 3400, kind: 'bossIntro' }],
    },
    {
      id: 'ruinas', dur: 7600, stage: 'street',
      cam: { zoom: [1.04, 1], x: [30, -30] },
      caption: { at: 700, dur: 6300, speaker: 'DISTRITO 7', text: 'Lo que salió de las grietas no pidió permiso.\nLa gente empezó a llamarlos Los Caídos.' },
      fx: [{ at: 2500, kind: 'quake' }],
      sfx: [{ at: 2500, kind: 'explode' }],
    },
    {
      id: 'marcha', dur: 7400, stage: 'march',
      cam: { zoom: [1, 1.05], x: [-20, 40] },
      caption: { at: 900, dur: 6000, speaker: 'DISTRITO 7', text: 'Casi nadie salió de los edificios.\nCasi.' },
      fx: [{ at: 4200, kind: 'redpulse' }],
    },
    {
      id: 'heroe', dur: 9200, stage: 'hero',
      cam: { zoom: [1, 1.06], x: [0, -20] },
      portrait: { who: 'HERO', side: 'R', at: 4300, dur: 4500 },
      caption: {
        at: 4300, dur: 4500, speaker: 'HERO',
        text: {
          KIBA: 'El único camino a los refugios cruza el Distrito 7.\nSi me muevo rápido, llego antes de que amanezca.',
          SOREN: 'Los refugios están al otro lado del Distrito 7.\nNada cruza mi alcance. Nada cruzará esta calle.',
        } as Record<CharId, string>,
      },
      fx: [{ at: 4100, kind: 'lightning' }],
    },
    { id: 'titulo', dur: 5200, stage: 'title', fadeOut: 700, fx: [{ at: 900, kind: 'shake' }], sfx: [{ at: 900, kind: 'logoHit' }] },
  ],
};

const hero2 = (kib: string, sor: string) => ({ KIBA: kib, SOREN: sor } as Record<CharId, string>);

/** Introducción del Nivel 2 (≈ 36 s, saltable). */
export const STORY_LEVEL2: StoryScript = {
  id: 'level2', ambient: 'wind', next: { scene: 'Level2' },
  shots: [
    { id: 'cielo', dur: 7600, stage: 'stormSky', fadeIn: 1200, cam: { zoom: [1, 1.06], y: [0, -12] },
      caption: { at: 1400, dur: 5600, speaker: 'TIERRAS DE LA TORMENTA', text: 'Más allá del Distrito 7 el cielo no se cerró.\nSe volvió contra todo lo que camina debajo.' },
      fx: [{ at: 3000, kind: 'lightning' }, { at: 5200, kind: 'lightning' }], sfx: [{ at: 3000, kind: 'distant' }] },
    { id: 'llanura', dur: 7600, stage: 'stormLand', cam: { zoom: [1.03, 1], x: [30, -30] },
      caption: { at: 800, dur: 6300, speaker: 'TIERRAS DE LA TORMENTA', text: 'En estas llanuras los truenos ya no vienen del cielo.\nVienen de alguien que los llama por su nombre.' },
      fx: [{ at: 2600, kind: 'lightning' }, { at: 4800, kind: 'shake' }], sfx: [{ at: 2600, kind: 'distant' }] },
    { id: 'heroe', dur: 9000, stage: 'hero', cam: { zoom: [1, 1.06], x: [0, -20] },
      portrait: { who: 'HERO', side: 'R', at: 4300, dur: 4400 },
      caption: { at: 4300, dur: 4400, speaker: 'HERO', text: hero2('El camino al Olimpo cruza la tormenta.\nSi quiero llegar arriba, tendré que atravesarla.', 'La tormenta no se detiene por nadie.\nTampoco yo.') },
      fx: [{ at: 4100, kind: 'lightning' }] },
    { id: 'titulo', dur: 5200, stage: 'title', fadeOut: 700, title: { kicker: 'NIVEL 2', name: 'TIERRAS DE LA TORMENTA', glow: '#6fc0ff' }, fx: [{ at: 900, kind: 'shake' }], sfx: [{ at: 900, kind: 'logoHit' }] },
  ],
};

/** Introducción del Nivel 3 (≈ 36 s, saltable). */
export const STORY_LEVEL3: StoryScript = {
  id: 'level3', ambient: 'wind', next: { scene: 'Level3' },
  shots: [
    { id: 'nubes', dur: 7600, stage: 'olympusSky', fadeIn: 1400, cam: { zoom: [1, 1.06], y: [0, -14] },
      caption: { at: 1600, dur: 5600, speaker: 'OLIMPO', text: 'Sobre las nubes, donde los dioses miraban en silencio,\nel Olimpo sigue en pie.' },
      fx: [{ at: 4600, kind: 'flash' }] },
    { id: 'ruinas', dur: 7800, stage: 'olympusRuins', cam: { zoom: [1.04, 1], x: [30, -30] },
      caption: { at: 800, dur: 6500, speaker: 'OLIMPO', text: 'Pero ya no brilla.\nLas estatuas cayeron y los salones callaron.' },
      fx: [{ at: 4200, kind: 'lightning' }], sfx: [{ at: 4200, kind: 'distant' }] },
    { id: 'heroe', dur: 9000, stage: 'hero', cam: { zoom: [1, 1.06], x: [0, -20] },
      portrait: { who: 'HERO', side: 'R', at: 4300, dur: 4400 },
      caption: { at: 4300, dur: 4400, speaker: 'HERO', text: hero2('Quien gobierna este cielo no va a dejarme pasar.\nNo pienso pedírselo.', 'Hasta los dioses tienen un límite.\nVoy a encontrarlo.') } },
    { id: 'titulo', dur: 5200, stage: 'title', fadeOut: 700, title: { kicker: 'NIVEL 3', name: 'OLIMPO CAÍDO', glow: '#ffe49a' }, fx: [{ at: 900, kind: 'shake' }], sfx: [{ at: 900, kind: 'logoHit' }] },
  ],
};

/**
 * NIVEL 4 — INFIERNO. Antes esto era sólo el gancho "PRÓXIMAMENTE" tras la
 * caída de Zeus; ahora el nivel existe, así que la misma secuencia ES su
 * entrada y lleva directamente a Level4.
 */
export const STORY_LEVEL4: StoryScript = {
  id: 'level4', ambient: 'wind', next: { scene: 'Level4' },
  shots: [
    { id: 'grieta', dur: 7600, stage: 'riftDark', fadeIn: 1400, cam: { zoom: [1, 1.07], y: [0, -12] },
      caption: { at: 1400, dur: 5800, speaker: 'OLIMPO', text: 'Con la caída de Zeus el cielo se abrió.\nPero no hacia la luz.' },
      fx: [{ at: 3200, kind: 'quake' }], sfx: [{ at: 3200, kind: 'explode' }] },
    { id: 'fuego', dur: 8400, stage: 'riftFire', cam: { zoom: [1.04, 1], x: [20, -20] },
      caption: { at: 800, dur: 7200, speaker: 'OLIMPO', text: 'Por la grieta subían fuego lejano y voces sin cuerpo.\nAlgo allá abajo había estado esperando.' },
      fx: [{ at: 4600, kind: 'redpulse' }] },
    { id: 'titulo', dur: 6200, stage: 'title', fadeOut: 900, title: { kicker: 'NIVEL 4', name: 'INFIERNO', sub: 'SUSANOO', glow: '#ff3a20' }, fx: [{ at: 900, kind: 'shake' }], sfx: [{ at: 900, kind: 'logoHit' }] },
  ],
};

/** NIVEL 5 — VACÍO ETERNO. Tras Susanoo, la puerta no da a otro infierno. */
export const STORY_LEVEL5: StoryScript = {
  id: 'level5', ambient: 'wind', next: { scene: 'Level5' },
  shots: [
    { id: 'calma', dur: 7400, stage: 'riftDark', fadeIn: 1200, cam: { zoom: [1.05, 1], y: [-10, 0] },
      caption: { at: 1200, dur: 5600, speaker: 'KIBA', text: 'El viento paró de golpe.\nNo como cuando amaina: como cuando alguien lo apaga.' } },
    { id: 'umbral', dur: 8200, stage: 'olympusSky', cam: { zoom: [1, 1.06], x: [-16, 16] },
      caption: { at: 900, dur: 7000, speaker: '—', text: 'Al otro lado no había fuego, ni cielo, ni suelo que se acabara.\nHabía luz. Demasiada, y sin nada que la produjera.' },
      fx: [{ at: 4200, kind: 'redpulse' }] },
    { id: 'titulo', dur: 6000, stage: 'title', fadeOut: 900, title: { kicker: 'NIVEL 5', name: 'VACÍO ETERNO', sub: 'BUDA', glow: '#ffe6b8' }, fx: [{ at: 900, kind: 'shake' }], sfx: [{ at: 900, kind: 'logoHit' }] },
  ],
};

/**
 * EL GIRO. Se reproduce DESPUÉS de los resultados del Nivel 5 — cuando el
 * jugador ya cree que ha terminado el juego. De ahí el ritmo: primero calma
 * larga (el falso final), luego el Fragmento, luego Azael, y sólo al final el
 * título del epílogo. Nada aquí explica QUÉ es el Fragmento.
 */
export const STORY_ORIGIN: StoryScript = {
  id: 'origin', ambient: 'wind', next: { scene: 'Level6' },
  shots: [
    { id: 'silencio', dur: 7000, stage: 'olympusRuins', fadeIn: 1600, cam: { zoom: [1.04, 1] },
      caption: { at: 1600, dur: 5000, speaker: '—', text: 'Buda cayó sin hacer ruido.\nY por un momento, todo terminó.' } },
    { id: 'reaccion', dur: 8000, stage: 'riftDark', cam: { zoom: [1, 1.1], y: [0, -14] },
      caption: { at: 900, dur: 6600, speaker: '—', text: 'Entonces algo bajo el suelo empezó a responder.\nNo a nosotros. A algo mucho más antiguo.' },
      fx: [{ at: 3400, kind: 'redpulse' }], sfx: [{ at: 3400, kind: 'tick' }] },
    { id: 'azael', dur: 8600, stage: 'riftFire', cam: { zoom: [1.06, 1], x: [18, -18] },
      caption: { at: 800, dur: 7400, speaker: 'AZAEL', text: 'Llevo eras buscándote.\n…pero tú no eres lo que me dijeron que eras.' },
      fx: [{ at: 4800, kind: 'quake' }] },
    { id: 'fusion', dur: 9000, stage: 'riftFire', cam: { zoom: [1, 1.14] },
      caption: { at: 700, dur: 7800, speaker: '—', text: 'No lo cogió él. Lo cogió ello.\nY lo que gritó después ya no era del todo su voz.' },
      fx: [{ at: 2600, kind: 'redpulse' }, { at: 5600, kind: 'shake' }, { at: 7200, kind: 'quake' }],
      sfx: [{ at: 5600, kind: 'explode' }] },
    { id: 'titulo', dur: 6400, stage: 'title', fadeOut: 1000, title: { kicker: 'EPÍLOGO', name: 'EL ORIGEN ROTO', sub: 'AZAEL', glow: '#ffe6a8' }, fx: [{ at: 900, kind: 'shake' }], sfx: [{ at: 900, kind: 'logoHit' }] },
  ],
};

/**
 * FINAL. Tras Azael el Fragmento se separa — y NO se dice si se rompió, si
 * volvió abajo o si alguien lo recogió. Lo único que queda claro es que no era
 * el Núcleo entero. El último plano pasa en otro sitio.
 */
export const STORY_ENDING: StoryScript = {
  id: 'ending', ambient: 'wind', next: { scene: 'CampaignClear' },
  shots: [
    { id: 'despues', dur: 7600, stage: 'riftDark', fadeIn: 1400, cam: { zoom: [1.08, 1] },
      caption: { at: 1400, dur: 5800, speaker: '—', text: 'Azael cayó, y lo que llevaba dentro se soltó.\nNo explotó. Simplemente dejó de estar.' } },
    { id: 'fragmento', dur: 8000, stage: 'olympusSky', cam: { zoom: [1, 1.05], x: [-12, 12] },
      caption: { at: 900, dur: 6800, speaker: '—', text: 'Era un fragmento. Uno solo.\nY había venido de algo que sigue ahí abajo, entero.' },
      fx: [{ at: 4000, kind: 'redpulse' }] },
    { id: 'entidad', dur: 8400, stage: 'riftDark', cam: { zoom: [1.1, 1], y: [-16, 0] },
      caption: { at: 1000, dur: 6800, speaker: '¿?', text: 'Muy lejos de aquí, algo que lo ve todo a la vez\nvolvió la atención hacia este planeta.\n\n«Así que finalmente despertó.»' },
      fx: [{ at: 6000, kind: 'shake' }], sfx: [{ at: 6000, kind: 'logoHit' }] },
  ],
};

export const STORIES: Record<string, StoryScript> = {
  level1: STORY_LEVEL1, level2: STORY_LEVEL2, level3: STORY_LEVEL3, level4: STORY_LEVEL4,
  level5: STORY_LEVEL5, level6: STORY_ORIGIN,
  /** Alias por `StageDef.next`: 'yomi' (histórico), 'void', 'origin' y 'ending'. */
  yomi: STORY_LEVEL4, void: STORY_LEVEL5, origin: STORY_ORIGIN, ending: STORY_ENDING,
};
