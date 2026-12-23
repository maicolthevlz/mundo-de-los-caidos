import Phaser from 'phaser';
import { AshStreet } from './AshStreet';
import { GAME_H, GAME_W } from '../config/gameConfig';
import {
  ASH_STREET_END, BUILDING_ORDER, BUILDING_PARALLAX, BUILDING_SCALE, EnvMeta, envKey, FAR_PARALLAX, GROUND_SX, GROUND_SY, SIDEWALK_SX, STREET,
} from './envConfig';

// =====================================================================
//  CALLE DE CENIZA — composición 2D en capas:
//  BACKGROUND → EDIFICIOS (parallax) → ACERA → BORDILLO → CARRETERA → DECALS → (props/personajes) → FOREGROUND/VFX
//  La carretera y la acera NO son una imagen gigante: son segmentos modulares de ≤1700 px, cada uno compuesto en
//  runtime con tiles ortográficos (sin costura) + bandas de variación + fundido entre zonas.
// =====================================================================

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

interface Zone { x0: number; x1: number; road: string[]; sidewalk: string[]; curb: string; tint: number; sideTint: number }

/** Progresión: calle relativamente intacta → desgaste → ceniza → destrucción → zona de la invasión. */
const ZONES: Zone[] = [
  { x0: 0, x1: 1250, road: ['clean', 'used'], sidewalk: ['clean', 'used'], curb: 'normal', tint: 0xc8cde0, sideTint: 0xc4c8d8 },
  { x0: 1250, x1: 2450, road: ['used', 'dark', 'cracked'], sidewalk: ['used', 'clean', 'cracked_patch'], curb: 'normal', tint: 0xb9bfd4, sideTint: 0xb4b8cc },
  { x0: 2450, x1: 3650, road: ['cracked', 'dark', 'used'], sidewalk: ['used', 'cracked_patch', 'cracked_patch'], curb: 'damaged', tint: 0xaaafc6, sideTint: 0xa6a8be },
  { x0: 3650, x1: 4750, road: ['cracked_heavy', 'cracked', 'dark'], sidewalk: ['used', 'destroyed_patch', 'cracked_patch'], curb: 'damaged', tint: 0x9e9cba, sideTint: 0x9896b4 },
  { x0: 4750, x1: 6200, road: ['invasion', 'cracked_heavy', 'dark'], sidewalk: ['destroyed_patch', 'cracked_patch', 'used'], curb: 'destroyed', tint: 0x948ab2, sideTint: 0x8e84ac },
];

const FADE = 380;

export class CalleDeCeniza {
  private readonly ashStreet: AshStreet;
  private far: Phaser.GameObjects.Image[] = [];
  private flakes: { img: Phaser.GameObjects.Image; x: number; y: number; vx: number; vy: number; sf: number; a: number }[] = [];
  /** 0 = exterior, 1 = bajo tierra (sin ceniza ni resplandor del cielo). */
  indoor = 0;
  /** Multiplicador extra del resplandor de la invasión (arena final). */
  riftBoost = 0;
  private rift!: Phaser.GameObjects.Rectangle;
  private ember!: Phaser.GameObjects.Rectangle;
  private flakeT = 0;

  constructor(private scene: Phaser.Scene, private meta: EnvMeta, private worldW: number) {
    this.makeTextures();
    this.sky();
    this.farSkyline();
    this.buildings();
    this.ashStreet = new AshStreet(scene, meta);
    this.ground();
    this.decals();
    this.foreground();
  }

  img(id: string): HTMLImageElement { return this.scene.textures.get(envKey(id)).getSourceImage() as HTMLImageElement; }
  has(id: string): boolean { return !!this.meta[id]; }

  private makeTextures(): void {
    const s = this.scene;
    if (!s.textures.exists('ashdot')) {
      const c = s.textures.createCanvas('ashdot', 24, 24)!;
      const g = c.getContext().createRadialGradient(12, 12, 0, 12, 12, 12);
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.getContext().fillStyle = g; c.getContext().fillRect(0, 0, 24, 24); c.refresh();
    }
    if (!s.textures.exists('vignette')) {
      const c = s.textures.createCanvas('vignette', 960, 540)!;
      const ctx = c.getContext();
      const g = ctx.createRadialGradient(480, 270, 180, 480, 270, 620);
      g.addColorStop(0, 'rgba(6,5,14,0)'); g.addColorStop(1, 'rgba(6,5,14,0.62)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 960, 540); c.refresh();
    }
    if (!s.textures.exists('basegrad')) {
      const c = s.textures.createCanvas('basegrad', 8, 64)!;
      const ctx = c.getContext(); const g = ctx.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, 'rgba(8,6,16,0)'); g.addColorStop(1, 'rgba(8,6,16,0.75)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 64); c.refresh();
    }
  }

  // ---------------------------------------------------------------- fondo
  private sky(): void {
    const s = this.scene;
    s.add.image(0, 0, 'sky').setOrigin(0).setDisplaySize(GAME_W, GAME_H + 200).setScrollFactor(0).setDepth(-100);
    // resplandor violeta de la invasión: crece hacia el final del nivel
    this.rift = s.add.rectangle(0, 0, GAME_W, GAME_H + 200, 0x7a2cff, 0).setOrigin(0).setScrollFactor(0).setDepth(-99).setBlendMode(Phaser.BlendModes.ADD);
  }

  private farSkyline(): void {
    const s = this.scene;
    const layerW = GAME_W + (this.worldW - GAME_W) * FAR_PARALLAX;
    const ids = BUILDING_ORDER.filter((b) => this.has('bld_' + b));
    let x = -120, i = 2;
    while (x < layerW + 200) {
      const id = ids[i++ % ids.length];
      const m = this.meta['bld_' + id];
      const sc = 0.46 / (m.t ?? 1) * (0.85 + 0.3 * ((i * 37) % 10) / 10);
      const im = s.add.image(x, STREET.buildingBase - 12, envKey('bld_' + id)).setOrigin(0, 1).setScale(sc)
        .setScrollFactor(FAR_PARALLAX, 1).setDepth(-95).setTint(0x2c3158).setAlpha(0.92);
      this.far.push(im);
      x += m.w * sc * 0.86;
    }
    // bruma a nivel del suelo (separa lejanía de edificios cercanos)
    const haze = s.add.rectangle(0, STREET.buildingBase - 210, layerW + 400, 230, 0x2b2350, 0.38).setOrigin(0).setScrollFactor(FAR_PARALLAX, 1).setDepth(-94);
    haze.setBlendMode(Phaser.BlendModes.NORMAL);
  }

  private buildings(): void {
    const s = this.scene;
    const ids = BUILDING_ORDER.filter((b) => this.has('bld_' + b));
    const layerW = GAME_W + (this.worldW - GAME_W) * BUILDING_PARALLAX;
    const widths = ids.map((id) => this.meta['bld_' + id].w / (this.meta['bld_' + id].t ?? 1) * BUILDING_SCALE);
    const total = widths.reduce((a, b) => a + b, 0);
    // reparte el sobrante como callejones/huecos; solapa lo que sobre para que los edificios se toquen (calle continua)
    const gap = (layerW + 120 - total) / Math.max(1, ids.length - 1);
    let x = -60;
    ids.forEach((id, i) => {
      const m = this.meta['bld_' + id];
      const w = widths[i];
      const sc = BUILDING_SCALE / (m.t ?? 1);
      const prog = i / Math.max(1, ids.length - 1);
      const tint = Phaser.Display.Color.GetColor(255 - 26 * prog, 255 - 40 * prog, 255 - 18 * prog);
      const b = s.add.image(x + w / 2, STREET.buildingBase, envKey('bld_' + id)).setOrigin((m.px ?? m.w / 2) / m.w, 1).setScale(sc)
        .setScrollFactor(BUILDING_PARALLAX, 1).setDepth(-80).setTint(tint);
      // base oscura contra el suelo (asienta el edificio, evita que flote) + resplandor cálido de planta baja
      s.add.image(x + w / 2, STREET.buildingBase + 6, 'basegrad').setOrigin(0.5, 1).setDisplaySize(w * 1.02, 64)
        .setScrollFactor(BUILDING_PARALLAX, 1).setDepth(-79);
      void b;
      x += w + (gap > 0 ? gap : gap);
    });
  }

  // ---------------------------------------------------------------- suelo modular
  /** Segmento de suelo compuesto con tiles (patrón repetido) + bandas de variación + fundido izquierdo. */
  segment(key: string, x0: number, x1: number, y: number, h: number, ids: string[], sx: number, sy: number, fade: number, seed: number, tint: number, depth: number): void {
    const s = this.scene;
    const W = Math.ceil(x1 - x0);
    if (W < 4) return;
    const r = rng(seed);
    if (s.textures.exists(key)) s.textures.remove(key); // reinicio de nivel: se recompone el segmento
    const tex = s.textures.createCanvas(key, W, h)!;
    const ctx = tex.getContext();
    const pat = (c: CanvasRenderingContext2D, id: string, ox: number, oy: number, w: number, hh: number) => {
      const p = c.createPattern(this.img(id), 'repeat')!;
      c.save(); c.translate(ox, oy); c.scale(sx, sy); c.fillStyle = p; c.fillRect(-ox / sx, -oy / sy, w / sx, hh / sy); c.restore();
    };
    pat(ctx, ids[0], -r() * 900, -r() * 300, W, h);
    const nb = Math.ceil(W / 520);
    for (let i = 0; i < nb; i++) {
      const id = ids[1 + Math.floor(r() * (ids.length - 1))];
      if (!id) continue;
      const bw = 520 + r() * 520, bx = (i + r() * 0.8) * (W / nb) - bw * 0.25;
      const tmp = document.createElement('canvas'); tmp.width = Math.ceil(bw); tmp.height = h;
      const t = tmp.getContext('2d')!;
      pat(t, id, -r() * 900, -r() * 300, bw, h);
      const g = t.createLinearGradient(0, 0, bw, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.3, 'rgba(0,0,0,1)'); g.addColorStop(0.7, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      t.globalCompositeOperation = 'destination-in'; t.fillStyle = g; t.fillRect(0, 0, bw, h);
      ctx.drawImage(tmp, bx, 0);
    }
    if (fade > 0) {
      const g = ctx.createLinearGradient(0, 0, fade, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = g; ctx.fillRect(0, 0, W, h);
    }
    tex.refresh();
    tex.setFilter(Phaser.Textures.FilterMode.LINEAR);
    s.add.image(x0, y, key).setOrigin(0, 0).setDepth(depth).setTint(tint);
  }

  private ground(): void {
    const s = this.scene;
    const roadH = STREET.roadBottom - STREET.roadTop;
    const sideH = STREET.curbBottom - STREET.sidewalkTop;
    ZONES.forEach((z, i) => {
      if (this.ashStreet.ready && z.x1 <= this.ashStreet.blendStart) return;
      const x0 = i === 0 ? -200 : z.x0 - FADE;
      const x1 = i === ZONES.length - 1 ? this.worldW + 400 : z.x1;
      const fade = i === 0 ? 0 : FADE;
      this.segment(`road_${i}`, x0, x1, STREET.roadTop, roadH, z.road.map((n) => 'asphalt_' + n), GROUND_SX, GROUND_SY, fade, 100 + i * 17, z.tint, -60);
      this.segment(`side_${i}`, x0, x1, STREET.sidewalkTop, sideH, z.sidewalk.map((n) => (n.endsWith('_patch') ? 'sidewalk_' + n : 'sidewalk_' + n)), SIDEWALK_SX, SIDEWALK_SX * 0.55, fade, 300 + i * 23, z.sideTint, -62);
    });
    // bordillo: segmentos de 4 m encadenados (normal → dañado → destruido según la zona)
    const r = rng(7);
    const cm = this.meta['curb_normal'];
    const cs = 748 / cm.w;
    for (let x = -100; x < this.worldW + 300; x += 748 - 6) {
      const z = ZONES.find((zz) => x + 374 >= zz.x0 && x + 374 < zz.x1) ?? ZONES[ZONES.length - 1];
      let kind = z.curb;
      if (kind === 'damaged' && r() < 0.35) kind = 'normal';
      if (kind === 'destroyed' && r() < 0.3) kind = 'damaged';
      const flip = r() < 0.5;
      if (this.ashStreet.ready && x + 748 <= this.ashStreet.blendStart) continue;
      const im = s.add.image(x, STREET.curbBottom + 2, envKey('curb_' + kind)).setOrigin(0, 1).setScale(cs * (flip ? -1 : 1), cs * 0.55).setDepth(-58);
      if (flip) im.x += 748;
      im.setTint(z.sideTint);
    }
    // marcas viales: eje amarillo y línea blanca; se desgastan con la progresión
    const mark = (id: string, x: number, y: number, a: number) => {
      const m = this.meta[id]; const sc = GROUND_SX;
      s.add.image(x, y, envKey(id)).setOrigin(0, 0.5).setScale(sc, GROUND_SY * 1.2).setDepth(-52).setAlpha(a).setTint(0xc8cde0);
      return m.w * sc;
    };
    if (!this.ashStreet.ready) for (let x = -40; x < 2700;) x += mark(x < 1500 ? 'overlay_road_yellow_dash_01' : 'overlay_road_mark_worn_01', x, 912, x < 1500 ? 0.92 : 0.6) + 120;
    const whiteStart = this.ashStreet.ready ? ASH_STREET_END + 40 : 200;
    for (let x = whiteStart; x < 3900;) x += mark(x < 1900 ? 'overlay_road_white_dash_01' : 'overlay_road_mark_worn_01', x, 1052, x < 1900 ? 0.8 : 0.5) + 240;
  }

  // ---------------------------------------------------------------- decals
  private decals(): void {
    const s = this.scene;
    const r = rng(2024);
    const put = (id: string, x: number, y: number, a = 1, k = 1, flip = false) => {
      if (!this.has(id) || (this.ashStreet.ready && x < ASH_STREET_END + 35)) return;
      if (id.startsWith('debris')) k *= 0.6; // los escombros pequeños no deben competir con los personajes
      const im = s.add.image(x, y, envKey(id)).setScale(GROUND_SX * k * (flip ? -1 : 1), GROUND_SY * k).setDepth(10 + (y - 760) * 0.01).setAlpha(a);
      return im;
    };
    const scatter = (x0: number, x1: number, ids: string[], n: number, y0 = 800, y1 = 1040, a0 = 0.55, a1 = 0.9, k0 = 0.8, k1 = 1.25) => {
      for (let i = 0; i < n; i++) put(ids[Math.floor(r() * ids.length)], x0 + r() * (x1 - x0), y0 + r() * (y1 - y0), a0 + r() * (a1 - a0), k0 + r() * (k1 - k0), r() < 0.5);
    };
    const side = (x0: number, x1: number, ids: string[], n: number) => {
      for (let i = 0; i < n; i++) {
        const id = ids[Math.floor(r() * ids.length)];
        if (!this.has(id)) continue;
        const x = x0 + r() * (x1 - x0), y = 722 + r() * 24;
        const scale = SIDEWALK_SX * (0.5 + r() * 0.5), flipX = r() < 0.5;
        if (this.ashStreet.ready && x < ASH_STREET_END + 35) continue;
        s.add.image(x, y, envKey(id)).setScale(scale, SIDEWALK_SX * 0.3).setDepth(-61).setAlpha(0.7).setFlipX(flipX);
      }
    };
    // Z0 · casi intacta
    scatter(120, 1200, ['overlay_crack_small_01', 'overlay_crack_small_02'], 3, 820, 1030, 0.4, 0.65);
    scatter(150, 1150, ['overlay_dirt_01', 'overlay_dirt_02'], 3, 800, 1040, 0.35, 0.55, 1, 1.5);
    put('overlay_tire_mark_01', 520, 980, 0.55, 1.1);
    put('prop_manhole_closed_01', 760, 884, 0.95, 0.62);
    // Z1 · desgaste
    scatter(1250, 2450, ['overlay_crack_small_01', 'overlay_crack_medium_01', 'overlay_crack_medium_02'], 6, 810, 1035, 0.5, 0.8);
    scatter(1250, 2450, ['overlay_dirt_01', 'overlay_dirt_02', 'overlay_dirt_03'], 5, 800, 1040, 0.4, 0.7, 1, 1.6);
    put('overlay_asphalt_patch_01', 1700, 880, 0.9, 1.0); put('overlay_asphalt_patch_02', 2190, 975, 0.9, 1.0);
    put('overlay_tire_mark_02', 1560, 1000, 0.55, 1.2); put('overlay_drag_mark_01', 2050, 860, 0.5, 1.0);
    put('prop_manhole_closed_01', 1820, 940, 0.95, 0.62);
    put('decal_pothole_small_01', 2330, 830, 0.95, 0.9);
    scatter(1250, 2450, ['debris_concrete_small_01', 'debris_concrete_small_02', 'debris_stone_01'], 3, 1000, 1060, 0.9, 1, 0.8, 1);
    // Z2 · ceniza
    scatter(2450, 3650, ['overlay_crack_medium_01', 'overlay_crack_medium_02', 'overlay_crack_large_01'], 6, 810, 1035, 0.55, 0.85);
    scatter(2450, 3650, ['overlay_ash_small_01', 'overlay_ash_small_02', 'overlay_ash_medium_01'], 7, 790, 1050, 0.45, 0.8, 1, 1.7);
    scatter(2450, 3650, ['overlay_burn_01', 'overlay_dirt_03'], 3, 830, 1010, 0.45, 0.7, 1, 1.5);
    put('decal_pothole_medium_01', 2760, 960, 0.95, 1); put('decal_pothole_medium_01', 3420, 850, 0.95, 0.9, true);
    put('decal_impact_small_01', 3010, 905, 0.9, 1.1); put('decal_impact_small_01', 3560, 1005, 0.85, 1.2);
    put('prop_manhole_damaged_01', 2600, 900, 0.95, 0.62);
    scatter(2450, 3650, ['debris_concrete_medium_01', 'debris_brick_01', 'debris_stone_01', 'debris_concrete_small_01'], 5, 960, 1060, 0.9, 1, 0.8, 1.1);
    // Z3 · destrucción
    scatter(3650, 4750, ['overlay_crack_large_01', 'overlay_crack_large_02', 'overlay_crack_medium_02'], 6, 810, 1035, 0.6, 0.9, 0.9, 1.3);
    scatter(3650, 4750, ['overlay_ash_medium_01', 'overlay_ash_large_01', 'overlay_ash_small_02'], 7, 790, 1050, 0.5, 0.85, 1.1, 1.9);
    scatter(3650, 4750, ['overlay_burn_02', 'overlay_burn_01'], 4, 830, 1020, 0.5, 0.8, 1.1, 1.6);
    put('decal_impact_medium_01', 3900, 880, 0.95, 1.2); put('decal_impact_large_01', 4420, 960, 0.9, 1.1);
    put('decal_pothole_large_01', 4150, 1000, 0.95, 1); put('decal_pothole_medium_01', 4600, 840, 0.95, 1);
    scatter(3650, 4750, ['debris_brick_01', 'debris_metal_scrap_01', 'debris_concrete_medium_01', 'debris_stone_01'], 7, 940, 1065, 0.9, 1, 0.8, 1.15);
    put('overlay_drag_mark_01', 3800, 1020, 0.5, 1.2);
    // Z4 · zona de la invasión
    scatter(4750, 5900, ['overlay_crack_large_01', 'overlay_crack_large_02'], 5, 810, 1035, 0.65, 0.95, 1, 1.5);
    scatter(4750, 5900, ['overlay_ash_large_01', 'overlay_ash_medium_01'], 7, 790, 1050, 0.55, 0.9, 1.2, 2.1);
    scatter(4750, 5900, ['overlay_burn_03', 'overlay_burn_02'], 5, 830, 1020, 0.55, 0.85, 1.2, 1.8);
    put('decal_impact_large_01', 5060, 915, 0.95, 1.3); put('decal_impact_large_01', 5560, 985, 0.9, 1.2);
    put('decal_pothole_large_01', 4900, 960, 0.95, 1.1); put('decal_pothole_large_01', 5400, 850, 0.95, 1, true);
    scatter(4750, 5900, ['debris_brick_01', 'debris_metal_scrap_01', 'debris_concrete_medium_01', 'debris_concrete_small_01'], 8, 930, 1065, 0.9, 1, 0.85, 1.2);
    // acera: desgaste progresivo
    side(1250, 2450, ['overlay_crack_small_01', 'overlay_dirt_01'], 4);
    side(2450, 3650, ['overlay_crack_small_02', 'overlay_dirt_02', 'debris_concrete_small_01'], 6);
    side(3650, 5900, ['overlay_ash_small_01', 'debris_brick_01', 'debris_concrete_small_02', 'overlay_crack_medium_01'], 9);
  }

  // ---------------------------------------------------------------- foreground / vfx
  private foreground(): void {
    const s = this.scene;
    s.add.image(0, 0, 'vignette').setOrigin(0).setDisplaySize(GAME_W, GAME_H).setScrollFactor(0).setDepth(19990);
    this.ember = s.add.rectangle(0, 0, GAME_W, GAME_H, 0xff7a3a, 0.04).setOrigin(0).setScrollFactor(0).setDepth(20000).setBlendMode(Phaser.BlendModes.ADD);
    const r = rng(99);
    for (let i = 0; i < 0; i++) { // la ceniza ahora la gestiona Atmosphere (viento + capas + impulsos)
      const sf = 1 + r() * 0.5;
      const img = s.add.image(0, 0, 'ashdot').setDepth(19000).setScrollFactor(0).setAlpha(0.25 + r() * 0.45).setScale(0.18 + r() * 0.3).setTint(r() < 0.2 ? 0xffb070 : 0xd8d8e8);
      this.flakes.push({ img, x: r() * GAME_W, y: r() * GAME_H, vx: -10 - r() * 28, vy: 14 + r() * 36, sf, a: 0.25 + r() * 0.45 });
    }
  }

  /** Parallax y partículas (por frame de render). */
  update(scrollX: number, dtMs: number): void {
    this.ashStreet.update(scrollX, dtMs);
    const prog = Phaser.Math.Clamp((scrollX - 2400) / 1400, 0, 1);
    const out = 1 - this.indoor;
    this.rift.setAlpha((0.02 + 0.12 * prog + this.riftBoost) * out);
    this.ember.setAlpha((0.03 + 0.04 * prog) * out);
    const dt = dtMs / 1000;
    for (const f of this.flakes) {
      f.x += f.vx * dt; f.y += f.vy * dt;
      if (f.y > GAME_H + 10) { f.y = -10; f.x = Math.random() * GAME_W; }
      if (f.x < -10) f.x = GAME_W + 10;
      f.img.setPosition(f.x, f.y).setAlpha(f.a * out);
    }
    this.flakeT += dt;
  }
}
