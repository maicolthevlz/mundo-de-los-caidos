// =====================================================================
//  CUT-INS (vídeo en franja pequeña). Sistema reutilizable: cualquier personaje puede declarar uno en su CharacterConfig.
//  NO es una cinemática a pantalla completa ni un panel grande: es una FRANJA diagonal pequeña (≈11–15 % de la pantalla,
//  máx. 20–30 %) bajo el HUD, sobre el decorado alto; la zona de combate (suelo y personajes) queda siempre visible.
//  Flujo: ataque → micro-congelación (~70 ms) → la franja entra deslizándose → mirada/transformación → flash (solo dentro
//  de la franja) → la franja sale → el ataque continúa / aparece el lobo oficial.
//  La simulación queda CONGELADA mientras `active` (nadie recibe daño, no se acumulan inputs); el juego sigue RENDERIZÁNDOSE.
// =====================================================================
export interface StripSpec {
  /** Posición/tamaño como fracción del lienzo (0..1). */
  x: number; y: number; w: number; h: number;
  /** object-position del recorte del vídeo (qué parte se ve). */
  pos: string;
  /** Texto de la franja (nombre + movimiento). */
  label: string;
  /** Color de acento (bordes y brillo). */
  accent: string;
}

export interface CinematicSpec {
  id: string;
  src: string; // relativo a assets/video/ o a assets/game/ para una viñeta fija
  still?: true;
  start: number; // s
  end: number; // s (momento en que se dispara el flash de corte)
  fadeInMs: number;
  /** Micro-congelación antes de que aparezca la franja (ms). */
  preMs: number;
  strip: StripSpec;
  /** Flash de corte: color CSS, subida (ms) y bajada (ms). */
  flash: { color: string; peakMs: number; outMs: number };
  volume: number;
}

export const CINEMATICS: Record<string, CinematicSpec> = {
  /** Encuadre de la mirada sobre el mismo dibujo canónico que aparece en combate. */
  kiba_stare: {
    id: 'kiba_stare', src: 'kiba3/idle/kiba_idle_01.png', still: true, start: 0, end: 0.7, fadeInMs: 0, preMs: 70,
    strip: { x: 0, y: 0.18, w: 0.6, h: 0.18, pos: '50% 46%', label: 'KIBA · WRATH OF THE STORM', accent: '#5ab4ff' },
    flash: { color: 'radial-gradient(circle, #ffffff 0%, #bfe4ff 35%, #5aa9ff 100%)', peakMs: 60, outMs: 220 }, volume: 0.7,
  },
  /** Transformación humano → lobo (de la mirada al rugido; 1.45 s). Franja algo más alta pero sigue siendo un recorte pequeño. */
  kiba_wolf_transform: {
    id: 'kiba_wolf_transform', src: 'kiba_wolf_transform.mp4', start: 1.0, end: 2.35, fadeInMs: 0, preMs: 80,
    strip: { x: 0, y: 0.18, w: 0.46, h: 0.3, pos: '50% 38%', label: 'KIBA · LICÁNTROPO', accent: '#9fd8ff' },
    flash: { color: 'radial-gradient(circle, #ffffff 0%, #e6f4ff 45%, #9fd8ff 100%)', peakMs: 80, outMs: 280 }, volume: 0.8,
  },
};

export class CinematicPlayer {
  active = false;
  currentId = '';
  private root: HTMLDivElement | null = null;
  private video: HTMLVideoElement | null = null;
  private flash: HTMLDivElement | null = null;
  private raf = 0;
  private timers: number[] = [];
  /** Estadísticas para QA. */
  lastInfo = { played: false, videoW: 0, videoH: 0, usedFallback: false, startedAt: 0, playingAt: 0, cutAt: 0 };

  private cache = new Map<string, HTMLVideoElement>();
  private imageCache = new Map<string, HTMLImageElement>();

  private stillImage(spec: CinematicSpec): HTMLImageElement {
    const cached = this.imageCache.get(spec.id);
    if (cached) return cached;
    const image = new Image();
    image.src = `${this.base}assets/game/${spec.src}`;
    this.imageCache.set(spec.id, image);
    return image;
  }

  /** Hooks de la escena anfitriona: `onCover` cuando el video ya tapa el juego (se puede dejar de renderizar), `onUncover` justo antes del corte. */
  hooks: { onCover?: () => void; onUncover?: () => void } = {};

  constructor(private canvas: HTMLCanvasElement, private base: string) {}

  /** Precarga los vídeos (metadata + buffer) para que el arranque de la cinemática sea inmediato. */
  preload(specs: CinematicSpec[]): void {
    for (const sp of specs) {
      if (sp.still) { this.stillImage(sp); continue; }
      if (this.cache.has(sp.id)) continue;
      const v = document.createElement('video');
      v.playsInline = true; v.muted = true; v.defaultMuted = true; v.preload = 'auto'; v.src = `${this.base}assets/video/${sp.src}`;
      v.load();
      this.cache.set(sp.id, v);
    }
  }

  private layout = (): void => {
    if (!this.root) return;
    const r = this.canvas.getBoundingClientRect();
    const st = this.spec!.strip;
    const w = r.width * st.w, h = r.height * st.h;
    Object.assign(this.root.style, { left: `${r.left + r.width * st.x}px`, top: `${r.top + r.height * st.y}px`, width: `${w}px`, height: `${h}px` });
  };

  private later(fn: () => void, ms: number): void { this.timers.push(window.setTimeout(fn, ms)); }
  private spec: CinematicSpec | null = null;

  /** Reproduce `spec`. `onCut` se llama en el pico del flash, con la simulación ya reanudable (active = false). */
  play(spec: CinematicSpec, onCut: () => void): boolean {
    if (this.active) return false;
    this.active = true; this.currentId = spec.id; this.spec = spec;
    this.lastInfo = { played: false, videoW: 0, videoH: 0, usedFallback: false, startedAt: performance.now(), playingAt: 0, cutAt: 0 };
    const st = spec.strip;

    // contenedor: envoltorio con glow (drop-shadow) + franja recortada en diagonal (clip-path) deslizante
    const root = document.createElement('div');
    Object.assign(root.style, { position: 'fixed', zIndex: '50', pointerEvents: 'none', transform: 'translateX(-112%)', transition: 'transform 110ms cubic-bezier(.2,.9,.2,1)', willChange: 'transform' });
    const clip = document.createElement('div');
    Object.assign(clip.style, { position: 'absolute', inset: '0', overflow: 'hidden', background: '#05070d', clipPath: 'polygon(0 0, 100% 0, 93% 100%, 0 100%)' });
    const media = spec.still ? this.stillImage(spec) : this.cache.get(spec.id) ?? document.createElement('video');
    const video = media instanceof HTMLVideoElement ? media : null;
    if (video) {
      Object.assign(video.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'cover', objectPosition: st.pos, display: 'block', visibility: 'visible' });
      video.playsInline = true; video.preload = 'auto'; video.volume = 0; video.muted = true; video.defaultMuted = true; video.setAttribute('muted', '');
    } else {
      Object.assign(clip.style, { background: 'radial-gradient(ellipse at 67% 45%, #274765, #050910 69%)' });
      Object.assign(media.style, { position: 'absolute', height: '620%', width: 'auto', top: '-30%', left: '63%', transform: 'translateX(-60%)' });
    }
    // viñeta + franjas de acento + etiqueta (estética de HUD, no "video abierto encima")
    const shade = document.createElement('div');
    Object.assign(shade.style, { position: 'absolute', inset: '0', background: `linear-gradient(90deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0) 28%, rgba(0,0,0,0) 80%, rgba(0,0,0,0.45) 100%)` });
    const bar = (top: boolean): HTMLDivElement => {
      const d = document.createElement('div');
      Object.assign(d.style, { position: 'absolute', left: '0', right: '0', [top ? 'top' : 'bottom']: '0', height: '4px', background: st.accent, opacity: '0.95' });
      return d;
    };
    const label = document.createElement('div');
    label.textContent = st.label;
    Object.assign(label.style, { position: 'absolute', left: '16px', bottom: '10px', font: 'italic 700 clamp(12px,1.7vw,26px) Impact, "Arial Black", sans-serif', letterSpacing: '0.08em', color: '#fff', textShadow: `0 0 8px ${st.accent}, 2px 2px 0 #000`, transform: 'skewX(-10deg)' });
    const flash = document.createElement('div');
    Object.assign(flash.style, { position: 'absolute', inset: '0', background: spec.flash.color, opacity: '0', transition: `opacity ${spec.flash.peakMs}ms ease-out`, pointerEvents: 'none' });
    clip.append(media, shade, bar(true), bar(false), label, flash);
    root.append(clip);
    document.body.appendChild(root);
    this.root = root; this.video = video; this.flash = flash;
    this.layout();
    // el frame ya renderizado queda de fondo: se deja de renderizar YA (libera CPU/GPU para decodificar → arranque inmediato)
    this.hooks.onCover?.();

    let cut = false, shown = false;
    const show = (): void => { if (shown || cut) return; shown = true; root.style.transform = 'translateX(0)'; };
    const doCut = (fallback = false): void => {
      if (cut) return;
      cut = true;
      this.lastInfo.usedFallback = fallback;
      cancelAnimationFrame(this.raf);
      this.hooks.onUncover?.();
      show();
      flash.style.transition = `opacity ${spec.flash.peakMs}ms ease-out`;
      flash.style.opacity = '1';
      this.later(() => {
        // pico del flash: el juego se reanuda y SE ENTREGA el ataque / el lobo; la franja sale deslizándose
        video?.pause();
        this.lastInfo.cutAt = performance.now();
        this.active = false;
        onCut();
        flash.style.transition = `opacity ${spec.flash.outMs}ms ease-in`;
        flash.style.opacity = '0';
        root.style.transition = 'transform 130ms ease-in';
        root.style.transform = 'translateX(-112%)';
        this.later(() => this.cleanup(), 200);
      }, spec.flash.peakMs);
    };

    if (media instanceof HTMLImageElement) {
      void media.decode().then(() => {
        if (this.root !== root || cut) return;
        this.lastInfo.played = true;
        this.lastInfo.playingAt = performance.now();
        this.later(show, Math.max(0, spec.preMs - (performance.now() - this.lastInfo.startedAt)));
        const follow = (): void => { this.layout(); this.raf = requestAnimationFrame(follow); };
        this.raf = requestAnimationFrame(follow);
        this.later(doCut, (spec.end - spec.start) * 1000);
      }).catch(() => { if (this.root === root) doCut(true); });
      this.later(() => { if (!this.lastInfo.played) doCut(true); }, 1500);
      return true;
    }

    const videoMedia = media;
    const watch = (): void => {
      this.layout();
      if (videoMedia.currentTime >= spec.end || videoMedia.ended) { doCut(); return; }
      this.raf = requestAnimationFrame(watch);
    };

    const begin = (): void => {
      videoMedia.currentTime = spec.start;
      const p = videoMedia.play();
      const started = (): void => {
        this.lastInfo.playingAt = performance.now(); this.lastInfo.played = true; this.lastInfo.videoW = videoMedia.videoWidth; this.lastInfo.videoH = videoMedia.videoHeight;
        const wait = Math.max(0, spec.preMs - (performance.now() - this.lastInfo.startedAt)); // micro-congelación
        this.later(show, wait);
        this.raf = requestAnimationFrame(watch);
      };
      if (p && typeof p.then === 'function') {
        p.then(started).catch(() => { videoMedia.muted = true; videoMedia.play().then(started).catch(() => doCut(true)); });
      } else started();
    };
    videoMedia.addEventListener('error', () => doCut(true), { once: true });
    if (videoMedia.readyState >= 1) begin();
    else {
      videoMedia.addEventListener('loadedmetadata', begin, { once: true });
      if (!videoMedia.src) { videoMedia.src = `${this.base}assets/video/${spec.src}`; videoMedia.load(); }
    }
    // seguridad: si el vídeo no arranca (códec no soportado, red), el juego NO se queda bloqueado
    this.later(() => { if (!this.lastInfo.played) doCut(true); }, 3000);
    this.later(() => doCut(true), (spec.end - spec.start) * 1000 + 4000);
    return true;
  }

  /** Cancela de golpe (cambio de escena / reinicio). */
  cancel(): void {
    this.hooks.onUncover?.();
    this.cleanup();
    this.active = false;
  }

  private cleanup(): void {
    cancelAnimationFrame(this.raf);
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    this.video?.pause();
    this.root?.remove();
    this.root = this.video = this.flash = null;
  }
}
