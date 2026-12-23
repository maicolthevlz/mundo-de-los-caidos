import Phaser from 'phaser';
import { OlympusScenery } from './OlympusScenery';
import { PaintedStageScenery } from './PaintedStageScenery';
import { paintingReady, stagePainting } from '../data/paintedScenery';
import { OLYMPUS_ASSETS, OLYMPUS_BACKDROP_IDS } from '../data/level3Scenery';
import { GAME_H, GAME_W } from '../config/gameConfig';
import { quality } from '../config/quality';
import type { Effects } from '../core/Effects';
import { rng, tex } from './zoneTextures';
import {StormScenery} from './StormScenery';
import type {StormAssetStreamer} from './StormAssetStreamer';
import type {WorldEvent} from './living/types';
import {comodidad} from '../config/comfort';

// =====================================================================
//  StageBackdrop — clima compartido y fondos por datos. Tormenta usa los PNG
//  modulares de StormScenery; el pintor procedural se conserva para otros niveles.
//  Los recursos TEMP_LEVEL3_* conservan la ESCALA y POSICIÓN que tendrá el arte HD
//  (capas con factor de parallax fijo, base fija, altura fija). Para sustituir una capa por arte definitivo basta con cargar
//  un PNG con la clave `TEMP_LEVELn_<capa>_<estilo>_<n>` (o cambiar `kind` por una imagen) y mantener f/base/h/depth.
//  Capas (de atrás a delante): cielo → capas lejanas (parallax lento) → ambiente medio → [JUEGO] → primer plano → clima.
//  El clima (lluvia, niebla, relámpagos, viento) se mezcla por sector con transiciones suaves y NUNCA tapa la zona de juego.
// =====================================================================
export type LayerKind = 'mountains' | 'clouds' | 'ruins' | 'trees' | 'cliff' | 'monoliths' | 'isles' | 'olympus' | 'arch' | 'columns'
  // NIVEL 4 · INFIERNO — monumental y antiguo, NO "cueva con lava"
  | 'hellgate' | 'spires' | 'chains' | 'citadel' | 'emberfall'
  // NIVEL 5 · VACÍO ETERNO — hermoso, extraño e imposible
  | 'voidsky' | 'floatruins' | 'impossible' | 'shards'
  // MINI NIVEL 6 · EL ORIGEN ROTO — fragmentos de todos los mundos a la vez
  | 'rift' | 'memory';
export interface BgLayer {
  id: string; kind: LayerKind;
  /** Factor de parallax (0 = fija, 1 = se mueve con el juego). */
  f: number;
  /** Y de la base de la capa en pantalla y altura de textura mostrada. */
  base: number; h: number; depth: number;
  col: number; rim?: number; alpha?: number;
  /** Deriva autónoma (px/s) — nubes, bruma. */
  drift?: number;
  /** Vaivén vertical (px) de islas flotantes: extremadamente lento. */
  bob?: number;
  /** Estilo por sector (clave = id de sector); `def` si no hay. */
  styles?: Record<string, string>; def?: string;
  /** Huecos aleatorios (0..1) entre chunks para que no sea un friso continuo. */
  gap?: number;
  /** Sólo en estos sectores (ids). */
  only?: string[];
}
export interface SectorLook {
  sky: [number, number, number];
  /** 0..1 intensidad de lluvia. */
  rain: number;
  /** Alpha de niebla baja y su color. */
  fog: number; fogCol?: number;
  /** Relámpagos: [min,max] ms entre ellos (0 = ninguno) y potencia. */
  bolt?: [number, number]; boltPower?: number;
  /** Suelo (clave en GROUND). */
  ground: string;
  /** Brillo general de las capas (1 = normal). */
  light?: number;
  /** Viento visual del sector (px/s, <0 hacia la izquierda). */
  wind: number;
}
export interface StageTheme {
  artMode?:'level2'|'level3'|'level4'|'level5'|'level6';
  precipitation?:'snow';
  id: 'storm' | 'olympus' | 'hell' | 'void' | 'origin';
  tag: string; // TEMP_LEVEL2_ / TEMP_LEVEL3_
  layers: BgLayer[];
  /** Por id de sector. */
  look: Record<string, SectorLook>;
  /** Colores de los destellos y relámpagos. */
  bolt: number;
  /** Primer plano ocasional (siluetas oscuras muy pegadas a cámara). */
  foreground?: { x: number; kind: 'trunk' | 'column' | 'rock' | 'banner' | 'branch'; sf?: number; flip?: boolean }[];
}
type Sec = { id: string; x0: number; x1: number };

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const rgb = (n: number) => [(n >> 16) & 255, (n >> 8) & 255, n & 255] as const;
const mix = (a: number, b: number, t: number) => { const A = rgb(a), B = rgb(b); return (Math.round(A[0] + (B[0] - A[0]) * t) << 16) | (Math.round(A[1] + (B[1] - A[1]) * t) << 8) | Math.round(A[2] + (B[2] - A[2]) * t); };
const css = (n: number, a = 1) => { const c = rgb(n); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };

// ---------------------------------------------------------------- suelos (banda de juego y 770–1018)
type G2 = CanvasRenderingContext2D;
/** Contexto que repite en ±w cada elipse/rect/trazo para que el suelo sea TILEABLE (sin costuras). */
function wrapCtx(c: G2, w: number): G2 {
  return new Proxy(c, {
    get(t, k) {
      const v = (t as unknown as Record<string | symbol, unknown>)[k];
      if (typeof v !== 'function') return v;
      if (k === 'ellipse' || k === 'fillRect' || k === 'strokeRect' || k === 'arc') return (...a: number[]) => { for (const o of [0, -w, w]) { if (k === 'ellipse' || k === 'arc') (v as (...x: number[]) => void).call(t, a[0] + o, ...a.slice(1)); else (v as (...x: number[]) => void).call(t, a[0] + o, ...a.slice(1)); } };
      return (v as (...x: unknown[]) => unknown).bind(t);
    },
    set(t, k, val) { (t as unknown as Record<string | symbol, unknown>)[k] = val; return true; },
  });
}
const GROUND: Record<string, (c: G2, w: number, h: number, r: () => number) => void> = {
  mud: (c, w, h, r) => { // tierra mojada con charcos, piedras y hierba pisada
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2c3028'); g.addColorStop(0.35, '#3a3a30'); g.addColorStop(1, '#1d1f1c'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '10,12,10' : '70,66,52'},${0.1 + r() * 0.18})`; c.beginPath(); c.ellipse(r() * w, 40 + r() * (h - 40), 6 + r() * 26, 2 + r() * 7, 0, 0, 7); c.fill(); }
    for (let i = 0; i < 9; i++) { const x = r() * w, y = 70 + r() * (h - 110), pw = 70 + r() * 120; c.fillStyle = 'rgba(120,150,180,0.22)'; c.beginPath(); c.ellipse(x, y, pw, pw * 0.14, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(200,225,255,0.18)'; c.beginPath(); c.ellipse(x - pw * 0.2, y - 2, pw * 0.45, pw * 0.05, 0, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(60,90,44,0.5)'; c.lineWidth = 2; for (let i = 0; i < 140; i++) { const x = r() * w, y = 50 + r() * (h - 60); c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 8, y - 8 - r() * 10); c.stroke(); }
  },
  flag: (c, w, h, r) => { // losas de piedra rotas (santuario, garganta)
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#34383a'); g.addColorStop(1, '#222628'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let y = 36; y < h; y += 62) for (let x = ((y / 62) % 2) * 80; x < w; x += 160) { c.fillStyle = `rgba(${150 + r() * 40 | 0},${156 + r() * 30 | 0},${156 + r() * 30 | 0},${0.05 + r() * 0.09})`; c.fillRect(x + 3, y + 3, 154, 56); c.strokeStyle = 'rgba(8,10,12,0.7)'; c.lineWidth = 3; c.strokeRect(x, y, 160, 62); }
    for (let i = 0; i < 50; i++) { c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 2; let x = r() * w, y = 40 + r() * (h - 40); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 40; y += 6 + r() * 14; c.lineTo(x, y); } c.stroke(); }
    for (let i = 0; i < 6; i++) { const x = r() * w, y = 80 + r() * (h - 120); c.fillStyle = 'rgba(120,150,180,0.2)'; c.beginPath(); c.ellipse(x, y, 90 + r() * 80, 9, 0, 0, 7); c.fill(); }
  },
  rock: (c, w, h, r) => { // roca oscura de la garganta / altos
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#2a2c34'); g.addColorStop(1, '#16171c'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '0,0,6' : '90,96,120'},${0.08 + r() * 0.14})`; c.beginPath(); c.moveTo(r() * w, 30 + r() * (h - 30)); c.lineTo(r() * w, 30 + r() * (h - 30)); c.lineTo(r() * w, 30 + r() * (h - 30)); c.fill(); }
    for (let i = 0; i < 7; i++) { const x = r() * w, y = 80 + r() * (h - 120); c.fillStyle = 'rgba(111,192,255,0.16)'; c.beginPath(); c.ellipse(x, y, 60 + r() * 60, 7, 0, 0, 7); c.fill(); }
  },
  marble: (c, w, h, r) => { // mármol claro con vetas y juntas doradas (con contraste: no blanco puro)
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#5c6274'); g.addColorStop(0.4, '#737888'); g.addColorStop(1, '#3c4254'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let y = 30; y < h; y += 70) for (let x = ((y / 70) % 2) * 105; x < w; x += 210) { c.fillStyle = `rgba(${200 + r() * 40 | 0},${200 + r() * 40 | 0},${196 + r() * 40 | 0},${0.04 + r() * 0.1})`; c.fillRect(x + 4, y + 4, 202, 62); c.strokeStyle = 'rgba(70,60,40,0.55)'; c.lineWidth = 3; c.strokeRect(x, y, 210, 70); c.strokeStyle = 'rgba(226,184,72,0.5)'; c.lineWidth = 1.5; c.strokeRect(x + 4, y + 4, 202, 62); }
    for (let i = 0; i < 44; i++) { c.strokeStyle = `rgba(90,96,110,${0.2 + r() * 0.25})`; c.lineWidth = 1.5; let x = r() * w, y = 30 + r() * (h - 30); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.3) * 40; y += (r() - 0.5) * 18; c.lineTo(x, y); } c.stroke(); }
  },
  garden: (c, w, h, r) => { // terraza de jardín: césped recortado y baldosa
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#34503a'); g.addColorStop(0.5, '#406048'); g.addColorStop(1, '#1e3026'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '120,160,100' : '30,60,40'},${0.12 + r() * 0.16})`; c.fillRect(r() * w, 30 + r() * (h - 30), 3 + r() * 10, 2); }
    c.fillStyle = 'rgba(190,176,140,0.55)'; c.fillRect(0, h * 0.42, w, 64); c.strokeStyle = 'rgba(226,184,72,0.5)'; c.lineWidth = 2; c.strokeRect(0, h * 0.42, w, 64);
    for (let x = 0; x < w; x += 128) { c.strokeStyle = 'rgba(80,70,50,0.5)'; c.beginPath(); c.moveTo(x, h * 0.42); c.lineTo(x, h * 0.42 + 64); c.stroke(); }
  },
  bridge: (c, w, h, r) => { // puente del cielo: losas con dorado y grietas, bordes en sombra
    GROUND.marble(c, w, h, r);
    c.fillStyle = 'rgba(30,40,70,0.28)'; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) { c.strokeStyle = 'rgba(0,0,8,0.7)'; c.lineWidth = 3; let x = r() * w, y = 40 + r() * (h - 50); c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 50; y += 4 + r() * 14; c.lineTo(x, y); } c.stroke(); }
  },

  // ---------------------------------------------------------------- NIVEL 4 · INFIERNO
  // La clave de lectura: el suelo NO es rojo. Es piedra NEGRA, y el rojo sólo
  // aparece en las grietas. Si el suelo fuese naranja, las siluetas oscuras de
  // los enemigos desaparecerían encima — justo lo que arruina un beat 'em up.
  obsidian: (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#24201f'); g.addColorStop(0.45, '#2e2724'); g.addColorStop(1, '#141011'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    // losa basáltica rota
    for (let y = 34; y < h; y += 66) for (let x = ((y / 66) % 2) * 90; x < w; x += 180) {
      c.fillStyle = `rgba(${60 + r() * 26 | 0},${50 + r() * 20 | 0},${48 + r() * 20 | 0},${0.06 + r() * 0.1})`; c.fillRect(x + 3, y + 3, 174, 58);
      c.strokeStyle = 'rgba(6,4,4,0.75)'; c.lineWidth = 3; c.strokeRect(x, y, 180, 66);
    }
    // grietas con brasa: finas, no inundan la pantalla
    for (let i = 0; i < 16; i++) {
      let x = r() * w, y = 40 + r() * (h - 50);
      c.strokeStyle = `rgba(${200 + r() * 55 | 0},${70 + r() * 50 | 0},30,${0.35 + r() * 0.4})`; c.lineWidth = 1.5 + r() * 2.5;
      c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 54; y += (r() - 0.5) * 22; c.lineTo(x, y); }
      c.stroke();
    }
    for (let i = 0; i < 120; i++) { c.fillStyle = `rgba(${r() < 0.6 ? '0,0,0' : '140,120,112'},${0.08 + r() * 0.14})`; c.beginPath(); c.ellipse(r() * w, 30 + r() * (h - 30), 4 + r() * 18, 2 + r() * 5, 0, 0, 7); c.fill(); }
  },
  ashfield: (c, w, h, r) => { // camino de ceniza: gris cálido, huellas y montículos
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3a332e'); g.addColorStop(0.5, '#463d36'); g.addColorStop(1, '#241f1c'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(${r() < 0.5 ? '18,14,12' : '150,138,126'},${0.08 + r() * 0.16})`; c.beginPath(); c.ellipse(r() * w, 36 + r() * (h - 36), 8 + r() * 30, 3 + r() * 8, 0, 0, 7); c.fill(); }
    for (let i = 0; i < 8; i++) { const x = r() * w, y = 80 + r() * (h - 120); c.fillStyle = 'rgba(255,120,40,0.10)'; c.beginPath(); c.ellipse(x, y, 80 + r() * 90, 10, 0, 0, 7); c.fill(); }
  },
  hellstone: (c, w, h, r) => { // ciudad infernal: losa tallada con símbolos
    GROUND.obsidian(c, w, h, r);
    // POCOS y DISTINTOS. Con muchos símbolos idénticos el suelo dejaba de leerse
    // como piedra y parecía una retícula técnica encima del escenario.
    for (let i = 0; i < 5; i++) {
      const x = r() * w, y = 60 + r() * (h - 110), s = 16 + r() * 20, rot = r() * Math.PI;
      c.save(); c.translate(x, y); c.rotate(rot);
      c.strokeStyle = `rgba(200,104,52,${0.10 + r() * 0.10})`; c.lineWidth = 2;
      c.beginPath(); c.arc(0, 0, s, 0, 7); c.stroke();
      const brazos = 2 + Math.floor(r() * 3);                 // 2–4 radios, no siempre una cruz
      for (let k = 0; k < brazos; k++) {
        const a = (k / brazos) * Math.PI * 2;
        c.beginPath(); c.moveTo(Math.cos(a) * s * 0.35, Math.sin(a) * s * 0.35);
        c.lineTo(Math.cos(a) * s, Math.sin(a) * s); c.stroke();
      }
      c.restore();
    }
  },

  // ---------------------------------------------------------------- NIVEL 5 · VACÍO ETERNO
  // Suelo CLARO y caminable, con reflejo falso: una banda especular barata en
  // vez de render a textura, que en Android costaría lo que no tenemos.
  voidfloor: (c, w, h, r) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8c93ad'); g.addColorStop(0.42, '#9aa2bc'); g.addColorStop(1, '#5a6079'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let y = 28; y < h; y += 78) for (let x = ((y / 78) % 2) * 120; x < w; x += 240) {
      c.fillStyle = `rgba(${225 + r() * 30 | 0},${230 + r() * 25 | 0},255,${0.05 + r() * 0.09})`; c.fillRect(x + 5, y + 5, 230, 68);
      c.strokeStyle = 'rgba(190,205,240,0.35)'; c.lineWidth = 1.5; c.strokeRect(x, y, 240, 78);
    }
    // brillo especular suave en la parte alta (el "reflejo" del cielo imposible)
    const s = c.createLinearGradient(0, 0, 0, h * 0.5); s.addColorStop(0, 'rgba(255,255,255,0.22)'); s.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = s; c.fillRect(0, 0, w, h * 0.5);
  },
  mirror: (c, w, h, r) => { // mar de espejos: reflejo falso por bandas + ondas lentas
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#aab6d6'); g.addColorStop(0.3, '#c2cbe4'); g.addColorStop(1, '#6a7291'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    // bandas horizontales claras = reflejo barato, sin render a textura
    for (let i = 0; i < 26; i++) {
      const y = r() * h, hh = 2 + r() * 9;
      c.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.16})`; c.fillRect(0, y, w, hh);
    }
    for (let i = 0; i < 10; i++) { const x = r() * w, y = 30 + r() * (h - 50); c.strokeStyle = `rgba(190,215,255,${0.14 + r() * 0.2})`; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, 110 + r() * 180, 10 + r() * 10, 0, 0, 7); c.stroke(); }
  },
  sanctum: (c, w, h, r) => { // santuario imposible: losa clara con oro pálido
    GROUND.voidfloor(c, w, h, r);
    c.strokeStyle = 'rgba(226,200,130,0.35)'; c.lineWidth = 2;
    for (let x = 0; x < w; x += 300) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let i = 0; i < 10; i++) { const x = r() * w, y = 60 + r() * (h - 100), s = 20 + r() * 22; c.beginPath(); c.arc(x, y, s, 0, 7); c.stroke(); }
  },

  // ---------------------------------------------------------------- MINI NIVEL 6 · EL ORIGEN ROTO
  fractured: (c, w, h, r) => { // suelo que ya no decide de qué mundo es
    GROUND.voidfloor(c, w, h, r);
    c.fillStyle = 'rgba(20,14,18,0.30)'; c.fillRect(0, 0, w, h);
    // fracturas: trazo doble (negro + luz) para que se lean sobre cualquier tono
    for (let i = 0; i < 18; i++) {
      let x = r() * w, y = 30 + r() * (h - 40); const pts: [number, number][] = [[x, y]];
      for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 70; y += (r() - 0.5) * 26; pts.push([x, y]); }
      for (const [wd, st] of [[5, 'rgba(0,0,0,0.6)'], [2, 'rgba(255,230,170,0.55)']] as const) {
        c.lineWidth = wd as number; c.strokeStyle = st as string;
        c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) c.lineTo(p[0], p[1]); c.stroke();
      }
    }
  },
};

// ---------------------------------------------------------------- pintores de siluetas (por capa)
type Painter = (c: G2, w: number, h: number, r: () => number, col: number, rim: number, style: string) => void;
const fillGrad = (c: G2, h: number, col: number, top = 1.0) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, css(mix(col, 0xffffff, 0.12), top)); g.addColorStop(1, css(mix(col, 0x000000, 0.25), 1)); c.fillStyle = g; };
const PAINT: Record<LayerKind, Painter> = {
  mountains: (c, w, h, r, col, rim, style) => {
    const jag = style === 'peaks' ? 0.9 : style === 'canyon' ? 0.45 : 0.6;
    const pts: [number, number][] = []; let y = h * 0.5;
    for (let x = 0; x <= w; x += 20) { y += (r() - 0.5) * h * 0.12 * jag; y = Math.max(h * 0.12, Math.min(h * 0.82, y)); pts.push([x, x === 0 || x === w ? h * 0.55 : y]); }
    fillGrad(c, h, col); c.beginPath(); c.moveTo(0, h); for (const p of pts) c.lineTo(p[0], p[1]); c.lineTo(w, h); c.fill();
    c.strokeStyle = css(rim, 0.55); c.lineWidth = 3; c.beginPath(); for (const [i, p] of pts.entries()) (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke();
  },
  clouds: (c, w, h, r, col, rim) => {
    for (let i = 0; i < 38; i++) { const x = r() * w, y = h * (0.25 + r() * 0.5), rr = 50 + r() * 120; for (const ox of [0, -w, w]) { const g = c.createRadialGradient(x + ox, y, 4, x + ox, y, rr); g.addColorStop(0, css(mix(col, rim, r() * 0.5), 0.45)); g.addColorStop(1, css(col, 0)); c.fillStyle = g; c.fillRect(x + ox - rr, y - rr, rr * 2, rr * 2); } }
  },
  ruins: (c, w, h, r, col, rim, style) => {
    fillGrad(c, h, col);
    const n = style === 'temple' ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const x = 40 + (i + r() * 0.5) * ((w - 80) / n), cw = 30 + r() * 26, ch = h * (0.35 + r() * 0.5), kind = r();
      if (kind < 0.45) { c.fillRect(x, h - ch, cw, ch); c.fillRect(x - 8, h - ch - 12 + (r() < 0.5 ? 10 : 0), cw + 16, 12); }
      else if (kind < 0.75) { const aw = 120 + r() * 80; c.fillRect(x, h - ch, 26, ch); c.fillRect(x + aw, h - ch, 26, ch); c.beginPath(); c.arc(x + aw / 2 + 13, h - ch, aw / 2 + 13, Math.PI, 0); c.lineTo(x + aw, h - ch + 18); c.arc(x + aw / 2 + 13, h - ch + 18, aw / 2 - 13, 0, Math.PI, true); c.fill(); }
      else { c.fillRect(x, h - ch * 0.5, cw * 3, ch * 0.5); for (let k = 0; k < 5; k++) c.fillRect(x + k * 20, h - ch * 0.5 - 12, 12, 12); }
    }
    c.fillRect(0, h - 22, w, 22);
    c.strokeStyle = css(rim, 0.35); c.lineWidth = 2; c.beginPath(); c.moveTo(0, h - 22); c.lineTo(w, h - 22); c.stroke();
  },
  trees: (c, w, h, r, col, _rim, style) => {
    const dense = style === 'forest', dead = style !== 'living';
    const branch = (x: number, y: number, a: number, len: number, wd: number, d: number) => {
      if (d <= 0 || len < 8) return;
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      c.lineWidth = wd; c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
      branch(x2, y2, a - 0.4 - r() * 0.5, len * (0.62 + r() * 0.16), wd * 0.68, d - 1);
      if (r() < 0.85) branch(x2, y2, a + 0.4 + r() * 0.5, len * (0.62 + r() * 0.16), wd * 0.68, d - 1);
    };
    c.strokeStyle = css(col, 1); c.lineCap = 'round'; c.fillStyle = css(col, 1);
    const n = dense ? 9 : 5;
    for (let i = 0; i < n; i++) {
      const x = 30 + (i + r() * 0.6) * ((w - 60) / n), th = h * (0.5 + r() * 0.4);
      c.lineWidth = 14 + r() * 10; c.beginPath(); c.moveTo(x, h); c.quadraticCurveTo(x + (r() - 0.5) * 30, h - th * 0.5, x + (r() - 0.5) * 20, h - th); c.stroke();
      branch(x, h - th, -Math.PI / 2 + (r() - 0.5) * 0.4, th * 0.42, 10, dense ? 5 : 4);
      if (!dead || (dense && r() < 0.5)) { for (let k = 0; k < 5; k++) { c.beginPath(); c.ellipse(x + (r() - 0.5) * 120, h - th - r() * 60, 40 + r() * 50, 22 + r() * 24, 0, 0, 7); c.fill(); } }
    }
    c.fillRect(0, h - 14, w, 14);
  },
  cliff: (c, w, h, r, col, rim, style) => {
    fillGrad(c, h, col);
    const left = style !== 'right';
    c.beginPath(); c.moveTo(left ? 0 : w, 0);
    let x = left ? w * 0.55 : w * 0.45; c.lineTo(x, 0);
    for (let y = 0; y < h; y += 28) { x += (r() - 0.5) * 36; x = Math.max(w * 0.3, Math.min(w * 0.75, x)); c.lineTo(left ? x : w - (w - x), y); }
    c.lineTo(left ? w * 0.5 : w * 0.5, h); c.lineTo(left ? 0 : w, h); c.fill();
    c.strokeStyle = css(mix(col, 0x000000, 0.5), 0.5); c.lineWidth = 3;
    for (let i = 0; i < 26; i++) { const yy = r() * h; c.beginPath(); c.moveTo(r() * w * 0.5, yy); c.lineTo(r() * w * 0.6, yy + (r() - 0.5) * 30); c.stroke(); }
    c.strokeStyle = css(rim, 0.3); c.lineWidth = 2; c.beginPath(); c.moveTo(left ? w * 0.55 : w * 0.45, 0); c.lineTo(x, h); c.stroke();
  },
  monoliths: (c, w, h, r, col, rim) => {
    fillGrad(c, h, col);
    const n = 4;
    for (let i = 0; i < n; i++) {
      const x = 50 + (i + 0.3 + r() * 0.4) * ((w - 100) / n), mw = 54 + r() * 32, mh = h * (0.55 + r() * 0.4);
      c.beginPath(); c.moveTo(x, h); c.lineTo(x + 6, h - mh); c.lineTo(x + mw * 0.5, h - mh - 22); c.lineTo(x + mw, h - mh + 8); c.lineTo(x + mw - 6, h); c.fill();
      c.strokeStyle = css(0x6fc0ff, 0.0); // las runas se pintan en la capa de brillo (ver glowKey)
      c.strokeStyle = css(rim, 0.4); c.lineWidth = 2; c.beginPath(); c.moveTo(x + 6, h - mh); c.lineTo(x, h); c.stroke();
    }
  },
  isles: (c, w, h, r, col, rim, style) => {
    const n = style === 'few' ? 2 : 3;
    for (let i = 0; i < n; i++) {
      const cx = (i + 0.5) * (w / n) + (r() - 0.5) * 60, iw = 150 + r() * 130, top = h * (0.18 + r() * 0.3), dep = h * (0.22 + r() * 0.2);
      fillGrad(c, h, col); c.beginPath(); c.moveTo(cx - iw / 2, top); c.lineTo(cx + iw / 2, top); c.quadraticCurveTo(cx + iw * 0.3, top + dep * 0.6, cx + r() * 20, top + dep); c.quadraticCurveTo(cx - iw * 0.3, top + dep * 0.6, cx - iw / 2, top); c.fill();
      c.fillStyle = css(mix(col, 0xffffff, 0.18), 1); c.fillRect(cx - iw / 2, top - 6, iw, 10);
      const cn = 2 + (r() * 3 | 0); for (let k = 0; k < cn; k++) { const kx = cx - iw / 2 + 14 + k * (iw - 28) / cn, kh = 34 + r() * 52; c.fillStyle = css(mix(col, 0xffffff, 0.3), 1); c.fillRect(kx, top - kh, 12, kh); c.fillRect(kx - 4, top - kh - 6, 20, 7); }
      c.strokeStyle = css(rim, 0.5); c.lineWidth = 2; c.beginPath(); c.moveTo(cx - iw / 2, top); c.lineTo(cx + iw / 2, top); c.stroke();
    }
  },
  olympus: (c, w, h, _r, col, rim) => {
    const base = h - 6; fillGrad(c, h, col);
    for (let i = 0; i < 5; i++) c.fillRect(w * (0.06 + i * 0.012), base - 16 - i * 14, w * (0.88 - i * 0.024), 16);
    const top = base - 90, colH = h * 0.34;
    for (let i = 0; i < 17; i++) { const x = w * 0.15 + i * (w * 0.7 / 16); c.fillRect(x, top - colH, 14, colH); c.fillRect(x - 5, top - colH - 8, 24, 8); }
    c.fillRect(w * 0.13, top - colH - 26, w * 0.74, 18);
    c.beginPath(); c.moveTo(w * 0.12, top - colH - 26); c.lineTo(w * 0.5, top - colH - 130); c.lineTo(w * 0.88, top - colH - 26); c.fill();
    for (const cx of [0.2, 0.8]) { c.beginPath(); c.arc(w * cx, top - colH - 26, w * 0.05, Math.PI, 0); c.fill(); c.fillRect(w * cx - 3, top - colH - 26 - w * 0.05 - 30, 6, 30); }
    c.beginPath(); c.arc(w * 0.5, top - colH - 150, w * 0.07, Math.PI, 0); c.fill();
    c.strokeStyle = css(rim, 0.7); c.lineWidth = 3; c.beginPath(); c.moveTo(w * 0.12, top - colH - 26); c.lineTo(w * 0.5, top - colH - 130); c.lineTo(w * 0.88, top - colH - 26); c.stroke();
    c.fillStyle = css(0xffe49a, 0.5); for (let i = 0; i < 16; i++) c.fillRect(w * 0.16 + i * (w * 0.7 / 16), top - 36, 8, 26); // ventanas doradas lejanas
  },
  arch: (c, w, h, r, col, rim) => {
    fillGrad(c, h, col);
    c.fillRect(0, h - 40, w, 40); c.fillRect(0, h - 90, w, 18);
    for (let i = 0; i < 9; i++) { const x = 20 + i * ((w - 40) / 9); c.fillRect(x, h - 90 - 16, 8, 16); }
    const n = 3;
    for (let i = 0; i < n; i++) {
      const x = 30 + (i + r() * 0.2) * ((w - 60) / n), cw = 34, ch = h * (0.55 + r() * 0.28), aw = 130 + r() * 40;
      c.fillRect(x, h - 90 - ch, cw, ch); c.fillRect(x + aw, h - 90 - ch, cw, ch); c.fillRect(x - 8, h - 90 - ch - 12, cw + 16, 12); c.fillRect(x + aw - 8, h - 90 - ch - 12, cw + 16, 12);
      c.beginPath(); c.arc(x + aw / 2 + cw / 2, h - 90 - ch, aw / 2 + cw / 2, Math.PI, 0); c.lineTo(x + aw + cw / 2 - 8, h - 90 - ch + 24); c.arc(x + aw / 2 + cw / 2, h - 90 - ch + 24, aw / 2 - 8, 0, Math.PI, true); c.fill();
      if (r() < 0.6) { c.fillRect(x + aw / 2 + cw / 2 - 12, h - 90 - 54, 24, 54); c.beginPath(); c.arc(x + aw / 2 + cw / 2, h - 90 - 66, 14, 0, 7); c.fill(); }
    }
    c.strokeStyle = css(rim, 0.5); c.lineWidth = 2; c.beginPath(); c.moveTo(0, h - 90); c.lineTo(w, h - 90); c.stroke();
  },
  columns: (c, w, h, r, col, rim) => {
    fillGrad(c, h, col);
    const n = 3;
    for (let i = 0; i < n; i++) {
      const x = 50 + (i + 0.2 + r() * 0.6) * ((w - 100) / n), cw = 46 + r() * 18, broken = r() < 0.4, ch = h * (broken ? 0.55 : 0.95);
      c.fillRect(x, h - ch, cw, ch); c.fillRect(x - 12, h - 26, cw + 24, 26); if (!broken) c.fillRect(x - 12, 0, cw + 24, 22);
      c.strokeStyle = css(rim, 0.3); c.lineWidth = 2; c.beginPath(); c.moveTo(x + cw, h - ch); c.lineTo(x + cw, h); c.stroke();
    }
  },

  // =================================================================== INFIERNO
  /** Puertas colosales con cadenas: la escala la da que NO quepan en pantalla. */
  hellgate: (c, w, h, r, col, rim) => {
    fillGrad(c, h, col);
    const gw = w * 0.52, gx = (w - gw) / 2, top = h * 0.06;
    c.fillRect(gx - 40, top, 40, h - top);            // jambas
    c.fillRect(gx + gw, top, 40, h - top);
    c.fillRect(gx - 64, top - 34, gw + 128, 34);      // dintel
    c.fillRect(gx, top + 20, gw, h - top - 20);       // hoja
    // remaches y bandas de refuerzo
    c.fillStyle = css(mix(col, 0x000000, 0.45), 1);
    for (let i = 0; i < 6; i++) c.fillRect(gx, top + 60 + i * ((h - top) / 7), gw, 16);
    c.fillStyle = css(rim, 0.55);
    for (let i = 0; i < 6; i++) for (let k = 0; k < 7; k++) { c.beginPath(); c.arc(gx + 30 + k * (gw / 7), top + 68 + i * ((h - top) / 7), 4, 0, 7); c.fill(); }
    // la rendija: lo único encendido de toda la capa
    const slit = c.createLinearGradient(w / 2 - 8, 0, w / 2 + 8, 0);
    slit.addColorStop(0, 'rgba(255,90,30,0)'); slit.addColorStop(0.5, css(rim, 0.85)); slit.addColorStop(1, 'rgba(255,90,30,0)');
    c.fillStyle = slit; c.fillRect(w / 2 - 10, top + 20, 20, h - top - 20);
    void r;
  },
  /** Agujas/torres infernales, cada vez más altas hacia el centro. */
  spires: (c, w, h, r, col, rim) => {
    fillGrad(c, h, col);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const x = 20 + (i + r() * 0.4) * ((w - 40) / n), bw = 40 + r() * 54;
      const th = h * (0.42 + Math.sin((i / (n - 1)) * Math.PI) * 0.46 + r() * 0.08);
      c.beginPath(); c.moveTo(x, h); c.lineTo(x + bw * 0.18, h - th); c.lineTo(x + bw * 0.5, h - th - 40 - r() * 60); c.lineTo(x + bw * 0.82, h - th); c.lineTo(x + bw, h); c.fill();
      if (r() < 0.6) { c.strokeStyle = css(rim, 0.35); c.lineWidth = 2; c.beginPath(); c.moveTo(x + bw * 0.5, h - th); c.lineTo(x + bw * 0.5, h); c.stroke(); }
    }
    c.fillRect(0, h - 18, w, 18);
  },
  /** Cadenas colgantes: cuelgan del borde superior y se pierden abajo. */
  chains: (c, w, h, r, col, rim) => {
    c.strokeStyle = css(col, 0.95); c.fillStyle = css(col, 0.95);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const x = 30 + (i + r() * 0.5) * ((w - 60) / n), len = h * (0.5 + r() * 0.5), link = 20 + r() * 10;
      for (let y = 0; y < len; y += link) {
        const sway = Math.sin(y / 90 + i) * 7;
        c.lineWidth = 5; c.beginPath(); c.ellipse(x + sway, y, 7, link * 0.52, 0, 0, 7); c.stroke();
      }
      if (r() < 0.5) { // gancho / argolla al final
        c.lineWidth = 6; c.beginPath(); c.arc(x + Math.sin(len / 90 + i) * 7, len + 16, 14, 0.2, Math.PI - 0.2); c.stroke();
      }
    }
    c.strokeStyle = css(rim, 0.22); c.lineWidth = 1.5;
    for (let i = 0; i < 3; i++) { const y = r() * h; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + (r() - 0.5) * 30); c.stroke(); }
  },
  /** Ciudadela: bloques apilados, ventanas encendidas al fondo. */
  citadel: (c, w, h, r, col, rim) => {
    fillGrad(c, h, col);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const bw = w * (0.12 + r() * 0.1), x = (i + r() * 0.4) * (w / n), bh = h * (0.4 + r() * 0.5);
      c.fillRect(x, h - bh, bw, bh);
      c.fillRect(x - 8, h - bh - 14, bw + 16, 14);
      // almenas
      for (let k = 0; k * 26 < bw; k++) c.fillRect(x + k * 26, h - bh - 26, 14, 14);
      c.fillStyle = css(rim, 0.45);
      for (let yy = h - bh + 40; yy < h - 40; yy += 56) for (let xx = x + 14; xx < x + bw - 14; xx += 34) if (r() < 0.55) c.fillRect(xx, yy, 9, 16);
      c.fillStyle = css(mix(col, 0x000000, 0.2), 1);
    }
    c.fillRect(0, h - 16, w, 16);
  },
  /** Lluvia de pavesas al fondo: puntos cálidos, muy baratos. */
  emberfall: (c, w, h, r, _col, rim) => {
    for (let i = 0; i < 90; i++) {
      const x = r() * w, y = r() * h, s = 1 + r() * 2.6;
      c.fillStyle = css(rim, 0.18 + r() * 0.45);
      c.beginPath(); c.ellipse(x, y, s, s * (1.6 + r()), 0, 0, 7); c.fill();
    }
  },

  // ===================================================================== VACÍO
  /** Cielo sin horizonte: bandas suaves y un sol que no está en ningún sitio. */
  voidsky: (c, w, h, r, col, rim) => {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, css(mix(col, 0xffffff, 0.35), 1)); g.addColorStop(0.55, css(col, 1)); g.addColorStop(1, css(mix(col, 0xffffff, 0.22), 1));
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 5; i++) { // bandas de luz tendidas, no nubes
      const y = r() * h, hh = 18 + r() * 60;
      const b = c.createLinearGradient(0, y, 0, y + hh);
      b.addColorStop(0, 'rgba(255,255,255,0)'); b.addColorStop(0.5, css(rim, 0.16)); b.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = b; c.fillRect(0, y, w, hh);
    }
    c.fillStyle = css(rim, 0.14); c.beginPath(); c.arc(w * 0.72, h * 0.3, h * 0.26, 0, 7); c.fill();
  },
  /** Ruinas suspendidas: arquitectura rota flotando, con su propia sombra. */
  floatruins: (c, w, h, r, col, rim) => {
    const n = 4;
    for (let i = 0; i < n; i++) {
      const x = 40 + (i + r() * 0.5) * ((w - 80) / n), y = h * (0.15 + r() * 0.55), bw = 90 + r() * 150, bh = 40 + r() * 70;
      c.fillStyle = css(col, 0.95);
      c.fillRect(x, y, bw, bh);
      // base rota en pico
      c.beginPath(); c.moveTo(x, y + bh); c.lineTo(x + bw * 0.3, y + bh + 40 + r() * 50); c.lineTo(x + bw * 0.62, y + bh + 18); c.lineTo(x + bw, y + bh); c.fill();
      // columnas encima
      for (let k = 0; k < 3; k++) { const cx = x + 18 + k * (bw / 3); c.fillRect(cx, y - 44 - r() * 26, 12, 44 + r() * 26); }
      c.strokeStyle = css(rim, 0.35); c.lineWidth = 2; c.strokeRect(x, y, bw, bh);
    }
  },
  /** Geometría imposible: arcos y escaleras que no concuerdan entre sí. */
  impossible: (c, w, h, r, col, rim) => {
    c.strokeStyle = css(col, 0.9); c.lineWidth = 7;
    for (let i = 0; i < 3; i++) {
      const x = w * (0.12 + i * 0.3), y = h * (0.2 + r() * 0.3), s = 120 + r() * 130;
      c.strokeRect(x, y, s, s * 0.72);                               // marco
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + s * 0.4, y - s * 0.3); c.lineTo(x + s * 1.4, y - s * 0.3); c.lineTo(x + s, y); c.stroke();
      // escalera que sube y vuelve al mismo sitio
      c.lineWidth = 4;
      for (let k = 0; k < 6; k++) { const sx = x + k * (s / 6), sy = y + s * 0.72 - k * 10; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + s / 6, sy); c.lineTo(sx + s / 6, sy - 10); c.stroke(); }
      c.lineWidth = 7;
    }
    c.strokeStyle = css(rim, 0.3); c.lineWidth = 2;
    for (let i = 0; i < 4; i++) { const y = r() * h; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  },
  /** Fragmentos flotantes: rombos lentos de distintos tamaños. */
  shards: (c, w, h, r, col, rim) => {
    for (let i = 0; i < 26; i++) {
      const x = r() * w, y = r() * h, s = 8 + r() * 42;
      c.fillStyle = css(r() < 0.4 ? rim : col, 0.25 + r() * 0.5);
      c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s * 0.55, y); c.lineTo(x, y + s); c.lineTo(x - s * 0.55, y); c.fill();
    }
  },

  // ============================================================== ORIGEN ROTO
  /** Grietas de realidad: lo que hay DENTRO no es del mismo mundo. */
  rift: (c, w, h, r, col, rim) => {
    for (let i = 0; i < 4; i++) {
      const x = w * (0.1 + r() * 0.8), y = h * (0.1 + r() * 0.6), len = h * (0.3 + r() * 0.5), wd = 16 + r() * 48;
      c.fillStyle = css(col, 0.95);
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + wd * 0.5, y + len * 0.35); c.lineTo(x + wd * 0.2, y + len); c.lineTo(x - wd * 0.4, y + len * 0.5); c.fill();
      c.strokeStyle = css(rim, 0.8); c.lineWidth = 3;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + wd * 0.5, y + len * 0.35); c.lineTo(x + wd * 0.2, y + len); c.stroke();
    }
  },
  /** Recuerdos: siluetas MUY tenues de los escenarios anteriores. */
  memory: (c, w, h, r, col, rim) => {
    c.globalAlpha = 0.34;
    const which = Math.floor(r() * 4);
    if (which === 0) { for (let i = 0; i < 6; i++) { const x = i * (w / 6); c.fillStyle = css(col, 1); c.fillRect(x + 10, h * (0.3 + r() * 0.3), 60 + r() * 50, h); } }           // ciudad
    else if (which === 1) { for (let i = 0; i < 9; i++) { c.fillStyle = css(col, 1); c.fillRect(w * 0.1 + i * (w * 0.8 / 9), h * 0.35, 16, h * 0.65); } }                              // columnata
    else if (which === 2) { c.fillStyle = css(col, 1); c.beginPath(); c.moveTo(0, h); c.lineTo(w * 0.3, h * 0.2); c.lineTo(w * 0.6, h * 0.6); c.lineTo(w, h * 0.1); c.lineTo(w, h); c.fill(); } // montaña
    else { for (let i = 0; i < 5; i++) { const x = r() * w, y = r() * h * 0.7; c.fillStyle = css(col, 1); c.fillRect(x, y, 70 + r() * 90, 36 + r() * 40); } }                           // ruinas flotantes
    c.strokeStyle = css(rim, 0.3); c.lineWidth = 2; c.beginPath(); c.moveTo(0, h * 0.82); c.lineTo(w, h * 0.82); c.stroke();
    c.globalAlpha = 1;
  },
};

interface LayerInst { def: BgLayer; imgs: Phaser.GameObjects.Image[]; tile?: Phaser.GameObjects.TileSprite; baseY: number[] }
interface Drop { img: Phaser.GameObjects.Image; x: number; y: number; v: number; l: number }

/** Mezcla un número con sectores contiguos: devuelve el "look" suavizado en x (centro de pantalla). */
function blendLook(secs: Sec[], looks: Record<string, SectorLook>, x: number): SectorLook {
  const i = Math.max(0, secs.findIndex((s) => x >= s.x0 && x < s.x1)), s = secs[i], L = looks[s.id], FADE = 420;
  let n = L, t = 0;
  if (x - s.x0 < FADE && i > 0) { n = looks[secs[i - 1].id]; t = 0.5 * (1 - (x - s.x0) / FADE); }
  else if (s.x1 - x < FADE && i < secs.length - 1) { n = looks[secs[i + 1].id]; t = 0.5 * (1 - (s.x1 - x) / FADE); }
  if (t <= 0) return L;
  const lp = (a: number, b: number) => a + (b - a) * t;
  return { ...L, sky: [mix(L.sky[0], n.sky[0], t), mix(L.sky[1], n.sky[1], t), mix(L.sky[2], n.sky[2], t)], rain: lp(L.rain, n.rain), fog: lp(L.fog, n.fog), wind: lp(L.wind, n.wind), light: lp(L.light ?? 1, n.light ?? 1), bolt: L.bolt, boltPower: L.boltPower, fogCol: mix(L.fogCol ?? 0x8a98a8, n.fogCol ?? 0x8a98a8, t) };
}

/**
 * Fondo + clima del nivel. Se actualiza en render (`update`); los eventos de datos (SectorRuntime 'stageFx') llaman a `fx()`.
 */
export class StageBackdrop {
  private stormArt?:StormScenery;
  private olympusArt?:OlympusScenery;
  private stageArt?:PaintedStageScenery;
  private layers: LayerInst[] = [];
  private sky: Phaser.GameObjects.Image;
  private skyTex: string;
  private grounds: { img: Phaser.GameObjects.TileSprite; key: string }[] = [];
  private fogA: Phaser.GameObjects.TileSprite;
  private horizon: Phaser.GameObjects.Image;
  private flash: Phaser.GameObjects.Rectangle;
  private flashFg: Phaser.GameObjects.Rectangle;
  private boltG: Phaser.GameObjects.Graphics;
  private drops: Drop[] = [];
  private splash: Phaser.GameObjects.Image[] = [];
  private t = 0;
  private boltT = 4000;
  private look: SectorLook;
  /** Modificadores de evento (eventos de guion): se aproximan a 0 solos. */
  private stormBoost = 0; private reveal = 0; private rune = 0; private dark = 0;
  private fgs: { img: Phaser.GameObjects.Image; a: number; ph: number }[] = [];
  private objs: Record<string, Phaser.GameObjects.GameObject | undefined> = {};
  private sectorIdx = 0;
  /** Estadística QA. */
  visibleDrops = 0;

  constructor(private scene: Phaser.Scene, private effects: Effects, private theme: StageTheme, private secs: Sec[], private worldW: number, private onThunder: (power: number) => void, stormStreaming?:StormAssetStreamer) {
    this.look = theme.look[secs[0].id];
    const campaignArt = stagePainting(theme.artMode);
    if (paintingReady(campaignArt, scene.textures)) this.stageArt = new PaintedStageScenery(scene, campaignArt, secs, worldW);
    const painted = !!this.stageArt || theme.artMode === 'level2' || (theme.artMode === 'level3' &&
      [...OLYMPUS_BACKDROP_IDS].every(id => scene.textures.exists(OLYMPUS_ASSETS[id].key)));
    const T = theme.tag;
    // --- cielo (degradado vertical, se re-pinta al cambiar de sector)
    this.skyTex = `${T}sky`;
    scene.textures.exists(this.skyTex) && scene.textures.remove(this.skyTex);
    const ct = scene.textures.createCanvas(this.skyTex, 4, 256)!;
    this.sky = scene.add.image(0, 0, this.skyTex).setOrigin(0).setDisplaySize(GAME_W, GAME_H).setScrollFactor(0).setDepth(-120);
    this.paintSky(ct.getContext(), this.look.sky); ct.refresh();
    // --- capas
    if(!painted)for (const d of theme.layers) this.buildLayer(d);
    // --- suelo: una base + capas por estilo con alpha por sector
    const styles = [...new Set(secs.map((s) => theme.look[s.id].ground))];
    for (const k of painted?[]:styles) {
      const key = `${T}ground_${k}`;
      tex(scene, key, 512, 300, (c, w, h) => GROUND[k](wrapCtx(c, w), w, h, rng(k.length * 977 + 13)));
      const ts = scene.add.tileSprite(0, 740, GAME_W, 340, key).setOrigin(0).setScrollFactor(0).setDepth(-6).setAlpha(this.grounds.length ? 0 : 1);
      this.grounds.push({ img: ts, key: k });
    }
    // --- horizonte: velo que funde el cielo con el suelo (evita la franja clara entre las capas y la banda de juego)
    if (!scene.textures.exists(`${T}horizon`)) { const hz = scene.textures.createCanvas(`${T}horizon`, 4, 160)!; const c = hz.getContext(), g = c.createLinearGradient(0, 0, 0, 160); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,1)'); c.fillStyle = g; c.fillRect(0, 0, 4, 160); hz.refresh(); }
    this.horizon = scene.add.image(0, 600, `${T}horizon`).setOrigin(0).setDisplaySize(GAME_W, 150).setScrollFactor(0).setDepth(-8);
    // --- niebla baja (delante del fondo, DETRÁS del juego) + destellos
    tex(scene, `${T}fog`, 512, 160, (c, w, h) => { for (let i = 0; i < 18; i++) { const x = Math.random() * w, y = h * (0.3 + Math.random() * 0.4), rr = 50 + Math.random() * 70; for (const ox of [0, -w, w]) { const g = c.createRadialGradient(x + ox, y, 2, x + ox, y, rr); g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x + ox - rr, y - rr, rr * 2, rr * 2); } } });
    this.fogA = scene.add.tileSprite(0, 600, GAME_W, 200, `${T}fog`).setOrigin(0).setScrollFactor(0).setDepth(-7).setAlpha(0.25);
    this.flash = scene.add.rectangle(0, 0, GAME_W, GAME_H, 0xcfe0ff, 0).setOrigin(0).setScrollFactor(0).setDepth(-5.5).setBlendMode(Phaser.BlendModes.ADD);
    this.flashFg = scene.add.rectangle(0, 0, GAME_W, GAME_H, 0xcfe0ff, 0).setOrigin(0).setScrollFactor(0).setDepth(19500).setBlendMode(Phaser.BlendModes.ADD);
    this.boltG = scene.add.graphics().setScrollFactor(0).setDepth(-119);
    // --- lluvia: pool de trazos (capa trasera y delantera). No hay lluvia si el sector declara rain 0
    const nDrops = quality.level === 'low' ? 60 : quality.level === 'medium' ? 110 : 170;
    if(theme.precipitation==='snow')tex(scene,`${T}drop`,12,12,(c)=>{c.fillStyle='rgba(235,242,255,.85)';c.beginPath();c.ellipse(6,6,2.3,2.8,0,0,Math.PI*2);c.fill();});
    else tex(scene, `${T}drop`, 4, 44, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(200,225,255,0)'); g.addColorStop(1, 'rgba(210,230,255,0.95)'); c.fillStyle = g; c.fillRect(1, 0, 2, h); });
    tex(scene, `${T}splash`, 28, 10, (c, w, h) => { c.strokeStyle = 'rgba(210,230,255,0.9)'; c.lineWidth = 2; c.beginPath(); c.ellipse(w / 2, h / 2, w / 2 - 3, h / 2 - 3, 0, 0, 7); c.stroke(); });
    for (let i = 0; i < nDrops; i++) {
      const l = i % 4 === 0 ? 1 : 0; // 1 = capa delantera (sobre el juego, más tenue y rápida)
      const img = scene.add.image(0, 0, `${T}drop`).setScrollFactor(0).setDepth(l ? 19200 : -4).setAlpha(l ? 0.28 : 0.4).setVisible(false);
      this.drops.push({ img, x: Math.random() * (GAME_W + 400), y: Math.random() * GAME_H, v: (theme.precipitation==='snow'?(l?135:75):(l ? 1500 : 1100)) * (0.85 + Math.random() * 0.3), l });
    }
    for (let i = 0; i < 14; i++) this.splash.push(scene.add.image(0, 0, `${T}splash`).setDepth(8.8).setVisible(false).setAlpha(0.5));
    // --- primer plano
    if(!painted)for (const f of theme.foreground ?? []) this.buildFg(f);
    if(theme.artMode==='level2')this.stormArt=new StormScenery(scene,effects,stormStreaming);
    if(theme.artMode==='level3' && painted)this.olympusArt=new OlympusScenery(scene,secs,worldW);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  private paintSky(c: CanvasRenderingContext2D, s: [number, number, number]): void {
    const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, hex(s[0])); g.addColorStop(0.55, hex(s[1])); g.addColorStop(1, hex(s[2])); c.fillStyle = g; c.fillRect(0, 0, 4, 256);
  }

  // ------------------------------------------------------------ capas
  private styleOf(d: BgLayer, worldXAtScroll: number): string {
    const sec = this.secs.find((s) => worldXAtScroll >= s.x0 && worldXAtScroll < s.x1) ?? this.secs[this.secs.length - 1];
    return d.styles?.[sec.id] ?? d.def ?? 'plain';
  }
  private chunk(d: BgLayer, style: string, v: number): string {
    const key = `${this.theme.tag}${d.id}_${style}_${v}`;
    if (this.scene.textures.exists(key)) return key;
    const W = d.kind === 'olympus' ? 1280 : 640, H = Math.round(d.h / (d.kind === 'olympus' ? 1 : 2));
    const seed = 97 + v * 131 + d.id.length * 17 + style.length * 29 + d.id.charCodeAt(0);
    tex(this.scene, key, W, Math.max(32, H), (c, w, h) => { PAINT[d.kind](c, w, h, rng(seed), d.col, d.rim ?? mix(d.col, 0xffffff, 0.35), style); });
    return key;
  }
  private buildLayer(d: BgLayer): void {
    const inst: LayerInst = { def: d, imgs: [], baseY: [] };
    this.layers.push(inst);
    const depth = d.depth;
    if (d.kind === 'clouds') {
      const key = this.chunk(d, d.def ?? 'plain', 0);
      const ts = this.scene.add.tileSprite(0, d.base - d.h, GAME_W, d.h, key).setOrigin(0).setScrollFactor(0).setDepth(depth).setAlpha(d.alpha ?? 0.6).setTileScale(2, 2);
      inst.tile = ts; return;
    }
    const W = d.kind === 'olympus' ? 1280 : 1280; // ancho mostrado de cada chunk (textura 640 × escala 2; olympus 1280 × 1)
    const sc = d.kind === 'olympus' ? 1 : 2;
    const r = rng(d.id.length * 31 + (d.id.charCodeAt(0) | 0));
    const span = d.f * this.worldW + GAME_W + 300;
    let x = -200, i = 0;
    while (x < span) {
      if (d.gap && r() < d.gap && d.kind !== 'olympus') { x += W * 0.7; i++; continue; }
      const style = this.styleOf(d, d.f > 0 ? (x / d.f) : x);
      if (d.only && !d.only.includes(this.secs.find((s) => (x / d.f) >= s.x0 && (x / d.f) < s.x1)?.id ?? '')) { x += W; i++; continue; }
      const key = this.chunk(d, style, i % 3);
      const img = this.scene.add.image(x, d.base, key).setOrigin(0, 1).setScale(sc).setScrollFactor(d.f, 0).setDepth(depth + i * 0.001).setAlpha(d.alpha ?? 1);
      if (d.kind === 'olympus') img.setX(x);
      inst.imgs.push(img); inst.baseY.push(d.base);
      x += d.kind === 'olympus' ? W * 1.1 : W - 40; i++;
    }
  }

  private buildFg(f: NonNullable<StageTheme['foreground']>[number]): void {
    const T = this.theme.tag, key = `${T}fg_${f.kind}`;
    if (!this.scene.textures.exists(key)) {
      tex(this.scene, key, 220, 520, (c, w, h) => {
        const r = rng(f.kind.length * 71);
        c.fillStyle = '#05060a'; c.strokeStyle = '#05060a'; c.lineCap = 'round';
        if (f.kind === 'trunk') { c.beginPath(); c.moveTo(70, h); c.quadraticCurveTo(90, h * 0.5, 80, 0); c.lineTo(150, 0); c.quadraticCurveTo(160, h * 0.5, 190, h); c.fill(); c.lineWidth = 12; c.beginPath(); c.moveTo(140, 120); c.lineTo(40, 60); c.stroke(); }
        else if (f.kind === 'column') { c.fillRect(70, 0, 90, h); c.fillRect(50, 0, 130, 26); c.fillRect(50, h - 36, 130, 36); }
        else if (f.kind === 'rock') { c.beginPath(); c.moveTo(0, h); c.lineTo(20, h * 0.5); c.lineTo(80, h * 0.32 + r() * 20); c.lineTo(160, h * 0.46); c.lineTo(220, h); c.fill(); }
        else if (f.kind === 'banner') { c.fillRect(100, 0, 8, h * 0.3); c.beginPath(); c.moveTo(108, 10); c.quadraticCurveTo(170, 80, 112, 160); c.quadraticCurveTo(160, 220, 108, 280); c.lineTo(108, 10); c.fill(); }
        else { c.lineWidth = 16; c.beginPath(); c.moveTo(0, 20); c.quadraticCurveTo(110, 60, 210, 10); c.stroke(); for (let i = 0; i < 6; i++) { c.lineWidth = 6; c.beginPath(); c.moveTo(20 + i * 32, 30); c.lineTo(10 + i * 32 + (r() - 0.5) * 20, 90 + r() * 70); c.stroke(); } }
      });
    }
    const sf = f.sf ?? 1.35, hang = f.kind === 'branch' || f.kind === 'banner';
    const img = this.scene.add.image(GAME_W / 2 + sf * (f.x - GAME_W / 2), hang ? -4 : GAME_H + 20, key).setOrigin(0.5, hang ? 0 : 1).setScrollFactor(sf, 0).setDepth(50000).setAlpha(0.88).setScale(f.flip ? -1 : 1, 1);
    if (f.kind === 'trunk' || f.kind === 'column') img.setScale(f.flip ? -0.7 : 0.7, 0.8);
    if (f.kind === 'rock') img.setScale(f.flip ? -0.5 : 0.5, 0.34); // bajo y pegado al borde inferior: nunca tapa la banda de juego
    this.fgs.push({ img, a: 0.88, ph: Math.random() * 6 });
  }

  // ------------------------------------------------------------ eventos de guion
  /** Efectos de escenario por nombre (los pide SectorRuntime action 'stageFx'). */
  fx(name: string, a: Record<string, unknown>): void {
    if(this.stormArt?.event(name,a))return;
    const sc = this.scene, P = this.effects.parts, cam = sc.cameras.main;
    const at = (a.x as number | undefined) ?? (cam.scrollX + GAME_W * 0.5);
    const rn = (x: number, y: number) => Phaser.Math.Between(x, y);
    switch (name) {
      case 'reveal': // el primer gran relámpago ilumina el paisaje: sube brillo de capas y baja la niebla unos segundos
        this.lightning(1.6, GAME_W * 0.62); this.reveal = 1; sc.time.delayedCall(220, () => this.lightning(1.0, GAME_W * 0.3)); break;
      case 'treeStruck': { // un árbol lejano recibe el rayo: destello, chispas y brasas en el horizonte
        const sx = (a.sx as number) ?? 1400; this.lightning(1.2, sx);
        for (let i = 0; i < 18; i++) P.emit({ tex: 'fx_px', x: cam.scrollX + sx, y: 560 + rn(-30, 20), vx: rn(-120, 120), vy: -rn(60, 260), grav: 380, ms: 1400, w: 4, h: 4, s0: 1, s1: 0.3, a0: 1, a1: 0, tint: i % 2 ? 0xffc060 : 0xff7a30, add: true, depth: -20 });
        this.onThunder(0.8); break;
      }
      case 'branchFall': { // una rama enorme cae por delante del jugador (aviso de emboscada): puro ambiente
        const key = `${this.theme.tag}fg_branch`, x = cam.scrollX + (a.sx as number ?? 1100);
        const img = sc.add.image(x, -80, key).setOrigin(0.5, 0).setScale(2.2, 1.6).setTint(0x18140e).setDepth(780).setRotation(-0.2);
        sc.tweens.add({ targets: img, y: 770, rotation: 0.35, duration: 900, ease: 'Quad.easeIn', onComplete: () => { this.effects.dust(img.x, 880, 10, 160); this.effects.shock(img.x, 880, 0.7); img.destroy(); this.onThunder(0.3); } });
        break;
      }
      case 'wallStrike': { // el rayo golpea el muro del cañón: lluvia de roca (visual; los hazards reales son aparte)
        this.lightning(1.3, GAME_W * 0.7);
        for (let i = 0; i < 34; i++) P.emit({ tex: 'fx_px', x: cam.scrollX + GAME_W * 0.7 + rn(-90, 90), y: 220 + rn(-40, 40), vx: rn(-120, 120), vy: rn(40, 260), grav: 900, ms: 1500, w: rn(5, 11), h: rn(5, 11), s0: 1, s1: 0.6, a0: 1, a1: 0, tint: i % 3 ? 0x6a6e78 : 0xb8c0d0, depth: 700 });
        this.onThunder(1.0); break;
      }
      case 'doors': { // puertas del santuario: se abren y dejan pasar luz
        const cx = (a.x as number) ?? at, dw = 150, h = 560;
        const gl = sc.add.image(cx, 600, 'fx_glow').setDisplaySize(40, 500).setTint((a.col as number) ?? 0x9fd8ff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(-3.1);
        if (!this.stageArt?.openDoors(cx)) {
          const L = sc.add.rectangle(cx - dw / 2, 770, dw, h, 0x2a2c30).setOrigin(1, 1).setDepth(-3.2), R = sc.add.rectangle(cx + dw / 2, 770, dw, h, 0x2a2c30).setOrigin(0, 1).setDepth(-3.2);
          sc.tweens.add({ targets: [L], x: cx - dw / 2 - dw, duration: 1800, ease: 'Cubic.easeInOut' }); sc.tweens.add({ targets: [R], x: cx + dw / 2 + dw, duration: 1800, ease: 'Cubic.easeInOut' });
        }
        sc.tweens.add({ targets: gl, alpha: 0.8, displayWidth: 420, duration: 1800 });
        this.effects.shock(cx, 900, 0.8); this.onThunder(0.2); this.objs.doors = gl; break;
      }
      case 'stormUp': this.stormBoost = Math.max(this.stormBoost, (a.k as number) ?? 1); this.lightning(1.0, GAME_W * 0.4); this.onThunder(0.9); break;
      case 'isles': this.stageArt?.shakeIslands(); break;
      case 'monoliths': {
        this.rune = 1;
        if (this.theme.artMode === 'level6') this.stageArt?.shakeIslands();
        this.lightning(0.5, GAME_W * 0.5);
        break;
      }
      case 'thorStorm': this.stormBoost = 2; this.dark = 0.5; this.lightning(1.6, GAME_W * 0.5); this.onThunder(1.2); break;
      // ----- Nivel 3
      case 'cloudsOpen': this.reveal = 1.0; this.flashK(0.22, 1400); break;
      case 'statueFall': { // estatua lejana: cae y se pierde entre las nubes
        if(this.stageArt?.dropStatue(cam.scrollX+(a.sx as number??1300))){this.onThunder(.4);break;}
        if(this.olympusArt){
          this.olympusArt.dropStatue(cam.scrollX,(a.sx as number)??1300,()=>this.onThunder(.25));
          this.onThunder(.4);
          break;
        }
        const key = `${this.theme.tag}fg_column`, x = cam.scrollX * 0.5 + (a.sx as number ?? 1300) * 0.5 + 500;
        if(!sc.textures.exists(key)){this.onThunder(.4);break;}
        const img = sc.add.image(x, 330, key).setScrollFactor(0.5, 0).setScale(0.7).setTint(0x8a90a0).setDepth(-60).setAlpha(0.9);
        sc.tweens.add({ targets: img, y: 1100, rotation: 1.2, alpha: 0, duration: 3200, ease: 'Quad.easeIn', onComplete: () => img.destroy() }); this.onThunder(0.4); break;
      }
      case 'columnBreak': { const cx = at + ((a.dx as number) ?? 0); for (let i = 0; i < 26; i++) P.emit({ tex: 'fx_px', x: cx + rn(-60, 60), y: rn(300, 700), vx: rn(-160, 160), vy: rn(-80, 220), grav: 900, ms: 1500, w: rn(6, 16), h: rn(6, 16), s0: 1, s1: 0.6, a0: 1, a1: 0, tint: i % 2 ? 0xe8e4d8 : 0xa8a49c, depth: 780 }); this.effects.dust(cx, 900, 12, 220); this.effects.shock(cx, 900, 1); this.onThunder(0.5); break; }
      case 'fountain': { const cx = (a.x as number) ?? at; for (let k = 0; k < 4; k++) sc.time.delayedCall(k * 180, () => { for (let i = 0; i < 14; i++) P.emit({ tex: 'fx_px', x: cx + rn(-20, 20), y: 760, vx: rn(-70, 70), vy: -rn(380, 640), grav: 800, ms: 1400, w: 5, h: 5, s0: 1, s1: 0.5, a0: 0.95, a1: 0, tint: i % 2 ? 0x9fe0ff : 0xffe49a, add: true, depth: 790 }); }); this.effects.glow(cx, 740, 420, 900, 0.7, 790); this.objs.fountain = undefined; break; }
      case 'greatStatue': { this.lightning(0.6, GAME_W * 0.4); for (let i = 0; i < 30; i++) P.emit({ tex: 'fx_px', x: cam.scrollX + GAME_W * 0.35 + rn(-120, 120), y: rn(160, 420), vx: rn(-120, 120), vy: rn(40, 300), grav: 900, ms: 2000, w: rn(8, 20), h: rn(8, 20), s0: 1, s1: 0.5, a0: 1, a1: 0, tint: i % 2 ? 0xe8e4d8 : 0xd8c070, depth: 700 }); this.onThunder(0.8); break; }
      case 'templeDetach': { this.olympusArt?.detachIsland(); const l = this.layers.find((q) => q.def.kind === 'isles'); if (l) for (const im of l.imgs.slice(0, 3)) sc.tweens.add({ targets: im, x: im.x - 160, duration: 6000, ease: 'Sine.easeInOut' }); this.flashK(0.25, 700); this.onThunder(0.4); break; }
      case 'palaceDoors': { this.olympusArt?.openDoors(); this.reveal = 0.9; this.flashK(0.22, 900); sc.cameras.main.shake(700, 0.003); this.onThunder(0.7); break; }
      case 'zeusSky': this.stormBoost = (a.k as number) ?? 1.5; this.dark = (a.dark as number) ?? 0.4; this.lightning(1.4, GAME_W * 0.5); this.onThunder(1.2); break;
      case 'lightning': this.lightning((a.power as number) ?? 1, (a.sx as number) ?? Phaser.Math.Between(300, 1600)); break;
      default: break;
    }
  }

  private flashK(a: number, ms: number): void { this.flash.setFillStyle(0xfff0c8).setAlpha(a); this.scene.tweens.add({ targets: this.flash, alpha: 0, duration: ms, ease: 'Cubic.easeOut' }); }

  /** Relámpago: destello cielo/pantalla + zigzag en el cielo. `power` 0.3–1.6. */
  lightning(power: number, sx: number): void {
    if(this.stormArt){power*=comodidad.destellos;this.stormArt.lightning(power);}
    const bolt = this.theme.bolt;
    this.flash.setFillStyle(bolt).setAlpha(Math.min(0.6, 0.26 * power));
    this.flashFg.setFillStyle(bolt).setAlpha(Math.min(0.2, 0.07 * power));
    this.scene.tweens.add({ targets: this.flash, alpha: 0, duration: 340 + 200 * power, ease: 'Cubic.easeOut' });
    this.scene.tweens.add({ targets: this.flashFg, alpha: 0, duration: 120 + 80 * power, ease: 'Cubic.easeOut' });
    const g = this.boltG; g.clear(); g.setAlpha(1);
    let x = sx, y = 0;
    for (const [w, a] of [[10, 0.25], [4, 1]] as const) {
      g.lineStyle(w, bolt, a); g.beginPath(); x = sx; y = 0; g.moveTo(x, y);
      const r = rng(Math.round(sx) + w);
      while (y < 520) { x += (r() - 0.5) * 90; y += 26 + r() * 38; g.lineTo(x, y); }
      g.strokePath();
    }
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 180 + 120 * power, ease: 'Quad.easeIn' });
    if (power >= 0.8) this.scene.time.delayedCall(90, () => this.onThunder(power));
  }

  // ------------------------------------------------------------ update (render)
  update(scrollX: number, dtMs: number, wind: number): void {
    this.stormArt?.update(scrollX,dtMs,wind);
    this.t += dtMs;
    const cx = scrollX + GAME_W / 2, L = this.look = blendLook(this.secs, this.theme.look, cx);
    const k = dtMs / 1000;
    this.stormBoost = Math.max(0, this.stormBoost - k * 0.04); this.reveal = Math.max(0, this.reveal - k * 0.35); this.rune = Math.max(0, this.rune - k * 0.2);
    const lt = (L.light ?? 1) + this.reveal * 0.55 - this.dark * 0.3;
    this.olympusArt?.update(lt,this.dark,dtMs,scrollX);
    this.stageArt?.update(lt,this.dark,dtMs);
    // cielo: se re-pinta sólo cuando el color cambia lo bastante
    const sk = L.sky, key = `${sk[0]}.${sk[1]}.${sk[2]}.${Math.round(this.dark * 10)}`;
    if (key !== (this as unknown as { _sk?: string })._sk) {
      (this as unknown as { _sk?: string })._sk = key;
      const ct = this.scene.textures.get(this.skyTex) as Phaser.Textures.CanvasTexture;
      this.paintSky(ct.getContext(), [mix(sk[0], 0x000000, this.dark * 0.5), mix(sk[1], 0x000000, this.dark * 0.4), mix(sk[2], 0x000000, this.dark * 0.3)]); ct.refresh();
    }
    // capas
    for (const l of this.layers) {
      const d = l.def;
      if (l.tile) { l.tile.tilePositionX = scrollX * d.f + this.t * (d.drift ?? 8) / 1000; l.tile.setAlpha((d.alpha ?? 0.6) * (0.75 + 0.25 * Math.min(1.4, lt))); l.tile.setTint(mix(0x202838, d.col, Math.min(1, 0.5 + lt * 0.5))); continue; }
      const tintK = Math.max(0.35, Math.min(1.5, lt));
      const col = mix(0x000000, 0xffffff, Math.min(1, 0.55 * tintK + (d.kind === 'monoliths' ? this.rune * 0.3 : 0)));
      const bob = d.bob ? Math.sin(this.t / 5200 + d.f * 9) * d.bob : 0;
      for (const [i, im] of l.imgs.entries()) { im.setTint(col); im.y = l.baseY[i] + bob + (d.id.length % 2 ? Math.sin(this.t / 7000 + i) * (d.bob ?? 0) * 0.6 : 0); }
    }
    // suelo: alpha por sector (con transición)
    const sec = this.secs.find((s) => cx >= s.x0 && cx < s.x1) ?? this.secs[this.secs.length - 1];
    this.sectorIdx = this.secs.indexOf(sec);
    for (const [gi, g] of this.grounds.entries()) {
      g.img.tilePositionX = scrollX;
      if (gi === 0) { g.img.setTint(mix(0x000000, 0xffffff, Math.min(1, 0.6 + lt * 0.4))); continue; }
      let a = 0;
      for (const s of this.secs) if (this.theme.look[s.id].ground === g.key) { const f = 420; a = Math.max(a, Math.max(0, Math.min(1, (cx - s.x0 + f) / (2 * f), (s.x1 + f - cx) / (2 * f)))); }
      g.img.setAlpha(a).setTint(mix(0x000000, 0xffffff, Math.min(1, 0.6 + lt * 0.4)));
    }
    this.horizon.setTint(mix(0x000000, L.sky[2], 0.35 * Math.min(1.2, lt)));
    // niebla
    this.fogA.tilePositionX = scrollX * 0.6 + this.t * 0.012;
    this.fogA.setAlpha(Math.max(0, Math.min(0.5, L.fog * (1 - this.reveal * 0.5)))).setTint(L.fogCol ?? 0x8a98a8);
    // relámpagos periódicos
    if (L.bolt && L.bolt[1] > 0) {
      this.boltT -= dtMs * (1 + this.stormBoost * 1.2);
      if (this.boltT <= 0) { this.boltT = Phaser.Math.Between(L.bolt[0], L.bolt[1]); const pw = (L.boltPower ?? 1) * (0.7 + Math.random() * 0.6); this.lightning(pw, Phaser.Math.Between(240, GAME_W - 240)); }
    }
    // lluvia
    const rainK = Math.min(1.4, L.rain + this.stormBoost * 0.25), n = Math.round(this.drops.length * Math.min(1, rainK)), slant = (wind + L.wind) * 0.45;
    let vis = 0;
    for (const [i, d] of this.drops.entries()) {
      if (i >= n) { d.img.setVisible(false); continue; }
      const sample=this.effects.parts.environmentSampler?.(scrollX+d.x,d.y),localK=k*(sample?.timeScale??1);
      d.y += d.v * localK; d.x += (slant+(sample?.windX??0)) * localK * (d.l ? 1.2 : 1);
      if (d.y > GAME_H + 40) { d.y = -50 - Math.random() * 200; d.x = Math.random() * (GAME_W + 500) - 250; }
      if (d.x < -200) d.x += GAME_W + 500; if (d.x > GAME_W + 250) d.x -= GAME_W + 500;
      d.img.setVisible((sample?.rainSuppression??0)<.7).setAlpha(((d.l?.28:.4)+(sample?.electricLight??0)*.4)*(1-(sample?.rainSuppression??0))).setTint((sample?.electricLight??0)>.1?0xbbe6ff:0xffffff).setPosition(d.x, d.y).setRotation(-Math.atan2(slant, d.v)).setScale(d.l ? 1.15 : 0.9, d.l ? 1.1 : 0.8 + rainK * 0.3); vis++;
    }
    this.visibleDrops = vis;
    // salpicaduras en el suelo (sólo con lluvia fuerte)
    const ns = this.theme.precipitation!=='snow'&&rainK > 0.4 ? Math.min(this.splash.length, Math.round(this.splash.length * rainK)) : 0;
    for (const [i, s] of this.splash.entries()) {
      if (i >= ns) { s.setVisible(false); continue; }
      const ph = ((this.t / 420) + i * 0.37) % 1;
      if (ph < 0.05) s.setPosition(scrollX + Math.random() * GAME_W, 790 + Math.random() * 220);
      s.setVisible(true).setScale(0.4 + ph * 1.2).setAlpha(0.5 * (1 - ph));
    }
    // brillo de puertas del santuario / etc.
    for (const f of this.fgs) f.img.setAlpha(f.a * (0.85 + 0.15 * Math.sin(this.t / 900 + f.ph)));
  }

  /** Sector actual (índice) — para QA. */
  get sector(): number { return this.sectorIdx; }
  /** Intensidad de lluvia mostrada ahora (0..1+) — para QA. */
  get rain(): number { return Math.min(1.4, this.look.rain + this.stormBoost * 0.25); }
  react(ev:WorldEvent):void {this.stormArt?.react(ev);}
  get artDebug(){return this.stormArt?.debug;}

  destroy(): void {
    this.stormArt?.destroy();this.stormArt=undefined;
    for (const g of this.grounds) g.img.destroy();
    for (const l of this.layers) { for (const i of l.imgs) i.destroy(); l.tile?.destroy(); }
    for (const d of this.drops) d.img.destroy();
    this.layers = []; this.drops = [];
  }
}
