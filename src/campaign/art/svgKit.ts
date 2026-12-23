// =====================================================================
//  Operación Campaña Legendaria · kit SVG provisional.
//  Primitivas vectoriales deterministas (semilla fija → mismo dibujo en cada
//  arranque) para materiales con volumen: degradados, biseles, juntas,
//  remaches, vetas, óxido. Sin <filter> (caro de rasterizar en Android) ni
//  imágenes incrustadas. Todo se rasteriza UNA vez en el arranque.
// =====================================================================

export type Material = 'iron' | 'concrete' | 'stone' | 'marble' | 'ice' | 'obsidian' | 'wood' | 'void';

/** Generador pseudoaleatorio determinista (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n: number): string => (Math.round(n * 10) / 10).toString();

export function svg(w: number, h: number, defs: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`;
}

export function lin(id: string, stops: [number, string, number?][], x2 = 0, y2 = 1): string {
  return `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops
    .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`)
    .join('')}</linearGradient>`;
}

export function rad(id: string, stops: [number, string, number?][], cx = 0.5, cy = 0.5, r = 0.5): string {
  return `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops
    .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`)
    .join('')}</radialGradient>`;
}

/** Remache con brillo especular y sombra de contacto. */
export function rivet(x: number, y: number, r = 4, base = '#5b6168'): string {
  return `<circle cx="${f(x + 1)}" cy="${f(y + 1.4)}" r="${f(r)}" fill="#000" opacity=".35"/>` +
    `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${base}"/>` +
    `<circle cx="${f(x - r * 0.3)}" cy="${f(y - r * 0.35)}" r="${f(r * 0.4)}" fill="#e8eef2" opacity=".55"/>`;
}

/** Grieta ramificada (trazo oscuro + labio claro). */
export function crack(r: () => number, x: number, y: number, len: number, dark = '#120d0b', lip = '#ffffff', lipA = 0.12): string {
  let d = `M${f(x)} ${f(y)}`, px = x, py = y, branch = '';
  for (let i = 0; i < 5; i++) {
    px += (r() - 0.5) * len * 0.5; py += len * (0.12 + r() * 0.16);
    d += ` L${f(px)} ${f(py)}`;
    if (r() < 0.35) branch += `<path d="M${f(px)} ${f(py)} l${f((r() - 0.5) * len * 0.6)} ${f(len * 0.2)}" stroke="${dark}" stroke-width="1.2" fill="none" opacity=".7"/>`;
  }
  return `<path d="${d}" stroke="${lip}" stroke-opacity="${lipA}" stroke-width="2.6" fill="none" transform="translate(1 1)"/>` +
    `<path d="${d}" stroke="${dark}" stroke-width="1.6" fill="none" opacity=".85"/>` + branch;
}

/** Manchas tonales (suciedad, óxido, humedad) como elipses translúcidas. */
export function stains(r: () => number, w: number, h: number, n: number, cols: string[], aMax = 0.22): string {
  let s = '';
  for (let i = 0; i < n; i++) {
    s += `<ellipse cx="${f(r() * w)}" cy="${f(r() * h)}" rx="${f(8 + r() * 40)}" ry="${f(4 + r() * 18)}" fill="${cols[i % cols.length]}" opacity="${f(0.05 + r() * aMax)}"/>`;
  }
  return s;
}

/** Paleta y acabado por material (cara superior / frontal / línea / brillo). */
export const MAT: Record<Material, { top: [string, string]; front: [string, string]; line: string; hi: string; accent: string }> = {
  iron: { top: ['#6a7178', '#3f454b'], front: ['#3c4249', '#1d2126'], line: '#14171a', hi: '#c9d3db', accent: '#d9a21b' },
  concrete: { top: ['#8b8a83', '#5e5d57'], front: ['#5a5953', '#34332f'], line: '#25241f', hi: '#d6d3c8', accent: '#9a7d3b' },
  stone: { top: ['#8a8072', '#5a5247'], front: ['#5b5246', '#2f2a24'], line: '#211c17', hi: '#e2d6bf', accent: '#5f7a4a' },
  marble: { top: ['#f1ece2', '#cfc7b8'], front: ['#d8d0c1', '#9d9381'], line: '#7d7466', hi: '#ffffff', accent: '#d4a93c' },
  ice: { top: ['#d9f1ff', '#8cc6e6'], front: ['#7fb7d9', '#3d6f93'], line: '#2b5876', hi: '#ffffff', accent: '#bff3ff' },
  obsidian: { top: ['#3a2c2c', '#1a1213'], front: ['#211618', '#0a0607'], line: '#000000', hi: '#7c5a52', accent: '#ff7a2a' },
  wood: { top: ['#8a5e37', '#5c3b20'], front: ['#5d3d22', '#30200f'], line: '#1f140a', hi: '#d9a86a', accent: '#8f8f8f' },
  void: { top: ['#3b3060', '#1b1538'], front: ['#231b45', '#0b0820'], line: '#05030f', hi: '#c7b8ff', accent: '#8ff0ff' },
};
