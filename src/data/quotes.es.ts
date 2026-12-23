// FRASES cortas (data-driven). Evento → líneas por personaje. Se muestran como subtítulo breve (bus.quote).
import type { CharId } from '../config/characters';
export type QuoteEv = 'start' | 'boss' | 'win' | 'cont' | 'over';
export const QUOTES: Record<CharId, Record<QuoteEv, string[]>> = {
  KIBA: {
    start: ['Vamos a ver qué tienen.', 'Esta calle es mía.', 'Otra noche larga.'],
    boss: ['¿Eso es todo lo que tienes?', 'Grande... pero cae igual.', 'Ven aquí.'],
    win: ['¿Eso era todo?', 'Siguiente.', 'Ni me despeiné.'],
    cont: ['No he acabado.', 'Otra vez. Ahora en serio.'],
    over: ['Esto no ha terminado...', 'Solo... un minuto más.'],
  },
  SOREN: {
    start: ['Mantén la línea.', 'Todo a su alcance.', 'Sin prisa. Sin fallos.'],
    boss: ['Un titán más. Las cadenas aguantan.', 'Calcula. Ata. Derriba.'],
    win: ['Contenido.', 'Fin del protocolo.', 'Archivado.'],
    cont: ['Reagrupar.', 'Fallo de contención. Reintento.'],
    over: ['La cadena se rompió...', 'Pérdida de posición.'],
  },
  BRANN: {
    start: ['Aquí me planto.', 'Que vengan de uno en uno.', 'Pesado, pero llego.'],
    boss: ['Tú y yo, grandullón.', 'Ahora sí hay pelea.'],
    win: ['Eso dolió. A ellos.', 'Un muro no se derriba.', 'Descansad. Yo sigo.'],
    cont: ['Me levanto. Siempre.', 'Aún de pie.'],
    over: ['Hasta los muros caen...', 'Perdón... no pude más.'],
  },
  LUNA: {
    start: ['El tiempo corre. El vuestro.', 'Qué poco elegante.', 'Vamos a encenderlo todo.'],
    boss: ['Por fin alguien a mi altura.', 'Tu hora llegó tarde.'],
    win: ['Ceniza y nada más.', 'Era cuestión de tiempo.', 'No me hagáis repetirlo.'],
    cont: ['Aún me queda arena.', 'Otra vez, entonces.'],
    over: ['Se me... acabó el tiempo.', 'Qué final tan feo...'],
  },
  AZAEL: {
    start: ['Apartaos.', 'No he venido por vosotros.', 'Esto no os incumbe.'],
    boss: ['¿Tú también lo buscas?', 'Entonces caerás aquí.'],
    win: ['No era esto.', 'Seguís estorbando.', 'Nada de esto importa.'],
    cont: ['Todavía no.', 'Aún me sostengo.'],
    over: ['Tan cerca...', 'No era... el momento.'],
  },
};
export const quote = (c: CharId, ev: QuoteEv): string => { const l = QUOTES[c]?.[ev] ?? []; return l.length ? l[Math.floor(Math.random() * l.length)] : ''; };
