// =====================================================================
//  REPARTO DE ATAQUES: BASICO / AVANZADO / PODER.
//
//  EL PROBLEMA QUE RESUELVE
//  `choosePlan` comprobaba el kit tactico EL PRIMERO y hacia `return` sin
//  ninguna condicion: bastaba con que el enfriamiento estuviera listo para
//  que el enemigo soltara su poder. Todas las demas opciones (embestida,
//  golpe al suelo, barrido) si pasaban por un `Math.random() < p`. Resultado:
//  el poder no era un momento particular del combate, era el comportamiento
//  por defecto, y dos enemigos del mismo tipo se sentian identicos.
//
//  COMO SE REPARTE
//  Los porcentajes NO se aplican como una tirada ciega en cada decision: eso
//  da rachas raras y no garantiza nada a medio plazo. Se mira lo que el
//  enemigo lleva hecho en su ventana reciente y se CORRIGE hacia su objetivo.
//  Si ha usado menos poderes de los que le tocan, la puerta se abre; si ya ha
//  gastado de mas, se cierra casi del todo. Asi el reparto se cumple con el
//  tiempo sin quitarle la ultima palabra a la situacion de combate.
//
//  Y DOS FRENOS MAS
//   · Repetir la misma tecnica penaliza, para que no encadene lo mismo.
//   · Un limite GLOBAL por encuentro: aunque a tres hechiceros les toque
//     lanzar, no pueden hacerlo a la vez. El jugador tiene que poder leer.
// =====================================================================

export type Repertorio = 'basico' | 'avanzado' | 'poder';

export interface Reparto { basico: number; avanzado: number; poder: number }

/** Objetivos de comportamiento por rol. Referencia de balance, no dogma. */
export const REPARTO: Record<string, Reparto> = {
  brawler: { basico: 0.70, avanzado: 0.25, poder: 0.05 },
  rusher: { basico: 0.55, avanzado: 0.35, poder: 0.10 },
  flanker: { basico: 0.55, avanzado: 0.35, poder: 0.10 },
  heavy: { basico: 0.60, avanzado: 0.30, poder: 0.10 },
  caster: { basico: 0.25, avanzado: 0.30, poder: 0.45 },
  ranged: { basico: 0.25, avanzado: 0.30, poder: 0.45 },
  support: { basico: 0.30, avanzado: 0.25, poder: 0.45 },
  summoner: { basico: 0.30, avanzado: 0.25, poder: 0.45 },
  elite: { basico: 0.45, avanzado: 0.35, poder: 0.20 },
};

export const repartoDe = (rol: string | undefined): Reparto =>
  REPARTO[rol ?? ''] ?? REPARTO.brawler;

// ---------------------------------------------------------------- global
let ultimosPoderes: number[] = [];
let ultimosControl: number[] = [];
let reloj = 0;

/**
 * La ventana es CORTA a proposito (1 s). Lo que hay que evitar es que varios
 * poderes CAIGAN A LA VEZ y el jugador no pueda leer nada; no que un hechicero
 * use pocos hechizos. Con una ventana larga el tope limitaba el caudal total y
 * un caster solo en pantalla se quedaba 13 puntos por debajo de su reparto.
 */
const VENTANA_GLOBAL = 60;      // 1 s de simulacion
const VENTANA_CONTROL = 240;    // 4 s

export function tickPresupuesto(): void {
  reloj++;
  while (ultimosPoderes.length && reloj - ultimosPoderes[0] > VENTANA_GLOBAL) ultimosPoderes.shift();
  while (ultimosControl.length && reloj - ultimosControl[0] > VENTANA_CONTROL) ultimosControl.shift();
}
export function reiniciarPresupuesto(): void { ultimosPoderes = []; ultimosControl = []; reloj = 0; }

/** ¿Cabe otro poder AHORA sin que se solapen? Dos a la vez es el techo. */
export function huecoGlobalParaPoder(): boolean {
  return ultimosPoderes.length < 2;
}

/**
 * Los poderes de CONTROL (congelar, inmovilizar, maldecir) tienen su propio
 * techo, mucho mas estricto: encadenarlos le quita el turno al jugador, que es
 * la unica cosa que no se puede hacer. Uno cada 4 s como mucho.
 */
export function huecoParaControl(): boolean {
  return ultimosControl.length < 1;
}
function anotaGlobal(control: boolean): void {
  ultimosPoderes.push(reloj);
  if (control) ultimosControl.push(reloj);
}

// ------------------------------------------------------------ por enemigo
const VENTANA = 10;

export class Repertorio_ {
  private hist: Repertorio[] = [];
  private ultima = '';
  private seguidas = 0;

  constructor(private reparto: Reparto) {}

  setReparto(r: Reparto): void { this.reparto = r; }

  private cuota(r: Repertorio): number {
    if (!this.hist.length) return 0;
    let n = 0;
    for (const x of this.hist) if (x === r) n++;
    return n / this.hist.length;
  }

  /**
   * Probabilidad de dejar usar un PODER ahora mismo.
   *  `oportuno` lo decide quien llama mirando la situacion (distancia, si hay
   *  aliado al que potenciar, si el jugador esta abierto...). Si la situacion
   *  no acompaña, ni se pregunta por el reparto.
   */
  permitePoder(tecnica: string, oportuno: boolean, control = false): boolean {
    if (!oportuno) return false;
    if (!huecoGlobalParaPoder()) return false;
    if (control && !huecoParaControl()) return false;
    const obj = this.reparto.poder;
    const real = this.cuota('poder');
    // Correccion hacia el objetivo: por debajo abre, por encima cierra.
    let p = obj + (obj - real) * 1.6;
    // Repetir la misma tecnica cansa: cada repeticion la hace menos probable.
    if (tecnica && tecnica === this.ultima) p *= Math.max(0.12, 0.45 ** (this.seguidas || 1));
    // Un enemigo recien aparecido no abre con su poder: primero se presenta.
    if (this.hist.length < 2) p *= 0.35;
    return Math.random() < Math.max(0, Math.min(0.95, p));
  }

  /**
   * ¿Toca un ataque AVANZADO en vez de uno basico?
   *
   * OJO con el porcentaje: esta puerta solo se evalua cuando la del poder ya
   * ha dicho que no, asi que su probabilidad es CONDICIONAL. Usar el 30% tal
   * cual daba un 16,5% real en un caster (porque el 45% de las veces ni se
   * llegaba aqui). Se divide por la parte que no se lleva el poder.
   */
  permiteAvanzado(): boolean {
    const obj = this.reparto.avanzado / Math.max(0.05, 1 - this.reparto.poder);
    const real = this.cuota('avanzado') / Math.max(0.05, 1 - this.cuota('poder'));
    return Math.random() < Math.max(0, Math.min(0.95, obj + (obj - real) * 1.4));
  }

  registra(r: Repertorio, tecnica = '', control = false): void {
    this.hist.push(r);
    if (this.hist.length > VENTANA) this.hist.shift();
    this.seguidas = tecnica && tecnica === this.ultima ? this.seguidas + 1 : 0;
    this.ultima = tecnica;
    if (r === 'poder') anotaGlobal(control);
  }

  /** Para el depurador: que lleva hecho este enemigo. */
  get resumen(): string {
    const f = (r: Repertorio) => Math.round(this.cuota(r) * 100);
    return `B${f('basico')} A${f('avanzado')} P${f('poder')}`;
  }
}
