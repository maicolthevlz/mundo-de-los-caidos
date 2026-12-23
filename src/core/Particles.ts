import Phaser from 'phaser';
import { quality } from '../config/quality';

/**
 * Mezcla un color hacia el azul electrico segun la intensidad de la luz.
 * Se topa en 0.75 para que la particula siga conservando su color propio:
 * una descarga la ILUMINA, no la sustituye.
 */
function mezclaLuz(base: number, k: number): number {
  const DEST = 0xcfeaff;
  const br = (base >> 16) & 255, bg = (base >> 8) & 255, bb = base & 255;
  const dr = (DEST >> 16) & 255, dg = (DEST >> 8) & 255, db = DEST & 255;
  const m = Math.min(0.75, k * 0.8);
  return (((br + (dr - br) * m) | 0) << 16) | (((bg + (dg - bg) * m) | 0) << 8) | ((bb + (db - bb) * m) | 0);
}

export interface PSpec {
  tex: string;
  x: number; y: number;
  vx?: number; vy?: number;
  grav?: number;
  drag?: number;       // 0..1 por segundo (amortiguación)
  ms: number;
  s0?: number; s1?: number; sx?: number; sy?: number; // escala inicial/final (+ factor X/Y)
  a0?: number; a1?: number;
  rot?: number; spin?: number; // radianes y rad/s
  tint?: number;
  tintRamp?: readonly number[];
  add?: boolean;
  depth?: number;
  origin?: [number, number];
  /** Si true: la rotación sigue la dirección de la velocidad (chispas, líneas). */
  align?: boolean;
  w?: number; h?: number; // tamaño en px para 'px' (rect blanco)
  /** Sensibilidad al viento (0 = ninguna, 1 = lo sigue por completo). */
  windK?: number;
  priority?:'AMBIENT'|'NORMAL'|'IMPORTANT'|'CRITICAL';
  category?:'ambient'|'impact'|'debris';
}

interface P {
  img: Phaser.GameObjects.Image;
  live: boolean;
  t: number; ms: number;
  x: number; y: number; vx: number; vy: number; grav: number; drag: number;
  s0: number; s1: number; sx: number; sy: number; a0: number; a1: number;
  rot: number; spin: number; align: boolean; windK: number;
  priority:number;category:string;
  /** Tinte original, para poder restaurarlo tras iluminarla. */
  tint?:number;
  tintRamp?:readonly number[];
}

/**
 * Sistema de partículas con POOL (sin tweens ni add/destroy por golpe): todos los FX de impacto, polvo,
 * ceniza y chispas salen de aquí. Las imágenes se reutilizan; la actualización es una pasada lineal.
 * El tope de partículas vivas lo fija la calidad visual.
 */
export class Particles {
  private pool: P[] = [];
  private active: P[] = [];
  private scene: Phaser.Scene;
  /** Viento global (px/s, + = hacia la derecha). Lo actualiza la capa de atmósfera. */
  wind = 0;
  environmentSampler?:(x:number,y:number)=>{timeScale:number;windX:number;windY:number;rainSuppression:number;electricLight:number;ambientDensity:number;windScale?:number};
  reserveImportant=0;
  private priorities={AMBIENT:0,NORMAL:1,IMPORTANT:2,CRITICAL:3};
  /** estadísticas para QA */
  spawned = 0; dropped = 0; created = 0;

  constructor(scene: Phaser.Scene) { this.scene = scene; }

  get alive(): number { return this.active.length; }

  emit(s: PSpec): P | null {
    const category=s.category??(/smoke|flake|ash|ember/.test(s.tex)?'ambient':'impact'),priority=this.priorities[s.priority??(category==='ambient'?'AMBIENT':this.reserveImportant>0?'IMPORTANT':'NORMAL')];
    if(this.reserveImportant>0&&priority===0){this.dropped++;return null;}
    const debrisCap=quality.level==='low'?15:quality.level==='medium'?30:50;
    if(category==='debris'&&this.active.filter(p=>p.category==='debris').length>=debrisCap){this.dropped++;return null;}
    if (this.active.length >= quality.q.maxParticles) {
      const victim=this.active.findIndex(p=>p.priority<priority);
      if(victim<0){this.dropped++;return null;}const old=this.active[victim];old.img.setVisible(false).setActive(false);this.active.splice(victim,1);this.pool.push(old);
    }
    let p = this.pool.pop();
    if (!p) {
      const img = this.scene.add.image(0, 0, s.tex);
      p = { img, live: false, t: 0, ms: 1, x: 0, y: 0, vx: 0, vy: 0, grav: 0, drag: 0, s0: 1, s1: 1, sx: 1, sy: 1, a0: 1, a1: 0, rot: 0, spin: 0, align: false, windK: 0,priority:1,category:'impact' };
      this.created++;
    }
    const img = p.img;
    img.setTexture(s.tex).setVisible(true).setActive(true);
    img.setBlendMode(s.add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    p.tint = s.tint;
    if (s.tint !== undefined) img.setTint(s.tint); else img.clearTint();
    img.setDepth(s.depth ?? 9002);
    const o = s.origin ?? [0.5, 0.5];
    img.setOrigin(o[0], o[1]);
    if (s.w !== undefined) img.setDisplaySize(s.w, s.h ?? s.w);
    p.t = 0; p.ms = Math.max(16, s.ms);
    p.x = s.x; p.y = s.y; p.vx = s.vx ?? 0; p.vy = s.vy ?? 0; p.grav = s.grav ?? 0; p.drag = s.drag ?? 0;
    p.s0 = s.s0 ?? 1; p.s1 = s.s1 ?? p.s0;
    // Explicit pixel dimensions must survive apply() and reuse of the same pooled image.
    p.sx = (s.sx ?? 1)*(s.w!==undefined?s.w/img.frame.realWidth:1);
    p.sy = (s.sy ?? 1)*(s.w!==undefined?(s.h??s.w)/img.frame.realHeight:1);
    p.a0 = s.a0 ?? 1; p.a1 = s.a1 ?? 0;
    p.rot = s.rot ?? 0; p.spin = s.spin ?? 0; p.align = !!s.align; p.windK = s.windK ?? 0;
    p.live = true;
    p.tintRamp = s.tintRamp;
    p.priority=priority;p.category=category;
    this.active.push(p);
    this.spawned++;
    this.apply(p, 0);
    return p;
  }

  private apply(p: P, k: number, luzElec = 0): void {
    const s = p.s0 + (p.s1 - p.s0) * k;
    p.img.setPosition(p.x, p.y);
    p.img.setScale(s * p.sx, s * p.sy);
    // La ceniza y el polvo del aire ACUSAN la descarga: suben de brillo y se
    // tiñen de frio mientras dura. Es lo que hace que el poder pertenezca a
    // la escena en vez de ejecutarse en una capa aparte.
    // `electricLight` ya lo calculaba WorldPresentationState y no lo leia
    // nadie: este es su primer consumidor.
    const a = p.a0 + (p.a1 - p.a0) * k;
    const ramp = p.tintRamp;
    const tint = ramp?.length ? ramp[Math.min(ramp.length-1,Math.floor(k*ramp.length))] : p.tint;
    if (luzElec > 0.02) {
      p.img.setAlpha(Math.min(1, a * (1 + luzElec * 0.9)));
      p.img.setTint(mezclaLuz(tint ?? 0xffffff, luzElec));
    } else {
      p.img.setAlpha(a);
      if (tint !== undefined) p.img.setTint(tint); else p.img.clearTint();
    }
    p.img.setRotation(p.align ? Math.atan2(p.vy, p.vx) + p.rot : p.rot);
  }

  /** dtMs = delta real del render (las partículas no dependen de la sim: siguen con hitstop). */
  update(dtMs: number): void {
    const baseDt = Math.min(dtMs, 50) / 1000;this.reserveImportant=Math.max(0,this.reserveImportant-dtMs);
    const a = this.active;
    for (let i = a.length - 1; i >= 0; i--) {
      const p = a[i];
      const env=this.environmentSampler?.(p.x,p.y),affected=p.category==='ambient'||p.category==='debris';
      const dt=baseDt*(affected?(env?.timeScale??1):1);
      p.t += dt * 1000;
      if (p.t >= p.ms) {
        p.live = false; p.img.setVisible(false).setActive(false);
        a[i] = a[a.length - 1]; a.pop();
        this.pool.push(p);
        continue;
      }
      if (p.drag) { const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d; }
      if (p.windK) p.vx += (this.wind - p.vx) * Math.min(1, p.windK * dt * 1.6);
      if(affected&&env){p.vx+=env.windX*dt*(p.windK||.3);p.vy+=env.windY*dt*.2;}
      p.vy += p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.spin * dt;
      this.apply(p, p.t / p.ms, affected ? (env?.electricLight ?? 0) : 0);
    }
  }

  clear(): void {
    for (const p of this.active) { p.img.setVisible(false).setActive(false); this.pool.push(p); }
    this.active.length = 0;
  }
  impulse(x:number,y:number,radius:number,power:number,direction=0):void {
    for(const p of this.active){if(p.category==='impact'&&p.priority>1)continue;const d=Math.hypot(p.x-x,(p.y-y)*.7);if(d>=radius)continue;const k=(1-d/radius)*Math.min(2,power);p.vx+=(direction||Math.sign(p.x-x))*95*k;p.vy-=35*k;}
  }
  get debrisAlive():number{return this.active.filter(p=>p.category==='debris').length;}
}
