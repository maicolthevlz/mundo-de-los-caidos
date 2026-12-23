import type { Fighter } from '../../core/Fighter';
import type { SocketName } from '../../core/Sockets';

// =====================================================================
//  PRESENCIA DE PERSONAJE
//
//  QUE RESUELVE
//  Un personaje quieto se lee como una ilustracion pegada. La solucion NO es
//  deformar el dibujo: los PNG llevan pelo, telas y accesorios fundidos con el
//  cuerpo, y estirarlos lo estropea. Lo que si se puede hacer sin tocar el
//  arte es que el personaje EMITA: chispas, brasas, jirones, esquirlas, aire.
//
//  REGLA DE CONTRASTE
//  Casi nada cuando esta tranquilo. Si un personaje echa rayos todo el rato,
//  dejan de significar nada. La frecuencia sube con sus medidores y con lo
//  que acaba de hacer, y vuelve a bajar sola.
//
//  ANCLAJE
//  Todo sale de un socket real del frame que se esta dibujando, asi que
//  acompaña a la animacion en vez de flotar a una altura fija.
// =====================================================================

/** Lo minimo que necesita de los sistemas de efectos que ya existen. */
export interface PresenciaCtx {
  arcos(x: number, y: number, n: number, dist: number, dirBias?: number, spread?: number, palette?: readonly [number, number]): void;
  particula(o: { x: number; y: number; vx: number; vy: number; ms: number; tam: number; tint: number; add: boolean; depth: number }): void;
  luz(x: number, y: number, r: number, a: number, ms: number, color?: number): void;
}

type Elemento = 'electrico' | 'vacio' | 'fuego' | 'divino' | 'bruto';

interface Perfil {
  elemento: Elemento;
  /** De donde sale lo que emite, por orden de preferencia. */
  focos: SocketName[];
  /** Ticks medios entre emisiones en calma. Mas alto = mas raro. */
  calma: number;
  /** Ticks medios al maximo de energia. */
  tension: number;
  tinte: number;
  tinte2: number;
}

const PERFILES: Record<string, Perfil> = {
  // Agresivo y contenido: la electricidad se escapa, no lo envuelve.
  KIBA: { elemento: 'electrico', focos: ['hand', 'chest'], calma: 260, tension: 46, tinte: 0x8fd4ff, tinte2: 0xffffff },
  // Oscuro y preciso: jirones que caen, nunca una capa que tape el diseño.
  SOREN: { elemento: 'vacio', focos: ['weapon', 'hand'], calma: 300, tension: 70, tinte: 0x8e1230, tinte2: 0xff3355 },
  // Elegante: brasas que suben despacio, no una antorcha.
  LUNA: { elemento: 'fuego', focos: ['hand', 'chest'], calma: 240, tension: 60, tinte: 0xff7a1a, tinte2: 0xffe08a },
  // Autoridad: esquirlas doradas que ASCIENDEN. Se nota aunque este quieto.
  AZAEL: { elemento: 'divino', focos: ['weapon', 'chest'], calma: 200, tension: 54, tinte: 0xffd257, tinte2: 0xfff6d8 },
  BRANN: { elemento: 'bruto', focos: ['chest'], calma: 420, tension: 150, tinte: 0xb9a68c, tinte2: 0xe8dbb2 },
  // FORMA LOBO: mas presente que Kiba humano, pero sigue sin estar cubierto
  // de electricidad permanentemente. Lo que cambia es la frecuencia, no que
  // emita siempre.
  LOBO: { elemento: 'electrico', focos: ['chest', 'hand'], calma: 150, tension: 26, tinte: 0x9fd8ff, tinte2: 0xffffff },
};

export class CharacterPresence {
  private t = 0;
  private proximo = 90;
  /** Sube con los golpes y las tecnicas; baja sola. 0..1 */
  private carga = 0;

  constructor(private readonly ctx: PresenciaCtx) {}

  /** Lo llama el combate: un golpe dado o recibido carga la presencia. */
  excitar(cuanto: number): void {
    this.carga = Math.min(1, this.carga + cuanto);
  }

  reiniciar(): void { this.carga = 0; this.t = 0; this.proximo = 90; }

  /**
   * Un tick de simulacion. `energia` y `super` son 0..1. No dibuja nada la
   * mayor parte del tiempo: esa es la idea.
   */
  tick(f: Fighter, charId: string, energia: number, sup: number, enCombate: boolean): void {
    const p = PERFILES[charId];
    if (!p || f.dead) return;
    this.carga *= 0.985;                       // vuelve sola a la calma
    this.t++;
    if (this.t < this.proximo) return;
    this.t = 0;

    // Intensidad. MANDA lo que el personaje acaba de HACER, no lo que tiene
    // en el medidor. Al reves, un personaje parado con la barra llena
    // chisporroteaba sin parar, que es exactamente lo contrario del contraste
    // buscado: si siempre hay energia visible, no significa nada.
    const inten = Math.min(1,
      this.carga * 0.80 + sup * 0.12 + energia * 0.05 + (enCombate ? 0.06 : 0));
    const periodo = p.calma + (p.tension - p.calma) * inten;
    // Reparto irregular: un periodo exacto se nota como un metronomo.
    this.proximo = Math.max(18, Math.round(periodo * (0.55 + Math.random() * 0.9)));
    if (inten < 0.13) return;                  // de verdad quieto: nada

    const punto = this.foco(f, p);
    if (!punto) return;
    this.emitir(f, p, punto, inten);
  }

  private foco(f: Fighter, p: Perfil): { x: number; y: number } | null {
    for (const s of p.focos) {
      const v = f.socket(s);
      if (v) return v;
    }
    return { x: f.x, y: f.y - f.z - 150 };
  }

  private emitir(f: Fighter, p: Perfil, o: { x: number; y: number }, inten: number): void {
    const c = this.ctx;
    const d = f.y + 20;
    switch (p.elemento) {
      case 'electrico':
        // Un chispazo corto, no un aura. Cuanto mas cargado, mas largo.
        c.arcos(o.x, o.y, 1 + (inten > 0.6 ? 1 : 0), 28 + inten * 46, f.facing, 1.4, [p.tinte, p.tinte2]);
        if (inten > 0.45) c.luz(o.x, o.y, 70 + inten * 60, 0.16 * inten, 150, p.tinte);
        break;
      case 'fuego':
        // Brasas que SUBEN despacio y se apagan.
        for (let i = 0; i < 1 + Math.round(inten * 2); i++) {
          c.particula({ x: o.x + (Math.random() - 0.5) * 26, y: o.y + (Math.random() - 0.5) * 20,
            vx: (Math.random() - 0.5) * 34, vy: -24 - Math.random() * 46,
            ms: 520 + Math.random() * 420, tam: 2 + Math.random() * 2,
            tint: Math.random() < 0.4 ? p.tinte2 : p.tinte, add: true, depth: d });
        }
        break;
      case 'divino':
        // Esquirlas que ascienden: autoridad incluso parado.
        for (let i = 0; i < 1 + Math.round(inten * 2); i++) {
          c.particula({ x: o.x + (Math.random() - 0.5) * 44, y: o.y + (Math.random() - 0.5) * 50,
            vx: (Math.random() - 0.5) * 18, vy: -34 - Math.random() * 40,
            ms: 680 + Math.random() * 520, tam: 2 + Math.random() * 3,
            tint: Math.random() < 0.35 ? p.tinte2 : p.tinte, add: true, depth: d });
        }
        if (inten > 0.5) c.luz(o.x, o.y, 90, 0.13 * inten, 220, p.tinte);
        break;
      case 'vacio':
        // Jirones que CAEN y se desintegran: pesan, no flotan.
        for (let i = 0; i < 1 + Math.round(inten * 2); i++) {
          c.particula({ x: o.x + (Math.random() - 0.5) * 38, y: o.y + (Math.random() - 0.5) * 30,
            vx: (Math.random() - 0.5) * 26, vy: 16 + Math.random() * 40,
            ms: 440 + Math.random() * 360, tam: 2 + Math.random() * 3,
            tint: Math.random() < 0.3 ? p.tinte2 : p.tinte, add: false, depth: d });
        }
        break;
      case 'bruto':
        // Nada luminoso: solo polvo que cae del cuerpo.
        c.particula({ x: o.x + (Math.random() - 0.5) * 30, y: o.y,
          vx: (Math.random() - 0.5) * 16, vy: 30 + Math.random() * 30,
          ms: 380, tam: 1.6, tint: p.tinte, add: false, depth: d });
        break;
    }
  }
}
