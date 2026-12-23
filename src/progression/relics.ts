import { PROGRESSION_CAPS } from './types';

// =====================================================================
//  RunRelicSystem (sección 20 del encargo) — reliquias de PARTIDA.
//
//  Diferencia clave con marcas y bendiciones: las reliquias NO se compran ni
//  se equipan desde el menú. Se encuentran jugando y se pierden al acabar la
//  partida. Son el "roguelite" de la run: máximo 3, y se elige entre varias.
//
//  Anti-abuso (secciones 24 y 25): cada reliquia declara su efecto, pero NADA
//  se aplica en crudo — el runtime suma todo y recorta contra PROGRESSION_CAPS,
//  así que tres reliquias de daño NO dan daño infinito, sólo llegan antes al
//  tope de 1.45 que ya existe para toda la capa.
// =====================================================================

export interface RelicDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
  rarity: 'comun' | 'rara' | 'divina';
  fx: {
    /** Daño saliente ×(1 + v). */
    damage?: number;
    /** Daño recibido ×(1 - v). */
    armor?: number;
    /** Energía ganada ×(1 + v). */
    energy?: number;
    /** Overdrive se llena ×(1 + v). */
    overdrive?: number;
    /** Fragmentos ganados ×(1 + v). */
    shards?: number;
    /** Empuje infligido ×(1 + v). */
    knockback?: number;
    /** Daño a destruibles ×(1 + v). */
    props?: number;
    /** Curación al limpiar un encuentro (HP planos). */
    healOnClear?: number;
    /** Ventana extra de esquiva perfecta (ms). */
    dodgeWindowMs?: number;
  };
}

/** Tres reliquias por partida: suficiente para notar la build, no para romperla. */
export const RELIC_SLOTS = 3;

export const RELICS: readonly RelicDef[] = [
  { id: 'relic_broken_fang', name: 'COLMILLO ROTO', icon: '◆', rarity: 'comun',
    desc: 'Pegas más fuerte, pero el colmillo ya no protege: +8% daño.',
    fx: { damage: 0.08 } },
  { id: 'relic_ash_plate', name: 'PLACA DE CENIZA', icon: '■', rarity: 'comun',
    desc: 'Chatarra del barrio atada al torso: -10% daño recibido.',
    fx: { armor: 0.10 } },
  { id: 'relic_storm_coil', name: 'BOBINA DE TORMENTA', icon: '✶', rarity: 'rara',
    desc: 'La electricidad te carga antes: +25% energía y +15% Overdrive.',
    fx: { energy: 0.25, overdrive: 0.15 } },
  { id: 'relic_ruin_hammer', name: 'MARTILLO DE RUINAS', icon: '▲', rarity: 'comun',
    desc: 'El escenario se rompe solo: +60% daño a destruibles y +20% empuje.',
    fx: { props: 0.60, knockback: 0.20 } },
  { id: 'relic_pilgrim_bowl', name: 'CUENCO DEL PEREGRINO', icon: '○', rarity: 'rara',
    desc: 'Al limpiar una oleada recuperas 12 de vida.',
    fx: { healOnClear: 12 } },
  { id: 'relic_void_thread', name: 'HILO DEL VACÍO', icon: '◇', rarity: 'rara',
    desc: 'El tiempo se estira al esquivar: +45 ms de ventana perfecta.',
    fx: { dodgeWindowMs: 45 } },
  { id: 'relic_greed_coin', name: 'MONEDA DE LA CODICIA', icon: '✦', rarity: 'comun',
    desc: '+40% fragmentos... y nada más. Tú verás si gastas un hueco.',
    fx: { shards: 0.40 } },
  { id: 'relic_titan_marrow', name: 'MÉDULA DE TITÁN', icon: '⬟', rarity: 'divina',
    desc: 'Sangre de Hércules: +12% daño y -8% daño recibido.',
    fx: { damage: 0.12, armor: 0.08 } },
];

export const relicById = (id: string): RelicDef | undefined => RELICS.find((r) => r.id === id);

class RunRelicSystem {
  /** Reliquias de la partida EN CURSO. Se vacían al empezar otra. */
  private held: RelicDef[] = [];
  /** Oferta pendiente de elegir (la escena de resultados/nivel la muestra). */
  private offer: RelicDef[] = [];

  /** Nueva partida: las reliquias no sobreviven, es su gracia. */
  beginRun(): void { this.held = []; this.offer = []; }

  get list(): readonly RelicDef[] { return this.held; }
  get full(): boolean { return this.held.length >= RELIC_SLOTS; }
  has(id: string): boolean { return this.held.some((r) => r.id === id); }

  /** Añade una reliquia si queda hueco. Devuelve el motivo si no pudo. */
  take(id: string): string | null {
    const def = relicById(id);
    if (!def) return 'no existe';
    if (this.has(id)) return 'ya la llevas';
    if (this.full) return `sólo caben ${RELIC_SLOTS} reliquias`;
    this.held.push(def);
    return null;
  }

  /** Cambia una por otra (la run es de decisiones, no de acumular). */
  swap(outId: string, inId: string): string | null {
    const i = this.held.findIndex((r) => r.id === outId);
    if (i < 0) return 'no llevas esa reliquia';
    const def = relicById(inId);
    if (!def) return 'no existe';
    if (this.has(inId)) return 'ya la llevas';
    this.held[i] = def;
    return null;
  }

  /**
   * Genera una oferta de N reliquias que el jugador aún no lleva. Determinista
   * si se le pasa una semilla, para que QA pueda comprobarla.
   */
  rollOffer(n = 3, seed = Date.now()): readonly RelicDef[] {
    const pool = RELICS.filter((r) => !this.has(r.id));
    const out: RelicDef[] = [];
    let s = seed >>> 0;
    const next = (): number => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x100000000; };
    while (out.length < Math.min(n, pool.length)) {
      const c = pool[Math.floor(next() * pool.length)];
      if (!out.includes(c)) out.push(c);
    }
    this.offer = out;
    return out;
  }
  get pending(): readonly RelicDef[] { return this.offer; }
  clearOffer(): void { this.offer = []; }

  // ------------------------------------------------------------ efectos
  private sum(k: keyof RelicDef['fx']): number {
    let t = 0;
    for (const r of this.held) t += r.fx[k] ?? 0;
    return t;
  }

  /** Daño saliente. El recorte final contra el tope global lo hace el runtime. */
  get damageMul(): number { return 1 + this.sum('damage'); }
  /** Daño recibido. Acotado aquí mismo al tope de reducción de la capa. */
  get incomingMul(): number { return 1 - Math.min(PROGRESSION_CAPS.incomingReduce, this.sum('armor')); }
  get energyMul(): number { return 1 + this.sum('energy'); }
  get overdriveMul(): number { return 1 + this.sum('overdrive'); }
  get shardsMul(): number { return 1 + this.sum('shards'); }
  get knockbackMul(): number { return 1 + this.sum('knockback'); }
  get propDamageMul(): number { return 1 + this.sum('props'); }
  get dodgeWindowBonusMs(): number { return this.sum('dodgeWindowMs'); }
  get healOnClear(): number { return this.sum('healOnClear'); }

  /** Iconos para el HUD, junto a los de marca y estados. */
  hud(): { icon: string; label: string; stacks: number; color: number }[] {
    return this.held.map((r) => ({ icon: r.icon, label: '', stacks: 0, color: 0xffd966 }));
  }

  debug(): string {
    return this.held.length
      ? `RELIQUIAS ${this.held.length}/${RELIC_SLOTS}: ${this.held.map((r) => r.name).join(', ')}`
      : `RELIQUIAS 0/${RELIC_SLOTS}`;
  }
}

export const relics = new RunRelicSystem();
