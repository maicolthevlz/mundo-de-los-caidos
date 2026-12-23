import type { CharId } from '../config/characters';
import {productionPlayableReady} from '../config/productionAvailability';
import { unlocks } from '../arcade/unlocks';

/** Textos y estadísticas de la selección de personaje (configurables; el jugable real vive en config/characters.ts). */
export interface CharInfo {
  id: CharId | 'BRANN';
  name: string;
  title: string;
  playable: boolean;
  desc: string;
  style: string;
  /** Estrellas 1–5. */
  stats: { vel: number; fuerza: number; alcance: number; control: number };
  portraitFrame: string;
  /** Color de acento de la tarjeta. */
  accent: number;
}

export const CHAR_INFO: CharInfo[] = [
  {
    id: 'KIBA', name: 'KIBA', title: 'EL RAYO DEL DISTRITO 7', playable: true,
    desc: 'Luchador callejero que sobrevivió a la primera noche de la invasión. Rápido y directo: encadena golpes sin darte respiro, canaliza electricidad azul y, bajo presión, algo antiguo despierta en él.',
    style: 'RUSH · combos veloces · especiales eléctricos · forma LOBO',
    stats: { vel: 5, fuerza: 4, alcance: 2, control: 3 }, portraitFrame: 'kiba_portrait', accent: 0x6fc0ff,
  },
  {
    id: 'SOREN', name: 'SOREN', title: 'EL GUARDIÁN DE LAS CADENAS', playable: true,
    desc: 'Antiguo guardián de la Brigada de Contención. Se mueve despacio, pero nada cruza su alcance: cadenas largas, agarres y un control total del espacio. Quien entra en su rango no sale.',
    style: 'CONTROL · cadenas de largo alcance · agarres · zona',
    stats: { vel: 3, fuerza: 3, alcance: 5, control: 5 }, portraitFrame: 'soren_idle_1', accent: 0xd8402a,
  },
  {
    id: 'BRANN', name: 'BRANN', title: 'EL MURO DE LA CIUDAD', playable: true,
    desc: 'Obrero convertido en barrera. Lento, pero cada golpe pesa: agarra, estampa y lanza enemigos contra el resto. Aguanta lo que otros no. (Arte provisional.)',
    style: 'PODER · agarres brutales · aguante · lanzamientos en grupo',
    stats: { vel: 2, fuerza: 5, alcance: 2, control: 4 }, portraitFrame: 'idle_1', accent: 0xe0a04a,
  },
  {
    id: 'LUNA', name: 'LUNA LUNA', title: 'LA HORA SEÑALADA', playable: true,
    desc: 'Bruja gótica que heredó un reloj que no es suyo. Quema a media distancia y, cuando la acorralan, detiene el instante: su fuerza no es el golpe, es decidir dónde se puede estar.',
    style: 'CONTROL · fuego a distancia · ralentización temporal · ágil y frágil',
    stats: { vel: 4, fuerza: 3, alcance: 4, control: 5 }, portraitFrame: 'luna_idle_01', accent: 0xff6a2a,
  },
  {
    // `playable` lo decide el guardado: se abre al derrotar su PREBOSS del Nivel 4.
    id: 'AZAEL', name: 'AZAEL', title: 'EL EXILIADO DEL VACÍO', playable: false,
    desc: 'Híbrido caído de 2,01 m que lleva eras buscando algo que no debería existir. Siega a distancia con su guadaña y abre grietas a su alrededor. No pelea por ti ni contra ti: estorbas.',
    style: 'ALCANCE · guadaña · grietas del vacío · lento y resistente',
    stats: { vel: 2, fuerza: 5, alcance: 5, control: 4 }, portraitFrame: 'azael_portrait', accent: 0xffd98a,
  },
];

/**
 * ¿Se puede elegir? AZAEL no está en la lista desde el principio: se abre al
 * derrotar su PREBOSS del Nivel 4 (unlocks.unlockAzael). El resto son fijos.
 */
export const charPlayable = (c: CharInfo): boolean =>
  c.id==='LUNA'?productionPlayableReady('LUNA'):c.id==='AZAEL'?productionPlayableReady('AZAEL')&&unlocks.azaelAvailable:c.playable;

