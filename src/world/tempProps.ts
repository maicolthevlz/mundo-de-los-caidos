import { L1_PROP_CANVAS } from '../data/l1pack';
import Phaser from 'phaser';
import { rng, tex } from './zoneTextures';
import { EnvMeta, PROPS, PROP_STATES, PropDef, PropState, envKey } from './envConfig';

// =====================================================================
//  DESTRUIBLES NUEVOS (placeholders TEMP_): arte procedural con 5 estados por familia (INTACT → DAMAGE1 → DAMAGE2 → CRITICAL → DESTROYED).
//  Misma ESCALA (1 px = 1 px de mundo) y mismo PIVOTE (pies, centro) en los 5 estados: el cambio de estado nunca altera el tamaño.
//  Se registran como texturas `env_prop_<familia>_<estado>` + meta sintética, así DestructibleProp los trata igual que el arte HD.
//  Para sustituirlos: cargar PNG HD con esas mismas claves/meta (escala `scale` de PROPS) y borrar este fichero.
// =====================================================================
export type TempFamily = 'crate_wood' | 'crate_ind' | 'drum' | 'panel' | 'pipe_leak' | 'machine' | 'sign' | 'barricade';
export const TEMP_FAMILIES: TempFamily[] = ['crate_wood', 'crate_ind', 'drum', 'panel', 'pipe_leak', 'machine', 'sign', 'barricade'];
export const isTempFamily = (f: string): f is TempFamily => (TEMP_FAMILIES as string[]).includes(f);

const SIZE: Record<TempFamily, [number, number]> = {
  crate_wood: [130, 128], crate_ind: [170, 150], drum: [96, 150], panel: [130, 250], pipe_leak: [90, 270], machine: [270, 240], sign: [120, 340], barricade: [270, 130],
};

type C = CanvasRenderingContext2D;
const cracks = (c: C, r: () => number, x0: number, y0: number, x1: number, y1: number, n: number, col = 'rgba(10,6,6,0.85)') => {
  c.strokeStyle = col; c.lineWidth = 2;
  for (let i = 0; i < n; i++) {
    let x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0);
    c.beginPath(); c.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 26; y += 8 + r() * 16; c.lineTo(x, y); }
    c.stroke();
  }
};
const rubble = (c: C, r: () => number, w: number, h: number, cols: string[], n: number, maxH: number) => {
  for (let i = 0; i < n; i++) {
    const x = 8 + r() * (w - 16), s = 8 + r() * 22;
    c.fillStyle = cols[i % cols.length]; c.save(); c.translate(x, h - 6 - r() * maxH); c.rotate((r() - 0.5) * 1.4);
    c.fillRect(-s / 2, -s / 3, s, s / 1.6); c.restore();
  }
};
const shade = (c: C, w: number, h: number) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0.35)'); c.fillStyle = g; c.fillRect(0, 0, w, h); };

function draw(fam: TempFamily, st: number, c: C, w: number, h: number): void {
  const r = rng(fam.length * 97 + st * 13 + 5);
  const dmg = st; // 0..4
  switch (fam) {
    case 'crate_wood': {
      if (dmg === 4) { rubble(c, r, w, h, ['#6a4a2a', '#4a3320', '#8a6238'], 14, 18); return; }
      const bh = h - 4 - dmg * 0, top = dmg >= 3 ? 20 : 0;
      c.fillStyle = '#7a5530'; c.fillRect(6, top + 4, w - 12, bh - top);
      c.fillStyle = '#5a3d22'; for (let i = 1; i < 4; i++) c.fillRect(6, top + 4 + i * ((bh - top) / 4), w - 12, 3);
      c.strokeStyle = '#3f2a16'; c.lineWidth = 8; c.strokeRect(10, top + 8, w - 20, bh - top - 8);
      c.beginPath(); c.moveTo(14, top + 12); c.lineTo(w - 14, bh - 4); c.moveTo(w - 14, top + 12); c.lineTo(14, bh - 4); c.stroke();
      shade(c, w, h);
      cracks(c, r, 12, top + 10, w - 12, bh - 10, dmg * 2);
      if (dmg >= 2) { c.clearRect(w * 0.55, top + 4, 24, 18); c.fillStyle = '#1a120a'; c.fillRect(w * 0.55, top + 4, 24, 18); }
      if (dmg >= 3) { c.save(); c.translate(w * 0.3, 14); c.rotate(-0.5); c.fillStyle = '#6a4a2a'; c.fillRect(0, 0, 60, 10); c.restore(); }
      return;
    }
    case 'crate_ind': {
      if (dmg === 4) { rubble(c, r, w, h, ['#4c525c', '#2e323a', '#c0a020'], 14, 18); return; }
      const top = dmg >= 3 ? 24 : 0;
      c.fillStyle = '#4c525c'; c.fillRect(4, top + 6, w - 8, h - top - 10);
      c.fillStyle = '#383d46'; c.fillRect(4, top + 6, w - 8, 10); c.fillRect(4, h - 18, w - 8, 10);
      c.fillStyle = '#c9a420'; for (let i = 0; i < 6; i++) { c.save(); c.beginPath(); c.rect(4, top + 6, 26, h - top - 10); c.clip(); c.fillRect(-10 + i * 18, top + 6, 8, h); c.restore(); }
      c.strokeStyle = '#2a2e35'; c.lineWidth = 6; c.strokeRect(6, top + 8, w - 12, h - top - 14);
      c.fillStyle = '#2a2e35'; for (const [x, y] of [[16, top + 18], [w - 16, top + 18], [16, h - 20], [w - 16, h - 20]]) c.beginPath(), c.arc(x, y, 4, 0, 7), c.fill();
      shade(c, w, h);
      cracks(c, r, 20, top + 20, w - 20, h - 20, dmg, 'rgba(0,0,0,0.7)');
      if (dmg >= 2) { c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(w * 0.45, top + 40, 40, 30); }
      return;
    }
    case 'drum': {
      if (dmg === 4) { c.fillStyle = '#1a2030'; c.beginPath(); c.ellipse(w / 2, h - 10, 44, 8, 0, 0, 7); c.fill(); rubble(c, r, w, h, ['#3a5870', '#24384a'], 8, 10); return; }
      const lean = dmg >= 3 ? 0.18 : 0; c.save(); c.translate(w / 2, h - 4); c.rotate(lean); c.translate(-w / 2, -(h - 4));
      c.fillStyle = '#3a5a78'; c.fillRect(10, 8, w - 20, h - 14);
      c.fillStyle = '#2a4258'; c.fillRect(10, 8, 12, h - 14); for (const y of [28, 76, 118]) c.fillRect(8, y, w - 16, 7);
      c.fillStyle = '#d8c030'; c.beginPath(); c.moveTo(w / 2, 52); c.lineTo(w / 2 + 14, 78); c.lineTo(w / 2 - 14, 78); c.closePath(); c.fill();
      shade(c, w, h); cracks(c, r, 16, 16, w - 16, h - 16, dmg, 'rgba(0,0,0,0.6)');
      if (dmg >= 2) { c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.ellipse(w * 0.62, 60, 12, 18, 0.3, 0, 7); c.fill(); }
      if (dmg >= 3) { c.fillStyle = '#80ff90'; c.globalAlpha = 0.4; c.fillRect(w * 0.55, h - 12, 38, 8); c.globalAlpha = 1; }
      c.restore();
      return;
    }
    case 'panel': {
      if (dmg === 4) { c.fillStyle = '#16181c'; c.fillRect(20, h - 46, w - 40, 40); rubble(c, r, w, h, ['#2a2d33', '#0e0f12', '#6a3010'], 10, 14); return; }
      c.fillStyle = '#5a6068'; c.fillRect(14, 10, w - 28, h - 16);
      c.fillStyle = '#3c4148'; c.fillRect(14, 10, w - 28, 14);
      const open = dmg >= 2;
      c.fillStyle = open ? '#16181c' : '#444a52'; c.fillRect(26, 38, w - 52, h - 80);
      if (!open) { for (let i = 0; i < 6; i++) { c.fillStyle = ['#ff3030', '#30ff60', '#ffc030'][i % 3]; c.fillRect(34 + (i % 3) * 24, 56 + Math.floor(i / 3) * 24, 10, 10); } }
      else { c.strokeStyle = '#ffd060'; c.lineWidth = 3; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(34 + r() * 50, 50 + r() * 100); c.lineTo(34 + r() * 50, 50 + r() * 100); c.stroke(); } }
      c.fillStyle = '#ffcc20'; c.fillRect(14, h - 30, w - 28, 12);
      shade(c, w, h); cracks(c, r, 20, 20, w - 20, h - 20, dmg * 1.5);
      return;
    }
    case 'pipe_leak': {
      if (dmg === 4) { c.fillStyle = '#4a4e58'; c.fillRect(28, h - 70, 34, 66); c.fillStyle = '#262a32'; c.beginPath(); c.ellipse(45, h - 70, 17, 6, 0, 0, 7); c.fill(); rubble(c, r, w, h, ['#4a4e58', '#2a2e36'], 8, 8); return; }
      c.fillStyle = '#5a606c'; c.fillRect(28, 20, 34, h - 24);
      c.fillStyle = '#3c414c'; c.fillRect(28, 20, 10, h - 24); for (const y of [70, 150, 220]) { c.fillStyle = '#7a808c'; c.fillRect(22, y, 46, 12); }
      c.fillStyle = '#c03a30'; c.beginPath(); c.arc(45, 112, 14, 0, 7); c.fill(); c.fillStyle = '#802018'; c.fillRect(30, 108, 30, 8);
      shade(c, w, h); cracks(c, r, 28, 30, 62, h - 30, dmg * 1.5, 'rgba(0,0,0,0.7)');
      if (dmg >= 1) { c.fillStyle = 'rgba(220,235,245,0.5)'; for (let i = 0; i < dmg * 2; i++) { c.beginPath(); c.arc(62 + r() * 20, 50 + r() * 160, 3 + r() * 5, 0, 7); c.fill(); } }
      return;
    }
    case 'machine': {
      if (dmg === 4) { c.fillStyle = '#2a2d34'; c.fillRect(30, h - 70, w - 60, 64); c.fillStyle = '#16181c'; c.fillRect(60, h - 90, 80, 30); rubble(c, r, w, h, ['#3a3f48', '#1c1e23', '#8a3a10'], 16, 20); return; }
      c.fillStyle = '#585e68'; c.fillRect(10, 36, w - 20, h - 42);
      c.fillStyle = '#3c424c'; c.fillRect(10, 36, w - 20, 16); c.fillRect(10, h - 28, w - 20, 22);
      c.fillStyle = '#2a2e36'; c.fillRect(30, 70, 110, 90); c.fillStyle = '#1a1d22'; for (let i = 0; i < 5; i++) c.fillRect(38 + i * 20, 78, 12, 74);
      c.fillStyle = '#c05a20'; c.beginPath(); c.arc(190, 110, 34, 0, 7); c.fill(); c.fillStyle = '#2a1a10'; c.beginPath(); c.arc(190, 110, 20, 0, 7); c.fill();
      c.fillStyle = '#c9a420'; for (let i = 0; i < 8; i++) c.fillRect(14 + i * 32, h - 26, 16, 8);
      c.fillStyle = '#6a7078'; c.fillRect(40, 8, 24, 32); c.fillRect(200, 14, 18, 26);
      shade(c, w, h); cracks(c, r, 20, 40, w - 20, h - 20, dmg * 2.2);
      if (dmg >= 2) { c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(150, 80, 50, 40); }
      if (dmg >= 3) { c.strokeStyle = '#ffd060'; c.lineWidth = 3; c.beginPath(); c.moveTo(140, 70); c.lineTo(155, 95); c.lineTo(140, 110); c.stroke(); }
      return;
    }
    case 'sign': {
      if (dmg === 4) { c.save(); c.translate(w / 2, h - 12); c.rotate(-1.45); c.fillStyle = '#6a6e78'; c.fillRect(0, -6, 190, 10); c.fillStyle = '#b02a22'; c.fillRect(190, -24, 36, 40); c.restore(); return; }
      const lean = dmg * 0.045;
      c.save(); c.translate(w / 2, h - 6); c.rotate(lean); c.translate(-w / 2, -(h - 6));
      c.fillStyle = '#6a6e78'; c.fillRect(w / 2 - 5, 70, 10, h - 76);
      c.fillStyle = '#b02a22'; c.beginPath();
      for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * Math.PI / 4; const x = w / 2 + Math.cos(a) * 46, y = 60 + Math.sin(a) * 46; i ? c.lineTo(x, y) : c.moveTo(x, y); }
      c.closePath(); c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.stroke();
      c.fillStyle = '#ffffff'; c.fillRect(w / 2 - 28, 54, 56, 12);
      shade(c, w, h); cracks(c, r, w / 2 - 30, 30, w / 2 + 30, 90, dmg, 'rgba(0,0,0,0.6)');
      c.restore();
      return;
    }
    case 'barricade': {
      if (dmg === 4) { rubble(c, r, w, h, ['#6a6e72', '#4a4e52', '#7a5a38', '#c9a420'], 16, 20); return; }
      const hh = h - dmg * 8 - 6;
      c.fillStyle = '#7a7e82'; c.fillRect(6, h - hh - 4, w - 12, hh);
      c.fillStyle = '#c9a420'; for (let i = 0; i < 8; i++) { c.save(); c.beginPath(); c.rect(6, h - hh - 4, w - 12, 30); c.clip(); c.beginPath(); c.moveTo(6 + i * 36, h - hh - 4); c.lineTo(6 + i * 36 + 18, h - hh - 4); c.lineTo(6 + i * 36 - 4, h - hh + 26); c.lineTo(6 + i * 36 - 22, h - hh + 26); c.fill(); c.restore(); }
      c.fillStyle = '#5a3d22'; c.fillRect(20, h - hh + 36, w - 40, 14);
      shade(c, w, h); cracks(c, r, 14, h - hh + 30, w - 14, h - 10, dmg * 2.2, 'rgba(0,0,0,0.7)');
      if (dmg >= 2) { c.clearRect(w * 0.6, h - hh - 4, 40, 18); }
      if (dmg >= 3) { c.clearRect(w * 0.2, h - hh - 4, 50, 30); }
      return;
    }
  }
}

/** Genera las texturas TEMP_ de los destruibles nuevos y las registra en `meta` como si fueran arte horneado (t=1, pivote en los pies). */
export function registerTempProps(scene: Phaser.Scene, meta: EnvMeta): void {
  for (const fam of TEMP_FAMILIES) {
    const [w, h] = SIZE[fam];
    PROP_STATES.forEach((st, i) => {
      const key = `prop_${fam}_${st}`;
      const art = L1_PROP_CANVAS[fam]; // arte final del pack (PNG ya cargado con la clave env_prop_*)
      if (art && scene.textures.exists(envKey(key))) {
        meta[key] = { file: `l1pack/${envKey(key)}.png`, w: art[0], h: art[1], kind: 'prop', px: art[0] / 2, py: art[1] - 4, t: 1, family: fam, state: st } as EnvMeta[string];
        return;
      }
      tex(scene, envKey(key), w, h, (c, cw, ch) => draw(fam, i, c, cw, ch));
      meta[key] = { file: `TEMP_${key}`, w, h, kind: 'prop', px: w / 2, py: h - 4, t: 1, family: fam, state: st } as EnvMeta[string];
    });
  }
}

const NONE = null;
const blk = (w: number, d: number, h: number) => ({ w, d, h });
const same = (b: { w: number; d: number; h: number }, last: { w: number; d: number; h: number } | null): Record<PropState, { w: number; d: number; h: number } | null> => ({ intact: b, damage1: b, damage2: b, critical: b, destroyed: last });

/** Definiciones de gameplay (hp, colisión, loot, escala 1:1). */
export const TEMP_PROP_DEFS: Record<TempFamily, PropDef> = {
  crate_wood: { scale: 1, hp: 3, score: 60, loot: 'crate', hurt: { w: 120, h: 120 }, hitDepth: 40, shadowW: 150, block: same(blk(100, 20, 100), NONE), debris: 'fx_barrel_metal_debris_01', shard: [0x7a5530, 0x5a3d22, 0xa07844] },
  crate_ind: { scale: 1, hp: 7, score: 120, loot: 'industrial', hurt: { w: 160, h: 140 }, hitDepth: 44, shadowW: 200, block: same(blk(150, 24, 130), NONE), debris: 'fx_barrel_metal_debris_01', shard: [0x4c525c, 0x2e323a, 0xc9a420] },
  drum: { scale: 1, hp: 4, score: 80, loot: 'drum', hurt: { w: 90, h: 140 }, hitDepth: 40, shadowW: 130, block: same(blk(76, 20, 120), NONE), debris: 'fx_barrel_metal_debris_01', shard: [0x3a5a78, 0x24384a, 0xd8c030] },
  panel: { scale: 1, hp: 4, score: 150, loot: 'panel', hurt: { w: 110, h: 240 }, hitDepth: 40, shadowW: 140, block: same(blk(100, 16, 230), blk(90, 14, 40)), debris: 'fx_barrel_metal_debris_01', shard: [0x5a6068, 0xffd060, 0x2a2d33] },
  pipe_leak: { scale: 1, hp: 4, score: 120, loot: 'drum', hurt: { w: 80, h: 260 }, hitDepth: 40, shadowW: 110, block: same(blk(50, 14, 250), blk(40, 14, 60)), debris: 'fx_barrel_metal_debris_01', shard: [0x5a606c, 0xdce8f0, 0x3c414c] },
  machine: { scale: 1, hp: 12, score: 400, loot: 'industrial', hurt: { w: 250, h: 230 }, hitDepth: 56, shadowW: 330, block: same(blk(240, 30, 200), blk(200, 24, 70)), debris: 'fx_car_metal_debris_01', shard: [0x585e68, 0xc05a20, 0x2a2e36], smokeAt: [-30, -150] },
  sign: { scale: 1, hp: 3, score: 70, loot: 'crate', hurt: { w: 70, h: 330 }, hitDepth: 36, shadowW: 90, block: same(blk(26, 12, 280), NONE), debris: 'fx_barrel_metal_debris_01', shard: [0xb02a22, 0x6a6e78, 0xffffff] },
  barricade: { scale: 1, hp: 8, score: 100, loot: 'crate', hurt: { w: 260, h: 120 }, hitDepth: 44, shadowW: 300, block: same(blk(250, 24, 110), NONE), debris: 'fx_barrel_metal_debris_01', shard: [0x7a7e82, 0xc9a420, 0x5a3d22] },
};

Object.assign(PROPS, TEMP_PROP_DEFS);
