// GALERÍA: se desbloquea con el progreso (condición = flag de UnlockSystem.has). Las ilustraciones son marcadores TEMP_ hasta tener arte final.
export type GalleryCat = 'PERSONAJES' | 'ENEMIGOS' | 'JEFES' | 'ESCENARIOS' | 'ILUSTRACIONES';
export interface GalleryEntry { id: string; cat: GalleryCat; name: string; desc: string; need: string; hint: string; frame?: string; tint?: number }

export const GALLERY: GalleryEntry[] = [
  { id: 'c_kiba', cat: 'PERSONAJES', name: 'KIBA', desc: 'El Rayo del Distrito 7. Rushdown: velocidad, combos y forma lobo.', need: 'always', hint: '', frame: 'k_idle_1' },
  { id: 'c_soren', cat: 'PERSONAJES', name: 'SOREN', desc: 'Guardián de las Cadenas. Rango y control del espacio.', need: 'always', hint: '', frame: 'soren_idle_1' },
  { id: 'c_brann', cat: 'PERSONAJES', name: 'BRANN', desc: 'El muro. Agarres, potencia y aguante. (Arte TEMP.)', need: 'char:BRANN', hint: 'Juega una partida con BRANN', frame: 'idle_1', tint: 0xf0c8a0 },
  { id: 'e_demon', cat: 'ENEMIGOS', name: 'DEMONIO RASTRERO', desc: 'Carne de cañón de la invasión: rápido y numeroso.', need: 'always', hint: '' },
  { id: 'e_brute', cat: 'ENEMIGOS', name: 'BRUTO', desc: 'Pesado y lento. Solo Brann puede agarrarlo.', need: 'clear:1', hint: 'Completa el Nivel 1' },
  { id: 'e_storm', cat: 'ENEMIGOS', name: 'LEGIÓN DE LA TORMENTA', desc: 'Guerreros rúnicos que cruzan las Tierras de la Tormenta.', need: 'clear:2', hint: 'Completa el Nivel 2' },
  { id: 'e_olymp', cat: 'ENEMIGOS', name: 'GUARDIA DEL OLIMPO CAÍDO', desc: 'Antiguos custodios, ahora marionetas de bronce.', need: 'clear:3', hint: 'Completa el Nivel 3' },
  { id: 'b_hercules', cat: 'JEFES', name: 'HÉRCULES', desc: 'El Titán de la Ceniza. Guardián de la primera puerta.', need: 'boss:hercules', hint: 'Derrota a Hércules' },
  { id: 'b_thor', cat: 'JEFES', name: 'THOR', desc: 'El Trueno Caído. Domina la tormenta.', need: 'boss:thor', hint: 'Derrota a Thor' },
  { id: 'b_zeus', cat: 'JEFES', name: 'ZEUS', desc: 'El Padre Caído del Olimpo.', need: 'boss:zeus', hint: 'Derrota a Zeus' },
  { id: 's_ash', cat: 'ESCENARIOS', name: 'CALLE DE CENIZA', desc: 'Donde empezó todo.', need: 'always', hint: '' },
  { id: 's_storm', cat: 'ESCENARIOS', name: 'TIERRAS DE LA TORMENTA', desc: 'Llanuras de rayos y runas.', need: 'clear:1', hint: 'Completa el Nivel 1' },
  { id: 's_olymp', cat: 'ESCENARIOS', name: 'OLIMPO CAÍDO', desc: 'Columnas rotas sobre un cielo herido.', need: 'clear:2', hint: 'Completa el Nivel 2' },
  { id: 'i_hercules', cat: 'ILUSTRACIONES', name: 'ILUSTRACIÓN · HÉRCULES', desc: 'Arte conceptual (TEMP).', need: 'boss:hercules', hint: 'Derrota a Hércules' },
  { id: 'i_secret', cat: 'ILUSTRACIONES', name: 'ILUSTRACIÓN · LO ESCONDIDO', desc: 'Premio por encontrar un secreto.', need: 'secret:any', hint: 'Encuentra un secreto' },
  { id: 'i_end', cat: 'ILUSTRACIONES', name: 'ILUSTRACIÓN · EL FINAL', desc: 'El cierre de la primera parte.', need: 'campaign', hint: 'Completa la campaña' },
];
export const GALLERY_CATS: GalleryCat[] = ['PERSONAJES', 'ENEMIGOS', 'JEFES', 'ESCENARIOS', 'ILUSTRACIONES'];
