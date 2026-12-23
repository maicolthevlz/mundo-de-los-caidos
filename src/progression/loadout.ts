import type { VividitySave } from '../vividity/progress';
import { BLESSINGS, MARKS, blessingById, markById } from './data';
import type { BlessingDef, BlessingId, MarkDef } from './types';

// =====================================================================
//  CharacterLoadoutSystem — la BUILD del jugador, elegida ANTES del nivel.
//     1 MARCA + 2 BENDICIONES + 3 ESPECIALES + 2 SUPER/ULTIMATE
//  Se guarda en localStorage junto al resto del progreso. Los límites de
//  huecos se aplican AQUÍ: ninguna escena puede saltárselos.
// =====================================================================

export const SLOTS = { marks: 1, blessings: 2, specials: 3, supers: 2 } as const;

export interface Loadout {
  mark: string | null;
  blessings: BlessingId[];
  /** Ids de MoveDef (los que ya usa cada personaje: FLASH_FANG, VOLT_BREAKER…). */
  specials: string[];
  supers: string[];
}

export interface SaveShape {
  /** Loadout por personaje. */
  byChar: Record<string, Loadout>;
  /** Desbloqueos (la tienda de la Fase 3 escribirá aquí). */
  unlockedMarks: string[];
  unlockedBlessings: string[];
  /** Moneda del juego. */
  shards: number;
  vividity?: VividitySave;
}

const KEY = 'emdlc_progression_v1';
const emptyLoadout = (): Loadout => ({ mark: null, blessings: [], specials: [], supers: [] });

const EMPTY = (): SaveShape => ({
  byChar: {},
  // De salida se ofrece la Marca de Asgard y dos bendiciones: hay build desde el minuto uno.
  unlockedMarks: ['mark_asgard'],
  unlockedBlessings: ['bless_buddha_sight', 'bless_zeus_favor'],
  shards: 0,
});

class LoadoutSystem {
  data: SaveShape = EMPTY();

  constructor() { this.load(); }

  load(): void {
    try { const raw = localStorage.getItem(KEY); if (raw) this.data = { ...EMPTY(), ...JSON.parse(raw) }; }
    catch { this.data = EMPTY(); }
  }
  save(): void { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* sin almacenamiento */ } }
  reset(): void { this.data = EMPTY(); this.save(); }

  /** Loadout del personaje (se crea vacío la primera vez). */
  for(char: string): Loadout {
    if (!this.data.byChar[char]) { this.data.byChar[char] = emptyLoadout(); this.save(); }
    return this.data.byChar[char];
  }

  // ---------------------------------------------------------------- marcas
  get marksAvailable(): MarkDef[] { return MARKS.filter((m) => this.data.unlockedMarks.includes(m.id)); }
  get blessingsAvailable(): BlessingDef[] { return BLESSINGS.filter((b) => this.data.unlockedBlessings.includes(b.id)); }

  /** Equipa/desequipa la marca (null = ninguna). Devuelve false si no está desbloqueada. */
  equipMark(char: string, id: string | null): boolean {
    if (id && !this.data.unlockedMarks.includes(id)) return false;
    this.for(char).mark = id;
    this.save();
    return true;
  }

  /** Alterna una bendición respetando el tope de huecos. */
  toggleBlessing(char: string, id: BlessingId): boolean {
    if (!this.data.unlockedBlessings.includes(id)) return false;
    const l = this.for(char);
    const i = l.blessings.indexOf(id);
    if (i >= 0) l.blessings.splice(i, 1);
    else { if (l.blessings.length >= SLOTS.blessings) return false; l.blessings.push(id); }
    this.save();
    return true;
  }

  /** Especiales/supers equipados: la escena pasa la lista de ids disponibles del personaje. */
  setSpecials(char: string, ids: string[]): void { this.for(char).specials = ids.slice(0, SLOTS.specials); this.save(); }
  setSupers(char: string, ids: string[]): void { this.for(char).supers = ids.slice(0, SLOTS.supers); this.save(); }

  // ---------------------------------------------------------------- moneda / desbloqueos (base para la tienda)
  get shards(): number { return this.data.shards; }
  addShards(n: number): void { this.data.shards = Math.max(0, this.data.shards + Math.round(n)); this.save(); }
  spendShards(n: number): boolean { if (this.data.shards < n) return false; this.data.shards -= n; this.save(); return true; }
  unlockMark(id: string): void { if (markById(id) && !this.data.unlockedMarks.includes(id)) { this.data.unlockedMarks.push(id); this.save(); } }
  unlockBlessing(id: string): void { if (blessingById(id) && !this.data.unlockedBlessings.includes(id)) { this.data.unlockedBlessings.push(id); this.save(); } }

  /** Resumen legible (HUD de loadout / depuración). */
  describe(char: string): string {
    const l = this.for(char);
    // Los nombres de marca ya empiezan por "MARCA DE …": no repitas la palabra.
    const raw = l.mark ? markById(l.mark)?.name ?? l.mark : '—';
    const m = raw.startsWith('MARCA ') ? raw.slice(6) : raw;
    const b = l.blessings.map((x) => blessingById(x)?.name ?? x).join(' + ') || '—';
    return `MARCA ${m} · BENDICIONES ${b}`;
  }
}

export const loadout = new LoadoutSystem();
