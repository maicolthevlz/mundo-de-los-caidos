// =====================================================================
//  NUCLEO VECTORIAL DE VFX
//
//  POR QUE NO SON FICHEROS SVG
//  Un .svg cargado en Phaser se convierte en una textura: un raster fijo.
//  Pierde sus animaciones internas, y volver a rasterizarlo cada frame para
//  recuperarlas es exactamente el coste que hay que evitar. Lo que hace falta
//  es lo que el SVG describe —trazados Bezier, ramificaciones, mascaras,
//  deformacion continua— DIBUJADO POR CODIGO en cada frame. Eso da
//  interpolacion real (no 8 ni 20 poses), responde al tiempo de simulacion y
//  cuesta una fraccion.
//
//  QUE HAY AQUI
//  Las herramientas de dibujo: ruido barato y determinista, desplazamiento
//  recursivo para rayos, espinas organicas para llamas, perfiles de grosor
//  variable para cortes, y elipses rasgadas en perspectiva para ondas de
//  suelo. Ninguna figura es un circulo ni un poligono regular: toda silueta
//  se construye con irregularidad controlada.
// =====================================================================

export type G = Phaser.GameObjects.Graphics;

// ------------------------------------------------------------------ ruido
/**
 * Hash determinista 1D. Determinista a proposito: con la misma semilla un
 * efecto se dibuja igual, asi que se puede congelar el juego y mirarlo frame
 * a frame sin que la forma cambie bajo el microscopio.
 */
export function hash(n: number): number {
  const s = Math.sin(n * 127.1) * 43758.5453123;
  return s - Math.floor(s);
}

/** Ruido de valor 1D con interpolacion suave: base de todo lo organico. */
export function ruido(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i) * (1 - u) + hash(i + 1) * u;
}

/** Varias octavas: detalle fino encima de la forma grande. */
export function fbm(x: number, octavas = 3): number {
  let v = 0, a = 0.5, fr = 1;
  for (let i = 0; i < octavas; i++) { v += ruido(x * fr) * a; fr *= 2.07; a *= 0.5; }
  return v;
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
/** Suavizado de entrada/salida: evita que una fase empiece o acabe de golpe. */
export const suave = (t: number) => t * t * (3 - 2 * t);
/** Golpe seco: sube rapido y cae lento. El perfil de un impacto. */
export const golpe = (t: number) => (t <= 0 ? 0 : t >= 1 ? 0 : Math.pow(1 - t, 1.9) * Math.pow(t * 6, 0.45));

export interface P { x: number; y: number }

// --------------------------------------------------------------- color
/** Mezcla dos colores 0xRRGGBB. Para que un nucleo pase a su halo sin saltos. */
export function mezcla(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  return ((lerp(ar, br, t) | 0) << 16) | ((lerp(ag, bg, t) | 0) << 8) | (lerp(ab, bb, t) | 0);
}

// ------------------------------------------------------- trazo con perfil
/**
 * Dibuja una polilinea con GROSOR VARIABLE, construyendo el contorno como
 * poligono relleno. Phaser no sabe hacer trazos de grosor variable, y un
 * trazo de grosor constante es justo lo que hace que un rayo parezca una
 * linea de icono. Con un perfil (fino-grueso-fino) el trazo tiene cuerpo.
 */
export function trazoPerfil(g: G, pts: P[], ancho: (t: number) => number, color: number, alpha: number): void {
  if (pts.length < 2) return;
  // Se rellena SEGMENTO A SEGMENTO, no como un unico contorno cerrado.
  // Un rayo con quiebros bruscos genera un contorno que se auto-intersecta, y
  // la triangulacion de Phaser no lo resuelve: no pintaba nada en pantalla.
  // Cada cuadrilatero de segmento es convexo y siempre se triangula bien,
  // ademas de costar menos que una pasada de earcut sobre 60 vertices.
  const n = pts.length;
  const izq: P[] = new Array(n), der: P[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    const nx = -dy / l, ny = dx / l;
    const w = Math.max(0.35, ancho(t)) * 0.5;
    izq[i] = { x: pts[i].x + nx * w, y: pts[i].y + ny * w };
    der[i] = { x: pts[i].x - nx * w, y: pts[i].y - ny * w };
  }
  g.fillStyle(color, alpha);
  for (let i = 0; i < n - 1; i++) {
    // Dos triangulos por segmento: la primitiva que Phaser dibuja directa.
    g.fillTriangle(izq[i].x, izq[i].y, der[i].x, der[i].y, izq[i + 1].x, izq[i + 1].y);
    g.fillTriangle(der[i].x, der[i].y, der[i + 1].x, der[i + 1].y, izq[i + 1].x, izq[i + 1].y);
  }
}

/**
 * Pinta un trazo en TRES CAPAS: halo ancho y tenue, cuerpo de color y nucleo
 * blanco fino. Es lo que separa "energia" de "una linea de color": el ojo lee
 * profundidad porque hay varias densidades superpuestas.
 */
export function trazoEnergia(g: G, pts: P[], base: number, color: number, halo: number, alpha: number): void {
  // CUATRO densidades, no tres, y con el halo MUY ancho respecto al nucleo.
  // Con un halo estrecho el trazo se lee como un tubo de neon de grosor
  // constante; el aire alrededor es lo que lo convierte en descarga.
  trazoPerfil(g, pts, (t) => base * 7.5 * (0.3 + Math.sin(t * Math.PI) * 0.7), halo, alpha * 0.07);
  trazoPerfil(g, pts, (t) => base * 3.6 * (0.3 + Math.sin(t * Math.PI) * 0.7), halo, alpha * 0.16);
  trazoPerfil(g, pts, (t) => base * 1.5 * (0.25 + Math.sin(t * Math.PI) * 0.75), color, alpha * 0.5);
  trazoPerfil(g, pts, (t) => base * 0.45 * (0.15 + Math.sin(t * Math.PI) * 0.85), 0xffffff, alpha * 0.92);
}

/**
 * Banda de suelo: el anillo NO es una linea. Son varias pasadas desplazadas
 * con grosor irregular mas puas radiales cortas. Una elipse de 2 px se lee
 * como un lazo de vector; esto se lee como suciedad levantada.
 */
export function bandaSuelo(g: G, c: P, radio: number, achatado: number, t: number,
                           semilla: number, grosor: number, color: number, halo: number, alpha: number): void {
  for (let k = 0; k < 3; k++) {
    const r = radio * (1 - k * 0.07);
    const pts = anilloSuelo(c, r, achatado, t + k * 0.7, semilla + k * 31.1, 0.2 + k * 0.1);
    const w = grosor * (1 - k * 0.25);
    trazoPerfil(g, pts, (u) => w * 3.4 * (0.4 + fbm(semilla + u * 9 + t, 2)), halo, alpha * 0.12);
    trazoPerfil(g, pts, (u) => w * (0.35 + fbm(semilla + u * 11 + t * 1.3, 2) * 1.5), color, alpha * 0.45);
  }
  // Puas: trozos del borde que salen disparados hacia fuera.
  for (let i = 0; i < 14; i++) {
    const u = hash(semilla + i * 5.7);
    const a = u * Math.PI * 2;
    const r0 = radio * 0.86, r1 = radio * (1.02 + hash(semilla + i * 2.9) * 0.3);
    const p0 = { x: c.x + Math.cos(a) * r0, y: c.y + Math.sin(a) * r0 * achatado };
    const p1 = { x: c.x + Math.cos(a) * r1, y: c.y + Math.sin(a) * r1 * achatado };
    trazoPerfil(g, [p0, p1], (tt) => grosor * 1.4 * (1 - tt), color, alpha * 0.55);
  }
}

// ------------------------------------------------------------------ rayo
export interface RayoOpts {
  /** Desorden lateral en px en el tramo mas ancho. */
  caos: number;
  /** Subdivisiones: 5 => 33 puntos. Mas = mas detalle fino. */
  niveles: number;
  /** Semilla: cambiarla cada cierto tiempo hace que el rayo "salte". */
  semilla: number;
}

/**
 * Rayo por DESPLAZAMIENTO RECURSIVO DEL PUNTO MEDIO. Cada subdivision empuja
 * el centro de cada tramo con ruido y la amplitud se reduce a la mitad, que
 * es como se forma una descarga real: grandes quiebros con detalle encima.
 * Nada de tres segmentos en zigzag.
 */
export function rayo(a: P, b: P, o: RayoOpts): P[] {
  let pts: P[] = [a, b];
  let amp = o.caos;
  for (let n = 0; n < o.niveles; n++) {
    const out: P[] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i], q = pts[i + 1];
      const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
      const dx = q.x - p.x, dy = q.y - p.y;
      const l = Math.hypot(dx, dy) || 1;
      const d = (ruido(o.semilla + n * 31.7 + i * 7.3) - 0.5) * 2 * amp;
      out.push({ x: mx + (-dy / l) * d, y: my + (dx / l) * d });
      out.push(q);
    }
    pts = out;
    amp *= 0.52;
  }
  return pts;
}

/**
 * Ramas que salen de un rayo principal. Una descarga sin ramificaciones se
 * lee como un cable; con ellas se lee como electricidad buscando camino.
 */
export function ramas(pts: P[], semilla: number, cuantas: number, largo: number): P[][] {
  const out: P[][] = [];
  for (let i = 0; i < cuantas; i++) {
    const h = hash(semilla + i * 13.7);
    const idx = Math.floor(lerp(pts.length * 0.15, pts.length * 0.9, h));
    const p = pts[Math.min(pts.length - 2, idx)];
    const q = pts[Math.min(pts.length - 1, idx + 1)];
    const ang = Math.atan2(q.y - p.y, q.x - p.x) + (hash(semilla + i * 5.1) - 0.5) * 2.4;
    const l = largo * (0.35 + hash(semilla + i * 3.3) * 0.8);
    const fin = { x: p.x + Math.cos(ang) * l, y: p.y + Math.sin(ang) * l };
    out.push(rayo(p, fin, { caos: l * 0.3, niveles: 3, semilla: semilla + i * 97.1 }));
  }
  return out;
}

// ----------------------------------------------------------------- llama
/**
 * Lengua de fuego: una espina que se curva y ondula con ruido que AVANZA en
 * el tiempo, asi que el contorno nunca se repite. Cada lengua tiene su propia
 * fase, de modo que un fuego de varias lenguas no late a la vez.
 */
export function lengua(origen: P, dir: number, largo: number, t: number, fase: number, curva = 0.35): P[] {
  const n = 11, pts: P[] = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const avance = largo * u;
    // El fuego se desvia mas cuanto mas lejos del origen, como el calor que sube.
    const lateral = (fbm(fase + u * 3.1 + t * 3.4, 3) - 0.5) * largo * curva * u;
    const alza = -Math.pow(u, 1.5) * largo * 0.42;
    pts.push({ x: origen.x + dir * avance, y: origen.y + alza + lateral });
  }
  return pts;
}

// ------------------------------------------------------------- corte/arco
/**
 * Arco de corte: un barrido con grosor fino-grueso-fino y borde posterior
 * deshilachado. El deshilachado es lo que impide que parezca una media luna
 * geometrica.
 */
export function arcoCorte(c: P, radio: number, a0: number, a1: number, t: number, semilla: number): P[] {
  const n = 22, pts: P[] = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const ang = lerp(a0, a1, u);
    const r = radio * (1 + (fbm(semilla + u * 4.2 + t * 1.6, 2) - 0.5) * 0.16);
    pts.push({ x: c.x + Math.cos(ang) * r, y: c.y + Math.sin(ang) * r });
  }
  return pts;
}

// -------------------------------------------------------- onda en el suelo
/**
 * Anillo APOYADO EN EL SUELO: elipse achatada (perspectiva lateral del
 * beat'em up) con radio irregular. Un circulo perfecto de frente se lee como
 * una pegatina vertical; esto se lee como algo que corre por el asfalto.
 */
export function anilloSuelo(c: P, radio: number, achatado: number, t: number, semilla: number, rasgado = 0.18): P[] {
  const n = 40, pts: P[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const ang = u * Math.PI * 2;
    const r = radio * (1 + (fbm(semilla + u * 6.3 + t * 0.9, 3) - 0.5) * 2 * rasgado);
    pts.push({ x: c.x + Math.cos(ang) * r, y: c.y + Math.sin(ang) * r * achatado });
  }
  return pts;
}

// ------------------------------------------------------------ grietas
/** Grieta ramificada que CRECE con el tiempo y se queda fijada al mundo. */
export function grieta(c: P, largo: number, cuantas: number, semilla: number, crec: number, achatado = 0.4): P[][] {
  const out: P[][] = [];
  for (let i = 0; i < cuantas; i++) {
    const ang = (i / cuantas) * Math.PI * 2 + hash(semilla + i) * 0.9;
    const l = largo * (0.45 + hash(semilla + i * 7.7) * 0.75) * clamp01(crec);
    const n = 7, pts: P[] = [];
    for (let k = 0; k < n; k++) {
      const u = k / (n - 1);
      const giro = (fbm(semilla + i * 3.1 + u * 5.0, 2) - 0.5) * 0.85;
      const r = l * u;
      pts.push({ x: c.x + Math.cos(ang + giro) * r, y: c.y + Math.sin(ang + giro) * r * achatado });
    }
    out.push(pts);
  }
  return out;
}

// --------------------------------------------------------------- particulas
export interface Chispa { x: number; y: number; vx: number; vy: number; vida: number; max: number; r: number }

/** Emite chispas con direccion sesgada: no una explosion radial uniforme. */
export function emitir(n: number, o: P, semilla: number, vel: number, sesgo: number, abanico: number, vida: number): Chispa[] {
  const out: Chispa[] = [];
  for (let i = 0; i < n; i++) {
    const a = sesgo + (hash(semilla + i * 11.3) - 0.5) * abanico;
    const v = vel * (0.4 + hash(semilla + i * 4.9) * 1.1);
    out.push({ x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      vida: vida * (0.55 + hash(semilla + i * 2.3) * 0.9), max: vida, r: 1.1 + hash(semilla + i * 8.1) * 2.4 });
  }
  return out;
}

/** Avanza las chispas con gravedad y rozamiento, y las pinta. */
export function pintarChispas(g: G, ch: Chispa[], dt: number, color: number, grav = 900): void {
  for (let i = ch.length - 1; i >= 0; i--) {
    const c = ch[i];
    c.vida -= dt;
    if (c.vida <= 0) { ch.splice(i, 1); continue; }
    c.vx *= 1 - 2.2 * dt; c.vy += grav * dt; c.vy *= 1 - 1.1 * dt;
    c.x += c.vx * dt; c.y += c.vy * dt;
    const a = clamp01(c.vida / c.max);
    g.fillStyle(mezcla(color, 0xffffff, a * 0.6), a * 0.9);
    g.fillCircle(c.x, c.y, c.r * (0.4 + a * 0.8));
  }
}
