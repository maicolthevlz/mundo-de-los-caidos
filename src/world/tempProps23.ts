import Phaser from 'phaser';
import { rng, tex } from './zoneTextures';
import { EnvMeta, PROPS, PROP_STATES, PropDef, PropFamily, PropState, envKey } from './envConfig';

// =====================================================================
//  DESTRUIBLES de los NIVELES 2 y 3 (placeholders TEMP_LEVEL2_* / TEMP_LEVEL3_*). Misma convención que tempProps.ts:
//  5 estados (INTACT → DAMAGE1 → DAMAGE2 → CRITICAL → DESTROYED), una sola escala (1:1) y un solo pivote (pies) → el cambio
//  de estado nunca cambia el tamaño. Se registran como `env_prop_<familia>_<estado>` + meta sintética: DestructibleProp
//  los trata igual que el arte HD. Para sustituirlos: cargar PNG con esas claves y borrar este fichero.
// =====================================================================
type Kind = 'log' | 'cyl' | 'statue' | 'pillar' | 'urn' | 'fence' | 'totem' | 'cart' | 'scaffold' | 'slab' | 'brazier' | 'planter' | 'crystal' | 'crate';
interface Fam { lvl: 2 | 3; w: number; h: number; kind: Kind; c: [string, string, string]; hp: number; score: number; loot: string; block: [number, number, number]; hurt: [number, number]; shard: number[]; blockDestroyed?: [number, number, number] | null; smoke?: [number, number] }
const F: Record<string, Fam> = {
  // NIVEL 2 · naturaleza devastada + ruinas
  log_broken: { lvl: 2, w: 220, h: 120, kind: 'log', c: ['#6a4c2e', '#4a331d', '#8a6a42'], hp: 4, score: 60, loot: 'crate', block: [200, 22, 80], hurt: [210, 100], shard: [0x6a4c2e, 0x4a331d, 0x8a6a42] },
  barrel_wood: { lvl: 2, w: 100, h: 140, kind: 'cyl', c: ['#7a5530', '#4a331d', '#c0a050'], hp: 4, score: 50, loot: 'barrel', block: [80, 20, 120], hurt: [96, 132], shard: [0x7a5530, 0x4a331d, 0xc0a050] },
  statue_ruin: { lvl: 2, w: 120, h: 300, kind: 'statue', c: ['#7c8478', '#545b52', '#3c4a3a'], hp: 8, score: 150, loot: 'industrial', block: [90, 20, 260], hurt: [100, 280], shard: [0x7c8478, 0x545b52, 0x3c4a3a] },
  column_ruin: { lvl: 2, w: 130, h: 340, kind: 'pillar', c: ['#868a84', '#575a56', '#3f5a3c'], hp: 10, score: 160, loot: 'industrial', block: [100, 22, 300], hurt: [110, 320], shard: [0x868a84, 0x575a56, 0x3f5a3c] },
  urn_old: { lvl: 2, w: 90, h: 130, kind: 'urn', c: ['#9a6a48', '#6a4630', '#c89a70'], hp: 3, score: 70, loot: 'crate', block: [70, 18, 100], hurt: [80, 120], shard: [0x9a6a48, 0x6a4630, 0xc89a70] },
  barricade_wood: { lvl: 2, w: 260, h: 130, kind: 'fence', c: ['#7a5530', '#4a331d', '#a88858'], hp: 8, score: 100, loot: 'crate', block: [240, 24, 110], hurt: [250, 120], shard: [0x7a5530, 0x4a331d, 0xa88858] },
  totem: { lvl: 2, w: 100, h: 260, kind: 'totem', c: ['#3a3430', '#241f1c', '#6fc0ff'], hp: 9, score: 180, loot: 'panel', block: [70, 18, 230], hurt: [80, 250], shard: [0x3a3430, 0x241f1c, 0x6fc0ff] },
  cart: { lvl: 2, w: 280, h: 170, kind: 'cart', c: ['#7a5a38', '#4a331d', '#3a3a3a'], hp: 9, score: 200, loot: 'car', block: [260, 28, 140], hurt: [270, 160], shard: [0x7a5a38, 0x4a331d, 0x3a3a3a], blockDestroyed: [200, 24, 40] },
  wood_struct: { lvl: 2, w: 220, h: 220, kind: 'scaffold', c: ['#6e4e2c', '#463018', '#a08050'], hp: 10, score: 130, loot: 'industrial', block: [200, 24, 190], hurt: [210, 200], shard: [0x6e4e2c, 0x463018, 0xa08050], blockDestroyed: null },
  // NIVEL 3 · mármol, oro, cristal
  amphora: { lvl: 3, w: 90, h: 170, kind: 'urn', c: ['#ece4d0', '#b8a888', '#e0b040'], hp: 3, score: 80, loot: 'crate', block: [64, 18, 140], hurt: [76, 150], shard: [0xece4d0, 0xb8a888, 0xe0b040] },
  urn_marble: { lvl: 3, w: 100, h: 140, kind: 'urn', c: ['#dcdce0', '#9a9aa8', '#d8c070'], hp: 4, score: 80, loot: 'crate', block: [72, 18, 110], hurt: [84, 128], shard: [0xdcdce0, 0x9a9aa8, 0xd8c070] },
  bench_marble: { lvl: 3, w: 240, h: 110, kind: 'slab', c: ['#e4e0d4', '#a09c94', '#d8c070'], hp: 6, score: 90, loot: 'crate', block: [220, 22, 80], hurt: [230, 100], shard: [0xe4e0d4, 0xa09c94, 0xd8c070] },
  column_marble: { lvl: 3, w: 150, h: 380, kind: 'pillar', c: ['#e8e4d8', '#a8a49c', '#d8c070'], hp: 14, score: 220, loot: 'industrial', block: [110, 24, 340], hurt: [120, 360], shard: [0xe8e4d8, 0xa8a49c, 0xd8c070] },
  statue_marble: { lvl: 3, w: 120, h: 260, kind: 'statue', c: ['#e6e2d6', '#a6a29a', '#d8c070'], hp: 8, score: 160, loot: 'industrial', block: [90, 20, 230], hurt: [100, 250], shard: [0xe6e2d6, 0xa6a29a, 0xd8c070] },
  altar: { lvl: 3, w: 200, h: 170, kind: 'slab', c: ['#d6d0c0', '#8f8a80', '#ffc850'], hp: 9, score: 200, loot: 'panel', block: [180, 24, 140], hurt: [190, 160], shard: [0xd6d0c0, 0x8f8a80, 0xffc850] },
  brazier: { lvl: 3, w: 110, h: 200, kind: 'brazier', c: ['#9a7a30', '#5a4418', '#ffb040'], hp: 5, score: 100, loot: 'panel', block: [70, 18, 170], hurt: [80, 190], shard: [0x9a7a30, 0x5a4418, 0xffb040] },
  relic_crate: { lvl: 3, w: 130, h: 120, kind: 'crate', c: ['#d8c070', '#7a6420', '#e8e0c8'], hp: 5, score: 150, loot: 'industrial', block: [110, 20, 100], hurt: [120, 110], shard: [0xd8c070, 0x7a6420, 0xe8e0c8] },
  planter: { lvl: 3, w: 200, h: 130, kind: 'planter', c: ['#cfc8b8', '#8a8478', '#5a9a50'], hp: 6, score: 80, loot: 'crate', block: [180, 22, 90], hurt: [190, 110], shard: [0xcfc8b8, 0x8a8478, 0x5a9a50] },
  barricade_divine: { lvl: 3, w: 270, h: 140, kind: 'fence', c: ['#e0dccc', '#9a9688', '#e0b040'], hp: 9, score: 110, loot: 'crate', block: [250, 24, 120], hurt: [260, 130], shard: [0xe0dccc, 0x9a9688, 0xe0b040] },
  crystal: { lvl: 3, w: 120, h: 230, kind: 'crystal', c: ['#8fe0ff', '#3a8ab8', '#e8faff'], hp: 7, score: 180, loot: 'panel', block: [80, 18, 200], hurt: [90, 215], shard: [0x8fe0ff, 0x3a8ab8, 0xe8faff] },
};
export const L23_FAMILIES = Object.keys(F) as PropFamily[];
type C = CanvasRenderingContext2D;

const rub = (c: C, r: () => number, w: number, h: number, cols: string[], n: number, mh: number) => {
  for (let i = 0; i < n; i++) { const s = 8 + r() * 24; c.fillStyle = cols[i % cols.length]; c.save(); c.translate(8 + r() * (w - 16), h - 6 - r() * mh); c.rotate((r() - 0.5) * 1.4); c.fillRect(-s / 2, -s / 3, s, s / 1.6); c.restore(); }
};
const crk = (c: C, r: () => number, x0: number, y0: number, x1: number, y1: number, n: number) => {
  c.strokeStyle = 'rgba(8,6,6,0.8)'; c.lineWidth = 2;
  for (let i = 0; i < n; i++) { let x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 24; y += 8 + r() * 14; c.lineTo(x, y); } c.stroke(); }
};
const shade = (c: C, w: number, h: number) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0.34)'); c.fillStyle = g; c.fillRect(0, 0, w, h); };

function draw(fam: string, st: number, c: C, w: number, h: number): void {
  const f = F[fam], [A, B, G] = f.c, r = rng(fam.length * 131 + st * 17 + 7);
  const L = f.lvl === 2 ? '#3f5a3c' : '#ffe49a'; // musgo (L2) / veta dorada (L3)
  if (st === 4) { // DESTROYED: solo escombros (misma base de pies)
    if (f.kind === 'brazier') { c.fillStyle = B; c.fillRect(20, h - 30, w - 40, 24); }
    if (f.kind === 'crystal') { c.fillStyle = G; c.globalAlpha = 0.7; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(20 + i * 18, h - 6); c.lineTo(28 + i * 18, h - 36 - r() * 22); c.lineTo(36 + i * 18, h - 6); c.fill(); } c.globalAlpha = 1; return; }
    rub(c, r, w, h, [A, B, G], 14, 18); return;
  }
  const lean = st >= 3 ? 0.12 : st >= 2 ? 0.05 : 0, cut = st >= 3 ? h * 0.38 : st >= 2 ? h * 0.12 : 0;
  c.save(); c.translate(w / 2, h - 4); c.rotate(lean); c.translate(-w / 2, -(h - 4));
  switch (f.kind) {
    case 'log': c.fillStyle = A; c.beginPath(); c.roundRect(6, 30 + cut * 0.2, w - 12, h - 40 - cut * 0.2, 28); c.fill(); c.fillStyle = B; for (let i = 0; i < 7; i++) c.fillRect(20 + i * 28, 40, 4, h - 60); c.fillStyle = G; c.beginPath(); c.ellipse(16, h / 2 + 8, 14, 38, 0, 0, 7); c.fill(); c.fillStyle = L; c.globalAlpha = 0.5; c.fillRect(40, 34, 70, 10); c.globalAlpha = 1; break;
    case 'cyl': c.fillStyle = A; c.beginPath(); c.roundRect(12, 10 + cut, w - 24, h - 16 - cut, 14); c.fill(); c.fillStyle = B; for (const y of [30, 70, 112]) c.fillRect(10, y + cut * 0.4, w - 20, 8); c.fillStyle = G; c.fillRect(12, 10 + cut, w - 24, 6); break;
    case 'urn': c.fillStyle = A; c.beginPath(); c.moveTo(w * 0.38, 8 + cut); c.quadraticCurveTo(w * 0.1, h * 0.35, w * 0.16, h * 0.7); c.quadraticCurveTo(w * 0.2, h - 6, w * 0.38, h - 6); c.lineTo(w * 0.62, h - 6); c.quadraticCurveTo(w * 0.8, h - 6, w * 0.84, h * 0.7); c.quadraticCurveTo(w * 0.9, h * 0.35, w * 0.62, 8 + cut); c.closePath(); c.fill(); c.fillStyle = G; c.fillRect(w * 0.3, 8 + cut, w * 0.4, 8); c.fillRect(w * 0.2, h * 0.5, w * 0.6, 6); c.fillStyle = B; c.fillRect(w * 0.18, h * 0.62, w * 0.14, h * 0.3); break;
    case 'pillar': c.fillStyle = A; c.fillRect(w * 0.2, 36 + cut, w * 0.6, h - 62 - cut); c.fillStyle = B; for (let i = 0; i < 4; i++) c.fillRect(w * 0.26 + i * (w * 0.14), 36 + cut, 4, h - 62 - cut); c.fillStyle = A; c.fillRect(w * 0.08, h - 30, w * 0.84, 26); c.fillStyle = G; c.fillRect(w * 0.08, h - 32, w * 0.84, 5); if (!cut) { c.fillStyle = A; c.fillRect(w * 0.1, 10, w * 0.8, 28); c.fillStyle = G; c.fillRect(w * 0.1, 34, w * 0.8, 5); } c.fillStyle = L; c.globalAlpha = 0.45; c.fillRect(w * 0.22, h * 0.4, w * 0.2, h * 0.3); c.globalAlpha = 1; break;
    case 'statue': c.fillStyle = B; c.fillRect(w * 0.1, h - 60, w * 0.8, 56); c.fillStyle = A; c.beginPath(); c.moveTo(w * 0.3, h - 60); c.lineTo(w * 0.3, 90 + cut); c.quadraticCurveTo(w * 0.5, 70 + cut, w * 0.7, 90 + cut); c.lineTo(w * 0.7, h - 60); c.fill(); if (!cut) { c.beginPath(); c.arc(w / 2, 56, 26, 0, 7); c.fill(); c.fillStyle = B; c.fillRect(w * 0.2, 100, w * 0.1, 60); } c.fillStyle = G; c.fillRect(w * 0.1, h - 62, w * 0.8, 5); c.fillStyle = L; c.globalAlpha = 0.4; c.fillRect(w * 0.32, 150, w * 0.12, 80); c.globalAlpha = 1; break;
    case 'fence': { const hh = h - cut * 0.5; c.fillStyle = A; for (let i = 0; i < 6; i++) { const x = 8 + i * ((w - 16) / 6); c.fillRect(x, h - hh + (i % 2) * 10, (w - 16) / 6 - 6, hh - 4); } c.fillStyle = B; c.fillRect(6, h - hh * 0.7, w - 12, 12); c.fillRect(6, h - hh * 0.3, w - 12, 12); c.fillStyle = G; c.fillRect(6, h - hh + 4, w - 12, 5); break; }
    case 'totem': c.fillStyle = A; c.fillRect(w * 0.22, 20 + cut, w * 0.56, h - 26 - cut); c.fillStyle = B; c.fillRect(w * 0.22, 20 + cut, 8, h - 26 - cut); c.fillStyle = G; c.globalAlpha = 0.9; c.fillRect(w * 0.36, 60 + cut, w * 0.1, 14); c.fillRect(w * 0.54, 60 + cut, w * 0.1, 14); c.fillRect(w * 0.4, 120 + cut, w * 0.2, 6); c.fillRect(w * 0.46, 150 + cut, 6, 50); c.globalAlpha = 1; break;
    case 'cart': c.fillStyle = A; c.fillRect(20, 40 + cut * 0.5, w - 50, h - 80); c.fillStyle = B; for (let i = 0; i < 5; i++) c.fillRect(20, 50 + i * 20, w - 50, 4); c.beginPath(); c.arc(70, h - 30, 36, 0, 7); c.arc(w - 90, h - 30, 36, 0, 7); c.fill(); c.fillStyle = G; c.beginPath(); c.arc(70, h - 30, 14, 0, 7); c.arc(w - 90, h - 30, 14, 0, 7); c.fill(); c.fillStyle = B; c.fillRect(w - 40, h - 70, 40, 8); break;
    case 'scaffold': { c.fillStyle = A; for (const x of [10, w * 0.5 - 8, w - 26]) c.fillRect(x, 20 + cut, 16, h - 24 - cut); c.fillStyle = B; c.fillRect(0, 60 + cut, w, 14); c.fillRect(0, 130 + cut * 0.5, w, 14); c.save(); c.strokeStyle = B; c.lineWidth = 8; c.beginPath(); c.moveTo(18, 70 + cut); c.lineTo(w * 0.5, 138); c.moveTo(w * 0.5, 70 + cut); c.lineTo(w - 18, 138); c.stroke(); c.restore(); break; }
    case 'slab': c.fillStyle = B; c.fillRect(w * 0.1, h - 44, w * 0.8, 40); c.fillStyle = A; c.fillRect(0, 20 + cut, w, h - 66 - cut); c.fillStyle = G; c.fillRect(0, 20 + cut, w, 6); c.fillRect(w * 0.1, h - 46, w * 0.8, 4); if (fam === 'altar') { c.fillStyle = f.c[2]; c.globalAlpha = 0.85; c.beginPath(); c.moveTo(w / 2, 20 + cut); c.quadraticCurveTo(w * 0.3, -10, w / 2, -30 + cut); c.quadraticCurveTo(w * 0.7, -10, w / 2, 20 + cut); c.fill(); c.globalAlpha = 1; } break;
    case 'brazier': c.fillStyle = A; c.beginPath(); c.moveTo(w * 0.1, 60 + cut); c.lineTo(w * 0.9, 60 + cut); c.lineTo(w * 0.7, 110 + cut); c.lineTo(w * 0.3, 110 + cut); c.fill(); c.fillStyle = B; c.fillRect(w * 0.42, 110 + cut, w * 0.16, h - 130 - cut); c.fillRect(w * 0.2, h - 24, w * 0.6, 20); if (st < 3) { c.fillStyle = G; c.globalAlpha = 0.9; c.beginPath(); c.moveTo(w / 2, 10); c.quadraticCurveTo(w * 0.8, 40, w * 0.62, 66); c.lineTo(w * 0.38, 66); c.quadraticCurveTo(w * 0.2, 40, w / 2, 10); c.fill(); c.globalAlpha = 1; } break;
    case 'planter': c.fillStyle = A; c.fillRect(8, 50 + cut * 0.4, w - 16, h - 56 - cut * 0.4); c.fillStyle = B; c.fillRect(4, 44 + cut * 0.4, w - 8, 12); c.fillStyle = G; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(20 + i * ((w - 40) / 8), 36 + cut * 0.4 - (i % 3) * 8, 14 + (i % 2) * 5, 0, 7); c.fill(); } break;
    case 'crystal': c.fillStyle = A; c.globalAlpha = 0.9; c.beginPath(); c.moveTo(w / 2, 6 + cut); c.lineTo(w * 0.8, 70 + cut); c.lineTo(w * 0.7, h - 6); c.lineTo(w * 0.3, h - 6); c.lineTo(w * 0.2, 70 + cut); c.closePath(); c.fill(); c.globalAlpha = 1; c.strokeStyle = G; c.lineWidth = 3; c.beginPath(); c.moveTo(w / 2, 6 + cut); c.lineTo(w / 2, h - 6); c.moveTo(w * 0.2, 70 + cut); c.lineTo(w * 0.8, 70 + cut); c.stroke(); c.fillStyle = B; c.fillRect(w * 0.2, h - 22, w * 0.6, 18); break;
    case 'crate': c.fillStyle = A; c.fillRect(6, 8 + cut * 0.4, w - 12, h - 12 - cut * 0.4); c.strokeStyle = B; c.lineWidth = 7; c.strokeRect(10, 12 + cut * 0.4, w - 20, h - 20 - cut * 0.4); c.fillStyle = G; c.fillRect(w / 2 - 14, h / 2 - 8 + cut * 0.3, 28, 22); c.fillStyle = B; c.beginPath(); c.arc(w / 2, h / 2 + 3 + cut * 0.3, 5, 0, 7); c.fill(); break;
  }
  c.globalCompositeOperation = 'source-atop'; // sombreado y grietas SÓLO sobre lo pintado (sin recuadro de fondo)
  shade(c, w, h);
  crk(c, r, 12, 20 + cut, w - 12, h - 14, st * 2);
  c.globalCompositeOperation = 'source-over';
  if (st >= 2) { c.clearRect(w * 0.6, 20 + cut, 20 + st * 6, 16); }
  c.restore();
}

/** Registra las texturas TEMP_LEVEL2_/TEMP_LEVEL3_ de los destruibles (5 estados por familia) en `meta`. */
export function registerTempProps23(scene: Phaser.Scene, meta: EnvMeta): void {
  for (const fam of L23_FAMILIES) {
    const f = F[fam];
    PROP_STATES.forEach((st, i) => {
      const key = `prop_${fam}_${st}`;
      const png=meta[key];
      if(png?.file.endsWith('.png')&&scene.textures.exists(png.textureKey??envKey(key)))return;
      tex(scene, envKey(key), f.w, f.h, (c, cw, ch) => draw(fam, i, c, cw, ch));
      meta[key] = { file: `TEMP_LEVEL${f.lvl}_${key}`, w: f.w, h: f.h, kind: 'prop', px: f.w / 2, py: f.h - 4, t: 1, family: fam, state: st } as EnvMeta[string];
    });
  }
}

const blk = (b: [number, number, number]) => ({ w: b[0], d: b[1], h: b[2] });
const same = (b: { w: number; d: number; h: number }, last: { w: number; d: number; h: number } | null): Record<PropState, { w: number; d: number; h: number } | null> => ({ intact: b, damage1: b, damage2: b, critical: b, destroyed: last });
export const TEMP_PROP_DEFS_23: Record<string, PropDef> = {};
for (const fam of L23_FAMILIES) {
  const f = F[fam];
  TEMP_PROP_DEFS_23[fam] = {
    scale: 1, hp: f.hp, score: f.score, loot: f.loot, hurt: { w: f.hurt[0], h: f.hurt[1] }, hitDepth: 42, shadowW: Math.round(f.w * 1.15),
    block: same(blk(f.block), f.blockDestroyed === undefined ? null : f.blockDestroyed ? blk(f.blockDestroyed) : null),
    debris: f.w > 200 ? 'fx_car_metal_debris_01' : 'fx_barrel_metal_debris_01', shard: f.shard, smokeAt: f.smoke,
  };
}
Object.assign(PROPS, TEMP_PROP_DEFS_23);
