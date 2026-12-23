import Phaser from 'phaser';

// =====================================================================
//  LOOT: LootTable (datos) + PickupItem (entidad reutilizable).
//  Convención de color: ROJO/COMIDA = vida · AZUL = energía · DORADO = puntos.
//  Los iconos son placeholders procedurales con prefijo TEMP_ (se sustituyen por arte real cambiando solo `tex`).
//  Añadir armas/monedas/powerups = añadir una entrada a PICKUPS (kind nuevo) y a las tablas; el barril NO conoce manzanas.
// =====================================================================
export type PickupId = 'hp_small' | 'hp_medium' | 'hp_large' | 'en_small' | 'en_large' | 'pts_bonus' | 'pts_rare';
export type PickupKind = 'hp' | 'en' | 'pts';

export interface PickupDef {
  tex: string;
  kind: PickupKind;
  amount: number;
  /** Altura de pantalla en px: ESCALA FIJA del item (no cambia con rebote/parpadeo). */
  size: number;
  glow: number;
  popup: (amount: number) => string;
  popupColor: string;
  label: string;
}

export const PICKUPS: Record<PickupId, PickupDef> = {
  hp_small: { tex: 'l1_pk_apple', kind: 'hp', amount: 15, size: 66, glow: 0xff4a3a, popup: (n) => `+${n} HP`, popupColor: '#ff7a6a', label: 'Manzana' },
  hp_medium: { tex: 'l1_pk_food', kind: 'hp', amount: 35, size: 80, glow: 0xff6a2a, popup: (n) => `+${n} HP`, popupColor: '#ff9a5a', label: 'Comida' },
  hp_large: { tex: 'l1_pk_medkit', kind: 'hp', amount: 75, size: 94, glow: 0xff3a3a, popup: (n) => `+${n} HP`, popupColor: '#ff6a6a', label: 'Botiquín' },
  en_small: { tex: 'l1_pk_battery', kind: 'en', amount: 20, size: 68, glow: 0x3aa0ff, popup: (n) => `ENERGY +${n}`, popupColor: '#7fd4ff', label: 'Batería' },
  en_large: { tex: 'l1_pk_crystal', kind: 'en', amount: 55, size: 90, glow: 0x5ab8ff, popup: (n) => `ENERGY +${n}`, popupColor: '#9fe0ff', label: 'Fragmento azul' },
  pts_rare: { tex: 'l1_pk_gem', kind: 'pts', amount: 3000, size: 84, glow: 0xff5ad8, popup: (n) => `¡SECRETO!  +${n}`, popupColor: '#ff9aee', label: 'Gema rara' },
  pts_bonus: { tex: 'l1_pk_gem', kind: 'pts', amount: 500, size: 68, glow: 0xffc233, popup: (n) => `+${n} PTS`, popupColor: '#ffe14d', label: 'Bonus' },
};

export interface LootEntry { item: PickupId | null; weight: number }
export interface LootTable { rolls: number; entries: LootEntry[] }

/** Probabilidades: nada es lo más común; pequeño vida/energía bastante común; grandes raros; bonus ocasional. */
export const LOOT: Record<string, LootTable> = {
  barrel: { rolls: 1, entries: [
    { item: null, weight: 38 }, { item: 'hp_small', weight: 16 }, { item: 'en_small', weight: 16 }, { item: 'pts_bonus', weight: 12 },
    { item: 'hp_medium', weight: 9 }, { item: 'en_large', weight: 5 }, { item: 'hp_large', weight: 4 },
  ] },
  streetlamp: { rolls: 1, entries: [
    { item: null, weight: 46 }, { item: 'en_small', weight: 22 }, { item: 'pts_bonus', weight: 18 }, { item: 'hp_small', weight: 8 }, { item: 'en_large', weight: 6 },
  ] },
  car: { rolls: 2, entries: [
    { item: null, weight: 34 }, { item: 'hp_small', weight: 18 }, { item: 'en_small', weight: 16 }, { item: 'hp_medium', weight: 12 },
    { item: 'pts_bonus', weight: 10 }, { item: 'hp_large', weight: 5 }, { item: 'en_large', weight: 5 },
  ] },
  crate: { rolls: 1, entries: [
    { item: null, weight: 30 }, { item: 'hp_small', weight: 20 }, { item: 'en_small', weight: 20 }, { item: 'pts_bonus', weight: 14 }, { item: 'hp_medium', weight: 10 }, { item: 'en_large', weight: 6 },
  ] },
  industrial: { rolls: 1, entries: [
    { item: null, weight: 26 }, { item: 'en_small', weight: 22 }, { item: 'en_large', weight: 10 }, { item: 'hp_small', weight: 14 }, { item: 'hp_medium', weight: 12 }, { item: 'pts_bonus', weight: 16 },
  ] },
  drum: { rolls: 1, entries: [
    { item: null, weight: 40 }, { item: 'hp_small', weight: 18 }, { item: 'pts_bonus', weight: 16 }, { item: 'en_small', weight: 14 }, { item: 'hp_medium', weight: 8 }, { item: 'hp_large', weight: 4 },
  ] },
  panel: { rolls: 1, entries: [
    { item: null, weight: 30 }, { item: 'en_small', weight: 28 }, { item: 'en_large', weight: 14 }, { item: 'pts_bonus', weight: 28 },
  ] },
  /** Élites / minijefe: botín garantizado. */
  elite: { rolls: 1, entries: [
    { item: 'hp_medium', weight: 40 }, { item: 'en_large', weight: 25 }, { item: 'hp_large', weight: 12 }, { item: 'pts_bonus', weight: 23 },
  ] },
};

export function rollLoot(table: LootTable, rnd: () => number = Math.random): PickupId[] {
  const total = table.entries.reduce((a, e) => a + e.weight, 0);
  const out: PickupId[] = [];
  for (let i = 0; i < table.rolls; i++) {
    let r = rnd() * total;
    for (const e of table.entries) { if ((r -= e.weight) < 0) { if (e.item) out.push(e.item); break; } }
  }
  return out;
}

// ---------------------------------------------------------------- texturas placeholder TEMP_
export function makePickupTextures(scene: Phaser.Scene): void {
  const mk = (key: string, draw: (c: CanvasRenderingContext2D) => void) => {
    if (scene.textures.exists(key)) return;
    const t = scene.textures.createCanvas(key, 96, 96)!;
    const c = t.getContext();
    c.lineJoin = 'round'; c.lineCap = 'round';
    draw(c);
    t.refresh();
  };
  const outline = (c: CanvasRenderingContext2D, w = 5) => { c.lineWidth = w; c.strokeStyle = '#1a0d10'; c.stroke(); };
  if (!scene.textures.exists('TEMP_pk_glow')) {
    const t = scene.textures.createCanvas('TEMP_pk_glow', 128, 128)!; const c = t.getContext();
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128); t.refresh();
  }
}

// ---------------------------------------------------------------- entidad
const LIFETIME = 60 * 12;
const BLINK_AT = 60 * 4;

export class PickupItem {
  x: number; y: number; z = 0; vx: number; vz: number;
  age = 0;
  collected = false;
  removeMe = false;
  private img: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.Image;
  private shadow: Phaser.GameObjects.Image;
  readonly def: PickupDef;
  /** Si es un secreto: id guardado en UnlockSystem; no caduca. */
  secret?: string;

  constructor(scene: Phaser.Scene, readonly id: PickupId, x: number, y: number, vx = 0) {
    this.def = PICKUPS[id];
    this.x = x; this.y = y; this.vx = vx; this.vz = 520;
    this.shadow = scene.add.image(x, y, 'shadow').setDepth(499).setAlpha(0.4).setDisplaySize(this.def.size * 1.1, this.def.size * 0.3);
    this.glow = scene.add.image(x, y, 'TEMP_pk_glow').setBlendMode(Phaser.BlendModes.ADD).setTint(this.def.glow).setAlpha(0.75);
    this.img = scene.add.image(x, y, this.def.tex);
    this.place(0);
  }

  private place(bob: number): void {
    const h = this.def.size;
    this.img.setDisplaySize(h, h).setPosition(this.x, this.y - this.z - h * 0.55 - bob).setDepth(this.y + 1);
    this.glow.setDisplaySize(h * 2.1, h * 2.1).setPosition(this.x, this.y - this.z - h * 0.55 - bob).setDepth(this.y);
    this.shadow.setPosition(this.x, this.y).setDepth(499);
  }

  /** Un tick de sim. Devuelve true si Kiba lo recoge. */
  tick(px: number, py: number, pz: number, canPick: boolean): boolean {
    this.age++;
    if (this.z > 0 || this.vz > 0) {
      this.vz -= 2200 / 60; this.z += this.vz / 60; this.x += this.vx / 60; this.vx *= 0.97;
      if (this.z <= 0) { this.z = 0; this.vz = this.vz < -160 ? -this.vz * 0.32 : 0; }
    }
    const bob = this.z === 0 ? 4 + Math.sin(this.age / 9) * 4 : 0;
    this.place(bob);
    this.glow.setAlpha(0.55 + 0.25 * Math.sin(this.age / 8));
    const left = this.secret ? 1e9 : LIFETIME - this.age;
    const vis = left > BLINK_AT || Math.floor(left / 5) % 2 === 0;
    this.img.setVisible(vis); this.glow.setVisible(vis);
    if (left <= 0) { this.removeMe = true; return false; }
    if (!canPick || this.age < 18) return false;
    if (Math.abs(this.x - px) < 78 && Math.abs(this.y - py) < 46 && pz < 70) { this.collected = true; this.removeMe = true; return true; }
    return false;
  }

  destroy(): void { this.img.destroy(); this.glow.destroy(); this.shadow.destroy(); }
}
