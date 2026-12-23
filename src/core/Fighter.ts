import type { SocketName } from './Sockets';
import Phaser from 'phaser';
import { Box, Facing, HitData, RelBox } from '../config/types';
import { FLOOR } from '../config/gameConfig';
import { SpriteRig, Fx, newFx } from './SpriteRig';
import type { Effects } from './Effects';
import type { Sfx } from './Sfx';
import type { CameraRig } from './CameraRig';
import { sweepBodyMove } from './bodyCollision';
import { StatusBag } from '../progression/status';
import {PlayerGroundShadow} from './PlayerGroundShadow';

/** Tinte multiplicativo frio proporcional a la descarga cercana. */
function luzFria(k: number): number {
  const m = Math.min(0.42, k * 0.5);
  const r = Math.round(255 * (1 - m * 0.18));
  const g = Math.round(255 * (1 - m * 0.05));
  return (r << 16) | (g << 8) | 255;
}

/** Parte de la media anchura del cuerpo que el límite de arena frena antes del centro (y su tope en px). */
const EDGE_INSET_K = 0.55, EDGE_INSET_MAX = 56;

export interface Blocker {
  x0: number; x1: number; // rango horizontal
  y0: number; y1: number; // rango de profundidad
  h: number; // altura (se puede saltar por encima si z > h)
  /** Cota inferior: por debajo de ella no bloquea (plataformas flotantes: se pasa por debajo). */
  floor?: number;
  /** Borde de plataforma: en el aire, cerca de su cota, no frena (tolerancia de salto / ayuda de borde). */
  ledge?: boolean;
}

/** Contexto compartido que ven los luchadores (lo provee la escena). */
export interface WorldCtx {
  /** L1-only navigation rollout. Other stages retain their existing enemy behavior. */
  level1Navigation?:boolean;
  /** Cota de la superficie más alta en (x, y) que queda a la altura `zAbs` o por debajo (plataformas, fosos, agua de la campaña). Sin ella el suelo es 0. */
  floorAt?(x:number,y:number,zAbs:number):number;
  /** Superficies de campaña para la navegación vertical de los enemigos. */
  campaignNav?:import('../campaign/VerticalNav').SurfaceSource;
  hasMicroReactions?:boolean;
  emitImpact?(impact:import('../world/living/ImpactResponseSystem').ImpactDescription):void;
  environmentAt?(x:number):import('../world/living/types').EnvironmentParameters;
  emitWorld?(ev:import('../world/living/types').WorldEvent):void;
  debris?(x:number,y:number,material:import('../world/living/types').ImpactMaterial,power?:number):void;
  hasFootsteps?:boolean;
  scene: Phaser.Scene;
  fighters: Fighter[];
  blockers: Blocker[];
  effects: Effects;
  sfx: Sfx;
  cam: CameraRig;
  /**
   * Atmosfera del nivel. Opcional porque la sala de pruebas y algunas
   * escenas no la montan: quien la use debe tolerar que falte.
   */
  atmo?: { rafaga(fuerza: number): void };
  /** Post-FX de pantalla (viñeta, aberración, distorsión, saturación). */
  screen: import('./ScreenFX').ScreenFX;
  minX(): number;
  maxX(): number;
  minY(): number;
  maxY(): number;
  /** Congela a los enemigos N frames (pausa dramática de los supers). */
  freezeEnemies(frames: number): void;
  /** Cámara lenta N frames a la escala dada (momentos de jefe). */
  slowmo?(frames: number, scale: number): void;
  /** Reproductor de FX animado (PNG por frame). Opcional: si falta, el combate sigue igual. */
  fx?: import('./FxPlayer').FxPlayer;
  /** Marca un rayo/zona en el suelo: aviso → impacto (hazard temporal del nivel). */
  strike?(x: number, y: number, o: { r: number; warn: number; dmg: number; kind?: 'bolt' | 'aether'; life?: number; fx?:string }): void;
  /** Un destruible acaba de destruirse (loot / puntos). */
  propDestroyed?(p: Fighter): void;
  /** Daño directo (agarres, lanzamientos): aplica FX, hitstop, score/combo como un golpe normal. Devuelve false si no pudo. */
  directHit?(a: Fighter, d: Fighter, h: import('../config/types').HitData): boolean;
  /** Intenta recoger un arma del suelo cerca de (x, y). */
  weaponAt?(x: number, y: number): {x:number; y:number; readonly grip:{x:number; y:number}} | undefined;
  tryPickWeapon?(x: number, y: number, expected?: object): { id: import('../data/weapons').WeaponId; dur: number } | null;
  /** Lanza el arma equipada (proyectil). */
  throwWeapon?(def: import('../data/weapons').WeaponDef, x: number, y: number, z: number, dir: 1 | -1, dmg: number, dur: number): void;
  /** Reproduce una microcinemática: congela la sim; `onCut` se llama en el corte. Devuelve false si no hay soporte (la escena no la reproduce). */
  cinematic(id: string, onCut: () => void): boolean;
}

export type Team = 'player' | 'enemy' | 'neutral';
export interface BodyThrow {
  dir: 1 | -1;
  vx: number;
  vz: number;
  power: number;
  knockdown: boolean;
  from: Fighter;
  electric?: boolean;
}

export interface ActiveHit {
  box: Box;
  hit: HitData;
  /** Profundidad desde la que golpea (por defecto la del atacante). Los rayos caen en otra Y. */
  y?: number;
}

/**
 * Base de todo luchador: posición en 3 ejes (x, y = profundidad, z = altura),
 * hitstop propio, interpolación de render, sombra y orden por profundidad (z-index = y).
 */
export abstract class Fighter {
  shadowLight?:{direction:number;strength:number;leftMs:number};
  massClass?:import('../world/living/ImpactResponseSystem').MassClass;
  hitReaction:import('./HitReactionSystem').HitReaction|null=null;
  x = 0; y = 0; z = 0;
  /**
   * Cota de la superficie que pisa (plataformas de campaña). `z` sigue siendo la altura SOBRE esa superficie,
   * así que toda la lógica de "en el suelo" (`z === 0`) no cambia; solo dibujo, cajas, bloqueos y sombra usan
   * la altura absoluta `z + baseZ`. Fuera de las plataformas vale 0.
   */
  baseZ = 0; prevBaseZ = 0;
  vx = 0; vy = 0; vz = 0;
  prevX = 0; prevY = 0; prevZ = 0;
  facing: Facing = 1;
  hp = 100; maxHp = 100;
  hitstop = 0;
  invuln = 0;
  dead = false;
  destroyed = false;
  hitList = new Set<Fighter>();
  /** Estados elementales (Electrificado, Ardiendo…). Vacío = sin coste. */
  readonly status = new StatusBag();
  activeHit: ActiveHit | null = null;
  /** Golpes adicionales del mismo tick (rayos de Wrath of the Storm). */
  extraHits: ActiveHit[] = [];
  /** Congelado total (sin tick, sin temblor) — pausa dramática. */
  freezeT = 0;
  /** Single-body control from an encounter. Distinct from cinematic freeze and hitstop. */
  encounterHold: Fighter | null = null;
  encounterHoldImmunity = 0;
  readonly rig: SpriteRig;
  readonly shadow: Phaser.GameObjects.Image;
  private playerGroundShadow:PlayerGroundShadow|null=null;
  protected fx: Fx = newFx();
  protected jitter = 0;
  /** Margen extra permitido fuera de los límites de cámara (enemigos que entran desde fuera de pantalla). */
  boundsMargin = 0;
  /**
   * El límite de la arena (las cadenas dibujadas en FLOOR.edgePad) frena el CUERPO, no el
   * centro: sin esto medio personaje atravesaba la barrera y quedaba cortado por el borde.
   * Quien entra desde fuera conserva su margen de entrada (boundsMargin) hasta cruzar este límite.
   */
  get edgeInset(): number { return Math.min(EDGE_INSET_MAX, Math.max(0, this.bodyHalfW * EDGE_INSET_K)); }
  /** Suma al z-index (el orden normal es la coordenada Y). Solo para pausas dramáticas de los supers. */
  depthBias = 0;

  constructor(readonly world: WorldCtx, readonly team: Team, tex: string, x: number, y: number, shadowW = 150) {
    this.x = this.prevX = x;
    this.y = this.prevY = y;
    this.shadow = world.scene.add.image(x, y, 'shadow').setDepth(500).setAlpha(0.45);
    this.shadow.setDisplaySize(shadowW, shadowW * 0.22);
    this.shadowBaseW = shadowW;
    if(team==='player')this.playerGroundShadow=new PlayerGroundShadow(world.scene,this.shadow);
    this.rig = new SpriteRig(world.scene, tex);
    this.rig.setVisible(false);
  }
  private shadowBaseW: number;
  private shadowPop = 0;
  setShadowWidth(w: number): void { this.shadowBaseW = w; }
  /** Anchura base de la sombra de suelo (la usa la marca de suelo en el aire). */
  get shadowWidth(): number { return this.shadowBaseW; }

  abstract tick(): void;
  abstract getHurtbox(): Box | null;
  abstract receiveHit(h: HitData, from: Fighter): boolean;
  /** Llamado al atacante cuando su golpe conecta. */
  onHitConnected(_victim: Fighter, _h: HitData): void {}
  canBeHit(): boolean {
    return !this.dead && this.invuln <= 0;
  }
  /** Profundidad máxima (px) a la que un golpe puede alcanzarme. */
  hitDepth = FLOOR.hitDepth;
  /** ¿Puede este atacante dañarme? (props destruibles: solo el jugador). */
  acceptsHitFrom(_a: Fighter): boolean { return true; }
  abstract debugLines(): string[];

  // --- agarres / suelo / lanzamientos (los implementan los enemigos; el resto no participa)
  /** ¿Puede ser agarrado? (`heavyOK`: el agarrador puede con enemigos pesados). */
  grabbable(_heavyOK: boolean): boolean { return false; }
  /** Daño directo sin cambio de estado (agarre/lanzamiento). */
  applyDirect(_h: import('../config/types').HitData): boolean { return false; }
  onGrabbed(_by: Fighter): void {}
  /** Fin del agarre: 'escape' (se zafa), 'killed', 'drop' (soltado sin lanzar). */
  onGrabEnd(_kind: 'escape' | 'killed' | 'drop', _dir: 1 | -1): void {}
  onThrown(_t: BodyThrow): void {}
  /** Enemigo tumbado y atacable por golpes de suelo. */
  canBeGroundHit(): boolean { return false; }
  groundBox(): Box | null { return null; }
  receiveGroundHit(_h: import('../config/types').HitData, _from: Fighter): boolean { return false; }

  /** Radio horizontal de cuerpo para la separación suave entre luchadores. */
  bodyR = 48;
  /** Fixed physical dimensions; weapon/VFX poses never inflate the body. */
  bodyHalfW=64;
  bodyHalfD=42;
  bodyHeight=300;
  /** ¿Participa en la separación suave? Falso en dash/especiales/supers/derribo/agarres (excepciones controladas). */
  softBody(): boolean { return !this.dead && this.z < 50; }
  /** Walking barrier is independent from damage hitboxes and attack windows. */
  bodySolid():boolean {return this.softBody();}
  /** Empuje suave (respeta límites y bloqueadores). */
  nudge(dx: number, dy: number): void {
    this.reposition(this.x+dx,this.y+dy);
  }

  /** Forced movement uses the same sweep as walking, including diagonal paths. */
  reposition(x:number,y:number):void {
    const w=this.world;
    const lo=w.minX()-this.boundsMargin+this.edgeInset,hi=w.maxX()+this.boundsMargin-this.edgeInset;
    let nx=Math.max(lo,Math.min(hi,x));
    if(this.blocked(nx,this.y))nx=this.x;
    let ny=Math.max(w.minY(),Math.min(w.maxY(),y));if(this.blocked(nx,ny))ny=this.y;
    const p=sweepBodyMove(this,w.fighters,{x:nx,y:ny},{minX:lo,maxX:hi,minY:w.minY(),maxY:w.maxY(),blocked:(px,py)=>this.blocked(px,py)});
    this.x=p.x;this.y=p.y;this.prevX+=p.recoveryX;this.prevY+=p.recoveryY;
  }

  protected savePrev(): void {
    this.prevX = this.x; this.prevY = this.y; this.prevZ = this.z; this.prevBaseZ = this.baseZ;
  }

  /** Mantiene la pose mientras está congelado (sin interpolar). */
  holdFrame(): void {
    this.prevX = this.x; this.prevY = this.y; this.prevZ = this.z; this.prevBaseZ = this.baseZ;
    this.activeHit = null; this.extraHits = [];
  }

  /** Cajas/movimiento accesibles para los movimientos especiales (datos en kibaSpecials). */
  worldBox(rel: RelBox): Box { return this.toWorld(rel); }
  stepMove(dt: number): void { this.move(dt); }

  /** Convierte una caja relativa (mirando a la derecha) a mundo. */
  protected toWorld(rel: RelBox): Box {
    const x0 = this.facing > 0 ? this.x + rel.x : this.x - rel.x - rel.w;
    const z = this.z + this.baseZ;
    return { x0, x1: x0 + rel.w, b: z + rel.y, t: z + rel.y + rel.h };
  }

  /** Mueve con límites de escenario y bloqueadores (ejes por separado = desliza por paredes). */
  protected move(dt: number): void {
    const w = this.world;
    const statusSpeed=this.status.speedMul;
    let nx = this.x + this.vx * dt * statusSpeed;
    const lo = w.minX() - this.boundsMargin + this.edgeInset, hi = w.maxX() + this.boundsMargin - this.edgeInset;
    if (nx < lo) { nx = lo; this.onWall(-1, Math.abs(this.vx)); }
    else if (nx > hi) { nx = hi; this.onWall(1, Math.abs(this.vx)); }
    if (this.blocked(nx, this.y)) {
      nx = this.x;
      const side = (Math.sign(this.vx) || 1) as 1 | -1, speed = Math.abs(this.vx);
      this.vx = 0;
      this.onWall(side, speed);
    }
    let ny = this.y + this.vy * dt * statusSpeed;
    ny = Math.max(w.minY(), Math.min(w.maxY(), ny));
    if (this.blocked(nx, ny)) { ny = this.y; this.vy = 0; }
    const p=sweepBodyMove(this,w.fighters,{x:nx,y:ny},{minX:lo,maxX:hi,minY:w.minY(),maxY:w.maxY(),blocked:(px,py)=>this.blocked(px,py)});
    if(p.blockedX)this.vx=0;if(p.blockedY)this.vy=0;
    this.x=p.x;this.y=p.y;this.prevX+=p.recoveryX;this.prevY+=p.recoveryY;
  }

  /** Choque lateral contra un límite de escenario o bloqueador (side = hacia dónde iba, speed = |vx| previo). Por defecto no hace nada. */
  protected onWall(_side: 1 | -1, _speed: number): void {}

  protected blocked(x: number, y: number): boolean {
    // Primero la posición (descarta casi todos los bloqueos); las condiciones son las mismas.
    const h = this.z + this.baseZ;
    for (const b of this.world.blockers) {
      if (x <= b.x0 - 24 || x >= b.x1 + 24 || y <= b.y0 - 8 || y >= b.y1 + 8) continue;
      if (b.ledge && this.z > 0 && h >= b.h - 42) continue;
      if (h < b.h && (b.floor === undefined || h > b.floor - 1)) return true;
    }
    return false;
  }

  /** Render interpolado entre ticks (alpha 0..1). El z-index es la coordenada Y. */
  /**
   * Punto de anclaje del frame que este luchador dibuja AHORA, en mundo.
   * Usa la posicion de simulacion (no la interpolada) para que un efecto
   * nazca en el mismo instante logico en que ocurre el golpe.
   * null = ese frame no tiene medido ese punto; el que llama elige alternativa.
   */
  socket(n: SocketName): { x: number; y: number } | null {
    return this.rig.socket(n, this.x, this.y - this.z - this.baseZ, this.facing);
  }
  /** Refresh the current simulation pose before resolving an attack's landmark. */
  syncVfxPose():void {
    this.rig.apply(this.x,this.y-this.z-this.baseZ,this.facing,this.fx,this.y+this.depthBias);
  }
  /** ¿El socket de mano de la pose actual es fiable (medido sobre la luz)? */
  get manoFiable(): boolean { return this.rig.manoDeConfianza(); }
  /** Altura dibujada del cuerpo en px de mundo, para escalar FX al personaje. */
  get altoDibujo(): number | null { return this.rig.altoDibujo(); }

  /** ¿El tinte multiplicativo actual lo puso la luz ambiental? */
  private luzPropia = false;
  presentationDepth?:number;

  protected hidePresentation():void {
    this.rig.setVisible(false);
    this.shadow.setVisible(false);
    this.playerGroundShadow?.contact.setVisible(false);
  }

  render(alpha: number): void {
    const x = this.prevX + (this.x - this.prevX) * alpha;
    const y = this.prevY + (this.y - this.prevY) * alpha;
    const z = this.prevZ + (this.z - this.prevZ) * alpha;
    const bz = this.prevBaseZ + (this.baseZ - this.prevBaseZ) * alpha;
    const jx = this.hitstop > 0 ? (this.jitter ? 4 : -4) : 0; // temblor durante hitstop
    // Una descarga cercana ILUMINA el cuerpo un instante. Es multiplicativo y
    // se borra solo al salir del campo: no es un estado, es luz de la escena.
    // No pisa un tinte que ya tenga puesto otra cosa (destello de daño, tinte
    // de enemigo), que seguiria mandando.
    // Los mundos de prueba (simulaciones de sombras, cuerpos) no montan
    // `effects`: la luz ambiental es opcional y su ausencia no puede romper
    // el render.
    const luz = this.world.effects?.parts?.environmentSampler?.(this.x, this.y - this.z - 120)?.electricLight ?? 0;
    if (luz > 0.04 && this.fx.tint === null && (this.fx.mul === undefined || this.luzPropia)) {
      this.fx.mul = luzFria(luz); this.luzPropia = true;
    } else if (this.luzPropia) {
      // Se quita SOLO el tinte que puso la luz. Un destello de daño o el
      // tinte propio de un enemigo siguen mandando y no se tocan.
      this.fx.mul = undefined; this.luzPropia = false;
    }
    this.rig.apply(x + jx, y - z - bz, this.facing, this.fx, (this.presentationDepth??y) + this.depthBias);
    if(this.playerGroundShadow){
      const state=(this as Fighter&{state?:string}).state;
      this.playerGroundShadow.render({x,y:y-Math.max(bz,0),z:bz<0?z+bz:z,vx:this.vx,width:this.shadowBaseW,prone:state==='GROUND'||state==='DEAD'||state==='KNOCKDOWN'&&z<8,light:this.shadowLight},this.world.scene.game?.loop?.delta??1000/60);
      this.rig.setVisible(true);
      return;
    }
    // SOMBRA DE CONTACTO: se queda en el suelo; al subir se encoge y aclara (más difusa), se estira con la velocidad
    // y al aterrizar "pulsa" (más ancha/oscura un instante) y recupera su forma rápido.
    // En el aire la sombra se encoge y aclara, pero sigue LEGIBLE sobre el asfalto oscuro: en un
    // juggle a 200-300 px es lo único que dice dónde está el cuerpo en profundidad. Antes caía a
    // ~0,2 de opacidad y el enemigo lanzado parecía de pie sobre la acera del fondo.
    const s = Math.max(0.5, 1 - z / 600), fade = Math.max(0.88, 1 - z / 1400);
    if (this.prevZ > 0.5 && this.z <= 0.5) this.shadowPop = 1;
    this.shadowPop *= 0.9;
    const stretch = 1 + Math.min(0.28, Math.abs(this.vx) / 1500);
    const pop = this.shadowPop;
    const sw = this.shadowBaseW * s * stretch * (1 + 0.3 * pop), sh = this.shadowBaseW * 0.22 * s * (1 + 0.3 * pop) * (1 + z / 900);
    const titan=(this as Fighter&{def?:{id:string}}).def?.id==='hercules';
    const anticipation=titan&&this.vz<0&&z>0&&z<110?.22*(1-z/110):0;
    const light=this.shadowLight,k=light?Math.max(0,Math.min(1,light.leftMs/140))*light.strength:0;
    this.shadow.setPosition(x+(light?.direction??0)*k*8,y-Math.max(bz,0)).setDisplaySize(sw*(1+anticipation+k*.1),sh*(1+anticipation)).setAlpha(Math.min(.62,.45*fade*(1+.45*pop))*(1-k*.2));
    this.rig.setVisible(true);
  }

  destroy(): void {
    this.destroyed = true;
    this.playerGroundShadow?.destroy();
    this.rig.destroy();
    this.shadow.destroy();
  }

  static clampFloor(y: number): number {
    return Math.max(FLOOR.top, Math.min(FLOOR.bottom, y));
  }
}
