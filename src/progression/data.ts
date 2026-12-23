import type { BlessingDef, MarkDef, StatusDef, StatusId } from './types';

// =====================================================================
//  DATOS de la capa de progresión. Cambiar el balance = cambiar ESTE fichero.
//  Nada de efectos sueltos repartidos por escenas.
// =====================================================================

export const STATUS_DEFS: Record<StatusId, StatusDef> = {
  bound:{id:'bound',name:'SELLADO',icon:'◎',color:0x9b6bd2,durationMs:900,maxStacks:1,slowMul:.18},
  // KIBA. No aturde: sólo abre una ventana para que el siguiente golpe eléctrico rinda más.
  electrified: {
    id: 'electrified', name: 'ELECTRIFICADO', icon: '✶', color: 0x9fd8ff,
    durationMs: 5000, maxStacks: 3,
    damageTakenMul: 0.06,          // +6 % por acumulación (máx +18 %)
    staggerResistMul: 0.08,        // algo más fácil de romper la guardia
  },
  // LUNA LUNA. Daño continuo pequeño; el valor está en la reacción con los pesados.
  burning: {
    id: 'burning', name: 'ARDIENDO', icon: '▲', color: 0xff7a30,
    durationMs: 4000, maxStacks: 3, dps: 2.5, damageTakenMul: 0.04,
  },
  slowed: {
    id: 'slowed', name: 'LENTO', icon: '❄', color: 0xbfd8ff,
    durationMs: 2500, maxStacks: 2, slowMul: 0.18,
  },
  timeMarked: {
    id: 'timeMarked', name: 'MARCA TEMPORAL', icon: '◷', color: 0xc9a0ff,
    durationMs: 6000, maxStacks: 1, damageTakenMul: 0.1,
  },
  voidMarked: {
    id: 'voidMarked', name: 'MARCA DEL VACÍO', icon: '◎', color: 0x8a6ad0,
    durationMs: 6000, maxStacks: 1, staggerResistMul: 0.2,
  },
  /**
   * CONGELADO — inmoviliza, pero NUNCA encadena. Una sola acumulación y 1,1 s:
   * lo justo para castigar quedarse quieto, no para perder el control del
   * personaje. La regla de la capa sigue vigente: nada congela indefinidamente,
   * y menos un jefe (los jefes además aplican `bossStatusResist`).
   */
  frozen: {
    id: 'frozen', name: 'CONGELADO', icon: '✵', color: 0xbfe4ff,
    durationMs: 1100, maxStacks: 1,
    slowMul: 0.85,                 // casi quieto, pero el tope global lo acota
    damageTakenMul: 0.12,          // romper el hielo compensa: premia reaccionar
  },
  /**
   * MALDITO — el estado de los casters. No hace daño por sí mismo: hace que
   * TODO lo demás duela más. Es el que da sentido a mezclar roles en una oleada.
   */
  cursed: {
    id: 'cursed', name: 'MALDITO', icon: '✜', color: 0xc24a6a,
    durationMs: 7000, maxStacks: 2,
    damageTakenMul: 0.09,
    staggerResistMul: 0.12,
  },
};

// ---------------------------------------------------------------------
//  MARCAS DIVINAS — se equipa UNA. Son el modificador fuerte de la build.
// ---------------------------------------------------------------------
export const MARKS: MarkDef[] = [
  {
    id: 'mark_asgard',
    name: 'MARCA DE ASGARD',
    desc: 'El dolor te hace más fuerte: cada golpe recibido acumula FURIA (+4 % de daño, máx. 5). Curarte la consume.',
    icon: '✜', sourceGod: 'ASGARD', rarity: 'divina',
    trigger: 'PLAYER_DAMAGE_RECEIVED',
    damagePerStack: 0.04,
    maxStacks: 5,              // techo duro: +20 %
    durationMs: 10000,
    refreshFrac: 0.6,          // un golpe nuevo NO reinicia del todo: refresca parcialmente
    internalCooldownMs: 900,   // nada de farmear varios golpes del mismo combo
    minDamage: 3,              // el chip damage no cuenta
    stacksLostOnHeal: 2,       // curarse es renunciar a la furia (evita el bucle "quedarse a 1 HP")
    staggerPerStack: 0.03,
    vfx: 'asgardFury', sfx: 'zap',
  },
];

// ---------------------------------------------------------------------
//  BENDICIONES — se equipan DOS. Ventajas acotadas, nunca extremas.
// ---------------------------------------------------------------------
export const BLESSINGS: BlessingDef[] = [
  {
    id: 'bless_buddha_sight', name: 'CLARIVIDENCIA DE BUDA', icon: '☸', sourceGod: 'BUDA',
    desc: 'Lees el peligro antes de que ocurra: avisos enemigos más visibles y ventana de esquiva perfecta mayor.',
    fx: { dodgeWindowMs: 40, telegraphBoost: 0.45 },
  },
  {
    id: 'bless_zeus_favor', name: 'FAVOR DE ZEUS', icon: '✶', sourceGod: 'ZEUS',
    desc: 'Tus golpes eléctricos generan más energía y ELECTRIFICADO dura más.',
    fx: { electricEnergyMul: 1.25, electrifiedDurationMul: 1.35 },
  },
  {
    id: 'bless_hercules_might', name: 'FUERZA DE HÉRCULES', icon: '⬟', sourceGod: 'HÉRCULES',
    desc: 'Rompes guardias antes, destrozas el escenario y te mueven menos.',
    fx: { staggerMul: 1.25, propDamageMul: 1.6, knockbackResist: 0.25 },
  },
  {
    id: 'bless_susanoo_echo', name: 'ECO DE SUSANOO', icon: '⟡', sourceGod: 'SUSANOO',
    desc: 'Tras una esquiva perfecta, tu siguiente ataque pesado gana alcance y daño.',
    fx: { afterDodge: { rangeMul: 1.3, damageMul: 1.2, cooldownMs: 6000 } },
  },
  {
    id: 'bless_hell_heart', name: 'CORAZÓN DEL INFIERNO', icon: '▲', sourceGod: 'INFIERNO',
    desc: 'Al borde de la muerte encajas mejor los golpes.',
    fx: { lowHp: { hpUnder: 0.3, reduce: 0.15 } },
  },
  {
    id: 'bless_void_step', name: 'PASO DEL VACÍO', icon: '◇', sourceGod: 'VACÍO',
    desc: 'Cada esquiva perfecta te devuelve una pizca de energía.',
    fx: { dodgeEnergy: { amount: 8, cooldownMs: 3000 } },
  },
];

export const markById = (id: string): MarkDef | undefined => MARKS.find((m) => m.id === id);
export const blessingById = (id: string): BlessingDef | undefined => BLESSINGS.find((b) => b.id === id);
