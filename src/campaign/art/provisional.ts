// =====================================================================
//  Operación Campaña Legendaria · biblioteca SVG PROVISIONAL + contratos.
//
//  Cada recurso tiene un contrato (ID estable, familia, lienzo, pivote,
//  línea de suelo, estados, animación, consumidor, estado artístico). La
//  lógica del juego solo conoce el ID y las dimensiones VIRTUALES del
//  objeto (plataforma, compuerta…), nunca el SVG: el arte definitivo se
//  sustituye declarando un PNG en `finalArt.json` con la misma clave.
//
//  Los módulos de plataforma son TILES horizontales sin costura (256 px):
//  la plataforma de cualquier tamaño se compone con TileSprites.
// =====================================================================
import { crack, lin, MAT, Material, rad, rivet, rng, stains, svg } from './svgKit';

export type ArtStatus = 'svg-provisional' | 'svg-final' | 'raster-final' | 'pending' | 'approved';

export interface ArtContract {
  id: string;
  family: string;
  /** Lienzo maestro en px (= tamaño de la textura). */
  canvas: [number, number];
  /** Pivote en px del lienzo (pies / anclaje). */
  pivot: [number, number];
  /** Fila del lienzo que apoya en el suelo / superficie (px). null = no apoya. */
  groundLine: number | null;
  /** Escala de dibujo: el lienzo se dibuja 1:1 en px de mundo. */
  scale: 1;
  /** tile = se repite horizontalmente; part = pieza animable de un conjunto; sprite = imagen suelta. */
  usage: 'tile' | 'part' | 'sprite';
  states?: string[];
  /** Cómo se anima en el runtime (las animaciones internas SVG/SMIL NO funcionan como textura de Phaser). */
  animation?: string;
  sockets?: Record<string, [number, number]>;
  material?: Material | 'water' | 'energy';
  consumer: string;
  status: ArtStatus;
  /** Nota para quien produzca el arte definitivo. */
  brief: string;
  /** Nivel y sector donde se usa (inventario por sector para Codex). */
  level?: number; sector?: string;
  /** Dimensiones VIRTUALES del objeto en el mundo (px a escala 1, referencia H = 333.55 px de Kiba). */
  virtual?: [number, number];
  /**
   * Forma del recurso definitivo esperado. 'single' = una imagen; 'sequence' = fotogramas con duración
   * (mismo lienzo y pivote en todos); 'parts' = piezas articuladas con sus sockets; 'states' = una imagen por estado.
   */
  final?: 'single' | 'sequence' | 'parts' | 'states';
  /** Para 'sequence': fotogramas mínimos esperados y duración de cada uno (ms). */
  frames?: { min: number; ms: number };
  /** Para 'parts': piezas que componen el conjunto (cada una con su pivote = socket del padre). */
  parts?: string[];
}

interface Entry { contract: ArtContract; draw: () => string }
const LIB: Record<string, Entry> = {};
const add = (c: Omit<ArtContract, 'scale' | 'status'> & { status?: ArtStatus }, draw: () => string): void => {
  LIB[c.id] = { contract: { scale: 1, status: 'svg-provisional', ...c }, draw };
};

// ---------------------------------------------------------------- plataformas
const TW = 256;

function topTile(m: Material): string {
  const P = MAT[m], r = rng(m.length * 977 + 13), H = 128;
  const defs = lin('g', [[0, P.top[0]], [1, P.top[1]]]) + lin('lip', [[0, P.hi, 0.55], [1, P.hi, 0]]);
  let b = `<rect width="${TW}" height="${H}" fill="url(#g)"/>`;
  if (m === 'iron') {
    // chapa estriada: rombos en relieve en filas alternas
    for (let y = 10; y < H; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < TW; x += 16)
      b += `<path d="M${x + 2} ${y} l6 -3 l6 3 l-6 3z" fill="${P.hi}" opacity=".18"/><path d="M${x + 2} ${y} l6 3 l6 -3" stroke="#000" stroke-opacity=".25" fill="none"/>`;
    b += `<rect x="0" y="0" width="${TW}" height="3" fill="${P.hi}" opacity=".4"/>`;
    for (const x of [0, 128]) b += `<rect x="${x}" y="0" width="2" height="${H}" fill="#000" opacity=".45"/>` + rivet(x + 10, 12, 3.4) + rivet(x + 10, H - 12, 3.4) + rivet(x + 118, 12, 3.4) + rivet(x + 118, H - 12, 3.4);
    b += stains(r, TW, H, 10, ['#7a3e1c', '#2a1d12', '#000'], 0.18);
  } else if (m === 'concrete' || m === 'stone') {
    // losas con junta y desgaste en las aristas
    const rows = [0, 64];
    for (const y of rows) {
      const off = y ? 64 : 0;
      for (let x = -off; x < TW; x += 128) {
        b += `<rect x="${x + 3}" y="${y + 3}" width="122" height="58" rx="5" fill="${P.top[0]}" opacity=".55"/>`;
        b += `<rect x="${x + 3}" y="${y + 3}" width="122" height="3" fill="${P.hi}" opacity=".22"/>`;
      }
      b += `<rect x="0" y="${y}" width="${TW}" height="3" fill="${P.line}" opacity=".7"/>`;
    }
    for (const x of [0, 128]) b += `<rect x="${x}" y="0" width="3" height="64" fill="${P.line}" opacity=".6"/>`;
    for (const x of [64, 192]) b += `<rect x="${x}" y="64" width="3" height="64" fill="${P.line}" opacity=".6"/>`;
    b += crack(r, 40 + r() * 60, 10, 26, P.line) + crack(r, 150 + r() * 60, 70, 22, P.line);
    b += stains(r, TW, H, 12, m === 'stone' ? ['#3d5a2c', '#20180f'] : ['#2b2b26', '#6a6455'], 0.2);
  } else if (m === 'marble') {
    for (const x of [0, 128]) b += `<rect x="${x}" y="0" width="2" height="${H}" fill="${P.line}" opacity=".5"/>`;
    for (let i = 0; i < 7; i++) {
      const y = r() * H, x = 10 + r() * 230;
      b += `<path d="M${x} ${y} q ${20 + r() * 30} ${(r() - 0.5) * 30} ${50 + r() * 40} ${(r() - 0.5) * 20}" stroke="#a69a86" stroke-width="${1 + r() * 1.4}" fill="none" opacity=".55"/>`;
    }
    b += `<rect y="0" width="${TW}" height="6" fill="${P.accent}" opacity=".85"/><rect y="6" width="${TW}" height="2" fill="#7a5a14" opacity=".6"/>`;
  } else if (m === 'ice') {
    for (let i = 0; i < 9; i++) {
      const x = 12 + i * 27 + r() * 8;
      b += `<path d="M${x} ${r() * 20} L${x + 18 + r() * 16} ${50 + r() * 40} L${x - 6} ${H}" stroke="#ffffff" stroke-opacity=".45" stroke-width="1.4" fill="none"/>`;
    }
    b += `<rect width="${TW}" height="10" fill="url(#lip)"/>` + stains(r, TW, H, 8, ['#ffffff', '#4f9dc4'], 0.25);
  } else if (m === 'obsidian') {
    for (let i = 0; i < 6; i++) b += crack(r, 20 + i * 40 + r() * 10, 6 + r() * 40, 24, '#ff6a1a', '#ffd08a', 0.35);
    b += stains(r, TW, H, 10, ['#5a1a10', '#000'], 0.3);
  } else if (m === 'wood') {
    for (let y = 0; y < H; y += 32) {
      b += `<rect y="${y}" width="${TW}" height="2" fill="${P.line}" opacity=".9"/>`;
      for (let k = 0; k < 4; k++) b += `<path d="M0 ${y + 8 + k * 6} Q 64 ${y + 6 + k * 6 + (r() - 0.5) * 6} 128 ${y + 8 + k * 6} T 256 ${y + 8 + k * 6}" stroke="${P.line}" stroke-opacity=".25" fill="none"/>`;
      for (const x of [24, 152]) b += rivet(x, y + 16, 2.4, '#7d7d7d');
    }
  } else {
    for (let i = 0; i < 14; i++) b += `<circle cx="${r() * TW}" cy="${r() * H}" r="${0.8 + r() * 2}" fill="${P.accent}" opacity="${0.3 + r() * 0.6}"/>`;
    b += `<rect width="${TW}" height="4" fill="${P.accent}" opacity=".7"/>`;
  }
  return svg(TW, H, defs, b);
}

function frontTile(m: Material): string {
  const P = MAT[m], r = rng(m.length * 311 + 7), H = 96;
  const defs = lin('g', [[0, P.front[0]], [1, P.front[1]]]) + lin('ao', [[0, '#000', 0], [1, '#000', 0.45]]);
  let b = `<rect width="${TW}" height="${H}" fill="url(#g)"/>`;
  b += `<rect width="${TW}" height="5" fill="${P.hi}" opacity=".45"/><rect y="5" width="${TW}" height="3" fill="#000" opacity=".35"/>`;
  if (m === 'iron') {
    b += `<rect y="${H - 18}" width="${TW}" height="18" fill="#000" opacity=".25"/>`;
    for (let x = 0; x < TW; x += 32) b += `<path d="M${x} 10 l16 0 l-16 16z" fill="${P.accent}" opacity=".75"/>`; // franja de peligro
    for (let x = 16; x < TW; x += 32) b += rivet(x, 40, 3.6) + rivet(x, 70, 3.6);
    b += stains(r, TW, H, 9, ['#8a4a1f', '#3b2414'], 0.3);
  } else if (m === 'wood') {
    for (let x = 0; x < TW; x += 64) b += `<rect x="${x}" y="8" width="3" height="${H}" fill="${P.line}"/>` + rivet(x + 32, 30, 3, '#888') + rivet(x + 32, 64, 3, '#888');
  } else if (m === 'marble') {
    for (let x = 0; x < TW; x += 64) b += `<rect x="${x + 8}" y="18" width="48" height="${H - 32}" rx="4" fill="${P.hi}" opacity=".18"/><rect x="${x + 8}" y="18" width="48" height="2" fill="${P.accent}"/>`;
    b += `<rect y="${H - 10}" width="${TW}" height="4" fill="${P.accent}" opacity=".8"/>`;
  } else if (m === 'ice') {
    for (let x = 0; x < TW; x += 18) b += `<path d="M${x} 8 l9 ${20 + r() * 30} l9 -${20 + r() * 30}z" fill="#ffffff" opacity=".22"/>`;
  } else if (m === 'void') {
    b += `<rect y="40" width="${TW}" height="2" fill="${P.accent}" opacity=".6"/>`;
    for (let x = 0; x < TW; x += 32) b += `<path d="M${x + 6} 60 l10 -12 l10 12 l-10 12z" fill="none" stroke="${P.accent}" stroke-opacity=".55"/>`;
  } else {
    for (const x of [0, 85, 170]) b += `<rect x="${x}" y="8" width="3" height="${H}" fill="${P.line}" opacity=".6"/>`;
    b += `<rect y="50" width="${TW}" height="3" fill="${P.line}" opacity=".55"/>` + crack(r, 60, 12, 20, P.line) + crack(r, 200, 54, 16, P.line);
    if (m === 'obsidian') b += crack(r, 130, 14, 28, '#ff6a1a', '#ffd08a', 0.4);
    b += stains(r, TW, H, 8, ['#000', P.accent], 0.18);
  }
  b += `<rect width="${TW}" height="${H}" fill="url(#ao)"/>`;
  return svg(TW, H, defs, b);
}

for (const m of ['iron', 'concrete', 'stone', 'marble', 'ice', 'obsidian', 'wood', 'void'] as Material[]) {
  add({ id: `plat_top_${m}`, family: 'platform', canvas: [TW, 128], pivot: [0, 0], groundLine: null, usage: 'tile', material: m,
    animation: 'estática; se repite en X (TileSprite)', consumer: 'campaign/Platforms', brief: `cara superior de ${m}, tile horizontal sin costura de 256 px` }, () => topTile(m));
  add({ id: `plat_front_${m}`, family: 'platform', canvas: [TW, 96], pivot: [0, 0], groundLine: null, usage: 'tile', material: m,
    animation: 'estática; se repite en X y se recorta en Y', consumer: 'campaign/Platforms', brief: `cara frontal de ${m} con bisel superior y oclusión inferior` }, () => frontTile(m));
}

// ---------------------------------------------------------------- compuerta (marco + hoja que sube)
add({ id: 'sluice_frame', family: 'gate', canvas: [380, 640], pivot: [190, 630], groundLine: 630, usage: 'part', material: 'concrete',
  states: ['estático'], sockets: { panelTop: [190, 96], chainL: [118, 70], chainR: [262, 70] },
  consumer: 'campaign/Gate', brief: 'marco de compuerta hidráulica de hormigón con vigas, engranaje y cadenas' }, () => {
  const r = rng(91);
  const defs = lin('c', [[0, '#7d7c74'], [1, '#45443f']], 1, 0) + lin('b', [[0, '#4a5057'], [1, '#22262b']]) + rad('gear', [[0, '#8f979e'], [0.7, '#50575e'], [1, '#2a2e33']]);
  let b = '';
  for (const x of [8, 318]) {
    b += `<rect x="${x}" y="70" width="54" height="562" fill="url(#c)"/><rect x="${x}" y="70" width="6" height="562" fill="#d9d5c9" opacity=".25"/>`;
    for (let y = 110; y < 620; y += 64) b += `<rect x="${x}" y="${y}" width="54" height="3" fill="#25241f" opacity=".6"/>`;
    b += crack(r, x + 20, 200 + r() * 200, 30, '#25241f') + stains(r, 54, 560, 6, ['#2c3a24', '#000'], 0.25).replace(/cx="/g, `transform="translate(${x} 70)" cx="`);
    b += `<rect x="${x + 44}" y="96" width="10" height="530" fill="#1a1d20"/>`; // guía de la hoja
  }
  b += `<rect x="0" y="24" width="380" height="58" fill="url(#b)"/><rect x="0" y="24" width="380" height="4" fill="#c9d3db" opacity=".45"/>`;
  for (let x = 20; x < 380; x += 40) b += rivet(x, 40, 3.6) + rivet(x, 68, 3.6);
  for (let k = 0; k < 12; k++) b += `<rect x="186" y="6" width="8" height="12" fill="#50575e" transform="rotate(${k * 30} 190 48)"/>`;
  b += `<circle cx="190" cy="48" r="32" fill="url(#gear)"/><circle cx="190" cy="48" r="9" fill="#1a1d20"/>` + rivet(190, 48, 4);
  for (const x of [118, 262]) for (let y = 82; y < 120; y += 10) b += `<rect x="${x - 4}" y="${y}" width="8" height="9" rx="3" fill="none" stroke="#8d949b" stroke-width="2.4"/>`;
  b += `<rect x="62" y="622" width="256" height="12" fill="#1c1b18"/>`;
  return svg(380, 640, defs, b);
});
add({ id: 'sluice_panel', family: 'gate', canvas: [256, 540], pivot: [128, 540], groundLine: 540, usage: 'part', material: 'iron',
  states: ['cerrada', 'abriendo', 'abierta'], animation: 'el runtime la desplaza en Y (tween); se recorta con máscara al subir',
  consumer: 'campaign/Gate', brief: 'hoja de acero remachada de compuerta, con travesaños, óxido y marcas de agua' }, () => {
  const r = rng(17);
  const defs = lin('p', [[0, '#5d646b'], [0.5, '#474d54'], [1, '#2c3136']], 1, 0) + lin('wet', [[0, '#1d3b33', 0], [1, '#1d3b33', 0.55]]);
  let b = `<rect width="256" height="540" fill="url(#p)"/>`;
  for (let y = 60; y < 540; y += 120) b += `<rect y="${y}" width="256" height="22" fill="#3a4046"/><rect y="${y}" width="256" height="3" fill="#c9d3db" opacity=".35"/>` + [16, 64, 112, 160, 208, 240].map((x) => rivet(x, y + 11, 3.4)).join('');
  for (const x of [0, 128]) b += `<rect x="${x}" width="3" height="540" fill="#16191c" opacity=".6"/>`;
  b += `<rect y="300" width="256" height="240" fill="url(#wet)"/>` + stains(r, 256, 540, 18, ['#8a4a1f', '#5a2c12', '#26332b'], 0.3);
  for (let x = 0; x < 256; x += 32) b += `<path d="M${x} 8 l16 0 l-16 18z" fill="#d9a21b" opacity=".8"/>`;
  return svg(256, 540, defs, b);
});

// ---------------------------------------------------------------- válvula (base + volante que gira + piloto)
add({ id: 'valve_base', family: 'mechanism', canvas: [170, 230], pivot: [85, 224], groundLine: 224, usage: 'part', material: 'iron',
  sockets: { wheel: [85, 70], lamp: [85, 150] }, consumer: 'campaign/Mechanism(valve)', brief: 'columna de tubería con brida, manómetro y piloto' }, () => {
  const defs = lin('t', [[0, '#3a4148'], [0.45, '#7b848c'], [1, '#262b30']], 1, 0) + rad('dial', [[0, '#f2efe4'], [1, '#b9b3a2']]);
  let b = `<ellipse cx="85" cy="222" rx="70" ry="10" fill="#000" opacity=".4"/>`;
  b += `<rect x="58" y="60" width="54" height="162" fill="url(#t)"/><rect x="40" y="196" width="90" height="26" rx="4" fill="url(#t)"/>`;
  b += `<rect x="46" y="96" width="78" height="16" rx="3" fill="url(#t)"/>` + [52, 118].map((x) => rivet(x, 104, 3)).join('');
  b += `<rect x="0" y="120" width="60" height="30" fill="url(#t)" transform="rotate(0)"/><rect x="0" y="116" width="8" height="38" fill="#2a2f34"/>`;
  b += `<circle cx="85" cy="150" r="17" fill="#1a1d20"/><circle cx="85" cy="150" r="13" fill="url(#dial)"/><path d="M85 150 l8 -6" stroke="#b01e1e" stroke-width="2"/>`;
  return svg(170, 230, defs, b);
});
add({ id: 'valve_wheel', family: 'mechanism', canvas: [150, 150], pivot: [75, 75], groundLine: null, usage: 'part', material: 'iron',
  states: ['cerrada', 'abierta'], animation: 'el runtime la rota alrededor del pivote', consumer: 'campaign/Mechanism(valve)', brief: 'volante rojo de válvula con 5 radios' }, () => {
  const defs = rad('w', [[0, '#e0503a'], [0.75, '#a3261a'], [1, '#5d140c']]);
  let b = `<circle cx="77" cy="79" r="64" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="16"/><circle cx="75" cy="75" r="64" fill="none" stroke="url(#w)" stroke-width="15"/>`;
  b += `<circle cx="75" cy="75" r="64" fill="none" stroke="#ffb3a1" stroke-opacity=".35" stroke-width="2" stroke-dasharray="40 60"/>`;
  for (let k = 0; k < 5; k++) b += `<rect x="70" y="14" width="10" height="62" rx="4" fill="#8e2216" transform="rotate(${k * 72} 75 75)"/>`;
  b += `<circle cx="75" cy="75" r="16" fill="#5d646b"/>` + rivet(75, 75, 6, '#8d949b');
  return svg(150, 150, defs, b);
});
for (const on of [false, true]) add({ id: `lamp_${on ? 'on' : 'off'}`, family: 'mechanism', canvas: [56, 56], pivot: [28, 28], groundLine: null, usage: 'part', material: 'energy',
  states: [on ? 'encendido' : 'apagado'], consumer: 'campaign/Mechanism', brief: `piloto de estado ${on ? 'verde encendido con halo' : 'apagado (vidrio oscuro)'}` }, () =>
  svg(56, 56, rad('l', on ? [[0, '#e9ffd8'], [0.4, '#5dff6a'], [1, '#0f6b1e', 0]] : [[0, '#5a2a22'], [0.7, '#2a1512'], [1, '#100808']]),
    `${on ? '<circle cx="28" cy="28" r="27" fill="url(#l)"/>' : ''}<circle cx="28" cy="28" r="12" fill="${on ? '#b8ffb0' : 'url(#l)'}" stroke="#1a1d20" stroke-width="4"/><circle cx="24" cy="24" r="3" fill="#fff" opacity=".6"/>`));

// ---------------------------------------------------------------- palanca (base + mango que bascula)
add({ id: 'lever_base', family: 'mechanism', canvas: [150, 120], pivot: [75, 116], groundLine: 116, usage: 'part', material: 'iron',
  sockets: { hinge: [75, 54] }, consumer: 'campaign/Mechanism(lever)', brief: 'caja de palanca industrial con ranura y placas ON/OFF' }, () => {
  const defs = lin('k', [[0, '#5d646b'], [1, '#262b30']]);
  let b = `<ellipse cx="75" cy="114" rx="66" ry="8" fill="#000" opacity=".4"/><rect x="18" y="40" width="114" height="76" rx="6" fill="url(#k)"/>`;
  b += `<rect x="18" y="40" width="114" height="4" fill="#c9d3db" opacity=".4"/><rect x="66" y="48" width="18" height="40" rx="6" fill="#111"/>`;
  b += `<rect x="26" y="92" width="34" height="16" fill="#7a1a12"/><rect x="90" y="92" width="34" height="16" fill="#1f6b2a"/>` + [26, 124].map((x) => rivet(x, 52, 3)).join('');
  return svg(150, 120, defs, b);
});
add({ id: 'lever_handle', family: 'mechanism', canvas: [40, 150], pivot: [20, 140], groundLine: null, usage: 'part', material: 'iron',
  states: ['izquierda', 'derecha'], animation: 'el runtime la rota ±35° alrededor del pivote', consumer: 'campaign/Mechanism(lever)', brief: 'mango de palanca con empuñadura de goma amarilla' }, () =>
  svg(40, 150, lin('h', [[0, '#8d949b'], [1, '#3a4046']], 1, 0), `<rect x="15" y="30" width="10" height="114" fill="url(#h)"/><rect x="6" y="4" width="28" height="40" rx="12" fill="#d9a21b"/><rect x="9" y="8" width="6" height="30" rx="3" fill="#fff3c4" opacity=".5"/><circle cx="20" cy="140" r="8" fill="#3a4046"/>`));

// ---------------------------------------------------------------- agua del alcantarillado (tile + espuma)
add({ id: 'water_sewer', family: 'water', canvas: [TW, 128], pivot: [0, 0], groundLine: null, usage: 'tile', material: 'water',
  animation: 'desplazamiento de tilePosition (corriente) + nivel vertical por tween', consumer: 'campaign/WaterChannel', brief: 'agua turbia verde oscura con ondas, reflejos y desperdicios, semitransparente' }, () => {
  const r = rng(5);
  const defs = lin('w', [[0, '#3f6a5a', 0.92], [1, '#10241d', 0.97]]);
  let b = `<rect width="${TW}" height="128" fill="url(#w)"/>`;
  for (let i = 0; i < 16; i++) { const y = 8 + r() * 116, x = r() * 220; b += `<path d="M${x} ${y} q 10 -4 20 0 t 20 0" stroke="#bfe8d2" stroke-opacity="${0.15 + r() * 0.3}" stroke-width="1.6" fill="none"/>`; }
  for (let i = 0; i < 5; i++) b += `<rect x="${20 + r() * 210}" y="${20 + r() * 90}" width="${6 + r() * 14}" height="${3 + r() * 4}" fill="#5c4a30" opacity=".7" transform="rotate(${r() * 40 - 20})"/>`;
  return svg(TW, 128, defs, b);
});
add({ id: 'water_foam', family: 'water', canvas: [TW, 40], pivot: [0, 20], groundLine: null, usage: 'tile', material: 'water',
  animation: 'desplazamiento de tilePosition más rápido que el agua', consumer: 'campaign/WaterChannel', brief: 'línea de espuma y salpicadura en el borde del canal' }, () => {
  const r = rng(77); let b = '';
  for (let i = 0; i < 26; i++) b += `<ellipse cx="${(i * 10 + r() * 6) % TW}" cy="${16 + r() * 10}" rx="${6 + r() * 10}" ry="${2 + r() * 4}" fill="#e6fff2" opacity="${0.35 + r() * 0.4}"/>`;
  return svg(TW, 40, '', b);
});

// ---------------------------------------------------------------- barandilla de pasarela (vista lateral, sobre el borde)
add({ id: 'rail_iron', family: 'platform', canvas: [40, 150], pivot: [20, 146], groundLine: 146, usage: 'sprite', material: 'iron',
  consumer: 'campaign/Platforms(rail)', brief: 'poste y barandilla de seguridad de pasarela industrial (rojo desgastado)' }, () =>
  svg(40, 150, lin('r', [[0, '#c0392b'], [1, '#6e1c14']], 1, 0),
    `<rect x="14" y="6" width="12" height="140" fill="url(#r)"/><rect x="2" y="6" width="36" height="12" rx="4" fill="url(#r)"/><rect x="2" y="70" width="36" height="9" rx="3" fill="url(#r)"/>` +
    `<rect x="16" y="8" width="3" height="136" fill="#ffb3a1" opacity=".4"/>` + rivet(20, 128, 3) + `<rect x="8" y="140" width="24" height="8" fill="#2a2f34"/>`));

// ---------------------------------------------------------------- losa de pista neutra (los diales objetivo los dibuja el runtime)
add({ id: 'hint_plate', family: 'hint', canvas: [260, 150], pivot: [130, 150], groundLine: 150, usage: 'sprite', material: 'stone', final: 'single',
  consumer: 'campaign/Puzzle(hint.targets)', brief: 'losa de piedra grabada con marco; el runtime dibuja encima la orientación correcta de cada pieza del acertijo' }, () =>
  svg(260, 150, lin('hp', [[0, '#5a5448'], [1, '#2a2620']]), `<rect x="6" y="6" width="248" height="108" rx="8" fill="url(#hp)" stroke="#14110c" stroke-width="5"/><rect x="16" y="16" width="228" height="88" rx="4" fill="none" stroke="#d4a93c" stroke-width="2" opacity=".6"/><rect x="124" y="112" width="12" height="38" fill="#2a2620"/>`));

// ---------------------------------------------------------------- placa de pista del contrapeso (N4, lava): orden I → II → ascensor
add({ id: 'hint_counterweight', family: 'hint', level: 4, sector: 'lava-ascendente', canvas: [260, 150], pivot: [130, 150], groundLine: 150, usage: 'sprite', material: 'obsidian',
  states: ['apagada', 'I', 'I y II'], sockets: { lampA: [58, 46], lampB: [118, 46] }, consumer: 'campaign/Puzzle(l4a_counterweight)', final: 'states',
  brief: 'losa infernal grabada: palanca I, luego II, y el contrapeso sube la plataforma (glifos, sin texto)' }, () => {
  const defs = lin('pl', [[0, '#3a2626'], [1, '#170d0d']]);
  let b = `<rect x="6" y="6" width="248" height="108" rx="6" fill="url(#pl)" stroke="#000" stroke-width="4"/><rect x="124" y="112" width="12" height="38" fill="#170d0d"/>`;
  b += `<text x="58" y="96" font-family="Georgia,serif" font-size="30" fill="#ff9a4a" text-anchor="middle">I</text><text x="118" y="96" font-family="Georgia,serif" font-size="30" fill="#ff9a4a" text-anchor="middle">II</text>`;
  b += `<path d="M150 70 h26 l-8 -8 m8 8 l-8 8" stroke="#e8d0b0" stroke-width="4" fill="none"/><rect x="190" y="64" width="44" height="12" fill="#5a4038"/><path d="M212 64 v-30 m-8 8 l8 -8 l8 8" stroke="#ffb060" stroke-width="4" fill="none"/>`;
  return svg(260, 150, defs, b);
});

// ---------------------------------------------------------------- placa de pista (acertijo legible sin texto)
add({ id: 'hint_sluice', family: 'hint', canvas: [260, 150], pivot: [130, 150], groundLine: 150, usage: 'sprite', material: 'iron',
  states: ['apagada', 'una válvula', 'dos válvulas'], animation: 'los pilotos se superponen en runtime', sockets: { lampA: [58, 46], lampB: [118, 46] },
  consumer: 'campaign/Puzzle(sewer_sluice)', brief: 'placa de servicio: dos válvulas → canal vacío → compuerta abierta (pictogramas)' }, () => {
  const defs = lin('pl', [[0, '#4d555c'], [1, '#2a2f34']]);
  let b = `<rect x="6" y="6" width="248" height="108" rx="8" fill="url(#pl)" stroke="#16191c" stroke-width="4"/>`;
  b += `<rect x="124" y="112" width="12" height="38" fill="#2a2f34"/>`;
  for (const x of [58, 118]) b += `<circle cx="${x}" cy="76" r="18" fill="none" stroke="#e0503a" stroke-width="5"/><path d="M${x - 18} 76 h36 M${x} 58 v36" stroke="#e0503a" stroke-width="3"/>`;
  b += `<path d="M150 70 h26 l-8 -8 m8 8 l-8 8" stroke="#e8e2cf" stroke-width="4" fill="none"/>`;
  b += `<rect x="190" y="42" width="44" height="58" fill="#1a1d20"/><rect x="194" y="46" width="36" height="22" fill="#6b737a"/><path d="M196 96 q 8 -6 16 0 t 16 0" stroke="#7fd0b0" stroke-width="3" fill="none"/>`;
  return svg(260, 150, defs, b);
});

// ---------------------------------------------------------------- hueco del ascensor industrial (N1 §13)
add({ id: 'shaft_wall', family: 'elevator', canvas: [256, 256], pivot: [0, 0], groundLine: null, usage: 'tile', material: 'concrete',
  animation: 'tile en X e Y; el runtime desplaza tilePositionY para simular la subida', consumer: 'campaign/ElevatorRide',
  brief: 'pared de hueco de ascensor: hormigón con vigas de acero verticales, conductos, cables y franjas de aviso; sin costura en ambos ejes' }, () => {
  const r = rng(404);
  const defs = lin('cw', [[0, '#55544f'], [0.5, '#6b6a63'], [1, '#4a4944']], 1, 0) + lin('beam', [[0, '#2d3238'], [0.5, '#59616a'], [1, '#22262b']], 1, 0);
  let b = `<rect width="256" height="256" fill="url(#cw)"/>`;
  for (const y of [0, 128]) b += `<rect y="${y}" width="256" height="3" fill="#25241f" opacity=".7"/>`;
  for (const x of [64, 192]) b += `<rect x="${x}" y="0" width="2" height="256" fill="#25241f" opacity=".45"/>`;
  b += `<rect x="18" y="0" width="34" height="256" fill="url(#beam)"/><rect x="204" y="0" width="34" height="256" fill="url(#beam)"/>`;
  for (const x of [18, 204]) for (let y = 16; y < 256; y += 32) b += rivet(x + 6, y, 2.6) + rivet(x + 28, y, 2.6);
  b += `<rect x="112" y="0" width="10" height="256" fill="#1c1f22"/><rect x="126" y="0" width="6" height="256" fill="#2b2f33"/><rect x="113" y="0" width="2" height="256" fill="#8d949b" opacity=".4"/>`;
  for (let y = 40; y < 256; y += 128) b += `<rect x="98" y="${y}" width="38" height="18" rx="3" fill="#3a4046"/>` + rivet(104, y + 9, 2.4) + rivet(130, y + 9, 2.4);
  b += stains(r, 256, 256, 14, ['#2c3a24', '#000', '#7a3e1c'], 0.2) + crack(r, 160, 60, 26, '#25241f') + crack(r, 80, 170, 22, '#25241f');
  return svg(256, 256, defs, b);
});
add({ id: 'shaft_floor', family: 'elevator', canvas: [256, 150], pivot: [0, 0], groundLine: 0, usage: 'tile', material: 'concrete',
  animation: 'tile en X; baja por la pantalla al cruzar un piso', consumer: 'campaign/ElevatorRide',
  brief: 'canto de forjado que cruza el hueco: losa de hormigón con viga I, rejilla de acceso iluminada y franja de peligro' }, () => {
  const defs = lin('s', [[0, '#6c6b64'], [1, '#3b3a35']]) + lin('i', [[0, '#3c4249'], [1, '#1d2126']]) + lin('glow', [[0, '#ffcf7a', 0.55], [1, '#ffcf7a', 0]]);
  let b = `<rect width="256" height="64" fill="url(#s)"/><rect width="256" height="4" fill="#d6d3c8" opacity=".35"/>`;
  b += `<rect y="64" width="256" height="40" fill="url(#i)"/>` + [12, 76, 140, 204].map((x) => rivet(x + 20, 84, 3.2)).join('');
  for (let x = 0; x < 256; x += 32) b += `<path d="M${x} 104 l16 0 l-16 14z" fill="#d9a21b" opacity=".85"/>`;
  b += `<rect y="104" width="256" height="46" fill="url(#glow)"/>`;
  return svg(256, 150, defs, b);
});

// ---------------------------------------------------------------- N4 · gran escape de lava ascendente
// ---------------------------------------------------------------- BESTIAS DE CAMPAÑA (N2 glaciar, N4 cadenas, N5 vacío, N6 coloso)
// Piezas articuladas (cuerpo, cabeza, mandíbula, patas, cola…) animadas por campaign/BeastFight. Miran a la IZQUIERDA.
/** Contorno con mechones: une los puntos (en sentido horario en pantalla) con picos hacia fuera (pelaje, escarcha, púas). */
const tufted = (r: () => number, pts: [number, number][], amp: number, every = 18): string => {
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length];
    const len = Math.hypot(x1 - x0, y1 - y0) || 1, n = Math.max(1, Math.round(len / every)), nx = (y1 - y0) / len, ny = -(x1 - x0) / len;
    for (let j = 1; j <= n; j++) {
      const t0 = (j - 0.5) / n, t1 = j / n, a = amp * (0.45 + r() * 0.9);
      d += ` L${(x0 + (x1 - x0) * t0 + nx * a).toFixed(1)} ${(y0 + (y1 - y0) * t0 + ny * a).toFixed(1)} L${(x0 + (x1 - x0) * t1).toFixed(1)} ${(y0 + (y1 - y0) * t1).toFixed(1)}`;
    }
  }
  return d + ' Z';
};
/** Trazos de pelaje que siguen una dirección (claros arriba, oscuros abajo). */
const furFlow = (r: () => number, x0: number, y0: number, w: number, h: number, n: number, light: string, dark: string, ang = 0.5): string => {
  let b = '';
  for (let i = 0; i < n; i++) { const x = x0 + r() * w, y = y0 + r() * h, l = 12 + r() * 20, q = (y - y0) / h, a = ang + (r() - 0.5) * 0.5;
    b += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} q ${(Math.cos(a) * l * 0.5).toFixed(1)} ${(Math.sin(a) * l * 0.2 + 3).toFixed(1)} ${(Math.cos(a) * l).toFixed(1)} ${(Math.sin(a) * l).toFixed(1)}" stroke="${q < 0.5 ? light : dark}" stroke-width="${(1.6 + r() * 1.8).toFixed(1)}" stroke-linecap="round" fill="none" opacity="${(0.25 + r() * 0.35).toFixed(2)}"/>`; }
  return b;
};
/** Placa facetada (cristal u obsidiana): dos caras con luz y sombra y un brillo. */
const facet = (x: number, y: number, w: number, h: number, lean: number, light: string, dark: string, edge: string, glint = '#ffffff'): string =>
  `<path d="M${x - w} ${y} L ${x + lean} ${y - h} L ${x + lean * 0.4} ${y + 4} Z" fill="${light}" stroke="${edge}" stroke-width="3" stroke-linejoin="round"/>` +
  `<path d="M${x + lean * 0.4} ${y + 4} L ${x + lean} ${y - h} L ${x + w} ${y} Z" fill="${dark}" stroke="${edge}" stroke-width="3" stroke-linejoin="round"/>` +
  `<path d="M${x - w * 0.45} ${y - 6} L ${x + lean * 0.85} ${y - h * 0.82}" stroke="${glint}" stroke-width="2.5" opacity=".7"/>`;
/** Grieta de magma con resplandor (trazo ancho tenue + núcleo brillante). */
const magmaVein = (r: () => number, x: number, y: number, len: number): string => {
  let d = `M${x} ${y}`, px = x, py = y;
  for (let i = 0; i < 5; i++) { px += (r() - 0.3) * len * 0.4; py += (r() - 0.5) * len * 0.35; d += ` L${px.toFixed(1)} ${py.toFixed(1)}`; }
  return `<path d="${d}" stroke="#ff5a12" stroke-width="9" fill="none" opacity=".35" stroke-linecap="round"/><path d="${d}" stroke="#ffb040" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#fff2b0" stroke-width="1.2" fill="none"/>`;
};

const BG = { level: 2, sector: 'bestia-glaciar' } as const;
const ICE_BODY: [number, number][] = [[80, 150], [140, 95], [230, 70], [330, 60], [430, 64], [530, 78], [610, 100], [665, 140], [695, 200], [680, 262], [640, 302], [560, 318], [470, 314], [380, 324], [290, 320], [210, 314], [150, 300], [100, 268], [66, 220], [70, 180]];
add({ id: 'beast_ice_body', family: 'beast', ...BG, canvas: [720, 380], pivot: [360, 210], groundLine: null, usage: 'part', material: 'ice', final: 'parts',
  parts: ['body', 'head', 'jaw', 'leg', 'tail'], sockets: { neck: [90, 150], tail: [680, 170], legFL: [170, 290], legFR: [230, 300], legBL: [520, 290], legBR: [590, 300] },
  states: ['acecho', 'carga', 'aturdida', 'muerte'], animation: 'respiración, balanceo al caminar; destello blanco al recibir daño', consumer: 'campaign/BeastFight(glacial)', virtual: [720, 380],
  brief: 'torso de bestia glaciar (oso-lobo colosal): pelaje gris azulado espeso con mechones, lomo acorazado de cristales de hielo facetados, vientre oscuro; mira a la izquierda' }, () => {
  const r = rng(511);
  const defs = lin('ib', [[0, '#a9b9ca'], [0.4, '#6c8097'], [0.8, '#36445a'], [1, '#1a2230']]) + rad('ish', [[0, '#dcebfa', 0.4], [1, '#dcebfa', 0]]) + rad('ibl', [[0, '#0d1520', 0.6], [1, '#0d1520', 0]]);
  let b = `<path d="${tufted(r, ICE_BODY, 9, 11)}" fill="url(#ib)" stroke="#0c121a" stroke-width="4" stroke-linejoin="round"/>`;
  b += `<ellipse cx="190" cy="130" rx="120" ry="70" fill="url(#ish)"/><ellipse cx="430" cy="95" rx="160" ry="45" fill="url(#ish)" opacity=".7"/>`;
  b += `<ellipse cx="400" cy="300" rx="260" ry="50" fill="url(#ibl)"/><ellipse cx="610" cy="230" rx="80" ry="90" fill="url(#ibl)" opacity=".6"/>`;
  b += `<path d="M150 200 C 200 160 250 170 270 230 M520 170 C 580 160 630 200 620 270 M300 230 C 340 250 380 250 420 236" stroke="#2c394b" stroke-width="4" fill="none" opacity=".5"/>`;
  b += furFlow(r, 90, 90, 590, 220, 190, '#c9d8e8', '#121a26', 0.45);
  const spine = (x: number) => { for (let i = 0; i < ICE_BODY.length - 1; i++) { const [ax, ay] = ICE_BODY[i], [bx, by] = ICE_BODY[i + 1]; if (x >= ax && x <= bx) return ay + (by - ay) * (x - ax) / (bx - ax); } return 80; };
  for (const [x, h] of [[160, 70], [215, 95], [270, 120], [330, 135], [390, 125], [450, 110], [510, 95], [565, 80], [615, 60]] as [number, number][]) b += facet(x, spine(x) + 14, 22, h * 0.85, -18 - r() * 10, 'rgba(214,244,255,.88)', 'rgba(70,150,214,.9)', '#0a1a2c');
  b += `<path d="M120 110 C 260 60 420 50 640 110" stroke="#ffffff" stroke-width="3" fill="none" opacity=".35"/>`;
  return svg(720, 380, defs, b);
});
add({ id: 'beast_ice_head', family: 'beast', ...BG, canvas: [340, 280], pivot: [290, 150], groundLine: null, usage: 'part', material: 'ice', final: 'parts',
  sockets: { jaw: [120, 190], eye: [150, 112], mouth: [40, 180] }, animation: 'sigue al jugador; ruge abriendo la mandíbula', consumer: 'campaign/BeastFight(glacial)',
  brief: 'cabeza de lobo-oso glaciar: hocico largo, arco superciliar marcado, corona de cristales hacia atrás, gorguera de pelaje, ojo azul incandescente' }, () => {
  const r = rng(512);
  const defs = lin('ih', [[0, '#b5c4d4'], [0.5, '#6c8097'], [1, '#243042']]) + rad('ieg', [[0, '#ffffff'], [0.3, '#bff6ff'], [0.7, '#36a6ff', 0.6], [1, '#36a6ff', 0]]);
  let b = '';
  for (const [x, y, h, l] of [[230, 78, 110, 40], [262, 92, 90, 48], [200, 72, 80, 30]] as [number, number, number, number][]) b += facet(x, y, 20, h, l, '#e8fbff', '#6fb6e6', '#0e2238');
  b += `<path d="${tufted(r, [[300, 80], [330, 140], [322, 205], [290, 220], [262, 200]], 14, 14)}" fill="#56677e" stroke="#0c121a" stroke-width="4"/>`;
  b += `<path d="M300 96 C 270 70 220 62 186 74 C 160 82 140 92 118 104 C 90 112 50 120 28 130 C 16 136 14 150 22 158 C 40 170 70 176 110 182 C 160 190 210 200 250 206 C 290 210 318 190 320 150 C 322 120 314 106 300 96 Z" fill="url(#ih)" stroke="#121b26" stroke-width="6" stroke-linejoin="round"/>`;
  b += furFlow(r, 160, 80, 150, 110, 90, '#c9d8e8', '#121a26', 0.2);
  b += `<path d="M120 100 C 150 84 180 84 200 96" stroke="#121b26" stroke-width="9" fill="none" stroke-linecap="round"/>`;
  b += `<circle cx="152" cy="112" r="34" fill="url(#ieg)"/><path d="M134 112 C 146 102 162 102 172 112 C 160 120 146 120 134 112 Z" fill="#e6fdff" stroke="#0e2238" stroke-width="3"/><ellipse cx="153" cy="112" rx="3" ry="7" fill="#0e2238"/>`;
  b += `<ellipse cx="30" cy="140" rx="16" ry="11" fill="#151c26"/><ellipse cx="26" cy="136" rx="5" ry="3" fill="#8aa0b8"/>`;
  b += `<path d="M40 150 C 60 156 70 158 90 160" stroke="#121b26" stroke-width="4" fill="none" opacity=".6"/>`;
  for (let i = 0; i < 6; i++) b += `<path d="M${46 + i * 17} ${170 + i * 2} l 6 ${i === 1 || i === 4 ? 22 : 13} l 6 ${i === 1 || i === 4 ? -22 : -13}" fill="#f8fbff" stroke="#121b26" stroke-width="2"/>`;
  return svg(340, 280, defs, b);
});
add({ id: 'beast_ice_jaw', family: 'beast', ...BG, canvas: [240, 110], pivot: [210, 20], groundLine: null, usage: 'part', material: 'ice', final: 'parts',
  animation: 'bisagra en el pivote', consumer: 'campaign/BeastFight(glacial)', brief: 'mandíbula inferior con colmillos, lengua oscura y escarcha' }, () => {
  const r = rng(513);
  let b = `<path d="${tufted(r, [[232, 14], [232, 50], [190, 84], [110, 90], [40, 70], [18, 30], [60, 26], [150, 24]], 4, 12)}" fill="#56677e" stroke="#121b26" stroke-width="5"/>`;
  b += `<path d="M30 34 C 90 50 160 50 214 36" stroke="#3a1520" stroke-width="12" fill="none"/>`;
  for (let i = 0; i < 6; i++) b += `<path d="M${36 + i * 18} 32 l 6 ${i === 1 || i === 4 ? -20 : -12} l 6 ${i === 1 || i === 4 ? 20 : 12}" fill="#f8fbff" stroke="#121b26" stroke-width="2"/>`;
  return svg(240, 110, '', b);
});
add({ id: 'beast_ice_leg', family: 'beast', ...BG, canvas: [160, 300], pivot: [80, 30], groundLine: 290, usage: 'part', material: 'ice', final: 'parts',
  animation: 'rota en la cadera para el paso; la pata delantera golpea en el zarpazo', consumer: 'campaign/BeastFight(glacial)', brief: 'pata musculosa: hombro ancho, muñeca estrecha, zarpa con garras negras y brazal de hielo' }, () => {
  const r = rng(514);
  const defs = lin('il', [[0, '#93a5b9'], [0.55, '#56677e'], [1, '#1f2a38']], 1, 0);
  let b = `<path d="${tufted(r, [[14, 30], [80, 8], [148, 30], [140, 110], [118, 180], [112, 228], [140, 256], [146, 286], [20, 290], [24, 256], [50, 228], [44, 180], [24, 110]], 5, 10)}" fill="url(#il)" stroke="#0c121a" stroke-width="4" stroke-linejoin="round"/>`;
  b += furFlow(r, 30, 30, 100, 190, 90, '#c9d8e8', '#121a26', 1.45);
  b += facet(80, 196, 42, 34, -6, '#e8fbff', '#6fb6e6', '#0e2238');
  for (let i = 0; i < 4; i++) b += `<path d="M${30 + i * 30} 282 q -8 12 -18 14 q 16 4 26 -12 z" fill="#0b1018" stroke="#3a4a5e" stroke-width="1.5"/>`;
  return svg(160, 300, defs, b);
});
add({ id: 'beast_ice_tail', family: 'beast', ...BG, canvas: [300, 140], pivot: [20, 70], groundLine: null, usage: 'part', material: 'ice', final: 'parts',
  animation: 'ondula por rotación', consumer: 'campaign/BeastFight(glacial)', brief: 'cola espesa de mechones con esquirlas de hielo' }, () => {
  const r = rng(515);
  let b = `<path d="${tufted(r, [[10, 54], [120, 30], [220, 36], [292, 56], [250, 84], [150, 100], [60, 96], [10, 86]], 8, 11)}" fill="#5d7088" stroke="#0c121a" stroke-width="4"/>` + furFlow(r, 30, 40, 240, 50, 70, '#c9d8e8', '#121a26', 0.1);
  for (const [x, h] of [[140, 40], [200, 34], [250, 26]] as [number, number][]) b += facet(x, 44, 12, h, 14, '#e8fbff', '#6fb6e6', '#0e2238');
  return svg(300, 140, '', b);
});

const BH = { level: 4, sector: 'bestia-cadenas' } as const;
const HELL_BODY: [number, number][] = [[60, 170], [120, 100], [220, 56], [330, 40], [420, 54], [520, 70], [620, 104], [700, 150], [728, 220], [700, 286], [640, 320], [540, 334], [430, 330], [320, 344], [220, 336], [140, 316], [80, 270], [52, 220]];
add({ id: 'beast_hell_body', family: 'beast', ...BH, canvas: [760, 400], pivot: [380, 220], groundLine: null, usage: 'part', material: 'obsidian', final: 'parts',
  parts: ['body', 'head', 'jaw', 'leg', 'chain'], sockets: { neck: [80, 150], shackle: [300, 200], legFL: [180, 300], legBL: [560, 300] },
  states: ['acecho', 'furia (grietas brillan más)', 'aturdida', 'muerte'], animation: 'respira; en furia las grietas laten', consumer: 'campaign/BeastFight(infernal)', virtual: [760, 400],
  brief: 'torso de toro-demonio: piel de obsidiana en placas con grietas de magma, joroba de púas óseas, grillete de hierro con cadena rota' }, () => {
  const r = rng(611);
  const defs = lin('hb', [[0, '#5a4440'], [0.4, '#2c1d1b'], [1, '#0b0606']]) + rad('hsh', [[0, '#c88a6a', 0.35], [1, '#c88a6a', 0]]) + rad('hgl', [[0, '#ff6a1a', 0.45], [1, '#ff6a1a', 0]]);
  let b = `<path d="${tufted(r, HELL_BODY, 5, 26)}" fill="url(#hb)" stroke="#000" stroke-width="6" stroke-linejoin="round"/>`;
  b += `<ellipse cx="220" cy="130" rx="130" ry="70" fill="url(#hsh)"/><ellipse cx="420" cy="300" rx="280" ry="60" fill="url(#hgl)"/>`;
  for (let i = 0; i < 14; i++) { const x = 110 + r() * 560, y = 100 + r() * 200; b += `<path d="M${x} ${y} l ${30 + r() * 30} ${-6 + r() * 12} l ${-10 + r() * 20} ${24 + r() * 20} l ${-34 - r() * 20} ${4} z" fill="#1a1110" stroke="#000" stroke-width="2" opacity=".6"/>`; }
  for (let i = 0; i < 10; i++) b += magmaVein(r, 120 + r() * 520, 110 + r() * 180, 70 + r() * 50);
  for (let i = 0; i < 8; i++) { const x = 200 + i * 58, y = 50 + Math.abs(i - 3.5) * 7; b += `<path d="M${x - 20} ${y + 16} C ${x - 10} ${y - 30} ${x + 4} ${y - 60 - r() * 20} ${x + 14} ${y - 64 - r() * 16} C ${x + 10} ${y - 30} ${x + 18} ${y} ${x + 22} ${y + 16} Z" fill="#d8ccb6" stroke="#000" stroke-width="4"/><path d="M${x - 8} ${y + 6} C ${x} ${y - 24} ${x + 6} ${y - 44} ${x + 12} ${y - 56}" stroke="#ffffff" stroke-width="2" opacity=".5" fill="none"/>`; }
  b += `<rect x="246" y="176" width="130" height="58" rx="12" fill="#4f4a48" stroke="#000" stroke-width="5"/><rect x="252" y="182" width="118" height="10" rx="5" fill="#8a8480" opacity=".6"/>` + rivet(266, 206, 6, '#6b6460') + rivet(356, 206, 6, '#6b6460');
  for (let i = 0; i < 4; i++) b += `<rect x="${380 + i * 34}" y="${214 + i * 10}" width="40" height="22" rx="11" fill="none" stroke="#5a4a44" stroke-width="7" transform="rotate(${18 + i * 6} ${400 + i * 34} ${225 + i * 10})"/>`;
  return svg(760, 400, defs, b);
});
add({ id: 'beast_hell_head', family: 'beast', ...BH, canvas: [360, 300], pivot: [300, 170], groundLine: null, usage: 'part', material: 'obsidian', final: 'parts',
  sockets: { jaw: [130, 210], eye: [150, 140], mouth: [40, 200] }, animation: 'embiste bajando la cabeza; ruge', consumer: 'campaign/BeastFight(infernal)',
  brief: 'cabeza de toro-demonio: cuernos curvos de hueso con anillas, ojos de magma, morro con aro de hierro, vaho de brasas' }, () => {
  const r = rng(612);
  const defs = lin('hh', [[0, '#5a4440'], [0.5, '#2c1d1b'], [1, '#0b0606']]) + rad('heg', [[0, '#fff6c8'], [0.35, '#ffb030'], [0.7, '#ff4a10', 0.6], [1, '#ff4a10', 0]]) + lin('hhn', [[0, '#efe6d2'], [1, '#8a7a62']]);
  let b = `<path d="M232 96 C 220 40 260 0 330 6 C 350 8 356 20 344 24 C 300 24 272 50 270 100 Z" fill="url(#hhn)" stroke="#000" stroke-width="5"/><path d="M160 88 C 120 46 130 4 180 0 C 192 0 194 12 186 16 C 160 28 166 60 196 92 Z" fill="url(#hhn)" stroke="#000" stroke-width="5"/>`;
  for (const [x, y] of [[262, 52], [176, 38]]) b += `<ellipse cx="${x}" cy="${y}" rx="14" ry="8" fill="none" stroke="#8a8480" stroke-width="5" transform="rotate(-30 ${x} ${y})"/>`;
  b += `<path d="M330 120 C 320 96 290 80 250 78 C 210 76 170 84 140 100 C 100 120 50 150 26 176 C 14 194 22 216 48 224 C 100 238 180 240 250 228 C 300 220 336 196 340 160 C 342 142 338 130 330 120 Z" fill="url(#hh)" stroke="#000" stroke-width="6" stroke-linejoin="round"/>`;
  b += `<path d="M110 112 C 150 92 200 92 230 104" stroke="#000" stroke-width="10" fill="none" stroke-linecap="round"/>`;
  for (let i = 0; i < 3; i++) b += magmaVein(r, 200 + r() * 110, 130 + r() * 70, 50);
  b += `<circle cx="152" cy="134" r="36" fill="url(#heg)"/><path d="M132 134 C 146 122 164 122 176 134 C 162 144 146 144 132 134 Z" fill="#ffe28a" stroke="#000" stroke-width="3"/><ellipse cx="154" cy="134" rx="3" ry="8" fill="#2a0a00"/>`;
  b += `<ellipse cx="40" cy="184" rx="12" ry="8" fill="#000"/><circle cx="46" cy="204" r="17" fill="none" stroke="#8a8480" stroke-width="7"/><circle cx="46" cy="204" r="17" fill="none" stroke="#d8d0c8" stroke-width="2" opacity=".6"/>`;
  return svg(360, 300, defs, b);
});
add({ id: 'beast_hell_jaw', family: 'beast', ...BH, canvas: [220, 100], pivot: [196, 18], groundLine: null, usage: 'part', material: 'obsidian', final: 'parts',
  animation: 'bisagra; al rugir deja ver la garganta incandescente', consumer: 'campaign/BeastFight(infernal)', brief: 'mandíbula con colmillos y garganta de magma' }, () => {
  let b = `<path d="M214 14 C 214 50 190 78 150 84 C 90 90 40 72 18 30 C 70 26 150 24 214 14 Z" fill="#2c1d1b" stroke="#000" stroke-width="5"/><path d="M34 34 C 90 52 150 50 200 30" stroke="#ff7a2a" stroke-width="12" fill="none" opacity=".85"/><path d="M40 34 C 90 46 150 44 196 30" stroke="#fff2b0" stroke-width="3" fill="none"/>`;
  for (let i = 0; i < 5; i++) b += `<path d="M${30 + i * 20} 28 l 7 ${i === 1 ? -20 : -12} l 7 ${i === 1 ? 20 : 12}" fill="#e9e1d0" stroke="#000" stroke-width="2"/>`;
  return svg(220, 100, '', b);
});
add({ id: 'beast_hell_leg', family: 'beast', ...BH, canvas: [170, 300], pivot: [85, 30], groundLine: 290, usage: 'part', material: 'obsidian', final: 'parts',
  animation: 'paso por rotación; pisotón', consumer: 'campaign/BeastFight(infernal)', brief: 'pata de toro-demonio: muslo de placas, venas de magma, grillete roto, pezuña hendida' }, () => {
  const r = rng(613);
  const defs = lin('hl', [[0, '#5a4440'], [0.55, '#2c1d1b'], [1, '#0b0606']], 1, 0);
  let b = `<path d="${tufted(r, [[16, 30], [86, 6], [156, 30], [148, 120], [124, 196], [120, 236], [146, 262], [152, 288], [22, 290], [26, 262], [54, 236], [48, 196], [26, 120]], 4, 24)}" fill="url(#hl)" stroke="#000" stroke-width="5" stroke-linejoin="round"/>`;
  b += magmaVein(r, 60, 60, 60) + magmaVein(r, 96, 120, 50);
  b += `<rect x="40" y="176" width="92" height="30" rx="6" fill="#4f4a48" stroke="#000" stroke-width="4"/>` + rivet(54, 191, 4, '#6b6460') + rivet(118, 191, 4, '#6b6460');
  b += `<path d="M24 288 L 86 260 L 150 288 Z" fill="#0b0606"/><path d="M86 262 V 292" stroke="#3a2a28" stroke-width="6"/>`;
  return svg(170, 300, defs, b);
});
add({ id: 'beast_hell_chain', family: 'beast', ...BH, canvas: [72, 40], pivot: [0, 20], groundLine: null, usage: 'tile', material: 'iron', final: 'single',
  animation: 'tile horizontal: la cadena del látigo se estira hasta su alcance', consumer: 'campaign/BeastFight(infernal)', brief: 'eslabones de hierro al rojo (tileable en X)' }, () => {
  let b = `<rect x="4" y="8" width="40" height="24" rx="12" fill="none" stroke="#5a4a44" stroke-width="8"/><rect x="4" y="8" width="40" height="24" rx="12" fill="none" stroke="#ff8a3a" stroke-width="2" opacity=".6"/><rect x="40" y="15" width="32" height="10" rx="5" fill="#5a4a44"/>`;
  return svg(72, 40, '', b);
});

add({ id: 'void_rift', family: 'beast', level: 5, sector: 'leviatan-dimensional', canvas: [420, 130], pivot: [210, 65], groundLine: 65, usage: 'sprite', material: 'void', final: 'sequence', frames: { min: 8, ms: 70 },
  animation: 'se abre (escala X) y late; el leviatán emerge y se hunde por ella', consumer: 'campaign/BeastFight(leviathan)', brief: 'grieta dimensional en el suelo: elipse negra con borde violeta incandescente y esquirlas de realidad' }, () => {
  const r = rng(701);
  const defs = rad('vr', [[0, '#000000'], [0.6, '#12052a'], [0.85, '#6a3aff'], [1, '#c9b2ff', 0]]);
  let b = `<ellipse cx="210" cy="65" rx="205" ry="60" fill="url(#vr)"/><ellipse cx="210" cy="65" rx="170" ry="40" fill="#000" stroke="#b08aff" stroke-width="5"/>`;
  for (let i = 0; i < 12; i++) { const a = r() * Math.PI * 2, x = 210 + Math.cos(a) * 180, y = 65 + Math.sin(a) * 48; b += `<path d="M${x} ${y} l ${(r() - 0.5) * 26} ${-10 - r() * 20} l ${8 + r() * 8} ${6}" fill="#d9c8ff" opacity=".8"/>`; }
  return svg(420, 130, defs, b);
});

const BC = { level: 6, sector: 'manifestacion-colosal' } as const;
/** Bloque de piedra facetado: polígono con cara iluminada y cara en sombra. */
const rock = (r: () => number, cx: number, cy: number, s: number, light: string, dark: string, edge: string): string => {
  const n = 5 + Math.floor(r() * 3), pts: [number, number][] = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.4, rr = s * (0.7 + r() * 0.4); pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.8]); }
  const d = 'M' + pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L ') + ' Z';
  const half = 'M' + [pts[0], ...pts.slice(0, Math.ceil(n / 2) + 1)].map((p) => p.map((v) => v.toFixed(1)).join(' ')).join(' L ') + ` L ${cx} ${cy} Z`;
  return `<path d="${d}" fill="${dark}" stroke="${edge}" stroke-width="3" stroke-linejoin="round"/><path d="${half}" fill="${light}" opacity=".85"/>`;
};
add({ id: 'colossus_torso', family: 'beast', ...BC, canvas: [1000, 820], pivot: [500, 120], groundLine: null, usage: 'part', material: 'void', final: 'parts',
  parts: ['torso', 'mask', 'hand', 'core'], sockets: { head: [500, 120], core: [500, 430], shoulderL: [230, 230], shoulderR: [770, 230] },
  animation: 'fondo vivo: respira y se inclina sobre la arena; se disuelve en niebla del vacío por abajo', consumer: 'campaign/BeastFight(colossus)', virtual: [1000, 820],
  brief: 'torso colosal del Origen roto: masa de roca facetada con fragmentos incrustados de los cinco mundos, hueco luminoso en el pecho para el núcleo, base que se deshace en niebla' }, () => {
  const r = rng(811);
  const defs = lin('ct', [[0, '#5a5170'], [0.35, '#3a3350'], [0.75, '#1d182c', 0.9], [1, '#0a0812', 0]]) + rad('cch', [[0, '#e6d8ff', 0.9], [0.35, '#8a5aff', 0.7], [1, '#2a1060', 0]]);
  let b = `<path d="M60 820 C 70 560 120 330 240 220 C 330 150 420 126 500 124 C 580 126 670 150 760 220 C 880 330 930 560 940 820 Z" fill="url(#ct)"/>`;
  for (let i = 0; i < 46; i++) { const x = 120 + r() * 760, y = 180 + r() * 420, s = 26 + r() * 34; if (Math.hypot(x - 500, (y - 430) * 0.8) < 140) continue; b += rock(r, x, y, s, '#6e6688', '#2c2640', '#0c0a14'); }
  const frag = [['#55565c', '#c9c9d4'], ['#7fc8ff', '#f0fdff'], ['#e9e2d2', '#ffffff'], ['#3a1612', '#ff7a2a'], ['#5a2aff', '#e2d4ff']];
  for (let i = 0; i < 15; i++) { const [c1, c2] = frag[i % 5], x = 150 + r() * 700, y = 220 + r() * 380, s = 16 + r() * 18; if (Math.hypot(x - 500, (y - 430) * 0.8) < 150) continue; b += facet(x, y, s, s * 1.8, (r() - 0.5) * 20, c2, c1, '#0c0a14'); }
  for (let i = 0; i < 8; i++) b += crack(r, 180 + r() * 640, 220 + r() * 360, 80, '#05030a', '#b08aff', 0.7);
  b += `<ellipse cx="500" cy="430" rx="150" ry="180" fill="url(#cch)"/><ellipse cx="500" cy="430" rx="112" ry="140" fill="#08040f" stroke="#9a7aff" stroke-width="6"/>`;
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; b += `<path d="M${500 + Math.cos(a) * 112} ${430 + Math.sin(a) * 140} l ${Math.cos(a) * 40} ${Math.sin(a) * 50}" stroke="#c9b2ff" stroke-width="4" opacity=".7"/>`; }
  return svg(1000, 820, defs, b);
});
add({ id: 'colossus_mask', family: 'beast', ...BC, canvas: [520, 600], pivot: [260, 320], groundLine: null, usage: 'part', material: 'stone', final: 'parts',
  sockets: { eye: [260, 286] }, states: ['dormido', 'mirada', 'rayo', 'roto'], animation: 'se inclina hacia el jugador; el ojo central se carga antes del rayo', consumer: 'campaign/BeastFight(colossus)',
  brief: 'rostro colosal de piedra del Origen: frente angulosa, cuencas hundidas, UN ojo central de vacío incandescente, boca como grieta, roturas que dejan ver el vacío, corona de cinco esquirlas (una por mundo)' }, () => {
  const r = rng(812);
  const defs = lin('cm', [[0, '#a59eb4'], [0.45, '#6f6886'], [1, '#2a2438']]) + rad('cme', [[0, '#ffffff'], [0.25, '#e2d4ff'], [0.6, '#8a5aff', 0.8], [1, '#3a1680', 0]]) + rad('cmv', [[0, '#c9b2ff', 0.9], [1, '#1a0a40', 0]]);
  let b = '';
  const crown = [['#55565c', '#d4d4dc'], ['#4aa8ff', '#f0fdff'], ['#cfc6b0', '#ffffff'], ['#3a1612', '#ff7a2a'], ['#5a2aff', '#e2d4ff']];
  crown.forEach(([c1, c2], i) => { const x = 110 + i * 75, h = 110 + (2 - Math.abs(i - 2)) * 46; b += facet(x, 168, 30, h, (i - 2) * 10, c2, c1, '#0c0a14'); });
  b += `<path d="M78 210 L 150 140 L 260 118 L 370 140 L 442 210 L 460 330 L 420 450 L 350 540 L 260 580 L 170 540 L 100 450 L 60 330 Z" fill="url(#cm)" stroke="#0c0a14" stroke-width="7" stroke-linejoin="round"/>`;
  b += `<path d="M100 230 L 180 200 L 250 236 M420 230 L 340 200 L 270 236" stroke="#1a1626" stroke-width="16" fill="none" stroke-linejoin="round"/>`;
  for (const [x, flip] of [[180, 1], [340, -1]] as [number, number][]) b += `<path d="M${x - 50 * flip} 246 C ${x - 20 * flip} 232 ${x + 24 * flip} 236 ${x + 46 * flip} 258 C ${x + 20 * flip} 278 ${x - 30 * flip} 276 ${x - 50 * flip} 246 Z" fill="#0c0a14"/><ellipse cx="${x}" cy="258" rx="10" ry="6" fill="#8a5aff" opacity=".6"/>`;
  b += `<circle cx="260" cy="290" r="62" fill="url(#cme)"/><path d="M226 290 C 240 270 280 270 294 290 C 280 310 240 310 226 290 Z" fill="#f4eeff" stroke="#2a1060" stroke-width="4"/><ellipse cx="260" cy="290" rx="6" ry="15" fill="#1a0a40"/>`;
  b += `<path d="M200 344 L 260 360 L 320 344 L 300 400 L 260 384 L 220 400 Z" fill="#3a3450" stroke="#0c0a14" stroke-width="5"/>`;
  b += `<path d="M150 462 L 200 452 L 230 470 L 260 456 L 290 470 L 320 452 L 370 462 L 330 486 L 260 476 L 190 486 Z" fill="#08040f" stroke="#9a7aff" stroke-width="3"/>`;
  for (const [x, y, w, h] of [[120, 380, 46, 60], [380, 170, 40, 40], [330, 500, 50, 36]] as [number, number, number, number][]) b += `<path d="M${x} ${y} l ${w * 0.6} ${-h * 0.3} l ${w * 0.4} ${h * 0.6} l ${-w * 0.5} ${h * 0.7} l ${-w * 0.6} ${-h * 0.4} Z" fill="url(#cmv)" stroke="#0c0a14" stroke-width="3"/>`;
  for (let i = 0; i < 9; i++) b += crack(r, 100 + r() * 320, 140 + r() * 380, 70, '#0c0a14', '#c9b2ff', 0.55);
  b += `<path d="M260 118 L 248 200 L 274 300 L 250 420 L 262 580" stroke="#9a7aff" stroke-width="4" fill="none" opacity=".8"/>`;
  return svg(520, 600, defs, b);
});
add({ id: 'colossus_hand', family: 'beast', ...BC, canvas: [440, 380], pivot: [220, 350], groundLine: 350, usage: 'part', material: 'stone', final: 'parts',
  states: ['alzada', 'golpe', 'apoyada (vulnerable)', 'rota'], animation: 'cae desde arriba sobre su sombra; apoyada en el suelo es el punto débil', consumer: 'campaign/BeastFight(colossus)',
  brief: 'mano colosal de piedra facetada: dedos de bloques articulados con runas violetas en los nudillos, grietas que dejan ver el vacío; palma hacia abajo' }, () => {
  const r = rng(813);
  const defs = lin('ch', [[0, '#9a93aa'], [0.5, '#5f5875'], [1, '#26203a']]);
  let b = '';
  const finger = (x: number, top: number, w: number) => { let f = ''; const segs = 3, h = (330 - top) / segs; for (let i = 0; i < segs; i++) { const y = top + i * h; f += `<path d="M${x - w / 2 + i * 2} ${y + h} L ${x - w / 2 - 2} ${y + 8} L ${x - w / 2 + 6} ${y} L ${x + w / 2 - 6} ${y} L ${x + w / 2 + 2} ${y + 8} L ${x + w / 2 - i * 2} ${y + h} Z" fill="url(#ch)" stroke="#0c0a14" stroke-width="5" stroke-linejoin="round"/>`; } return f; };
  b += finger(110, 70, 58) + finger(176, 34, 62) + finger(244, 40, 62) + finger(308, 80, 56);
  b += `<path d="M48 350 L 40 250 L 76 200 L 350 200 L 402 240 L 410 350 Z" fill="url(#ch)" stroke="#0c0a14" stroke-width="7" stroke-linejoin="round"/>`;
  b += `<path d="M350 250 L 420 170 L 440 190 L 400 290 Z" fill="url(#ch)" stroke="#0c0a14" stroke-width="5"/>`;
  for (const [x, y] of [[110, 200], [176, 200], [244, 200], [308, 200]] as [number, number][]) b += `<path d="M${x - 13} ${y} l 13 -17 l 13 17 l -13 17 z" fill="#c9b2ff" stroke="#3a1680" stroke-width="3"/><circle cx="${x}" cy="${y}" r="22" fill="#8a5aff" opacity=".25"/>`;
  for (let i = 0; i < 6; i++) b += crack(r, 70 + r() * 300, 230 + r() * 90, 46, '#05030a', '#c9b2ff', 0.6);
  b += `<path d="M60 344 H 400" stroke="#000" stroke-width="10" opacity=".4"/>`;
  return svg(440, 380, defs, b);
});
add({ id: 'colossus_core', family: 'beast', ...BC, canvas: [200, 260], pivot: [100, 130], groundLine: null, usage: 'part', material: 'void', final: 'sequence', frames: { min: 8, ms: 80 },
  animation: 'late (escala) y gira; expuesto en la fase final', consumer: 'campaign/BeastFight(colossus)', brief: 'núcleo cristalino del Origen: cristal facetado con los cinco colores de los mundos girando dentro' }, () => {
  const defs = lin('cc', [[0, '#ffffff'], [0.3, '#d9c8ff'], [0.6, '#6a3aff'], [1, '#1a0a4a']]);
  let b = `<path d="M100 6 L 178 90 L 150 230 L 100 254 L 50 230 L 22 90 Z" fill="url(#cc)" stroke="#000" stroke-width="6"/>`;
  b += `<path d="M100 6 L 100 254 M22 90 L 178 90 M50 230 L 100 90 L 150 230" stroke="#ffffff" stroke-width="3" opacity=".5"/>`;
  for (const [c, y] of [['#9a9aa4', 70], ['#7fc8ff', 110], ['#fffaf0', 150], ['#ff6a1a', 190]] as [string, number][]) b += `<circle cx="${100 + (y % 3) * 8 - 8}" cy="${y}" r="9" fill="${c}" opacity=".85"/>`;
  return svg(200, 260, defs, b);
});

// ---------------------------------------------------------------- N2 · LA AVALANCHA (persecución horizontal)
const L2A = { level: 2, sector: 'avalancha' } as const;
add({ id: 'avalanche_front', family: 'avalanche', ...L2A, canvas: [360, 512], pivot: [223, 0], groundLine: null, usage: 'tile', material: 'ice', final: 'sequence', frames: { min: 10, ms: 70 },
  animation: 'tile vertical que se desplaza hacia arriba (nieve que rueda) y avanza en X con el frente', consumer: 'campaign/AvalancheRun(frente)',
  brief: 'frente de avalancha: bolas de nieve que ruedan unas sobre otras, polvo de nieve delante y sombras azuladas; borde derecho irregular que se deshace en ventisca' }, () => {
  const r = rng(61);
  const defs = lin('sn', [[0, '#eef4fd', 0], [0.3, '#eef4fd'], [0.7, '#e4eefb'], [1, '#c9d9ee']], 1, 0) + lin('pw', [[0, '#ffffff', 0.85], [1, '#ffffff', 0]], 1, 0)
    + rad('ball', [[0, '#ffffff'], [0.55, '#eef5ff'], [0.85, '#c6d8ef'], [1, '#9fb7d6', 0]]) + rad('shade', [[0, '#7f98bd', 0.55], [1, '#7f98bd', 0]]);
  let b = `<rect width="230" height="512" fill="url(#sn)"/>`;
  // volúmenes de nieve que ruedan (sombra azulada debajo de cada bola; sin contornos)
  for (let i = 0; i < 30; i++) { const y = (i / 30) * 512 + r() * 24 - 12, x = 120 + r() * 130, rr = 34 + r() * 60; b += `<circle cx="${x + rr * 0.15}" cy="${y + rr * 0.3}" r="${rr * 1.05}" fill="url(#shade)"/><circle cx="${x}" cy="${y}" r="${rr}" fill="url(#ball)"/>`; }
  // los bordes superior/inferior se repiten: copias desplazadas para que el tile no tenga costura
  for (let i = 0; i < 4; i++) { const x = 150 + r() * 90, rr = 40 + r() * 30; for (const y of [0, 512]) b += `<circle cx="${x}" cy="${y}" r="${rr}" fill="url(#ball)"/>`; }
  b += `<rect x="236" width="124" height="512" fill="url(#pw)"/>`;
  for (let i = 0; i < 46; i++) b += `<circle cx="${236 + r() * 122}" cy="${r() * 512}" r="${1.5 + r() * 6}" fill="#ffffff" opacity="${0.35 + r() * 0.5}"/>`;
  return svg(360, 512, defs, b);
});
add({ id: 'ice_boulder', family: 'avalanche', ...L2A, canvas: [160, 150], pivot: [80, 128], groundLine: 128, usage: 'sprite', material: 'ice', final: 'sequence', frames: { min: 6, ms: 60 },
  states: ['cae', 'estalla'], animation: 'cae girando desde fuera de pantalla; estalla en esquirlas (escombros del runtime)', consumer: 'campaign/AvalancheRun(bloques)',
  brief: 'bloque de hielo y roca arrastrado por la avalancha: núcleo de roca gris, costra de hielo azul translúcido y nieve encima' }, () => {
  const defs = lin('ib', [[0, '#e6f6ff'], [0.5, '#8ec8ee'], [1, '#3a6a9a']]) + lin('rk', [[0, '#7a7a80'], [1, '#3a3a40']]);
  let b = `<ellipse cx="80" cy="132" rx="58" ry="10" fill="#000" opacity=".3"/><path d="M22 96 L34 40 L78 14 L128 30 L146 84 L124 126 L48 130 Z" fill="url(#ib)" stroke="#1e3a5a" stroke-width="5"/>`;
  b += `<path d="M52 90 L64 56 L96 48 L110 80 L90 104 Z" fill="url(#rk)" opacity=".85"/><path d="M40 44 L78 22 L120 34 C 100 30 70 34 40 44 Z" fill="#ffffff"/><path d="M36 92 L60 60 M110 40 L132 80" stroke="#ffffff" stroke-width="4" opacity=".6"/>`;
  return svg(160, 150, defs, b);
});

const L4S = { level: 4, sector: 'lava-ascendente' } as const;
add({ id: 'hellshaft_wall', family: 'lava-ascent', ...L4S, canvas: [256, 256], pivot: [0, 0], groundLine: null, usage: 'tile', material: 'obsidian', final: 'single',
  animation: 'tile en X/Y con parallax vertical (tilePositionY sigue la cámara)', consumer: 'campaign/LavaAscent',
  brief: 'pared del pozo infernal: sillares tallados de una civilización caída, glifos, argollas con cadena y vetas de magma; sin costura' }, () => {
  const r = rng(666);
  const defs = lin('bw', [[0, '#2a1d1d'], [1, '#140c0c']]) + lin('vein', [[0, '#ffb04a'], [1, '#c2300f']]);
  let b = `<rect width="256" height="256" fill="url(#bw)"/>`;
  for (let row = 0; row < 4; row++) for (let col = 0; col < 3; col++) {
    const x = col * 96 - (row % 2) * 48, y = row * 64;
    b += `<rect x="${x + 3}" y="${y + 3}" width="90" height="58" rx="3" fill="#2f2222"/><rect x="${x + 3}" y="${y + 3}" width="90" height="4" fill="#5a4038" opacity=".5"/>`;
    if (r() < 0.35) b += `<path d="M${x + 30} ${y + 22} l10 -8 l10 8 l-10 14z M${x + 60} ${y + 20} h18 M${x + 64} ${y + 30} h10" stroke="#7a5a3a" stroke-width="2.4" fill="none" opacity=".7"/>`;
  }
  for (let y = 0; y < 256; y += 64) b += `<rect y="${y}" width="256" height="3" fill="#0a0505"/>`;
  b += crack(r, 40, 0, 60, '#ff7a2a', '#ffd08a', 0.5) + crack(r, 180, 120, 52, '#ff7a2a', '#ffd08a', 0.5);
  b += `<path d="M120 0 C 128 60 112 120 126 256" stroke="url(#vein)" stroke-width="3" fill="none" opacity=".55"/>`;
  b += `<circle cx="200" cy="40" r="11" fill="none" stroke="#5d646b" stroke-width="5"/>` + [52, 64, 76, 88].map((y) => `<rect x="194" y="${y}" width="12" height="14" rx="5" fill="none" stroke="#4a4f55" stroke-width="3"/>`).join('');
  return svg(256, 256, defs, b);
});
for (const face of ['top', 'front'] as const) add({ id: `plat_${face}_obsidian_hot`, family: 'lava-ascent', ...L4S, canvas: [256, face === 'top' ? 128 : 96], pivot: [0, 0], groundLine: null, usage: 'tile', material: 'obsidian', final: 'states',
  states: ['caliente', 'agrietada'], animation: 'sustituye al tile normal cuando la lava se acerca; el brillo pulsa por tinte', consumer: 'campaign/LavaAscent',
  brief: `cara ${face === 'top' ? 'superior' : 'frontal'} de basalto recalentado: grietas incandescentes que se abren, bordes rojos` }, () => {
  const H = face === 'top' ? 128 : 96, r = rng(face.length * 31 + 9);
  const defs = lin('g', face === 'top' ? [[0, '#3c2420'], [1, '#1c0f0d']] : [[0, '#2b1714'], [1, '#0e0605']]) + lin('hot', [[0, '#ff9a3a', 0], [1, '#ff4a12', 0.55]]);
  let b = `<rect width="256" height="${H}" fill="url(#g)"/>`;
  for (let i = 0; i < 9; i++) b += crack(r, 14 + i * 28, 4 + r() * (H - 40), 22 + r() * 16, '#ff6a1a', '#ffe0a0', 0.6);
  b += `<rect width="256" height="${H}" fill="url(#hot)"/><rect width="256" height="4" fill="#ffb060" opacity=".7"/>`;
  return svg(256, H, defs, b);
});
add({ id: 'lava_flow', family: 'lava-ascent', ...L4S, canvas: [256, 128], pivot: [0, 0], groundLine: null, usage: 'tile', material: 'energy', final: 'sequence', frames: { min: 8, ms: 90 },
  animation: 'tilePositionX/Y desplazados + pulso de tinte; respaldo si falta la superficie de lava de Codex', consumer: 'campaign/LavaAscent',
  brief: 'superficie de lava viscosa: costra oscura que se rompe en placas sobre magma brillante' }, () => {
  const r = rng(13);
  const defs = lin('m', [[0, '#ffcf5a'], [0.4, '#ff7a1a'], [1, '#b8200a']]);
  let b = `<rect width="256" height="128" fill="url(#m)"/>`;
  for (let i = 0; i < 14; i++) { const x = r() * 236, y = r() * 110, w = 18 + r() * 40, h = 8 + r() * 16; b += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="#3a1208" opacity="${0.5 + r() * 0.4}"/>`; }
  for (let i = 0; i < 10; i++) b += `<circle cx="${r() * 256}" cy="${r() * 128}" r="${2 + r() * 4}" fill="#fff3b0" opacity=".7"/>`;
  return svg(256, 128, defs, b);
});
add({ id: 'lava_jet', family: 'lava-ascent', ...L4S, canvas: [120, 600], pivot: [60, 600], groundLine: 600, usage: 'sprite', material: 'energy', final: 'sequence', frames: { min: 10, ms: 60 },
  states: ['aviso', 'erupción', 'caída'], animation: 'el runtime escala en Y desde la superficie de lava (crecimiento del chorro) y lo desvanece', consumer: 'campaign/LavaAscent(erupciones)',
  brief: 'chorro vertical de lava con núcleo blanco, cuerpo naranja y gotas desprendidas' }, () => {
  const r = rng(77);
  const defs = lin('j', [[0, '#fff2b0', 0.9], [0.5, '#ff8a2a'], [1, '#c2300f']], 1, 0) + lin('fade', [[0, '#ff8a2a', 0], [0.25, '#ff8a2a', 1]]);
  let b = `<path d="M38 600 C 30 420 46 220 52 40 Q 60 0 68 40 C 74 220 90 420 82 600 Z" fill="url(#j)"/><path d="M54 600 C 52 400 58 200 60 60 C 62 200 68 400 66 600 Z" fill="#fff6d0" opacity=".8"/>`;
  for (let i = 0; i < 16; i++) b += `<circle cx="${30 + r() * 60}" cy="${20 + r() * 400}" r="${2 + r() * 6}" fill="#ffb04a" opacity="${0.5 + r() * 0.5}"/>`;
  return svg(120, 600, defs, b);
});

// ---------------------------------------------------------------- N3 · leviatán celestial (vuelo, etapa E)
const L3V = { level: 3, sector: 'vuelo-leviatan' } as const;
const scale = (r: () => number, w: number, h: number, n: number, col: string) => { let b = ''; for (let i = 0; i < n; i++) { const x = 10 + r() * (w - 20), y = 10 + r() * (h - 20); b += `<path d="M${x} ${y} q 9 -10 18 0 q -9 7 -18 0z" fill="${col}" opacity=".55"/>`; } return b; };
add({ id: 'leviathan_head', family: 'leviathan', ...L3V, canvas: [420, 260], pivot: [300, 140], groundLine: null, usage: 'part', material: 'energy', final: 'parts',
  parts: ['head', 'jaw', 'segment', 'fin', 'tail'], sockets: { jaw: [250, 170], neck: [395, 135], eye: [175, 95], mouth: [40, 150] },
  states: ['acecho', 'rugido', 'mordida', 'aturdido'], animation: 'pieza articulada: la cabeza sigue la trayectoria y el cuello encadena 12 segmentos; mandíbula por rotación',
  consumer: 'world/FlightLeviathan', virtual: [420, 260],
  brief: 'cabeza de serpiente-dragón celestial: cuernos de nácar, crin de nube, ojo dorado, escamas azul tormenta; mira a la izquierda' }, () => {
  const r = rng(301);
  const defs = lin('hd', [[0, '#8fd3ff'], [0.5, '#3b6fb4'], [1, '#1a2c5a']]) + rad('eye', [[0, '#fff6c8'], [0.5, '#ffc83a'], [1, '#a05a00']]);
  let b = `<path d="M30 150 C 60 70 170 40 280 60 C 350 72 400 100 410 135 C 400 175 340 200 260 205 C 160 212 70 200 30 150 Z" fill="url(#hd)" stroke="#0b1430" stroke-width="5"/>`;
  b += scale(r, 380, 140, 26, '#cfeaff').replace(/d="M/g, 'transform="translate(20 60)" d="M');
  b += `<path d="M210 62 C 230 0 280 -8 320 10 C 286 18 262 40 250 66 Z" fill="#f2efe6" stroke="#0b1430" stroke-width="4"/><path d="M250 64 C 285 22 330 22 360 40 C 325 44 300 60 285 76 Z" fill="#e6e0d2" stroke="#0b1430" stroke-width="4"/>`;
  b += `<ellipse cx="175" cy="95" rx="24" ry="15" fill="url(#eye)" stroke="#0b1430" stroke-width="4"/><ellipse cx="172" cy="95" rx="5" ry="12" fill="#1a0e00"/>`;
  b += `<path d="M330 70 C 380 40 420 60 418 90 C 395 70 370 72 340 92 Z" fill="#dff4ff" opacity=".8"/>`;
  for (let i = 0; i < 6; i++) b += `<path d="M${60 + i * 16} 160 l 8 18 l 8 -18" fill="#fffdf0" stroke="#0b1430" stroke-width="2"/>`;
  return svg(420, 260, defs, b);
});
add({ id: 'leviathan_jaw', family: 'leviathan', ...L3V, canvas: [300, 120], pivot: [250, 30], groundLine: null, usage: 'part', material: 'energy', final: 'parts',
  animation: 'rota alrededor del pivote (bisagra) al rugir y morder', consumer: 'world/FlightLeviathan', brief: 'mandíbula inferior con colmillos y garganta luminosa' }, () => {
  let b = `<path d="M10 40 C 60 95 180 110 290 40 C 230 50 150 55 10 40 Z" fill="#2c4f8f" stroke="#0b1430" stroke-width="5"/>`;
  for (let i = 0; i < 6; i++) b += `<path d="M${40 + i * 18} 46 l 8 -20 l 8 20" fill="#fffdf0" stroke="#0b1430" stroke-width="2"/>`;
  b += `<path d="M30 52 C 90 80 170 84 250 50" stroke="#9fe6ff" stroke-width="6" fill="none" opacity=".7"/>`;
  return svg(300, 120, '', b);
});
add({ id: 'leviathan_segment', family: 'leviathan', ...L3V, canvas: [200, 180], pivot: [100, 90], groundLine: null, usage: 'part', material: 'energy', final: 'parts',
  animation: 'se repite 12 veces siguiendo la trayectoria de la cabeza (historial de posiciones)', consumer: 'world/FlightLeviathan',
  brief: 'anillo de cuerpo escamado con placa ventral clara y aleta dorsal; tono que se oscurece hacia la cola' }, () => {
  const r = rng(77);
  const defs = rad('sg', [[0, '#7cc4ff'], [0.7, '#2f5ea6'], [1, '#14244c']]);
  let b = `<path d="M100 10 L 150 40 L 165 120 L 100 170 L 35 120 L 50 40 Z" fill="#e9f2ff" opacity=".35"/>`;
  b += `<path d="M6 90 C 20 30 70 18 100 18 C 140 18 186 34 196 90 C 186 146 140 162 100 162 C 70 162 20 150 6 90 Z" fill="url(#sg)" stroke="#0b1430" stroke-width="5"/>` + scale(r, 170, 120, 22, '#cfeaff').replace(/d="M/g, 'transform="translate(15 30)" d="M');
  b += `<path d="M40 30 L 70 6 L 96 26 L 124 4 L 150 28" fill="#ffd56a" stroke="#0b1430" stroke-width="3"/>`;
  b += `<path d="M40 130 C 80 150 120 150 160 130" stroke="#f4efe0" stroke-width="10" fill="none" opacity=".8"/>`;
  return svg(200, 180, defs, b);
});
add({ id: 'leviathan_fin', family: 'leviathan', ...L3V, canvas: [220, 160], pivot: [30, 140], groundLine: null, usage: 'part', material: 'energy', final: 'parts',
  animation: 'ondula por rotación sincronizada con el cuerpo', consumer: 'world/FlightLeviathan', brief: 'aleta-ala membranosa translúcida con radios dorados' }, () => {
  let b = `<path d="M30 140 C 40 60 120 10 210 12 C 170 50 150 90 160 150 C 120 120 70 120 30 140 Z" fill="#bfe6ff" opacity=".55" stroke="#0b1430" stroke-width="4"/>`;
  for (let i = 0; i < 5; i++) b += `<path d="M30 140 L ${90 + i * 28} ${30 + i * 18}" stroke="#ffd56a" stroke-width="3" opacity=".85"/>`;
  return svg(220, 160, '', b);
});
add({ id: 'leviathan_tail', family: 'leviathan', ...L3V, canvas: [260, 200], pivot: [30, 100], groundLine: null, usage: 'part', material: 'energy', final: 'parts',
  animation: 'último eslabón; en el barrido cruza la pantalla rotando', consumer: 'world/FlightLeviathan', brief: 'cola rematada en abanico de nube eléctrica' }, () => {
  let b = `<path d="M10 100 C 80 60 150 70 200 40 C 240 70 240 130 200 160 C 150 130 80 140 10 100 Z" fill="#2f5ea6" stroke="#0b1430" stroke-width="5"/>`;
  b += `<path d="M190 40 C 250 20 258 60 240 90 C 258 120 250 180 190 160" fill="#dff4ff" opacity=".75"/><path d="M200 70 l 30 30 l -30 30" stroke="#ffe680" stroke-width="5" fill="none"/>`;
  return svg(260, 200, '', b);
});
add({ id: 'sky_orb', family: 'leviathan', ...L3V, canvas: [96, 96], pivot: [48, 48], groundLine: null, usage: 'sprite', material: 'energy', final: 'sequence', frames: { min: 6, ms: 70 },
  animation: 'gira y pulsa en runtime', consumer: 'world/FlightLeviathan', brief: 'orbe de tormenta celeste con núcleo blanco y anillo eléctrico' }, () =>
  svg(96, 96, rad('o', [[0, '#ffffff'], [0.35, '#9fe6ff'], [1, '#2a6fd4', 0]]), `<circle cx="48" cy="48" r="46" fill="url(#o)"/><circle cx="48" cy="48" r="30" fill="none" stroke="#e8fbff" stroke-width="4" stroke-dasharray="14 10"/>`));

// ---------------------------------------------------------------- N2 · lago congelado: estados del hielo fino
for (const [st, n, label] of [['cracked', 7, 'agrietado'], ['fractured', 16, 'fracturado']] as [string, number, string][]) add({
  id: `plat_top_ice_${st}`, family: 'ice-lake', level: 2, sector: 'lago-congelado', canvas: [256, 128], pivot: [0, 0], groundLine: null, usage: 'tile', material: 'ice', final: 'states',
  states: ['intacto', 'agrietado', 'debilitado', 'fracturado', 'hundido'], animation: 'el runtime cambia de tile según la vida de la placa; al hundirse se retira y queda el agua',
  consumer: 'campaign/IceSheet', brief: `placa de hielo fino ${label}: grietas blancas ramificadas sobre azul helado, más oscuras cuanto más dañada` }, () => {
  const r = rng(st.length * 97 + 5);
  const defs = lin('g', [[0, st === 'fractured' ? '#a8d4ec' : '#c8e8f8'], [1, st === 'fractured' ? '#5d97bd' : '#86bfdf']]);
  let b = `<rect width="256" height="128" fill="url(#g)"/>`;
  for (let i = 0; i < n; i++) b += crack(r, 10 + r() * 236, r() * 60, 18 + r() * 26, '#2b5876', '#ffffff', 0.7);
  if (st === 'fractured') for (let i = 0; i < 6; i++) b += `<path d="M${r() * 256} ${r() * 128} l ${10 + r() * 30} ${r() * 20 - 10} l ${-r() * 20} ${10 + r() * 20} z" fill="#1d4a68" opacity=".55"/>`;
  b += `<rect width="256" height="6" fill="#ffffff" opacity=".35"/>`;
  return svg(256, 128, defs, b);
});

// ---------------------------------------------------------------- mecanismos de varias posiciones (acertijos de alineación)
add({ id: 'crystal_pylon', family: 'mechanism', level: 2, sector: 'caverna-glacial', canvas: [140, 260], pivot: [70, 254], groundLine: 254, usage: 'sprite', material: 'ice', final: 'states',
  states: ['apagado', 'azul', 'ámbar', 'violeta'], animation: 'el runtime lo tiñe según la posición y pulsa su brillo', consumer: 'campaign/Mechanism(crystal)',
  brief: 'cristal de energía sobre peana de piedra rúnica; núcleo que se ilumina en el color de cada posición' }, () => {
  const defs = lin('cr', [[0, '#ffffff'], [0.5, '#cfe8ff'], [1, '#7fa8d8']]) + lin('bs', [[0, '#5e6672'], [1, '#2a2f38']]);
  let b = `<ellipse cx="70" cy="252" rx="62" ry="9" fill="#000" opacity=".35"/><path d="M18 252 L30 205 L110 205 L122 252 Z" fill="url(#bs)" stroke="#11141a" stroke-width="4"/>`;
  b += `<path d="M30 214 h80 M36 232 h68" stroke="#9fb6d4" stroke-width="2" opacity=".6"/>`;
  b += `<path d="M70 8 L104 90 L92 200 L48 200 L36 90 Z" fill="url(#cr)" stroke="#2b3f5a" stroke-width="4" opacity=".92"/><path d="M70 8 L78 92 L70 200 L58 92 Z" fill="#ffffff" opacity=".45"/>`;
  return svg(140, 260, defs, b);
});
add({ id: 'statue_hero', family: 'mechanism', level: 3, sector: 'salon-heroes', canvas: [200, 380], pivot: [100, 372], groundLine: 372, usage: 'sprite', material: 'marble', final: 'states',
  states: ['norte', 'este', 'sur', 'oeste'], animation: 'gira sobre su peana (volteo + dial de orientación en el suelo)', consumer: 'campaign/Mechanism(statue)', virtual: [200, 380],
  brief: 'estatua de héroe de mármol (1.1H) con lanza y escudo sobre peana giratoria dorada; señala con la lanza' }, () => {
  const defs = lin('mb', [[0, '#fbf8f1'], [0.55, '#ddd5c6'], [1, '#9c9282']], 1, 0) + lin('mg', [[0, '#ffe9a0'], [0.5, '#d4a93c'], [1, '#7a5a14']], 0, 1) + lin('mc', [[0, '#cfc6b5'], [1, '#8a8070']], 0, 1);
  const st = 'stroke="#4a4438" stroke-width="3" stroke-linejoin="round"';
  // peana dorada giratoria
  let b = `<ellipse cx="100" cy="370" rx="88" ry="10" fill="#000" opacity=".4"/><path d="M28 336 h144 l-8 34 h-128 z" fill="url(#mg)" stroke="#5a4210" stroke-width="4"/><rect x="36" y="322" width="128" height="16" rx="4" fill="#ffe28a" stroke="#5a4210" stroke-width="3"/><path d="M50 352 h100" stroke="#5a4210" stroke-width="2" opacity=".6"/>`;
  // capa (detrás)
  b += `<path d="M78 136 C 56 190 50 260 58 322 L 132 322 C 140 260 134 190 118 136 Z" fill="url(#mc)" ${st}/><path d="M70 220 C 76 260 74 296 70 320 M100 200 C 102 250 100 290 98 320" stroke="#8a8070" stroke-width="2" fill="none" opacity=".7"/>`;
  // piernas con grebas y faldón
  b += `<path d="M84 246 L80 322 h16 l2 -76 Z M104 246 l2 76 h16 l-6 -76 Z" fill="url(#mb)" ${st}/><path d="M78 288 h20 M104 288 h20" stroke="#4a4438" stroke-width="3"/>`;
  b += `<path d="M76 214 h50 l6 38 h-62 z" fill="#ece5d6" ${st}/><path d="M84 216 v34 M96 216 v36 M108 216 v36 M120 216 v34" stroke="#8a8070" stroke-width="2"/>`;
  // coraza musculada
  b += `<path d="M76 138 C 70 170 72 200 76 216 h50 C 130 200 132 170 126 138 C 112 130 90 130 76 138 Z" fill="url(#mb)" ${st}/><path d="M86 160 C 94 168 108 168 116 160 M101 168 v40 M88 188 c8 4 18 4 26 0" stroke="#8a8070" stroke-width="2.5" fill="none"/>`;
  // brazo derecho alzado con lanza que SEÑALA (la orientación del dial manda)
  b += `<path d="M124 142 C 140 136 150 122 156 104" stroke="#d8cfbe" stroke-width="16" stroke-linecap="round" fill="none"/><path d="M124 142 C 140 136 150 122 156 104" stroke="#4a4438" stroke-width="3" fill="none" opacity=".5"/>`;
  b += `<path d="M118 226 L192 22" stroke="#7a6a48" stroke-width="7" stroke-linecap="round"/><path d="M186 20 l14 -18 l2 30 z" fill="url(#mg)" stroke="#5a4210" stroke-width="2"/>`;
  // escudo redondo con emblema en el brazo izquierdo
  b += `<circle cx="66" cy="184" r="38" fill="url(#mb)" ${st}/><circle cx="66" cy="184" r="30" fill="none" stroke="url(#mg)" stroke-width="5"/><path d="M66 164 l8 14 h-16 z M54 194 c6 8 18 8 24 0" fill="#d4a93c" stroke="#5a4210" stroke-width="2"/>`;
  // cabeza con yelmo corintio y penacho
  b += `<path d="M84 112 C 82 84 92 70 101 70 C 112 70 120 84 118 112 L112 130 h-22 Z" fill="url(#mb)" ${st}/><path d="M92 98 h18 M101 98 v22" stroke="#2a2620" stroke-width="4"/>`;
  b += `<path d="M78 76 C 86 40 120 36 130 70 C 118 58 98 56 86 74 Z" fill="#c0392b" stroke="#5a1a12" stroke-width="3"/><path d="M84 70 C 96 54 114 54 124 66" stroke="#ff8a6a" stroke-width="2" fill="none" opacity=".7"/>`;
  // grietas y musgo: el Olimpo está caído
  b += `<path d="M112 150 l-6 14 l8 10 l-4 12 M70 300 l6 -10" stroke="#5a5448" stroke-width="2" fill="none" opacity=".8"/><path d="M80 318 c6 -6 14 -4 18 2 M108 318 c4 -4 10 -4 14 0" stroke="#6a8a4a" stroke-width="4" fill="none" opacity=".6"/>`;
  return svg(200, 380, defs, b);
});
add({ id: 'mirror_stand', family: 'mechanism', level: 5, sector: 'mar-espejos', canvas: [160, 300], pivot: [80, 292], groundLine: 292, usage: 'sprite', material: 'void', final: 'states',
  states: ['0°', '45°', '90°', '135°'], animation: 'la luna del espejo gira; el reflejo del dial indica la orientación', consumer: 'campaign/Mechanism(mirror)',
  brief: 'espejo ovalado de plata oscura en marco de obsidiana con filigrana violeta; refleja un brillo cian' }, () => {
  const defs = rad('mi', [[0, '#e8fbff'], [0.6, '#7fb0d8'], [1, '#2a3a6a']]);
  let b = `<ellipse cx="80" cy="290" rx="64" ry="8" fill="#000" opacity=".35"/><rect x="70" y="200" width="20" height="88" fill="#1b1430"/><rect x="40" y="276" width="80" height="14" rx="4" fill="#2a2050"/>`;
  b += `<ellipse cx="80" cy="110" rx="62" ry="96" fill="#1b1430" stroke="#8a6aff" stroke-width="5"/><ellipse cx="80" cy="110" rx="48" ry="80" fill="url(#mi)"/><path d="M58 60 C 70 50 90 52 96 70" stroke="#ffffff" stroke-width="6" opacity=".6" fill="none"/>`;
  return svg(160, 300, defs, b);
});
add({ id: 'rune_stone', family: 'mechanism', level: 6, sector: 'acertijo-origen', canvas: [160, 220], pivot: [80, 214], groundLine: 214, usage: 'sprite', material: 'void', final: 'states',
  states: ['ceniza', 'tormenta', 'cielo', 'infierno', 'vacío'], animation: 'el glifo activo se ilumina en su color (un símbolo por mundo recorrido)', consumer: 'campaign/Mechanism(rune)',
  brief: 'monolito fracturado con cinco glifos de los cinco mundos; el activo brilla' }, () => {
  const defs = lin('rs', [[0, '#4a3f66'], [1, '#1a1430']]);
  let b = `<ellipse cx="80" cy="212" rx="64" ry="8" fill="#000" opacity=".35"/><path d="M24 212 L30 40 L60 12 L120 20 L136 212 Z" fill="url(#rs)" stroke="#0b0820" stroke-width="5"/>`;
  b += `<path d="M60 70 l20 -20 l20 20 l-20 20 z M54 120 h52 M80 100 v40 M58 160 c 10 -16 34 -16 44 0" stroke="#bfa8ff" stroke-width="4" fill="none" opacity=".7"/><path d="M40 190 l30 -20 l10 24" stroke="#000" stroke-width="3" fill="none" opacity=".6"/>`;
  return svg(160, 220, defs, b);
});
add({ id: 'secret_wall', family: 'mechanism', level: 1, sector: 'callejon', canvas: [240, 360], pivot: [120, 354], groundLine: 354, usage: 'sprite', material: 'concrete', final: 'states',
  states: ['intacto', 'agrietado', 'roto', 'derrumbado'], animation: 'grietas por tinte y temblor; al derrumbarse se retira con escombros', consumer: 'campaign/Mechanism(wall)',
  brief: 'tabique de ladrillo tapiado con un grafiti (pista: una flecha) y grietas que delatan el hueco detrás' }, () => {
  const r = rng(33);
  const defs = lin('br', [[0, '#7a4a3a'], [1, '#4a2a20']]);
  let b = `<rect x="6" y="6" width="228" height="348" fill="url(#br)" stroke="#1a0e08" stroke-width="5"/>`;
  for (let y = 6; y < 354; y += 24) for (let x = (y / 24) % 2 ? -20 : 6; x < 234; x += 48) b += `<rect x="${Math.max(6, x)}" y="${y}" width="${Math.min(46, 234 - Math.max(6, x))}" height="22" fill="#8a5644" opacity=".55" stroke="#2a160e" stroke-width="2"/>`;
  b += crack(r, 120, 40, 90, '#120804', '#ffffff', 0.15) + crack(r, 70, 160, 70, '#120804', '#ffffff', 0.15);
  b += `<path d="M60 230 h90 l-20 -18 m20 18 l-20 18" stroke="#ffd54a" stroke-width="10" fill="none" opacity=".85"/>`;
  return svg(240, 360, defs, b);
});
// ---------------------------------------------------------------- vacío: pozo y superficie que se desintegra (camino que desaparece, colapso final)
add({ id: 'voidshaft_wall', family: 'void-collapse', level: 5, sector: 'camino-desaparece', canvas: [256, 256], pivot: [0, 0], groundLine: null, usage: 'tile', material: 'void', final: 'single',
  animation: 'tile con parallax vertical', consumer: 'campaign/LavaAscent(theme void)', brief: 'arquitectura imposible fragmentada flotando en un vacío violeta con estrellas y grietas de luz' }, () => {
  const r = rng(909);
  let b = `<rect width="256" height="256" fill="#120c26"/>`;
  for (let i = 0; i < 40; i++) b += `<circle cx="${r() * 256}" cy="${r() * 256}" r="${0.6 + r() * 1.8}" fill="#e8deff" opacity="${0.3 + r() * 0.7}"/>`;
  for (let i = 0; i < 6; i++) { const x = r() * 220, y = r() * 220, w = 20 + r() * 40, h = 10 + r() * 30; b += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#2c2350" stroke="#8a6aff" stroke-width="2" opacity=".75" transform="rotate(${r() * 40 - 20} ${x} ${y})"/>`; }
  b += crack(r, 60, 0, 80, '#8ff0ff', '#ffffff', 0.4) + crack(r, 190, 120, 70, '#bfa8ff', '#ffffff', 0.4);
  return svg(256, 256, '', b);
});
add({ id: 'void_flow', family: 'void-collapse', level: 5, sector: 'camino-desaparece', canvas: [256, 128], pivot: [0, 0], groundLine: null, usage: 'tile', material: 'energy', final: 'sequence', frames: { min: 8, ms: 90 },
  animation: 'desplazamiento del tile + pulso', consumer: 'campaign/LavaAscent(theme void)', brief: 'marea de vacío que se traga la realidad: negro violeta con jirones de luz cian' }, () => {
  const r = rng(17);
  let b = `<rect width="256" height="128" fill="#1a0f3a"/>`;
  for (let i = 0; i < 12; i++) b += `<path d="M${r() * 256} ${r() * 128} q 20 -12 40 0 t 40 0" stroke="#8ff0ff" stroke-width="${1 + r() * 2}" fill="none" opacity="${0.3 + r() * 0.5}"/>`;
  for (let i = 0; i < 10; i++) b += `<circle cx="${r() * 256}" cy="${r() * 128}" r="${2 + r() * 5}" fill="#bfa8ff" opacity=".5"/>`;
  return svg(256, 128, '', b);
});

/** Catálogo completo (contratos) para el inventario de Codex. */
export const CAMPAIGN_ART: Record<string, ArtContract> = Object.fromEntries(Object.entries(LIB).map(([k, v]) => [k, v.contract]));
/** SVG de un recurso (se genera bajo demanda; nunca se guarda en disco). */
export function provisionalSvg(id: string): string {
  const e = LIB[id];
  if (!e) throw Error('Recurso de campaña desconocido: ' + id);
  return e.draw();
}
export const artKey = (id: string): string => 'cmp_' + id;
