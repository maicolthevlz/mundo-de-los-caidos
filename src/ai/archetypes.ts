import type { EnemyId } from '../config/enemyDefs';
import type { StatusId } from '../progression/types';
import type { EnemyRole } from './roles';

// =====================================================================
//  ARQUETIPOS DE ENEMIGO — el rework del sistema de combate enemigo.
//
//  EL PROBLEMA QUE RESUELVE: hasta ahora todos los enemigos compartían el mismo
//  patrón (acercarse → pegar → recibir) y sólo cambiaban los números. `roles.ts`
//  ya daba distancias y agresividad distintas, pero NO ritmo ni herramientas, así
//  que todos se sentían igual.
//
//  Un arquetipo define TRES cosas que `roles.ts` no cubría:
//    1. RITMO      — cada cuánto actúa, cuánto se compromete y cuánto tarda en
//                    recuperarse. Es lo que hace que un rusher se sienta
//                    distinto de un heavy aunque hagan el mismo daño.
//    2. TELEGRAPH  — cuánto avisa y CÓMO. La claridad es requisito, no adorno:
//                    cuanto más castiga un ataque, más largo es su aviso.
//    3. KIT        — qué puede hacer además de pegar (zonas, invocar, anclar…).
//
//  REGLA DE LEGIBILIDAD: ningún arquetipo puede tener a la vez aviso corto y
//  castigo alto. Si `punish` es alto, `tell` sube con él. Eso es lo que separa
//  "difícil" de "injusto".
// =====================================================================

/** Herramientas que un arquetipo puede usar. La escena las traduce a hitboxes. */
export type EnemyAbility =
  | 'dash'          // cierra distancia de golpe, con aviso
  | 'groundSlam'    // golpe al suelo radial
  | 'zone'          // deja una zona peligrosa que dura
  | 'cast'          // proyectil / hechizo a distancia
  | 'buffAlly'      // potencia a un aliado cercano
  | 'root'          // inmoviliza (frozen)
  | 'curse'         // aplica MALDITO: todo lo demás duele más
  | 'summon'        // invoca criaturas menores
  | 'grab'          // agarre
  | 'guard';        // bloquea de frente

export type ArchetypeId = 'brawler' | 'rusher' | 'caster' | 'heavy' | 'support' | 'summoner';

export interface Archetype {
  id: ArchetypeId;
  name: string;
  /** Rol de posicionamiento que hereda de roles.ts. */
  role: EnemyRole;
  /** Frase corta de diseño: para qué está este enemigo en la oleada. */
  proposito: string;

  // ---- RITMO
  /** Frames entre decisiones. Bajo = actúa mucho; alto = espera y castiga. */
  cadencia: [number, number];
  /** 0–1: cuánto se compromete a un ataque empezado (poca = cancela y reposiciona). */
  compromiso: number;
  /** Multiplicador de la recuperación tras fallar. Alto = más castigable. */
  castigoAlFallar: number;

  // ---- TELEGRAPH (claridad visual)
  /** Frames de aviso ANTES del primer frame activo. */
  tell: number;
  /** Cómo avisa: lo lee la capa de FX para pintar el aviso correcto. */
  tellFx: 'flash' | 'charge' | 'groundMark' | 'aura' | 'sigil';
  /** 0–1: cuánto castiga si conecta. Debe ir acompasado con `tell`. */
  punish: number;

  // ---- KIT
  habilidades: EnemyAbility[];
  /** Estados que puede aplicar al jugador. */
  aplica?: StatusId[];
  /** Prioridad en la IA de grupo: quién pide ficha de ataque antes. */
  prioridadFicha: number;
}

export const ARCHETYPES: Record<ArchetypeId, Archetype> = {
  // -------------------------------------------------------------- BRAWLER
  // El metrónomo de la oleada: presión constante y legible. Sin él, el resto
  // de roles no tienen contra qué contrastar.
  brawler: {
    id: 'brawler', name: 'BRAWLER', role: 'melee',
    proposito: 'Presión constante y predecible. Enseña el ritmo base del combate.',
    cadencia: [52, 92], compromiso: 0.55, castigoAlFallar: 1.0,
    tell: 12, tellFx: 'flash', punish: 0.35,
    habilidades: ['guard'],
    prioridadFicha: 0.45,
  },

  // --------------------------------------------------------------- RUSHER
  // Castiga quedarse quieto. Avisa poco PERO pega poco: su amenaza es la
  // posición, no el daño.
  rusher: {
    id: 'rusher', name: 'RUSHER', role: 'flanker',
    proposito: 'Rompe tu posición. Te obliga a moverte y a mirar atrás.',
    cadencia: [26, 58], compromiso: 0.3, castigoAlFallar: 1.35,
    tell: 9, tellFx: 'flash', punish: 0.28,
    habilidades: ['dash'],
    aplica: ['slowed'],
    prioridadFicha: 0.7,
  },

  // --------------------------------------------------------------- CASTER
  // No te mata: te quita sitio. Es quien convierte la arena en un problema.
  caster: {
    id: 'caster', name: 'CASTER', role: 'ranged',
    proposito: 'Niega espacio. Convierte el suelo en una decisión.',
    cadencia: [70, 130], compromiso: 0.85, castigoAlFallar: 1.1,
    tell: 34, tellFx: 'sigil', punish: 0.5,
    habilidades: ['cast', 'zone', 'curse'],
    aplica: ['cursed', 'burning'],
    prioridadFicha: 0.6,
  },

  // ---------------------------------------------------------------- HEAVY
  // El examen de paciencia. Aviso larguísimo y castigo alto: justo, pero caro.
  heavy: {
    id: 'heavy', name: 'HEAVY', role: 'heavy',
    proposito: 'Castiga la impaciencia. Hay que esperarle, no cambiarle golpes.',
    cadencia: [96, 160], compromiso: 0.95, castigoAlFallar: 1.5,
    tell: 44, tellFx: 'groundMark', punish: 0.85,
    habilidades: ['groundSlam', 'guard'],
    prioridadFicha: 0.8,
  },

  // -------------------------------------------------------------- SUPPORT
  // El objetivo prioritario. No pelea: hace que los demás peleen mejor, así
  // que la oleada cambia de forma según lo mates pronto o tarde.
  support: {
    id: 'support', name: 'SUPPORT', role: 'support',
    proposito: 'Potencia al resto. Es el enemigo que DEBES priorizar.',
    cadencia: [110, 180], compromiso: 0.4, castigoAlFallar: 0.9,
    tell: 30, tellFx: 'aura', punish: 0.2,
    habilidades: ['buffAlly', 'cast', 'root'],
    aplica: ['frozen'],
    prioridadFicha: 0.3,
  },

  // ------------------------------------------------------------- SUMMONER
  // Añade presión con el tiempo: si lo ignoras, la oleada crece. Su castigo
  // directo es bajo a propósito — la amenaza es lo que trae, no lo que pega.
  summoner: {
    id: 'summoner', name: 'SUMMONER', role: 'elite',
    proposito: 'La oleada crece si lo ignoras. Pone un reloj sobre el combate.',
    cadencia: [120, 190], compromiso: 0.6, castigoAlFallar: 1.2,
    tell: 38, tellFx: 'sigil', punish: 0.3,
    habilidades: ['summon', 'grab', 'zone'],
    aplica: ['cursed'],
    prioridadFicha: 0.5,
  },
};

/**
 * Asignación por enemigo. Sólo se listan los que YA tienen arte completo con
 * sus 7 animaciones (idle/walk/attack/special/hit/knockdown/death); el resto
 * conserva su comportamiento anterior hasta tener arte propio, para no dejar
 * enemigos con un kit que su animación no puede mostrar.
 */
export const ENEMY_ARCHETYPE: Partial<Record<EnemyId, ArchetypeId>> = {
  hellknight: 'brawler',    // duelista con guardia (Nivel 4)
  legionary: 'brawler',     // melee disciplinado (Nivel 3)
  corrupted: 'rusher',      // eco roto que entra y sale (Mini Nivel 6)
  ashpriest: 'caster',      // zonas de brasa (Nivel 4)
  infernal: 'heavy',        // élite pesado (Nivel 4)
  oracleVoid: 'support',    // potencia y ancla (Nivel 5)
};

export const archetypeOf = (id: EnemyId): Archetype | undefined => {
  const a = ENEMY_ARCHETYPE[id];
  return a ? ARCHETYPES[a] : undefined;
};

/**
 * Comprobación de la regla de legibilidad: castigo alto exige aviso largo.
 * Se ejecuta en desarrollo para que un ajuste de balance no cuele un ataque
 * injusto sin que nadie se entere.
 */
export const telegraphsCoherentes = (): string[] => {
  const fallos: string[] = [];
  for (const a of Object.values(ARCHETYPES)) {
    // El aviso NO crece con cualquier castigo: un jab rápido y flojo debe poder
    // salir rápido, o el enemigo básico se vuelve pastoso. Lo que hay que
    // anunciar es el castigo ALTO — por eso el suelo sólo empieza a subir a
    // partir de 0.3, y a partir de ahí lo hace deprisa.
    const minimo = Math.round(6 + Math.max(0, a.punish - 0.3) * 62);
    if (a.tell < minimo) fallos.push(`${a.id}: tell ${a.tell} < ${minimo} para punish ${a.punish}`);
  }
  return fallos;
};
