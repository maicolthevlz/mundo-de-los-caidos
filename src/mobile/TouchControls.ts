import { Action, DOUBLE_TAP_MS } from '../config/controls';
import { touchInput } from './TouchInput';
import { mobileControls as cfg, sanitizeMobileCfg } from './mobileConfig';
import { initSafeArea, insets } from './safeArea';
import { haptic, hapticStop } from './haptics';
import { bus } from '../ui/debugBus';
import { THEMES, interfaceIcon, interfaceUrl, themeHex, touchArt, type InterfaceTheme, type TouchAction } from '../ui/InterfaceArt';

// =====================================================================
//  TouchControls — pad táctil del juego.
//
//  ¿Por qué overlay HTML y no objetos de Phaser?
//   · El mundo se dibuja con Scale.FIT a 1920x1080: en un móvil 20:9 el
//     canvas deja bandas laterales. Un overlay que cubre TODA la ventana
//     coloca el joystick y los botones EN esas bandas → no tapan juego.
//   · Eventos Pointer nativos: multitouch real, pointercancel/capture
//     (el dedo puede salirse del botón sin que se "pegue" el estado).
//   · Coste de render nulo para Phaser: no hay draw calls por frame; el
//     movimiento del stick es un transform compuesto por la GPU.
//
//  El pad NO conoce al jugador: sólo escribe en TouchInput, que es lo que
//  lee InputManager (igual que el teclado y el mando).
// =====================================================================

type BtnId = TouchAction;

interface Btn {
  id: BtnId;
  el: HTMLDivElement;       // zona táctil (mayor que el círculo visible)
  art: HTMLImageElement;
  cooldown: HTMLSpanElement;
  face: HTMLDivElement;     // círculo visible
  r: number;                // radio visual
  hitR: number;             // radio de la zona táctil
  cx: number; cy: number;
  pointers: Set<number>;
  action: Action | null;
  /** SUPER: pulsación larga = segundo super. */
  holdTimer?: number;
  holdFired?: boolean;
  disabled?: boolean;
}

const CSS = `
#pad{position:fixed;inset:0;z-index:30;pointer-events:none;touch-action:none;
  -webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;
  font-family:Impact,"Arial Black",sans-serif;transition:opacity .28s ease-out;will-change:opacity}
#pad.hidden{display:none}
#pad .zone{position:absolute;pointer-events:auto;touch-action:none;background:transparent}
#pad .joy{position:absolute;border-radius:50%;pointer-events:none;
  background:radial-gradient(circle at 50% 42%,rgba(28,34,48,.46),rgba(6,8,13,.62) 68%,rgba(4,5,9,.30) 100%);
  border:2px solid rgba(138,164,198,.42);
  box-shadow:inset 0 0 22px rgba(4,8,16,.75),0 0 10px rgba(0,0,0,.45);
  transition:opacity .18s ease-out}
#pad .joy .cross{position:absolute;inset:0;border-radius:50%;opacity:.5;
  background:
    linear-gradient(to right,transparent calc(50% - .9px),rgba(150,180,215,.26) 50%,transparent calc(50% + .9px)),
    linear-gradient(to bottom,transparent calc(50% - .9px),rgba(150,180,215,.26) 50%,transparent calc(50% + .9px))}
#pad .joy .rim{position:absolute;border-radius:50%;inset:14%;border:1px solid rgba(111,192,255,.20)}
#pad .knob{position:absolute;border-radius:50%;pointer-events:none;
  background:radial-gradient(circle at 46% 36%,rgba(126,150,186,.80),rgba(26,33,48,.88) 62%,rgba(10,13,20,.92));
  border:2px solid rgba(111,192,255,.66);
  box-shadow:0 0 14px rgba(44,96,150,.42),inset 0 2px 7px rgba(190,220,255,.22);
  will-change:transform;transition:box-shadow .09s linear}
#pad .joy.on{border-color:rgba(111,192,255,.62)}
#pad .knob.on{box-shadow:0 0 22px rgba(90,170,255,.60),inset 0 2px 7px rgba(200,230,255,.30)}

#pad .btn{position:absolute;pointer-events:auto;touch-action:none;display:grid;place-items:center}
#pad .face{position:relative;border-radius:50%;display:grid;place-items:center;
  background:conic-gradient(from 40deg,#121d32cc,#334872da,#111521d9,#53382dca,#121d32cc);
  border:2px solid rgba(218,193,144,.69);
  box-shadow:inset 0 0 18px rgba(4,8,16,.70),0 1px 8px rgba(0,0,0,.40);
  transition:transform .055s ease-out,box-shadow .07s ease-out,border-color .07s ease-out,opacity .14s linear;
  will-change:transform}
#pad .face .vv-glyph{width:59%;height:59%;color:rgba(214,228,246,.86);
  filter:drop-shadow(0 1px 1px rgba(0,0,0,.6));transition:color .07s linear}
#pad .face::after{content:"";position:absolute;inset:9%;border:1px solid #cfbc8a54;border-radius:36%;transform:rotate(45deg);pointer-events:none}
#pad .btn.down .face{transform:scale(.87);filter:brightness(1.25)}
#pad .btn.down .face .vv-glyph{color:#fff}

/* ATTACK: acento rojo (es el botón principal) */
#pad .btn.attack .face{border-color:rgba(216,80,52,.58)}
#pad .btn.attack.down .face{border-color:rgba(255,124,72,.95);box-shadow:0 0 26px rgba(255,92,40,.55),inset 0 0 18px rgba(90,20,8,.6)}
/* JUMP / SPECIAL: azul eléctrico */
#pad .btn.jump.down .face{border-color:rgba(130,200,255,.95);box-shadow:0 0 22px rgba(80,170,255,.50),inset 0 0 16px rgba(10,30,60,.6)}
#pad .btn.special .face{border-color:rgba(111,192,255,.52)}
#pad .btn.special.down .face{border-color:rgba(150,215,255,.98);box-shadow:0 0 24px rgba(90,180,255,.58),inset 0 0 16px rgba(10,30,60,.6)}
/* SUPER: dorado cuando está listo */
#pad .btn.super .face{border-color:rgba(255,205,105,.42)}
#pad .btn.super.ready .face{border-color:rgba(255,214,110,.92);box-shadow:0 0 18px rgba(255,185,60,.34),inset 0 0 16px rgba(50,32,4,.5)}
#pad .btn.super.down .face{border-color:#ffe6a8;box-shadow:0 0 30px rgba(255,200,70,.70),inset 0 0 18px rgba(60,38,4,.6)}
#pad .btn.grab.down .face,#pad .btn.transform.down .face{border-color:rgba(190,210,235,.95);box-shadow:0 0 18px rgba(140,180,225,.45)}
/* OVERDRIVE: sólo existe en pantalla con la barra llena, así que late para que se vea */
#pad .btn.overdrive .face{border-color:rgba(255,124,72,.85);animation:odPulse 1.15s ease-in-out infinite}
#pad .btn.overdrive .face .vv-glyph{color:#ffd0a8}
#pad .btn.overdrive.down .face{animation:none;border-color:#fff0d8;box-shadow:0 0 32px rgba(255,120,40,.75),inset 0 0 18px rgba(70,24,4,.6)}
@keyframes odPulse{
  0%,100%{box-shadow:0 0 10px rgba(255,110,40,.30),inset 0 0 16px rgba(60,20,4,.5)}
  50%{box-shadow:0 0 26px rgba(255,140,60,.70),inset 0 0 16px rgba(60,20,4,.5)}}
@media (prefers-reduced-motion:reduce){#pad .btn.overdrive .face{animation:none}}
#pad .btn.pause .face{border-color:rgba(138,164,198,.34)}
#pad .btn.pause.down .face{border-color:rgba(200,220,245,.9);box-shadow:0 0 16px rgba(150,190,230,.45)}

/* sin recurso: se ve, pero se nota que aún no se puede usar */
#pad .btn.off .face{opacity:.40}
#pad .btn.off .face .vv-glyph{color:rgba(150,162,180,.62)}

#pad .badge{position:absolute;top:-2%;right:-2%;min-width:34%;height:34%;border-radius:999px;
  display:none;place-items:center;background:rgba(10,13,20,.86);border:1.5px solid rgba(255,214,110,.9);
  color:#ffe6a8;font-size:0;box-shadow:0 0 10px rgba(255,190,70,.45)}
#pad .btn.super.hold2 .badge{display:grid}
#pad .badge span{font-size:12px;line-height:1;letter-spacing:.25px;padding:0 .18em}

#pad #padDbg{position:absolute;inset:0;pointer-events:none;display:none}
#pad.dbg #padDbg{display:block}
#pad .joy,#pad .knob,#pad .face{
  background-color:transparent;background-repeat:no-repeat;background-position:center;background-size:contain;
  border:0;box-shadow:none
}
#pad .joy{background-image:var(--pad-gimbal);opacity:.78}
#pad .joy .cross,#pad .joy .rim,#pad .face::after{display:none}
#pad .knob{background-image:var(--pad-knob);filter:drop-shadow(0 0 6px var(--pad-accent))}
#pad .face{background-image:var(--pad-rim);filter:drop-shadow(0 0 4px var(--pad-accent))}
#pad .face .pad-art{width:58%;height:58%;z-index:1;object-fit:contain;pointer-events:none}
#pad .btn.down .face{filter:brightness(1.35) drop-shadow(0 0 9px var(--pad-accent));box-shadow:none}
#pad .btn.off .face{opacity:.6;filter:grayscale(.65)}
#pad .btn.hot .face{filter:drop-shadow(0 0 10px var(--pad-accent))}
#pad .pad-cool{position:absolute;inset:7%;z-index:2;border-radius:50%;display:grid;place-items:center;color:#fff4e0;font:700 13px system-ui;background:#0b0d18b5;box-shadow:inset 0 -2px var(--pad-accent)}
#pad .pad-cool[hidden]{display:none}
#pad .btn.overdrive .face{animation:none}
@media (prefers-reduced-motion:reduce){#pad,#pad *{transition-duration:1ms!important}}
`;

const DEADZONE_MIN = 0.02;

class TouchControls {
  mounted = false;
  private root!: HTMLDivElement;
  private zone!: HTMLDivElement;
  private joy!: HTMLDivElement;
  private knob!: HTMLDivElement;
  private dbg?: HTMLCanvasElement;
  private btns: Btn[] = [];
  private byEl = new Map<HTMLElement, Btn>();

  // --- joystick
  private joyPointer: number | null = null;
  private joyCx = 0; private joyCy = 0;     // centro activo
  private homeX = 0; private homeY = 0;     // centro en reposo
  private joyR = 60; private knobR = 28;
  private cMinX = 0; private cMaxX = 0; private cMinY = 0; private cMaxY = 0;
  private lastDashDir = 0; private lastDashAt = -1e9;
  private dashArmed = true;

  // --- estado
  private visible = false;
  private lastTouchAt = 0;
  private dimmed = false;
  private hideTimer = 0;
  private onPause: (() => void) | null = null;
  private super2Ready = false;
  private theme?: InterfaceTheme;
  private shownArt = new Map<BtnId, string>();
  private livePointers = new Map<number, { x: number; y: number; on: string }>();
  private vw = 0; private vh = 0;
  /** Sube en cada relayout: el HUD lo usa para recolocarse sólo cuando hace falta. */
  layoutId = 0;
  private canvasRect: { x: number; y: number; w: number; h: number } | null = null;

  // ------------------------------------------------------------------ montaje
  mount(): void {
    if (this.mounted) return;
    sanitizeMobileCfg();
    const style = document.createElement('style');
    style.id = 'pad-css';
    style.textContent = CSS;
    document.head.appendChild(style);

    const root = document.createElement('div');
    root.id = 'pad';
    root.className = 'hidden';
    root.style.setProperty('--pad-gimbal', 'url(' + interfaceUrl('gimbal') + ')');
    root.style.setProperty('--pad-knob', 'url(' + interfaceUrl('knob') + ')');
    root.style.setProperty('--pad-rim', 'url(' + interfaceUrl('rim') + ')');
    this.root = root;

    this.zone = document.createElement('div');
    this.zone.className = 'zone';
    root.appendChild(this.zone);

    this.joy = document.createElement('div');
    this.joy.className = 'joy';
    this.joy.innerHTML = '<div class="cross"></div><div class="rim"></div>';
    root.appendChild(this.joy);

    this.knob = document.createElement('div');
    this.knob.className = 'knob';
    root.appendChild(this.knob);

    const mk = (id: BtnId, action: Action | null): Btn => {
      const el = document.createElement('div');
      el.className = `btn ${id}`;
      const face = document.createElement('div');
      face.className = 'face';
      const label = { attack: 'Ataque', jump: 'Salto', special: 'Especial', super: 'Súper', grab: 'Agarre', transform: 'Transformación', overdrive: 'Overdrive', pause: 'Pausa' }[id];
      el.setAttribute('aria-label', label);
      face.innerHTML = interfaceIcon(id, 'pad-art') + (id === 'super' ? '<div class="badge"><span>×2</span></div>' : '');
      const cooldown = document.createElement('span');
      cooldown.className = 'pad-cool';
      cooldown.hidden = true;
      face.append(cooldown);
      const art = face.querySelector<HTMLImageElement>('.pad-art')!;
      el.appendChild(face);
      root.appendChild(el);
      const b: Btn = { id, el, face, art, cooldown, r: 10, hitR: 10, cx: 0, cy: 0, pointers: new Set(), action };
      this.byEl.set(el, b);
      return b;
    };
    // ATTACK se crea ÚLTIMO a propósito: queda por encima en el DOM, así en el
    // improbable caso de que dos zonas táctiles se toquen, gana el botón principal.
    this.btns = [
      mk('jump', 'jump'),
      mk('special', 'special'),
      mk('super', 'super1'),
      mk('grab', 'grab'),
      mk('transform', 'transform'),
      mk('overdrive', 'overdrive'),
      mk('pause', null),
      mk('attack', 'attack'),
    ];

    this.dbg = document.createElement('canvas');
    this.dbg.id = 'padDbg';
    root.appendChild(this.dbg);

    document.body.appendChild(root);
    this.bind();
    initSafeArea(() => this.layout());
    this.layout();
    window.addEventListener('resize', this.onResize, { passive: true });
    window.addEventListener('orientationchange', this.onResize, { passive: true });
    visualViewport?.addEventListener('resize', this.onResize, { passive: true });
    this.hideTimer = window.setInterval(() => this.tickAutoHide(), 300);
    this.mounted = true;
    touchInput.active = true;
  }

  destroy(): void {
    if (!this.mounted) return;
    this.releaseAll();
    clearInterval(this.hideTimer);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('orientationchange', this.onResize);
    visualViewport?.removeEventListener('resize', this.onResize);
    this.root.remove();
    document.getElementById('pad-css')?.remove();
    this.btns = []; this.byEl.clear();
    this.mounted = false;
    touchInput.active = false;
  }

  private onResize = (): void => { this.layout(); };

  // ------------------------------------------------------------------ layout responsive
  /**
   * Todo se deriva del viewport y de la safe area; nada de píxeles fijos.
   * `u` (unidad base) sale del ALTO del viewport —en horizontal es el lado
   * corto— acotado para que en tablets los controles no se vuelvan enormes.
   */
  layout(): void {
    if (!this.mounted) return;
    const vw = Math.round(visualViewport?.width ?? window.innerWidth);
    const vh = Math.round(visualViewport?.height ?? window.innerHeight);
    this.vw = vw; this.vh = vh;
    const ins = insets();
    const u = Math.max(300, Math.min(vh, 520));
    const s = cfg.scale;
    const m = u * 0.075 * cfg.margin;                      // margen de comodidad (encima de la safe area)
    const L = ins.left + m, R = ins.right + m, B = ins.bottom + m, T = ins.top + m * 0.55;

    // ---- joystick (tercio inferior izquierdo, nunca pegado a la esquina)
    const jR = u * 0.19 * cfg.joystickSize * s;
    this.joyR = jR;
    this.knobR = jR * 0.45;
    this.homeX = L + jR + u * 0.02;
    this.homeY = vh - B - jR;
    // región donde el joystick flotante puede aparecer: acotada para que nunca quede incómodo
    this.cMinX = L + jR * 0.86;
    this.cMaxX = Math.min(vw * 0.42, this.homeX + u * 0.30);
    this.cMinY = Math.max(vh * 0.40 + jR * 0.5, this.homeY - u * 0.26);
    this.cMaxY = vh - B - jR * 0.86;
    // zona de captura: MUCHO mayor que el dibujo (todo el cuadrante inferior izquierdo)
    const zx1 = Math.max(jR * 2.5, vw * 0.40);
    const zy0 = Math.min(vh * 0.32, this.cMinY - jR);
    Object.assign(this.zone.style, {
      left: '0px', top: `${Math.max(0, zy0)}px`, width: `${zx1}px`, height: `${vh - Math.max(0, zy0)}px`,
    });
    this.placeJoy(this.homeX, this.homeY);
    this.setKnob(0, 0);

    // ---- botones: arco/diamante ergonómico anclado en la esquina inferior derecha
    const aR = u * 0.125 * cfg.buttonSize * s;
    const jumpR = aR * 0.86, spR = aR * 0.84, suR = aR * 0.78, gR = aR * 0.64, tR = aR * 0.56, pR = aR * 0.47;
    const odR = aR * 0.60;
    // 1.30: separación mínima para que las ZONAS TÁCTILES (no sólo los círculos
    // visibles) NO se solapen. Con 1.16 un toque en el borde superior de ATTACK
    // podía caer en JUMP, que es justo lo que arruina un combo.
    const d = (aR + jumpR) * 1.30 * cfg.spacing;
    const ax = vw - R - aR, ay = vh - B - aR;

    const put = (id: BtnId, cx: number, cy: number, r: number, hitMul: number, on = true): void => {
      const b = this.btns.find((x) => x.id === id);
      if (!b) return;
      if (!on) { b.el.style.display = 'none'; b.cx = -9999; return; }
      b.el.style.display = 'grid';
      b.r = r; b.hitR = r * hitMul; b.cx = cx; b.cy = cy;
      const hs = b.hitR * 2;
      Object.assign(b.el.style, { left: `${cx - b.hitR}px`, top: `${cy - b.hitR}px`, width: `${hs}px`, height: `${hs}px` });
      Object.assign(b.face.style, { width: `${r * 2}px`, height: `${r * 2}px`, fontSize: `${r}px` });
    };

    //        TRANSFORM
    //
    //   SUPER
    //          JUMP           ← arco para el pulgar derecho: ATTACK es el punto
    //  GRAB  SPECIAL          de descanso (esquina) y el resto queda en abanico
    //                ATTACK   hacia arriba-izquierda; SUPER es el más alejado.
    put('attack', ax, ay, aR, 1.26);
    put('jump', ax + d * 0.04, ay - d * 1.00, jumpR, 1.30);
    put('special', ax - d * 0.92, ay - d * 0.46, spR, 1.30);
    put('super', ax - d * 1.15, ay - d * 1.30, suR, 1.26);
    // GRAB va ARRIBA-izquierda del grupo (no abajo): la franja inferior central
    // se deja libre para los subtítulos y la barra del jefe final.
    put('grab', ax - d * 1.78, ay - d * 0.72, gR, 1.32, cfg.showGrab);
    put('transform', ax - d * 0.55, Math.max(T + tR * 1.35, ay - d * 2.15), tR, 1.28, cfg.showTransform);
    // OVERDRIVE: continúa el abanico MÁS ALLÁ de GRAB, y sólo aparece con la
    // barra llena. NO va en la columna de JUMP: en pantallas bajas (16:9 de
    // 412px) esa columna no tiene hueco y el botón acababa pisando PAUSA o
    // JUMP — un toque abría el menú en vez de gastar la barra.
    put('overdrive', Math.max(zx1 + odR * 1.45, ax - d * 2.45), ay - d * 1.25, odR, 1.30, this.odReady);
    put('pause', vw - ins.right - pR * 1.9, ins.top + pR * 1.9, pR, 1.45);

    this.layoutId++;

    this.applyConfig();
    this.drawDebug();
  }

  /**
   * "Época" del layout para el HUD: cambia cuando se recoloca el pad O cuando el
   * lienzo de Phaser cambia de tamaño/posición. El HUD la consulta cada frame
   * (la comprobación del lienzo va limitada a 4 veces por segundo).
   */
  hudEpoch(): number {
    const now = performance.now();
    if (now - this.lastCanvasCheck > 250) { this.lastCanvasCheck = now; this.canvas(); }
    return this.layoutId;
  }
  private lastCanvasCheck = -1e9;

  /**
   * Rectángulo del lienzo de Phaser en px de pantalla. Se lee en el momento y NO
   * se cachea en layout(): el ScaleManager de Phaser redimensiona el canvas en su
   * propio listener de resize, que puede ejecutarse DESPUÉS del nuestro — una
   * medida cacheada ahí sale desfasada y el HUD se coloca mal justo al rotar.
   */
  private canvas(): { x: number; y: number; w: number; h: number } | null {
    const cv = document.querySelector('#game canvas') as HTMLCanvasElement | null;
    if (!cv) return null;
    const r = cv.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return null;
    const out = { x: r.x, y: r.y, w: r.width, h: r.height };
    const p = this.canvasRect;
    // si el lienzo ha cambiado de tamaño/posición, el HUD tiene que recolocarse
    if (!p || Math.abs(p.w - out.w) > 1 || Math.abs(p.h - out.h) > 1 || Math.abs(p.x - out.x) > 1 || Math.abs(p.y - out.y) > 1) {
      this.canvasRect = out;
      this.layoutId++;
    }
    return out;
  }

  /**
   * Columna CENTRAL LIBRE (en coordenadas de juego, 0..1920) dentro de la banda
   * vertical [y0,y1] de juego: lo que el HUD puede usar sin quedar debajo de un
   * control. Se calcula de la geometría ya resuelta del pad, así el HUD se adapta
   * a cualquier pantalla y a cualquier tamaño de botón que elija el jugador —
   * nada de números mágicos válidos sólo para un móvil.
   */
  freeColumn(y0: number, y1: number): { x0: number; x1: number } | null {
    if (!this.mounted) return null;
    const r = this.canvas();
    if (!r) return null;
    const gx = (sx: number) => ((sx - r.x) / r.w) * 1920;
    const gy = (sy: number) => ((sy - r.y) / r.h) * 1080;
    let x0 = 0, x1 = 1920;
    // lado izquierdo: la zona de captura del joystick y el círculo más a la derecha que puede ocupar
    const zTop = parseFloat(this.zone.style.top) || 0;
    const zRight = (parseFloat(this.zone.style.left) || 0) + (parseFloat(this.zone.style.width) || 0);
    if (gy(zTop) < y1 && gy(this.vh) > y0) x0 = Math.max(x0, gx(zRight));
    if (gy(this.cMinY - this.joyR) < y1 && gy(this.cMaxY + this.joyR) > y0) x0 = Math.max(x0, gx(this.cMaxX + this.joyR));
    // lado derecho: el borde izquierdo del control más a la izquierda que cruza la banda
    for (const b of this.btns) {
      if (b.el.style.display === 'none' || b.cx < -1000) continue;
      if (gy(b.cy - b.hitR) < y1 && gy(b.cy + b.hitR) > y0) x1 = Math.min(x1, gx(b.cx - b.hitR));
    }
    return { x0: Math.max(0, Math.min(1920, x0)), x1: Math.max(0, Math.min(1920, x1)) };
  }

  private placeJoy(cx: number, cy: number): void {
    this.joyCx = cx; this.joyCy = cy;
    Object.assign(this.joy.style, {
      left: `${cx - this.joyR}px`, top: `${cy - this.joyR}px`,
      width: `${this.joyR * 2}px`, height: `${this.joyR * 2}px`,
    });
    Object.assign(this.knob.style, {
      left: `${cx - this.knobR}px`, top: `${cy - this.knobR}px`,
      width: `${this.knobR * 2}px`, height: `${this.knobR * 2}px`,
    });
  }

  private setKnob(dx: number, dy: number): void {
    this.knob.style.transform = `translate3d(${dx}px,${dy}px,0)`;
  }

  /** Reaplica opacidad / visibilidad de botones opcionales / modo debug. */
  applyConfig(): void {
    if (!this.mounted) return;
    sanitizeMobileCfg();
    this.root.style.opacity = String(this.dimmed ? cfg.autoHideOpacity : cfg.opacity);
    this.root.classList.toggle('dbg', cfg.debug);
    if (!cfg.debug) this.livePointers.clear();
  }

  // ------------------------------------------------------------------ eventos
  private bind(): void {
    const stop = (e: Event) => e.preventDefault();
    this.root.addEventListener('contextmenu', stop);
    this.root.addEventListener('dragstart', stop);
    this.root.addEventListener('selectstart', stop);

    // --- joystick
    this.zone.addEventListener('pointerdown', (e) => this.joyDown(e));
    this.zone.addEventListener('pointermove', (e) => this.joyMove(e));
    const upJoy = (e: PointerEvent) => this.joyUp(e);
    this.zone.addEventListener('pointerup', upJoy);
    this.zone.addEventListener('pointercancel', upJoy);
    this.zone.addEventListener('lostpointercapture', upJoy);

    // --- botones
    for (const b of this.btns) {
      b.el.addEventListener('pointerdown', (e) => this.btnDown(b, e));
      const up = (e: PointerEvent) => this.btnUp(b, e);
      b.el.addEventListener('pointerup', up);
      b.el.addEventListener('pointercancel', up);
      b.el.addEventListener('lostpointercapture', up);
      b.el.addEventListener('pointermove', (e) => {
        if (cfg.debug && b.pointers.has(e.pointerId)) { this.livePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, on: b.id }); this.drawDebug(); }
      });
    }

    // --- redes de seguridad: NUNCA dejar un botón/joystick "pegado"
    window.addEventListener('blur', this.releaseAll);
    // Cada dedo conserva su acción cuando el sistema cancela otro puntero.
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.releaseAll(); });
    // un toque que empieza fuera del pad y acaba en cualquier parte no debe dejar rastro
    const releasePointer = (e: PointerEvent) => {
      if (this.joyPointer === e.pointerId) this.joyUp(e);
      for (const b of this.btns) if (b.pointers.has(e.pointerId)) this.btnUp(b, e);
    };
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
  }

  private wake(): void {
    this.lastTouchAt = performance.now();
    if (this.dimmed) { this.dimmed = false; this.root.style.opacity = String(cfg.opacity); }
  }

  private tickAutoHide(): void {
    if (!this.visible) return;
    if (!cfg.autoHide) { if (this.dimmed) { this.dimmed = false; this.applyConfig(); } return; }
    const idle = performance.now() - this.lastTouchAt > cfg.autoHideMs;
    const busy = this.joyPointer !== null || this.btns.some((b) => b.pointers.size > 0);
    const want = idle && !busy;
    if (want !== this.dimmed) {
      this.dimmed = want;
      this.root.style.opacity = String(want ? cfg.autoHideOpacity : cfg.opacity);
    }
  }

  // ------------------------------------------------------------------ joystick
  private joyDown(e: PointerEvent): void {
    e.preventDefault();
    if (this.joyPointer !== null) return;           // ya hay un dedo al mando: el segundo no lo roba
    this.joyPointer = e.pointerId;
    try { this.zone.setPointerCapture(e.pointerId); } catch { /* algunos WebView no lo soportan */ }
    const cx = cfg.floatingJoystick
      ? Math.min(this.cMaxX, Math.max(this.cMinX, e.clientX))
      : this.homeX;
    const cy = cfg.floatingJoystick
      ? Math.min(this.cMaxY, Math.max(this.cMinY, e.clientY))
      : this.homeY;
    this.placeJoy(cx, cy);
    this.joy.classList.add('on'); this.knob.classList.add('on');
    this.dashArmed = true;
    this.wake();
    this.update(e.clientX, e.clientY);
    if (cfg.debug) { this.livePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, on: 'joy' }); this.drawDebug(); }
  }

  private joyMove(e: PointerEvent): void {
    if (this.joyPointer !== e.pointerId) return;
    e.preventDefault();
    this.wake();
    this.update(e.clientX, e.clientY);
    if (cfg.debug) { this.livePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, on: 'joy' }); this.drawDebug(); }
  }

  private joyUp(e: PointerEvent): void {
    if (this.joyPointer !== e.pointerId) return;
    this.joyPointer = null;
    try { if (this.zone.hasPointerCapture(e.pointerId)) this.zone.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    this.joy.classList.remove('on'); this.knob.classList.remove('on');
    touchInput.setAxis(0, 0);
    this.setKnob(0, 0);
    if (!cfg.floatingJoystick) this.placeJoy(this.homeX, this.homeY);
    else this.placeJoy(this.homeX, this.homeY);
    this.livePointers.delete(e.pointerId);
    if (cfg.debug) this.drawDebug();
  }

  /** Dedo → eje. Fuera del círculo NO cancela: se satura en el borde. */
  private update(px: number, py: number): void {
    const dx = px - this.joyCx, dy = py - this.joyCy;
    const len = Math.hypot(dx, dy);
    const max = this.joyR * 0.92;
    const k = len > max ? max / len : 1;
    this.setKnob(dx * k, dy * k);

    const dz = Math.max(DEADZONE_MIN, cfg.deadzone);
    let nx = 0, ny = 0;
    if (len > 0) {
      const mag = Math.min(1, len / max);
      if (mag > dz) {
        // reescalado tras la zona muerta: el primer píxel útil ya mueve suave, no a tope
        const out = (mag - dz) / (1 - dz);
        const curve = out * (0.35 + 0.65 * out);   // respuesta algo progresiva, sin retardo
        nx = (dx / len) * curve;
        ny = (dy / len) * curve;
      }
    }
    touchInput.setAxis(nx, ny);

    // Dos impulsos en el mismo eje: carrera horizontal o paso lateral de Kiba.
    if (cfg.dashOnDoubleTap) {
      const vertical = Math.abs(ny) > Math.abs(nx);
      const h = vertical
        ? bus.charName === 'KIBA' && Math.abs(ny) > .62 ? 2 * Math.sign(ny) : 0
        : Math.abs(nx) > .62 ? Math.sign(nx) : 0;
      if (h === 0) this.dashArmed = true;
      else if (this.dashArmed) {
        this.dashArmed = false;
        const now = performance.now();
        if (h === this.lastDashDir && now - this.lastDashAt <= Math.max(DOUBLE_TAP_MS, cfg.dashTapMs)) {
          touchInput.tap('dash');
          haptic('tap');
          this.lastDashAt = -1e9; this.lastDashDir = 0;
        } else { this.lastDashDir = h; this.lastDashAt = now; }
      }
    }
  }

  // ------------------------------------------------------------------ botones
  private btnDown(b: Btn, e: PointerEvent): void {
    e.preventDefault();
    this.wake();
    const first = b.pointers.size === 0;
    b.pointers.add(e.pointerId);
    try { b.el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    b.el.classList.add('down');
    if (cfg.debug) { this.livePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, on: b.id }); this.drawDebug(); }
    if (!first) return;                              // segundo dedo en el mismo botón: no repite

    if (b.id === 'pause') { haptic('ui'); this.onPause?.(); return; }
    if (b.id === 'super') {
      b.holdFired = false;
      if (this.super2Ready) {
        // con los dos supers disponibles: toque = SUPER 1, mantener = SUPER 2
        b.holdTimer = window.setTimeout(() => {
          if (!b.pointers.size) return;
          b.holdFired = true;
          touchInput.press('super2');
          haptic('super');
          b.el.classList.add('down');
        }, 300);
      } else {
        // sin ambigüedad: respuesta inmediata
        b.holdFired = true;
        touchInput.press('super1');
        haptic('heavy');
      }
      return;
    }
    if (b.action) {
      touchInput.press(b.action);
      haptic(b.id === 'attack' || b.id === 'jump' ? 'tap' : 'heavy');
    }
  }

  private btnUp(b: Btn, e: PointerEvent): void {
    if (!b.pointers.delete(e.pointerId)) return;
    try { if (b.el.hasPointerCapture(e.pointerId)) b.el.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    this.livePointers.delete(e.pointerId);
    if (b.pointers.size === 0) {
      b.el.classList.remove('down');
      if (b.id === 'super') {
        if (b.holdTimer) { clearTimeout(b.holdTimer); b.holdTimer = undefined; }
        if (!b.holdFired && e.type === 'pointerup') { touchInput.press('super1'); haptic('heavy'); }
        b.holdFired = false;
      } else if (b.action) touchInput.release(b.action);
    }
    if (cfg.debug) this.drawDebug();
  }

  /** Suelta TODO (pérdida de foco, pausa, cinemática, app en segundo plano). */
  releaseAll = (): void => {
    if (!this.mounted) return;
    for (const b of this.btns) {
      for (const id of b.pointers) { try { if (b.el.hasPointerCapture(id)) b.el.releasePointerCapture(id); } catch { /* ignore */ } }
      b.pointers.clear();
      b.el.classList.remove('down');
      if (b.holdTimer) { clearTimeout(b.holdTimer); b.holdTimer = undefined; }
      b.holdFired = false;
    }
    if (this.joyPointer !== null) {
      try { if (this.zone.hasPointerCapture(this.joyPointer)) this.zone.releasePointerCapture(this.joyPointer); } catch { /* ignore */ }
      this.joyPointer = null;
    }
    this.joy.classList.remove('on'); this.knob.classList.remove('on');
    this.setKnob(0, 0);
    this.placeJoy(this.homeX, this.homeY);
    this.livePointers.clear();
    touchInput.clear();
    hapticStop();
    if (cfg.debug) this.drawDebug();
  };

  // ------------------------------------------------------------------ visibilidad / estado del juego
  show(): void {
    if (!this.mounted) return;
    this.visible = true;
    this.root.classList.remove('hidden');
    this.wake();
    this.layout();
  }

  hide(): void {
    if (!this.mounted) return;
    this.releaseAll();
    this.visible = false;
    this.root.classList.add('hidden');
  }

  get isVisible(): boolean { return this.visible; }

  setOnPause(cb: (() => void) | null): void { this.onPause = cb; }

  /**
   * Estado de medidores → aspecto de SPECIAL y SUPER. Se llama cada frame
   * desde la escena, pero sólo toca el DOM cuando el estado CAMBIA.
   */
  setMeters(energy: number, superMeter: number, energyMin: number, super1?: number, super2?: number): void {
    if (!this.mounted) return;
    const sp = this.btns.find((b) => b.id === 'special');
    if (sp) {
      const off = energy < energyMin;
      if (off !== !!sp.disabled) { sp.disabled = off; sp.el.classList.toggle('off', off); }
    }
    const su = this.btns.find((b) => b.id === 'super');
    if (su) {
      const ready = super1 !== undefined && superMeter >= super1;
      const off = !ready;
      if (off !== !!su.disabled) { su.disabled = off; su.el.classList.toggle('off', off); su.el.classList.toggle('ready', ready); }
      const r2 = super2 !== undefined && superMeter >= super2;
      if (r2 !== this.super2Ready) { this.super2Ready = r2; su.el.classList.toggle('hold2', r2); }
    }
  }

  /**
   * OVERDRIVE sólo se puede pulsar con la barra llena, así que el botón no está
   * en pantalla el resto del tiempo: aparecer ya es el aviso de que está listo.
   * Se guarda el estado porque layout() vuelve a colocar todos los botones.
   */
  private odReady = false;
  setOverdriveReady(on: boolean): void {
    if (!this.mounted || on === this.odReady) return;
    this.odReady = on;
    const b = this.btns.find((x) => x.id === 'overdrive');
    if (!b) return;
    if (on) { this.layout(); haptic('ui'); return; }
    b.el.style.display = 'none'; b.cx = -9999;
    b.pointers.clear(); b.el.classList.remove('down');
  }

  /** Oculta el botón de transformación cuando el personaje activo no tiene formas. */
  setTheme(theme: InterfaceTheme, vivid: typeof bus.vivid): void {
    if (!this.mounted) return;
    if (this.theme !== theme) {
      this.theme = theme;
      this.root.dataset.theme = theme.toLowerCase();
      this.root.style.setProperty('--pad-accent', themeHex(THEMES[theme].accent));
    }
    for (const btn of this.btns) {
      const slot = btn.id === 'special' ? 'neutral' : btn.id === 'super' ? 'ultimate' : undefined;
      const technique = slot ? vivid?.skills.find(skill => skill.slot === slot) : undefined;
      const id = touchArt(theme, btn.id, technique?.id === 'special' ? undefined : technique?.id);
      if (this.shownArt.get(btn.id) !== id) {
        btn.art.src = interfaceUrl(id);
        this.shownArt.set(btn.id, id);
      }
      if (slot) {
        const time = technique && technique.left > 0 ? (technique.left / 60).toFixed(1) : '';
        btn.cooldown.hidden = !time;
        if (btn.cooldown.textContent !== time) btn.cooldown.textContent = time;
      }
    }
  }

  setTransformAvailable(on: boolean, ready: boolean): void {
    if (!this.mounted) return;
    const b = this.btns.find((x) => x.id === 'transform');
    if (!b) return;
    b.el.classList.toggle('off', !ready);
    b.el.classList.toggle('hot', ready);
    const want = on && cfg.showTransform;
    const cur = b.el.style.display !== 'none';
    if (want !== cur) { b.el.style.display = want ? 'grid' : 'none'; if (!want) { b.pointers.clear(); b.el.classList.remove('down'); } }
  }

  // ------------------------------------------------------------------ debug
  private drawDebug(): void {
    const c = this.dbg;
    if (!c || !cfg.debug || !this.visible) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.vw, h = this.vh;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      c.style.width = `${w}px`; c.style.height = `${h}px`;
    }
    const g = c.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.font = '11px Consolas, monospace';
    g.textBaseline = 'top';

    // safe area
    const ins = insets();
    g.strokeStyle = 'rgba(255,214,110,.9)'; g.lineWidth = 1; g.setLineDash([6, 4]);
    g.strokeRect(ins.left + .5, ins.top + .5, w - ins.left - ins.right - 1, h - ins.top - ins.bottom - 1);
    g.setLineDash([]);
    g.fillStyle = 'rgba(255,214,110,.95)';
    g.fillText(`viewport ${w}x${h}  dpr ${(window.devicePixelRatio || 1).toFixed(2)}  insets L${ins.left} T${ins.top} R${ins.right} B${ins.bottom}`, ins.left + 6, ins.top + 4);

    // zona de captura del joystick + región donde puede aparecer
    const z = this.zone;
    g.strokeStyle = 'rgba(90,200,120,.8)';
    g.strokeRect(parseFloat(z.style.left) + .5, parseFloat(z.style.top) + .5, parseFloat(z.style.width), parseFloat(z.style.height));
    g.fillStyle = 'rgba(90,200,120,.95)';
    g.fillText('JOY ZONE', parseFloat(z.style.left) + 6, parseFloat(z.style.top) + 4);
    g.strokeStyle = 'rgba(111,192,255,.55)'; g.setLineDash([3, 3]);
    g.strokeRect(this.cMinX, this.cMinY, this.cMaxX - this.cMinX, this.cMaxY - this.cMinY);
    g.setLineDash([]);
    g.strokeStyle = 'rgba(111,192,255,.9)';
    g.beginPath(); g.arc(this.joyCx, this.joyCy, this.joyR, 0, 7); g.stroke();

    // hit areas de los botones (círculo real de captura)
    for (const b of this.btns) {
      if (b.el.style.display === 'none') continue;
      g.strokeStyle = b.pointers.size ? 'rgba(255,90,60,1)' : 'rgba(255,90,60,.55)';
      g.beginPath(); g.arc(b.cx, b.cy, b.hitR, 0, 7); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.35)';
      g.beginPath(); g.arc(b.cx, b.cy, b.r, 0, 7); g.stroke();
      g.fillStyle = 'rgba(255,160,140,.95)';
      g.fillText(`${b.id} r${Math.round(b.r)}/${Math.round(b.hitR)}`, b.cx - b.hitR, b.cy - b.hitR - 13);
    }

    // dedos
    for (const [id, p] of this.livePointers) {
      g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 2;
      g.beginPath(); g.arc(p.x, p.y, 22, 0, 7); g.stroke();
      g.beginPath(); g.moveTo(p.x - 30, p.y); g.lineTo(p.x + 30, p.y); g.moveTo(p.x, p.y - 30); g.lineTo(p.x, p.y + 30); g.stroke();
      g.fillStyle = '#fff';
      g.fillText(`#${id} ${p.on} ${Math.round(p.x)},${Math.round(p.y)}`, p.x + 26, p.y - 6);
      g.lineWidth = 1;
    }
    g.fillStyle = 'rgba(200,230,255,.95)';
    g.fillText(`axis ${touchInput.x.toFixed(2)} , ${touchInput.y.toFixed(2)}`, ins.left + 6, ins.top + 18);
  }

  /** Para el overlay de debug de la escena (refresco periódico barato). */
  debugTick(): void { if (cfg.debug) this.drawDebug(); }
}

export const touchControls = new TouchControls();
