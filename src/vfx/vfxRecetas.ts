import type { VfxCtx, VfxDef } from './VectorFx';
import {
  anilloSuelo, arcoCorte, bandaSuelo, clamp01, emitir, fbm, golpe, grieta, hash, lengua, lerp,
  mezcla, pintarChispas, ramas, rayo, ruido, suave, trazoEnergia, trazoPerfil, type P,
} from './VectorCore';

// =====================================================================
//  COMPOSICIONES POR TECNICA
//
//  Cada personaje tiene su propia fisica visual, no el mismo efecto teñido:
//
//   KIBA   electricidad. Desplazamiento recursivo con ramas que SALTAN de
//          sitio varias veces por segundo. Violenta e impredecible.
//   LUNA   fuego. Lenguas independientes con su propia fase de ruido, asi
//          que ninguna late a la vez; nucleo incandescente y brasas que caen.
//   SOREN  vacio. Jirones oscuros con nucleo NEGRO y filo carmesi: resta luz
//          en vez de sumarla, que es lo que lo separa del fuego y del rayo.
//   AZAEL  divino corrupto. Oro fracturado con vetas carmesi; geometria casi
//          limpia que se QUIEBRA, no ruido organico.
//
//  Todas las fases nacen pequeñas: ninguna aparece ya formada.
// =====================================================================

// ---------------------------------------------------------------- paletas
const ELEC = { halo: 0x1b4fae, cuerpo: 0x5ab4ff, chispa: 0xaee2ff };
const FUEGO = { halo: 0x8c1d06, cuerpo: 0xff7a1a, nucleo: 0xffe08a, brasa: 0xff5a1a };
const VACIO = { halo: 0x1a0410, cuerpo: 0x8e1230, filo: 0xff3355 };
const DIVINO = { halo: 0x6b4a08, cuerpo: 0xffd257, nucleo: 0xfff6d8, corrupto: 0xc01f3a };
const CENIZA = { halo: 0x3a2a22, cuerpo: 0xc98a5a, nucleo: 0xffd8a8 };

/** Semilla que SALTA varias veces por segundo: una descarga no es estable. */
const salto = (c: VfxCtx, hz = 22) => c.semilla + Math.floor(c.total / (1000 / hz)) * 17.3;

// ============================================================ ELECTRICIDAD
/** Haz principal con ramas y chispas. El ladrillo de todo lo de Kiba. */
function haz(c: VfxCtx, a: P, b: P, grosor: number, alpha: number, nRamas = 4): void {
  const s = salto(c);
  const pr = rayo(a, b, { caos: Math.hypot(b.x - a.x, b.y - a.y) * 0.17, niveles: 5, semilla: s });
  trazoEnergia(c.g, pr, grosor, ELEC.cuerpo, ELEC.halo, alpha);
  const largo = Math.hypot(b.x - a.x, b.y - a.y) * 0.34;
  for (const r of ramas(pr, s + 3.7, nRamas, largo)) {
    trazoEnergia(c.g, r, grosor * 0.5, ELEC.cuerpo, ELEC.halo, alpha * 0.72);
  }
}

/** Erupcion electrica desde un punto del SUELO. Volt Breaker. */
const voltBreaker: VfxDef = {
  nace: 150, impacta: 260, muere: 420, anchor: 'ground', capa: 'detras', blend: 'add',
  suelta: true,
  pintar(c) {
    const g = c.g;
    // Crecimiento: pequeño al nacer, pleno en el impacto, colapso al morir.
    const esc = c.fase === 'nace' ? suave(c.u) * 0.55
      : c.fase === 'impacta' ? 0.55 + golpe(c.u) * 1.25
      : Math.max(0, 1 - suave(c.u)) * 0.6;
    if (esc <= 0.01) return;
    const alt = 400 * esc, ancho = 250 * esc;
    const al = c.fase === 'muere' ? 1 - suave(c.u) : 1;

    // Anillo de suelo rasgado, achatado por la perspectiva lateral.
    bandaSuelo(g, { x: 0, y: 0 }, ancho * 0.78, 0.32, c.total / 600, c.semilla,
      3.2 * esc, ELEC.cuerpo, ELEC.halo, al);

    // Columnas que brotan del punto de contacto, cada una con su inclinacion.
    const n = 7;
    for (let i = 0; i < n; i++) {
      const h = hash(c.semilla + i * 9.1);
      const sx = (h - 0.5) * ancho * 1.15;
      const alto = alt * (0.45 + hash(c.semilla + i * 4.4) * 0.85);
      haz(c, { x: sx * 0.25, y: 0 }, { x: sx, y: -alto }, 3.1 * esc, al * (0.55 + h * 0.45), 3);
    }
    // Grietas que se quedan: crecen durante el impacto y no retroceden.
    const crec = c.fase === 'nace' ? 0 : c.fase === 'impacta' ? suave(c.u) : 1;
    if (crec > 0) {
      for (const gr of grieta({ x: 0, y: 0 }, ancho * 1.25, 6, c.semilla + 51, crec, 0.36)) {
        trazoPerfil(g, gr, (t) => 4.2 * (1 - t) * esc, 0x120a06, al * 0.75);
        trazoPerfil(g, gr, (t) => 1.6 * (1 - t) * esc, ELEC.cuerpo, al * 0.55 * crec);
      }
    }
    if (c.fase === 'impacta' && c.u < 0.12 && c.chispas.length < 40) {
      c.chispas.push(...emitir(18, { x: 0, y: -10 }, c.semilla + 7, 540, -Math.PI / 2, 2.4, 0.5));
    }
    pintarChispas(g, c.chispas, c.dt, ELEC.chispa);
  },
};

/** Carga que se enrosca en el PUÑO. Sostenida hasta que se libera. */
const cargaMano: VfxDef = {
  nace: 120, viaja: 320, muere: 160, anchor: 'hand', blend: 'add',
  pintar(c) {
    const esc = c.fase === 'nace' ? suave(c.u) : c.fase === 'muere' ? 1 - suave(c.u) : 1;
    if (esc <= 0.01) return;
    const r = 46 * esc;
    // Anillos que orbitan en planos distintos: da volumen sin rellenar nada.
    for (let k = 0; k < 3; k++) {
      const f = c.total / 1000 * (2.2 + k * 0.7) + k * 2.1;
      const pts: P[] = [];
      for (let i = 0; i <= 18; i++) {
        const u = i / 18, a = u * Math.PI * 2 + f;
        const rr = r * (0.72 + (fbm(c.semilla + k * 3 + u * 5 + c.total / 400, 2) - 0.5) * 0.5);
        pts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr * (0.42 + 0.3 * Math.sin(f)) });
      }
      trazoPerfil(c.g, pts, (t) => 2.4 * esc * (0.4 + Math.sin(t * Math.PI) * 0.6), ELEC.cuerpo, 0.5);
    }
    // Arcos cortos que saltan dentro de la esfera.
    const s = salto(c, 26);
    for (let i = 0; i < 3; i++) {
      const a0 = hash(s + i) * Math.PI * 2, a1 = hash(s + i + 50) * Math.PI * 2;
      haz(c, { x: Math.cos(a0) * r * 0.8, y: Math.sin(a0) * r * 0.5 },
             { x: Math.cos(a1) * r * 0.8, y: Math.sin(a1) * r * 0.5 }, 1.9 * esc, 0.85, 1);
    }
    c.g.fillStyle(0xffffff, 0.55 * esc); c.g.fillCircle(0, 0, 5 * esc);
  },
};

/** Onda electrica rasante. */
const ondaElec: VfxDef = {
  nace: 90, muere: 330, anchor: 'ground', capa: 'detras', blend: 'add', suelta: true,
  pintar(c) {
    const u = c.fase === 'nace' ? suave(c.u) * 0.3 : 0.3 + suave(c.u) * 0.7;
    const al = c.fase === 'muere' ? Math.pow(1 - c.u, 1.6) : 1;
    const r = 260 * u;
    bandaSuelo(c.g, { x: 0, y: 0 }, r, 0.3, c.total / 500, c.semilla,
      3.4 * (1 - u * 0.5), ELEC.cuerpo, ELEC.halo, al);
    // Arcos que recorren el borde: el anillo no es una linea, es carga.
    const s = salto(c, 18);
    for (let i = 0; i < 4; i++) {
      const a = hash(s + i * 3.3) * Math.PI * 2;
      const p0 = { x: Math.cos(a) * r * 0.75, y: Math.sin(a) * r * 0.3 * 0.75 };
      const p1 = { x: Math.cos(a + 0.5) * r, y: Math.sin(a + 0.5) * r * 0.3 };
      haz(c, p0, p1, 1.6, al * 0.7, 1);
    }
  },
};

/** Arco de combo. Pequeño, seco, con filamentos que se deshilachan. */
function arcoCombo(tam: number, pal: typeof ELEC, dur: number): VfxDef {
  return {
    nace: dur * 0.35, impacta: dur * 0.2, muere: dur * 0.45, anchor: 'hand', blend: 'add', suelta: true,
    pintar(c) {
      const fase = c.fase;
      const u = fase === 'nace' ? suave(c.u) * 0.75 : fase === 'impacta' ? 0.75 + c.u * 0.25 : 1;
      const al = fase === 'muere' ? Math.pow(1 - c.u, 1.5) : 1;
      const r = tam * u;
      const a0 = -1.15, a1 = 1.15;
      const pr = arcoCorte({ x: -r * 0.35, y: 0 }, r, a0, a1, c.total / 400, c.semilla);
      trazoPerfil(c.g, pr, (t) => tam * 0.26 * Math.sin(t * Math.PI) * u, pal.halo, al * 0.3);
      trazoPerfil(c.g, pr, (t) => tam * 0.15 * Math.sin(t * Math.PI) * u, pal.cuerpo, al * 0.75);
      trazoPerfil(c.g, pr, (t) => tam * 0.055 * Math.sin(t * Math.PI) * u, 0xffffff, al * 0.95);
      // Filamentos que se quedan atras: lo que evita la media luna limpia.
      if (fase !== 'nace') {
        for (let i = 0; i < 4; i++) {
          const t = 0.2 + hash(c.semilla + i * 5.5) * 0.6;
          const idx = Math.floor(t * (pr.length - 1));
          const p = pr[idx];
          const d = tam * 0.3 * (0.4 + hash(c.semilla + i) * 0.9);
          const fin = { x: p.x - d, y: p.y + (hash(c.semilla + i * 2.2) - 0.5) * d };
          trazoPerfil(c.g, rayo(p, fin, { caos: d * 0.3, niveles: 3, semilla: c.semilla + i * 13 }),
            (tt) => 2.2 * (1 - tt), pal.cuerpo, al * 0.5);
        }
      }
      if (fase === 'impacta' && c.u < 0.2 && c.chispas.length < 14) {
        c.chispas.push(...emitir(6, { x: r * 0.5, y: 0 }, c.semilla + 3, 300, 0, 2.6, 0.3));
      }
      pintarChispas(c.g, c.chispas, c.dt, pal.chispa ?? 0xffffff, 700);
    },
  };
}

// =================================================================== FUEGO
/** Masa de fuego con lenguas independientes. Base de todo lo de Luna. */
function masaFuego(c: VfxCtx, cx: number, cy: number, tam: number, dir: number, al: number, n = 7): void {
  const g = c.g;
  for (let i = 0; i < n; i++) {
    const fase = c.semilla + i * 17.3;
    const l = tam * (0.55 + hash(fase) * 0.9);
    const sep = (i / (n - 1) - 0.5) * tam * 0.75;
    const base = { x: cx + sep * 0.3, y: cy + sep * 0.55 };
    const pts = lengua(base, dir, l, c.total / 1000, fase, 0.5);
    trazoPerfil(g, pts, (t) => tam * 0.34 * (1 - t * 0.85) * (0.6 + hash(fase + 2) * 0.6), FUEGO.halo, al * 0.3);
    trazoPerfil(g, pts, (t) => tam * 0.21 * (1 - t * 0.9), FUEGO.cuerpo, al * 0.65);
    trazoPerfil(g, pts, (t) => tam * 0.085 * (1 - t), FUEGO.nucleo, al * 0.9);
  }
  g.fillStyle(FUEGO.nucleo, al * 0.5); g.fillCircle(cx, cy, tam * 0.16);
}

/** Proyectil: nace en la mano, viaja deformandose, estalla al conectar. */
const brasaProyectil: VfxDef = {
  nace: 160, viaja: 420, impacta: 220, muere: 300, blend: 'add',
  pintar(c) {
    const g = c.g;
    if (c.fase === 'nace') {
      masaFuego(c, 0, 0, 52 * suave(c.u), 1, suave(c.u));
      return;
    }
    if (c.fase === 'viaja') {
      // Estela que se queda atras y se adelgaza.
      for (let k = 1; k <= 4; k++) {
        const d = k * 26;
        masaFuego(c, -d, Math.sin(c.total / 90 + k) * 4, 46 * (1 - k * 0.19), 1, 0.5 - k * 0.09, 4);
      }
      masaFuego(c, 0, 0, 56 + Math.sin(c.total / 70) * 5, 1, 1);
      if (c.chispas.length < 24 && Math.floor(c.total / 45) % 2 === 0) {
        c.chispas.push(...emitir(2, { x: -20, y: 0 }, c.semilla + c.total, 130, Math.PI * 0.85, 1.4, 0.45));
      }
      pintarChispas(g, c.chispas, c.dt, FUEGO.brasa, 420);
      return;
    }
    if (c.fase === 'impacta') {
      // La bola se abre: las lenguas salen en abanico, no es una esfera que crece.
      const e = golpe(c.u) * 2.1 + 0.5;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + hash(c.semilla + i) * 0.5;
        const l = 110 * e * (0.5 + hash(c.semilla + i * 3.1) * 0.9);
        const pts = lengua({ x: 0, y: 0 }, 1, l, c.total / 700, c.semilla + i * 9, 0.3);
        const rot = pts.map((p) => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) }));
        trazoPerfil(g, rot, (t) => 20 * e * (1 - t) * 0.5, FUEGO.halo, 0.3);
        trazoPerfil(g, rot, (t) => 11 * e * (1 - t) * 0.5, FUEGO.cuerpo, 0.7);
      }
      g.fillStyle(FUEGO.nucleo, 0.8 * Math.max(0, 1 - c.u * 1.6)); g.fillCircle(0, 0, 26 * e);
      if (c.u < 0.15 && c.chispas.length < 46) {
        c.chispas.push(...emitir(24, { x: 0, y: 0 }, c.semilla + 31, 420, -Math.PI / 2, Math.PI * 2, 0.75));
      }
      pintarChispas(g, c.chispas, c.dt, FUEGO.brasa, 760);
      return;
    }
    // Muere: brasas que respiran y se apagan por turnos, mas humo fino.
    const al = 1 - suave(c.u);
    for (let i = 0; i < 10; i++) {
      const h = hash(c.semilla + i * 6.2);
      const x = (h - 0.5) * 150, y = 10 + hash(c.semilla + i * 2.7) * 24;
      const p = clamp01(Math.sin(c.total / 180 + i) * 0.5 + 0.5) * al;
      g.fillStyle(mezcla(FUEGO.brasa, FUEGO.nucleo, p), p * 0.85);
      g.fillCircle(x, y, 1.6 + p * 2.2);
    }
    pintarChispas(g, c.chispas, c.dt, FUEGO.brasa, 760);
  },
};

/** Frente de llamas que corre por el suelo. */
const oleadaFuego: VfxDef = {
  nace: 120, impacta: 260, muere: 320, anchor: 'ground', capa: 'detras', blend: 'add', suelta: true,
  pintar(c) {
    const u = c.fase === 'nace' ? suave(c.u) * 0.4 : c.fase === 'impacta' ? 0.4 + suave(c.u) * 0.6 : 1;
    const al = c.fase === 'muere' ? Math.pow(1 - c.u, 1.4) : 1;
    const ancho = 300 * u;
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const x = t * ancho;
      const alto = (110 + fbm(c.semilla + t * 4 + c.total / 500, 2) * 110) * (1 - t * 0.45) * u;
      const pts = lengua({ x, y: 0 }, 0.25, alto, c.total / 900, c.semilla + i * 11.7, 0.7);
      trazoPerfil(c.g, pts, (tt) => 30 * (1 - tt) * u, FUEGO.halo, al * 0.26);
      trazoPerfil(c.g, pts, (tt) => 17 * (1 - tt) * u, FUEGO.cuerpo, al * 0.6);
      trazoPerfil(c.g, pts, (tt) => 6 * (1 - tt) * u, FUEGO.nucleo, al * 0.85);
    }
  },
};

// =================================================================== VACIO
/**
 * Jiron de vacio: nucleo NEGRO con filo carmesi. Resta luz en vez de sumarla,
 * asi que no se puede confundir con el fuego ni con el rayo aunque compartan
 * sitio en pantalla.
 */
function jironVacio(c: VfxCtx, pts: P[], grosor: number, al: number): void {
  trazoPerfil(c.g, pts, (t) => grosor * 2.6 * Math.sin(t * Math.PI), VACIO.halo, al * 0.55);
  trazoPerfil(c.g, pts, (t) => grosor * 1.5 * Math.sin(t * Math.PI), VACIO.cuerpo, al * 0.7);
  trazoPerfil(c.g, pts, (t) => grosor * 0.4 * Math.sin(t * Math.PI), VACIO.filo, al * 0.95);
}

/** Corte del vacio: el espacio se desgarra y los bordes se separan. */
const corteVacio: VfxDef = {
  nace: 110, impacta: 200, muere: 320, anchor: 'hand', blend: 'normal', suelta: true,
  pintar(c) {
    const u = c.fase === 'nace' ? suave(c.u) * 0.7 : c.fase === 'impacta' ? 0.7 + golpe(c.u) * 0.8 : 1;
    const al = c.fase === 'muere' ? Math.pow(1 - c.u, 1.3) : 1;
    const r = 150 * u;
    const pr = arcoCorte({ x: -r * 0.3, y: 0 }, r, -1.3, 1.3, c.total / 350, c.semilla);
    jironVacio(c, pr, 13 * u, al);
    // Desgarros laterales: el corte abre el espacio a ambos lados.
    for (let i = 0; i < 5; i++) {
      const t = 0.15 + hash(c.semilla + i * 4.1) * 0.7;
      const p = pr[Math.floor(t * (pr.length - 1))];
      const d = r * 0.3 * (0.4 + hash(c.semilla + i) * 0.9);
      const a = (hash(c.semilla + i * 7.7) - 0.5) * 2.2;
      const fin = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d };
      jironVacio(c, rayo(p, fin, { caos: d * 0.35, niveles: 3, semilla: c.semilla + i * 21 }), 4 * u, al * 0.7);
    }
  },
};

/** Latigazo de cadena: eslabones reales a lo largo de la trayectoria. */
const latigoCadena: VfxDef = {
  nace: 90, impacta: 160, muere: 240, anchor: 'hand', blend: 'normal', suelta: true,
  pintar(c) {
    const u = c.fase === 'nace' ? suave(c.u) : 1;
    const al = c.fase === 'muere' ? 1 - suave(c.u) : 1;
    const largo = 300 * u;
    const n = 16;
    const pts: P[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      // Comba que se tensa: al nacer cuelga, al impactar va recta.
      const comba = (1 - u) * 60 + Math.sin(t * Math.PI) * (26 - 20 * u);
      pts.push({ x: t * largo, y: comba + (fbm(c.semilla + t * 3 + c.total / 600, 2) - 0.5) * 12 });
    }
    jironVacio(c, pts, 5 * u, al * 0.8);
    // Eslabones: lo que lo hace cadena y no una cuerda de energia.
    for (let i = 1; i < n; i += 2) {
      const p = pts[i];
      const q = pts[i + 1] ?? p;
      const a = Math.atan2(q.y - p.y, q.x - p.x);
      c.g.lineStyle(2.4, 0x9aa3b4, al * 0.85);
      c.g.strokeEllipse(p.x, p.y, 15, 8.5);
      c.g.lineStyle(1.2, 0x2b3040, al * 0.6);
      c.g.strokeEllipse(p.x + Math.cos(a) * 7, p.y + Math.sin(a) * 7, 9, 13);
    }
  },
};

// ================================================================== DIVINO
/** Oro fracturado con vetas carmesi: majestuoso y podrido a la vez. */
const impactoDivino: VfxDef = {
  nace: 70, impacta: 200, muere: 340, blend: 'add', suelta: true,
  pintar(c) {
    const g = c.g;
    const e = c.fase === 'nace' ? suave(c.u) * 0.4 : c.fase === 'impacta' ? 0.4 + golpe(c.u) * 1.4 : Math.max(0, 1 - suave(c.u));
    const al = c.fase === 'muere' ? 1 - suave(c.u) : 1;
    if (e <= 0.01) return;
    // Esquirlas rectas que se quiebran: geometria divina ROTA, no ruido.
    const n = 11;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + hash(c.semilla + i) * 0.35;
      const l = 130 * e * (0.5 + hash(c.semilla + i * 3.7) * 0.9);
      const quiebro = 0.55 + hash(c.semilla + i * 2.2) * 0.3;
      const m = { x: Math.cos(a) * l * quiebro, y: Math.sin(a) * l * quiebro };
      const a2 = a + (hash(c.semilla + i * 5.9) - 0.5) * 0.8;
      const pts = [{ x: 0, y: 0 }, m, { x: m.x + Math.cos(a2) * l * (1 - quiebro), y: m.y + Math.sin(a2) * l * (1 - quiebro) }];
      trazoPerfil(g, pts, (t) => 11 * e * (1 - t), DIVINO.halo, al * 0.35);
      trazoPerfil(g, pts, (t) => 6 * e * (1 - t), DIVINO.cuerpo, al * 0.75);
      trazoPerfil(g, pts, (t) => 2 * e * (1 - t), DIVINO.nucleo, al * 0.95);
      // Veta corrupta recorriendo una esquirla de cada tres.
      if (i % 3 === 0) trazoPerfil(g, pts, (t) => 2.6 * e * (1 - t) * 0.6, DIVINO.corrupto, al * 0.8);
    }
    g.fillStyle(DIVINO.nucleo, al * 0.7 * Math.max(0, 1 - c.u)); g.fillCircle(0, 0, 15 * e);
  },
};

/** Sello: anillos concentricos con muescas y runas que giran a distinto ritmo. */
const selloDivino: VfxDef = {
  nace: 220, viaja: 500, muere: 300, anchor: 'ground', capa: 'detras', blend: 'add', suelta: true,
  pintar(c) {
    const g = c.g;
    const esc = c.fase === 'nace' ? suave(c.u) : c.fase === 'muere' ? 1 - suave(c.u) : 1;
    if (esc <= 0.01) return;
    const R = 150 * esc;
    for (let k = 0; k < 3; k++) {
      const r = R * (0.45 + k * 0.28);
      const giro = c.total / 1000 * (k % 2 ? -0.5 : 0.7);
      const muescas = 8 + k * 5;
      for (let i = 0; i < muescas; i++) {
        const a0 = (i / muescas) * Math.PI * 2 + giro;
        const a1 = a0 + (Math.PI * 2 / muescas) * 0.62;
        const pts: P[] = [];
        for (let s = 0; s <= 6; s++) {
          const a = lerp(a0, a1, s / 6);
          pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r * 0.36 });
        }
        trazoPerfil(g, pts, () => 3.4 * esc, DIVINO.cuerpo, 0.75);
        trazoPerfil(g, pts, () => 1.2 * esc, DIVINO.nucleo, 0.9);
      }
    }
    // Radios que laten hacia dentro.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + c.total / 1400;
      const p = clamp01(Math.sin(c.total / 220 + i) * 0.5 + 0.5);
      trazoPerfil(g, [{ x: 0, y: 0 }, { x: Math.cos(a) * R * 0.95, y: Math.sin(a) * R * 0.36 }],
        (t) => 2.6 * esc * (1 - t) * (0.4 + p), DIVINO.corrupto, 0.55);
    }
  },
};

// ================================================================= CENIZA
/** Golpe pesado al suelo: polvo, terrones y onda. Hercules y pesados. */
const golpeTierra: VfxDef = {
  nace: 80, impacta: 240, muere: 420, anchor: 'ground', capa: 'detras', blend: 'normal', suelta: true,
  pintar(c) {
    const g = c.g;
    const u = c.fase === 'nace' ? suave(c.u) * 0.25 : c.fase === 'impacta' ? 0.25 + suave(c.u) * 0.75 : 1;
    const al = c.fase === 'muere' ? Math.pow(1 - c.u, 1.3) : 1;
    const R = 300 * u;
    // Sabanas de polvo: elipses rasgadas, no un anillo limpio.
    for (let k = 0; k < 3; k++) {
      bandaSuelo(g, { x: 0, y: 0 }, R * (0.55 + k * 0.25), 0.3, c.total / 700 + k,
        c.semilla + k * 13, (9 - k * 2) * u, CENIZA.cuerpo, CENIZA.halo, al * 0.8);
    }
    const crec = c.fase === 'nace' ? 0 : c.fase === 'impacta' ? suave(c.u) : 1;
    for (const gr of grieta({ x: 0, y: 0 }, R * 1.1, 7, c.semilla + 77, crec, 0.34)) {
      trazoPerfil(g, gr, (t) => 5.5 * (1 - t) * u, 0x15100c, al * 0.8);
    }
    if (c.fase === 'impacta' && c.u < 0.1 && c.chispas.length < 34) {
      c.chispas.push(...emitir(20, { x: 0, y: -6 }, c.semilla + 5, 460, -Math.PI / 2, 2.8, 0.7));
    }
    pintarChispas(g, c.chispas, c.dt, CENIZA.nucleo, 1500);
  },
};

/** Marca maldita que respira en el suelo: zona peligrosa legible. */
const sueloMaldito: VfxDef = {
  nace: 240, viaja: 620, muere: 340, anchor: 'ground', capa: 'detras', blend: 'add', suelta: true,
  pintar(c) {
    const g = c.g;
    const esc = c.fase === 'nace' ? suave(c.u) : c.fase === 'muere' ? 1 - suave(c.u) : 1;
    if (esc <= 0.01) return;
    const R = 130 * esc;
    const lat = 0.75 + Math.sin(c.total / 260) * 0.25;
    for (let k = 0; k < 2; k++) {
      bandaSuelo(g, { x: 0, y: 0 }, R * (0.6 + k * 0.4), 0.34, c.total / 800 + k,
        c.semilla + k * 9, 3.2 * esc * lat, VACIO.cuerpo, VACIO.halo, 0.9);
    }
    // Esquirlas que flotan y suben: dice "no te quedes aqui".
    for (let i = 0; i < 7; i++) {
      const h = hash(c.semilla + i * 5.3);
      const a = h * Math.PI * 2 + c.total / 2000;
      const r = R * (0.3 + hash(c.semilla + i * 2.1) * 0.7);
      const sube = ((c.total / 12 + h * 300) % 70);
      const x = Math.cos(a) * r, y = Math.sin(a) * r * 0.34 - sube * 0.55;
      const s = 4 + h * 5;
      g.fillStyle(VACIO.filo, Math.max(0, 0.75 - sube / 70) * esc);
      g.fillTriangle(x, y - s, x - s * 0.55, y + s * 0.6, x + s * 0.55, y + s * 0.4);
    }
  },
};

// =================================================================== tabla
/**
 * El nombre de cada entrada coincide con la familia PNG equivalente, asi que
 * el cambio de modo no obliga a tocar ni un punto de llamada.
 */
export const VFX_VECTOR: Record<string, VfxDef> = {
  // --- KIBA
  kiba_volt_breaker: voltBreaker,
  kiba_electric_charge: cargaMano,
  fist_coil: cargaMano,
  electric_shockwave: ondaElec,
  universal_light_impact: arcoCombo(52, ELEC, 260),
  universal_medium_impact: arcoCombo(78, ELEC, 320),
  universal_heavy_impact: arcoCombo(110, ELEC, 420),
  universal_electric_impact: arcoCombo(96, ELEC, 380),
  kiba_electric_punch_impact: arcoCombo(104, ELEC, 360),
  // --- LUNA
  luna_scarlet_fire_projectile: brasaProyectil,
  luna_fire_wave: oleadaFuego,
  universal_fire_impact: brasaProyectil,
  // --- SOREN
  soren_void_slash: corteVacio,
  soren_void_chain_impact: corteVacio,
  chain_lash: latigoCadena,
  chain_spin: latigoCadena,
  universal_void_impact: corteVacio,
  // --- AZAEL
  azael_divine_impact: impactoDivino,
  azael_golden_seal: selloDivino,
  universal_divine_impact: impactoDivino,
  // --- ENEMIGOS Y JEFES
  herc_herculean_ground_slam: golpeTierra,
  elite_demonic_slam: golpeTierra,
  enemy_heavy_ground_slam: golpeTierra,
  cc_ground_break: golpeTierra,
  acolito_cursed_floor: sueloMaldito,
  acolito_cenith_mark: sueloMaldito,
};
