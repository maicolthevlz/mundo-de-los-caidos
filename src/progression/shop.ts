import { BLESSINGS, MARKS, blessingById, markById } from './data';
import { loadout } from './loadout';

// =====================================================================
//  ShopSystem — se gasta DivineShards (moneda interna) en DESBLOQUEOS,
//  nunca en estadísticas infinitas.
//
//  Regla del encargo (sección "NO VENDER STATS INFINITOS"): el catálogo sólo
//  vende cosas que AÑADEN OPCIONES DE BUILD (marcas, bendiciones y, más
//  adelante, técnicas). Cada artículo se compra UNA vez y desaparece.
// =====================================================================

export type ShopKind = 'mark' | 'blessing';

export interface ShopItem {
  id: string;
  kind: ShopKind;
  name: string;
  desc: string;
  icon: string;
  price: number;
  /** Requisito opcional para que aparezca (jefe derrotado, nivel limpiado…). */
  requires?: string;
}

/**
 * Catálogo. Los precios suben con el impacto en la build: una bendición
 * defensiva cuesta menos que la que cambia cómo juegas.
 */
export const SHOP: ShopItem[] = [
  ...BLESSINGS.map((b): ShopItem => ({
    id: b.id, kind: 'blessing', name: b.name, desc: b.desc, icon: b.icon,
    price: b.id === 'bless_buddha_sight' || b.id === 'bless_susanoo_echo' ? 900 : 600,
  })),
  ...MARKS.map((m): ShopItem => ({
    id: m.id, kind: 'mark', name: m.name, desc: m.desc, icon: m.icon, price: 1500,
  })),
];

/** Recompensas en fragmentos. Un solo sitio para tocar la economía. */
export const SHARDS = {
  perKill: 2,
  perElite: 8,
  perBoss: 60,
  /** Fragmentos por cada N puntos de score al cerrar el nivel. */
  scorePer: 400,
  /** Extra por rango final. */
  rank: { S: 180, A: 120, B: 70, C: 35, D: 10 } as Record<string, number>,
  perProp: 1,
};

class ShopSystem {
  /** Artículos aún comprables (los ya desbloqueados no se muestran). */
  available(): ShopItem[] {
    const d = loadout.data;
    return SHOP.filter((i) => (i.kind === 'mark' ? !d.unlockedMarks.includes(i.id) : !d.unlockedBlessings.includes(i.id)));
  }

  owned(id: string): boolean {
    const d = loadout.data;
    return d.unlockedMarks.includes(id) || d.unlockedBlessings.includes(id);
  }

  /** Compra. Devuelve por qué ha fallado, o null si fue bien. */
  buy(id: string): string | null {
    const item = SHOP.find((i) => i.id === id);
    if (!item) return 'artículo desconocido';
    if (this.owned(id)) return 'ya lo tienes';
    if (loadout.shards < item.price) return `te faltan ${item.price - loadout.shards} fragmentos`;
    if (!loadout.spendShards(item.price)) return 'fragmentos insuficientes';
    if (item.kind === 'mark') loadout.unlockMark(id); else loadout.unlockBlessing(id);
    return null;
  }

  /** Recompensa al cerrar un nivel (score + rango). */
  rewardLevel(score: number, rank: string | undefined): number {
    const n = Math.floor(score / SHARDS.scorePer) + (rank ? SHARDS.rank[rank] ?? 0 : 0);
    if (n > 0) loadout.addShards(n);
    return n;
  }

  describe(id: string): string {
    const m = markById(id); if (m) return m.desc;
    const b = blessingById(id); if (b) return b.desc;
    return '';
  }
}

export const shop = new ShopSystem();
