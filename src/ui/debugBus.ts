import type { InterfaceTheme } from './InterfaceArt';
import type { Kiba } from '../entities/Kiba';
import { DEBUG_DEFAULT } from '../config/gameConfig';

/** Canal simple entre las escenas de mundo y la escena de UI. */
export const bus = {
  debug: DEBUG_DEFAULT,
  lines: [] as string[],
  help: '',
  microHurt:0,
  hp: 100,
  maxHp: 100,
  energy: 100,
  wolfSeconds: 0,
  vivid: null as Kiba['vividHUD'] | null,
  superMeter: 0,
  superMax: 100,
  energyFail: 0,
  superFail: 0,
  /** costes para marcar en las barras */
  costs: { energy: [20, 25, 35], super: [50, 100] } as { energy: number[]; super: number[] },
  banner: '',
  bannerT: 0,
  arrow: false,
  info: '',
  electricGrab: false,
  title: '',
  // --- arcade (lo publica ArcadeState/WorldScene; lo dibuja UIScene)
  score: 0,
  high: 0,
  lives: 3,
  combo: 0,
  comboT: 0,
  airCombo: false,
  comboBonus: '' as string,
  comboBonusT: 0,
  portrait: 'soren_idle_1',
  charName: 'KIBA',
  interfaceTheme: 'KIBA' as InterfaceTheme,
  /** Último enemigo golpeado por el jugador (barra pequeña bajo la del héroe); t = ms restantes. */
  target: null as null | { ref: object; name: string; hp: number; max: number; t: number },
  /** Enemigos fuera de cámara por lado: altura media en pantalla (0..1) y cuántos. */
  offscreen: { left: { n: 0, y: 0.5 }, right: { n: 0, y: 0.5 } },
  boss: null as null | { name: string; hp: number; max: number; big?: boolean; phase?: number; poise?: number; poiseMax?: number; staggered?: boolean },
  /** Presentación del boss (nombre grande al entrar): frames restantes. */
  bossIntro: null as null | { name: string; sub: string; t: number; t0: number },
  gameOver: null as null | { t: number; continues: number; over?: boolean; quote?: string },
  /** Frase corta de personaje (subtítulo). */
  quote: null as null | { who: string; text: string; t: number; t0: number },
  results: null as null | string[],
  zone: '',
  // --- móvil: el HUD se adapta (sin textos de teclado y sin nada bajo los botones)
  /** true cuando el pad táctil está gobernando la partida. */
  touch: false,
  /** GAME OVER / ¿CONTINUAR?: la escena de nivel publica aquí sus acciones para
   *  que el HUD pueda ofrecer botones tocables (en PC siguen siendo ENTER/ESC). */
  onContinue: null as null | (() => void),
  onQuit: null as null | (() => void),
  // --- capa de progresión: iconos pequeños bajo los medidores (marca + estados del jugador)
  marks: [] as { icon: string; label: string; stacks: number; color: number }[],
};

export function showBanner(text: string, frames = 150): void {
  bus.banner = text;
  bus.bannerT = frames;
}

/** Muestra una frase corta del personaje (datos en data/quotes.es.ts). */
export function say(who: string, text: string, frames = 190): void { if (text) bus.quote = { who, text, t: frames, t0: frames }; }

export const HELP = 'MOVER WASD/Flechas · ATACAR J/Z · SALTAR K/X/Espacio · ESPECIAL L/C (↑ · ↓ · aire) · SUPER U/V · SUPER 2 I/B · AGARRAR/ARMA O/E · CARRERA P/Shift o doble toque · SALTO+ATAQUE launcher · 1 Kiba · 2 Soren · 3 Brann · 4 Luna · 5 Azael · T transformar (Kiba) · Y rellenar medidores · F1 debug';
/** Ayuda equivalente para el pad táctil (se muestra unos segundos al empezar). */
export const HELP_TOUCH = 'Ataque + salto lanza · Salto persigue · Ataque enlaza · Doble toque para correr · Agarre sujeta o lanza';
