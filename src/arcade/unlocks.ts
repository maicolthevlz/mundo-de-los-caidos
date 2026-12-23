// =====================================================================
//  UnlockSystem — guardado local (localStorage). Una sola fuente de verdad para: campaña terminada, Stage Select, dificultades,
//  mejores rangos por nivel, jefes derrotados, secretos y galería. No afecta al progreso de la campaña principal.
// =====================================================================
import { QA_DESBLOQUEAR_NIVELES } from '../dev/devFlags';

export interface SaveData {
  campaignClear: boolean;
  campaigns: number;
  bestRank: Record<string, string>;
  bestScore: Record<string, number>;
  bosses: string[];
  secrets: string[];
  seen: string[];          // enemigos / escenarios vistos
  chars: string[];         // personajes usados
  clears: string[];        // niveles terminados (id)
  hardClear: boolean;
  // --- CAMPAÑA FINAL (niveles 4, 5 y mini 6)
  /** Se activa al derrotar al PREBOSS Azael del Nivel 4, no al final del juego:
   *  así el jugador puede usarlo en repetición, Stage Select y New Game+. */
  azaelUnlocked: boolean;
  level4Complete: boolean;
  level5Complete: boolean;
  miniLevel6Unlocked: boolean;
  campaignComplete: boolean;
  /** Los créditos se desbloquean SÓLO al terminar el Mini Nivel 6. */
  creditsUnlocked: boolean;
}
const KEY = 'emdlc_save_v1';
const EMPTY = (): SaveData => ({
  campaignClear: false, campaigns: 0, bestRank: {}, bestScore: {}, bosses: [], secrets: [], seen: [], chars: [], clears: [], hardClear: false,
  azaelUnlocked: false, level4Complete: false, level5Complete: false, miniLevel6Unlocked: false, campaignComplete: false, creditsUnlocked: false,
});
/** Último nivel de la campaña: el mini nivel 6 cierra la historia. */
export const FINAL_LEVEL = 6;
const RANK_ORDER = ['D', 'C', 'B', 'A', 'S'];

class UnlockSystem {
  data: SaveData = EMPTY();
  constructor() { this.load(); }
  load(): void { try { const raw = localStorage.getItem(KEY); if (raw) this.data = { ...EMPTY(), ...JSON.parse(raw) }; } catch { this.data = EMPTY(); } }
  save(): void { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* sin almacenamiento */ } }
  reset(): void { this.data = EMPTY(); this.save(); }

  get stageSelect(): boolean { return QA_DESBLOQUEAR_NIVELES || this.data.campaignClear; }
  get maniac(): boolean { return this.data.campaignClear; }
  isLevelOpen(id: number): boolean { return id === 1 || QA_DESBLOQUEAR_NIVELES || this.data.campaignClear || this.data.clears.includes(String(id - 1)); }

  private add(list: string[], v: string): boolean { if (list.includes(v)) return false; list.push(v); this.save(); return true; }
  bossDefeated(id: string): boolean { return this.add(this.data.bosses, id); }
  secretFound(id: string): boolean { return this.add(this.data.secrets, id); }
  seen(id: string): void { this.add(this.data.seen, id); }
  charUsed(id: string): void { this.add(this.data.chars, id); }
  levelCleared(id: number, rank: string, score: number, hard: boolean): void {
    this.add(this.data.clears, String(id));
    const cur = this.data.bestRank[id];
    if (!cur || RANK_ORDER.indexOf(rank) > RANK_ORDER.indexOf(cur)) this.data.bestRank[id] = rank;
    if (score > (this.data.bestScore[id] ?? 0)) this.data.bestScore[id] = score;
    if (hard && id === FINAL_LEVEL) this.data.hardClear = true;
    this.markLevelMilestone(id);
    this.save();
  }
  campaignCleared(): boolean { const first = !this.data.campaignClear; this.data.campaignClear = true; this.data.campaigns++; this.save(); return first; }

  // ---------------------------------------------------------------- campaña final
  /**
   * AZAEL. Se llama al derrotar su versión PREBOSS del Nivel 4. Devuelve true
   * sólo la primera vez, para que la escena pueda mostrar el cartel de
   * "personaje desbloqueado" una única vez.
   */
  unlockAzael(): boolean {
    if (this.data.azaelUnlocked) return false;
    this.data.azaelUnlocked = true;
    this.add(this.data.bosses, 'azael');
    this.save();
    return true;
  }
  get azaelAvailable(): boolean { return this.data.azaelUnlocked; }

  /** Hitos de la recta final. `miniLevel6Unlocked` se gana al terminar el Nivel 5. */
  markLevelMilestone(id: number): void {
    const d = this.data;
    if (id === 4) d.level4Complete = true;
    if (id === 5) { d.level5Complete = true; d.miniLevel6Unlocked = true; }
    if (id === FINAL_LEVEL) { d.campaignComplete = true; d.creditsUnlocked = true; }
    this.save();
  }
  get creditsAvailable(): boolean { return this.data.creditsUnlocked; }
  has(flag: string): boolean {
    const d = this.data;
    if (flag === 'always') return true;
    if (flag === 'campaign') return d.campaignClear;
    if (flag.startsWith('boss:')) return d.bosses.includes(flag.slice(5));
    if (flag.startsWith('clear:')) return d.clears.includes(flag.slice(6));
    if (flag.startsWith('seen:')) return d.seen.includes(flag.slice(5));
    if (flag.startsWith('secret:')) return d.secrets.includes(flag.slice(7));
    if (flag.startsWith('char:')) return d.chars.includes(flag.slice(5));
    return false;
  }
}
export const unlocks = new UnlockSystem();
