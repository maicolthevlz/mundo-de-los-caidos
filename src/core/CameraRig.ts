import Phaser from 'phaser';
import { GAME_W } from '../config/gameConfig';
import { FEEDBACK } from '../config/feedback';
import { quality } from '../config/quality';
import { comodidad } from '../config/comfort';

/**
 * Cámara suavizada: dead zone horizontal, look-ahead según orientación, corrección vertical
 * ligera, límites dinámicos (se bloquea durante oleadas) y shake propio (controlado, direccional).
 * Simula a 60 Hz e interpola al renderizar.
 */
export class CameraRig {
  private sx = 0; private sy = 0; // scroll "base" de la sim
  private px = 0; private py = 0; // previo
  private look = 0;
  private shakes: { amp: number; frames: number; total: number; dir: number }[] = [];
  private kick = 0; private kickY = 0;
  // zoom cinematográfico: `zBase` (boss intro suave) + `zPunch` (finisher/super, sube y recupera)
  private zBase = 1; private zBaseT = 1; private zPunch = 0; private zp: { amt: number; t: number; inF: number; holdF: number; outF: number } | null = null;
  private shakeT = 0;
  private partner:number|null=null;private contextZoom=0;
  private offset={x:0,y:0};
  /** Screen-space setpieces share the same comfort-limited shake as the world. */
  get visualOffset():Readonly<{x:number;y:number}> {return this.offset;}
  private combatRise = 0;
  frameCombat(partnerX: number | null, height = 0): void {
    this.partner = partnerX;
    this.combatRise = Math.min(54, height * .22);
  }
  minX = 0;
  maxX = 4000;
  readonly baseY = 30;
  /**
   * Seguimiento vertical (zonas de campaña: pozos, escapes de lava, ascensos). null = cámara terrestre de siempre
   * (balanceo suave alrededor de baseY). Con valor, el scroll vertical persigue ese objetivo.
   */
  verticalTarget: number | null = null;
  deadZone = 120;
  follow = 0.13;

  constructor(private cam: Phaser.Cameras.Scene2D.Camera) {}

  snapTo(x: number, y: number): void {
    this.sx = this.px = Math.max(this.minX, Math.min(this.maxX, x - GAME_W / 2));
    this.sy = this.py = this.baseY + (y - 890) * 0.12;
  }

  /** Impulso de cámara y vibración. Amplitudes en px. */
  hit(amp: number, frames: number, dir: number): void {
    // límites de seguridad (config/feedback.ts): amplitud máx., escala por calidad y nº de shakes simultáneos
    // La preferencia de comodidad se aplica AQUI y solo aqui: es el embudo por
    // el que pasa toda sacudida de camara. Antes se multiplicaba a mano en 7
    // puntos de llamada y el resto la ignoraba, asi que el ajuste apenas hacia
    // nada; ahora cubre el juego entero y no puede aplicarse dos veces.
    amp = Math.min(FEEDBACK.shakeMaxAmp,
      amp * (FEEDBACK.shakeByQuality[quality.level] ?? 1) * comodidad.sacudida);
    if (amp < 0.3 || frames <= 0) return;
    frames = Math.min(frames, 20);
    if (this.shakes.length >= FEEDBACK.shakeMaxConcurrent) {
      // descarta el más débil (si el nuevo es aún más débil, se ignora): nunca se acumulan shakes sin control
      let wi = 0; for (let i = 1; i < this.shakes.length; i++) if (this.shakes[i].amp * this.shakes[i].frames < this.shakes[wi].amp * this.shakes[wi].frames) wi = i;
      if (this.shakes[wi].amp * this.shakes[wi].frames > amp * frames) return;
      this.shakes.splice(wi, 1);
    }
    this.shakes.push({ amp, frames, total: frames, dir });
    this.kick = Math.max(-FEEDBACK.shakeMaxAmp, Math.min(FEEDBACK.shakeMaxAmp, this.kick + dir * amp * 0.35)); // la cámara "responde" al golpe fuerte
  }

  /** Microzoom: `amt` = fracción (0.03 = 3 %). Sube en `inF` frames, mantiene `holdF` y vuelve en `outF`. Un zoom mayor reemplaza a uno menor. */
  punchZoom(amt: number, inF = 4, holdF = 4, outF = 16): void {
    amt *= quality.level === 'low' ? 0.6 : 1;
    if (this.zp && this.zp.amt > amt) return;
    this.zp = { amt, t: 0, inF, holdF, outF };
  }
  /** Zoom base suave (boss intro = 1.05…); `1` lo devuelve. */
  setBaseZoom(z: number): void { this.zBaseT = z; }
  /** Impulso direccional extra (sin temblor): la cámara se desplaza `amp` px hacia (dx, dy) y se recupera sola. */
  impulse(dx: number, dy: number, amp: number): void {
    const m = FEEDBACK.shakeMaxAmp * 1.4;
    this.kick = Math.max(-m, Math.min(m, this.kick + dx * amp));
    this.kickY = Math.max(-m, Math.min(m, this.kickY + dy * amp));
  }

  tick(tx: number, ty: number, facing: number): void {
    if(this.partner!==null)tx+=Math.max(-170,Math.min(170,(this.partner-tx)*.22));
    this.contextZoom+=((this.partner===null?0:-.012)-this.contextZoom)*.025;
    this.px = this.sx; this.py = this.sy;
    // look-ahead suave hacia donde mira
    this.look += (facing * 70 - this.look) * 0.05;
    const center = this.sx + GAME_W / 2 + this.look;
    const err = tx - center;
    let desired = this.sx;
    if (Math.abs(err) > this.deadZone) desired = this.sx + (err - Math.sign(err) * this.deadZone);
    this.sx += (desired - this.sx) * this.follow;
    this.sx = Math.max(this.minX, Math.min(this.maxX, this.sx));
    const dy = this.verticalTarget ?? this.baseY + Math.max(-26, Math.min(26, (ty - 890) * 0.14)) - this.combatRise;
    this.sy += (dy - this.sy) * (this.verticalTarget === null ? 0.08 : 0.11);
    this.kick *= 0.82; this.kickY *= 0.82;
    this.zBase += (this.zBaseT - this.zBase) * 0.06;
    if (this.zp) { const z = this.zp; z.t++; if (z.t >= z.inF + z.holdF + z.outF) { this.zp = null; this.zPunch = 0; } else this.zPunch = z.amt * (z.t < z.inF ? z.t / z.inF : z.t < z.inF + z.holdF ? 1 : 1 - (z.t - z.inF - z.holdF) / z.outF); }
    this.shakeT++;
    for (const s of this.shakes) s.frames--;
    this.shakes = this.shakes.filter((s) => s.frames > 0);
  }

  render(alpha: number): void {
    let ox = this.kick, oy = this.kickY;
    for (const s of this.shakes) {
      const k = s.frames / s.total; // decae
      const ph = this.shakeT * 2.1;
      // con dirección: el temblor oscila sobre el eje del golpe (poco vertical); sin dirección (suelo/radial): más repartido
      ox += s.amp * k * Math.sin(ph * 3.1) * (s.dir !== 0 ? 1 : 0.8);
      oy += s.amp * (s.dir !== 0 ? 0.3 : 0.55) * k * Math.sin(ph * 4.3 + 1.3);
    }
    const x = this.px + (this.sx - this.px) * alpha + ox;
    this.offset.x=ox;this.offset.y=oy;
    const y = this.py + (this.sy - this.py) * alpha + oy;
    this.cam.setScroll(Math.round(x * 10) / 10, Math.round(y * 10) / 10);
    const zoom = Math.round((this.zBase + this.zPunch+this.contextZoom) * 1000) / 1000;
    if (this.cam.zoom !== zoom) this.cam.setZoom(zoom);
  }

  get scrollX(): number {
    return this.sx;
  }
}
