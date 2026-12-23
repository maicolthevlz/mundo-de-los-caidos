import { Fighter, WorldCtx, type BodyThrow } from '../core/Fighter';
import {authoredEnemyPose} from '../config/productionArt';
import {massClass} from '../world/living/ImpactResponseSystem';
import {MassCameraResponse} from '../world/living/MassCameraResponse';
import {CombatResilience} from '../core/CombatResilience';
import {JuggleResistance} from '../core/JuggleResistance';
import { FEEL } from '../config/gameConfig';
import { EnemyDef } from '../config/enemyDefs';
import { Box, EnemyState, EntryKind, HitData } from '../config/types';
import { Projectile } from './Projectile';
import { FX_PROYECTIL } from '../core/FxSequences';
import { FrameDef } from '../config/kibaFrames';
import { newFx } from '../core/SpriteRig';
import { COMBAT, comboScaling, victimHitstop } from '../core/combatPhysics';
import { flashFrames } from '../config/feedback';
import { difficulty } from '../arcade/difficulty';
import { contactX } from '../core/bodyCollision';
import { AttackSlotSystem } from '../ai/AttackSlotSystem';
import { EnemyCoordinationSystem } from '../ai/EnemyCoordinationSystem';
import { tacticsFor, type EnemyTactics } from '../ai/roles';
import {tacticalKitFor,tacticalKitOptions,projectileElement,type TacticalKit} from '../ai/tacticalKits';
import {playTacticalEffect,TacticalZone,TemporalField} from './TacticalEffect';
import {CHAIN_ATTACK,ChainTether,chainEndpoint} from './ChainTether';
import {FX,FX_ENEMY_KIT} from '../core/FxSequences';
import {EnemyAttackVfx,ENEMY_PROFILES} from '../core/EnemyProductionFx';
import { energyEffect } from '../vfx/ReactiveEnergy';
import {Repertorio_,repartoDe} from '../ai/attackBudget';
import {ENEMY_ARCHETYPE} from '../ai/archetypes';
import type {MandoFx} from '../core/FxPlayer';
import {ENEMY_DEFS} from '../config/enemyDefs';
import {Level1Navigation,nearestFloor} from '../ai/Level1Navigation';
import {EnemyVertical,type NavBody} from '../campaign/VerticalNav';

const approach = (v: number, t: number, d: number) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
/** Distancia al jugador a partir de la cual un enemigo que entra desde fuera ya cuenta como "en combate". */
const ENGAGED_RANGE = 420;
/** Velocidad (px/s) a la que el límite de cámara recoge a un enemigo enzarzado fuera de encuadre. */
const OFFSCREEN_PULL = 420;
const TICK_S = 1 / 60;

/**
 * Reparte "fichas de ataque": solo unos pocos atacan a la vez; el resto rodea y espera.
 * Con varios enemigos intenta que ataquen desde LADOS distintos (pinza), pero nadie espera eternamente.
 */
/** Corro de espera: separación entre anillos y filas de profundidad (px de mundo). */
const RING={sameSideWait:170,spacing:120,depthBase:55,depthStep:18,depthMax:105,laneClear:55,feintChance:.006,feintTicks:20,feintStep:70};

export class EnemyDirector extends AttackSlotSystem<Enemy> {
  readonly coordination=new EnemyCoordinationSystem();
  private roster:readonly Enemy[]=[];
  private player: Fighter|null=null;
  reserveBoss():boolean {if(this.attackers.size>=this.maxAttackers)return false;this.reserved=1;return true;}
  update(roster:readonly Enemy[],player:Fighter):void {
    // Ordinary miniboss enemies already own a token; only custom boss controllers need a reserved slot.
    this.roster=roster;this.player=player;this.reserved=roster.some(e=>!e.dead&&e.def.boss&&e.state==='ATTACK'&&!this.attackers.has(e))?1:0;
    this.tick(roster);this.coordination.update(roster,player);
    this.arrange();
  }
  private arrangeT=0;
  /**
   * CORRO ALREDEDOR DEL JUGADOR. Los que esperan turno ya no eligen distancia y fila al azar
   * cada uno por su cuenta (acababan apilados en el mismo sitio): por lado, el más cercano
   * ocupa el primer anillo y los demás se escalonan hacia atrás; los de distancia y apoyo
   * siempre van al anillo exterior. Las filas de profundidad alternan y se apartan de la
   * línea por la que entra quien tiene la ficha de ataque.
   */
  private arrange():void {
    const p=this.player;if(!p||++this.arrangeT%8)return;
    const busyY=[...this.attackers].filter(a=>!a.dead).map(a=>({y:a.y,side:a.side}));
    // pinza: si un lado acumula dos o más enemigos de más, el último de ese lado rodea al otro
    // (solo si hay sitio detrás del jugador; contra un borde no se manda a nadie fuera de cámara)
    const live=this.roster.filter(e=>!e.dead&&!e.def.boss&&!e.hasToken&&(e.state==='POSITION'||e.state==='APPROACH'));
    const nR=live.filter(e=>e.slotSide===1).length,nL=live.length-nR;
    const heavySide=nR-nL>=2?1:nL-nR>=2?-1:0;
    if(heavySide){
      const room=heavySide>0?p.x-p.world.minX():p.world.maxX()-p.x;
      const mover=live.filter(e=>e.slotSide===heavySide).sort((a,b)=>Math.abs(b.x-p.x)-Math.abs(a.x-p.x))[0];
      if(mover&&room>(mover.slotDist??250)*0.8)mover.slotSide=(-heavySide) as 1|-1;
    }
    for(const side of [1,-1] as const){
      const waiting=this.roster.filter(e=>!e.dead&&!e.hasToken&&!e.def.boss&&e.slotSide===side&&(e.state==='POSITION'||e.state==='APPROACH'));
      const back=(e:Enemy)=>e.tactics.role==='ranged'||e.tactics.role==='support'?1:0;
      waiting.sort((a,b)=>back(a)-back(b)||Math.abs(a.x-p.x)-Math.abs(b.x-p.x));
      waiting.forEach((e,i)=>{
        e.ring=i;
        let dy=i===0?0:(i%2?1:-1)*Math.min(RING.depthMax,RING.depthBase+RING.depthStep*i);
        // fuera de la línea del atacante del mismo lado
        for(const a of busyY)if(a.side===side&&Math.abs(p.y+dy-a.y)<RING.laneClear)dy+=Math.sign(dy||1)*RING.laneClear;
        e.ringDepth=dy;
      });
    }
  }
  request(e: Enemy): boolean {
    if(e.navigation&&!e.inCombatView())return false;
    if (this.attackers.has(e)) return true;
    const t=e.tactics,pressure=(this.coordination.alone?.85:1)*(this.player&&this.player.hp/this.player.maxHp<.25?.94:1)*(this.coordination.heavyAttacking&&(t.role==='ranged'||t.role==='support')?.88:1);
    if(e.waited<Math.ceil(t.reactionTime/16.67*pressure*(1.1-t.aggression*.4)))return false;
    if((t.role==='ranged'||t.role==='support')&&[...this.attackers].some(a=>a.tactics.role==='ranged'||a.tactics.role==='support'))return false;
    if(this.coordination.elitePreparing&&t.role==='melee'&&e.waited<90)return false;
    const higher = this.roster.some(o => o !== e && !o.dead && !o.hasToken && o.state === 'POSITION'
      && !o.encounterHold && o.freezeT === 0 && (!o.navigation || o.inCombatView())
      && o.cooldown <= 0 && o.waited > 25 && o.tactics.attackPriority > t.attackPriority + .2);
    if(higher&&e.waited<90&&this.attackers.size===this.maxAttackers-1)return false;
    // dos atacantes cuerpo a cuerpo por el mismo lado se estorban y se apilan: el segundo espera
    // a que el corro lo lleve al otro lado (pinza) salvo que lleve mucho esperando
    if(t.role!=='ranged'&&t.role!=='support'&&e.waited<RING.sameSideWait&&[...this.attackers].some(a=>!a.dead&&a.side===e.side&&a.tactics.role!=='ranged'&&a.tactics.role!=='support'))return false;
    return super.request(e);
  }
}

/**
 * Enemigo genérico dirigido por datos (config/enemyDefs.ts). Estados:
 * IDLE → APPROACH → POSITION → ATTACK → (recovery / retirada) → POSITION; HIT / KNOCKDOWN / DEAD.
 * La animación (frames del asset final) sigue al estado: caminar por distancia recorrida, ataque
 * por timeline, hit por progreso de hitstun. Misma línea de suelo (pivote en los pies) y escala fija.
 */
export class Enemy extends Fighter {
  readonly tactics:EnemyTactics;
  readonly resilience=new CombatResilience();
  state: EnemyState = 'IDLE';
  stateFrame = 0;
  hitstunLeft = 0;
  timer = 0;
  cooldown = 0;
  slotDist: number;
  slotSide: 1 | -1 = 1;
  /** Corro de espera (EnemyDirector.arrange): anillo 0 = primera fila; fila de profundidad propia. */
  ring = 0; ringDepth = 0;
  /** Amago: paso corto hacia el jugador y vuelta mientras espera su turno. */
  private feintT = 0;
  depthOffset = 0;
  hasToken = false;
  walkPhase = 0;
  flash = 0;
  fade = 0;
  removeMe = false;
  /** Golpes aéreos recibidos en el lanzamiento actual (juggle). */
  juggle = 0;
  airFrames = 0;
  /** Frames de descarga eléctrica: el rayo sostiene el cuerpo en el aire y lo hace convulsionar. */
  shockT = 0;
  private pendingSlamLanding = false;
  /** Perfil de masa (lanzamiento, gravedad, empuje, rebote) según la clase física del enemigo. */
  get massProfile() { return COMBAT.mass[massClass(this)] ?? COMBAT.mass.NORMAL; }
  /** Golpes seguidos recibidos (anti stun-lock) y frames desde el último. */
  chain = 0;
  sinceHit = 999;
  bounced = false;
  wallHit = false;
  /** Retroceso visual del último impacto (0..1, decae). */
  recoil = 0;
  /** Frames que lleva esperando ficha de ataque. */
  waited = 0;
  /** ¿Su último ataque conectó? (si falla, tarda más en recuperarse). */
  connected = false;
  /**
   * Mando del FX del poder que este enemigo tiene EN EL AIRE. Se guarda para
   * poder saltarlo a su fase de impacto en el instante en que el golpe conecta
   * de verdad, en vez de dejar que la animación siga su curso y reviente tarde.
   */
  private kitFx?: MandoFx;
  /** Anticipación: se corta al liberar, no se queda colgada si el ataque falla. */
  private tellFx?: MandoFx;
  /** Cuerpos ya golpeados durante este lanzamiento (bolos). */
  bowled = new Set<Fighter>();
  /** Agarre: quién lo sujeta, frames agarrado (failsafe) y potencia de lanzamiento (daño de "bolos"/objetos). */
  grabber: Fighter | null = null;
  grabT = 0;
  throwPower = 1;
  thrownT = 0;
  thrownElectric = false;
  groundHits = 0;
  private groundInit = false;
  noGrab = false;
  protected told = false;
  protected retreatLeft = 0;
  protected hitStart = 1;
  protected frameId = '';
  private heavyArt = false;
  private fallBackward = false;
  private downContactTick = -1;
  readonly navigation:Level1Navigation|null;
  /** Navegación entre superficies de campaña (plataformas). null en jefes. */
  readonly vnav:EnemyVertical|null;
  /** Ataque especial en curso (salto / disparo). */
  special: '' | 'pounce' | 'shoot' | 'dash' | 'slam' | 'strike' | 'swoop' | 'tactical' = '';
  /** Guardia (frames restantes), bloqueos acumulados y contraataque pendiente. */
  guardT = 0; guardHits = 0; protected counterQ = false; protected stunned = 0;
  /** Potenciado por un aliado de apoyo (frames) y temporizadores de apoyo/desplazamiento. */
  buffT = 0; protected supT = 0; protected blinkCd = 0;
  /** Especial elegido al obtener ficha (Oráculo/Centinela/Berserker…). */
  protected plan: '' | 'shoot' | 'dash' | 'slam' | 'strike' | 'tactical' = '';
  tacticalCd=0;summonsMade=0;summonedBy:Enemy|null=null;buffOwner:Enemy|null=null;
  /**
   * Reparto basico/avanzado/poder de ESTE enemigo. Guarda su propio historial
   * reciente, asi que dos enemigos del mismo tipo no acaban haciendo lo mismo
   * a la vez: cada uno corrige hacia su objetivo por separado.
   */
  readonly repertorio=new Repertorio_(repartoDe(undefined));
  private selectedTactical:TacticalKit|undefined;
  private abilityCooldowns=new Map<string,number>();
  private leapDepth=1;
  private tacticalPoint={x:0,y:0};private buffTarget:Enemy|null=null;
  private chainTether?:ChainTether;
  private guardBreakDrawing=0;
  private guardContactDrawing=0;
  protected swoopTx = 0; protected swoopTy = 0; protected swoopT = 0;
  protected hoverPh = Math.random() * 6.28;
  protected landF = -1;
  protected wantLeap = false;
  /** Entrada a escena (EnemySpawner): tipo y progreso. */
  entry: EntryKind | null = null;
  protected enterT = 0;
  protected enterT0 = 1;
  alpha = 1;

  constructor(world: WorldCtx, protected target: Fighter, protected director: EnemyDirector, readonly def: EnemyDef,
              protected frames: Record<string, FrameDef>, x: number, y: number) {
    super(world, 'enemy', frames[def.idle].tex, x, y, def.shadowW);
    this.tactics=tacticsFor(def);
    // El reparto se fija cuando ya se conoce el rol: un hechicero gasta casi
    // la mitad de sus acciones en hechizos, un brawler apenas un 5%.
    this.repertorio.setReparto(repartoDe(ENEMY_ARCHETYPE[def.id]??this.tactics.role));
    this.bodyR = Math.round(def.hurtbox.w * 0.42);
    const coreWidth=['stalker','beast','hound','nordHound'].includes(def.id)?110:def.hp>=100?106:62;
    this.bodyHalfW=Math.max(coreWidth,Math.ceil(def.hurtbox.w/2+14));this.bodyHalfD=def.hp>=100?44:38;
    this.bodyHeight=def.bodyHeight??Math.ceil(def.hurtbox.y+def.hurtbox.h);
    this.hp = this.maxHp = def.hp;
    this.boundsMargin = 300;
    this.navigation=world.level1Navigation&&(!def.boss||def.id==='warden')?new Level1Navigation():null;
    this.vnav=def.boss?null:new EnemyVertical(def,world,()=>world.campaignNav??null);
    this.slotDist = rnd(...def.ai.slotDist);
    this.timer = Math.max(Math.ceil(this.tactics.reactionTime/16.67),Math.floor(rnd(10, 40)));
    this.visual();
  }

  canBeHit(): boolean {
    return !this.dead && this.invuln <= 0 && this.state !== 'KNOCKDOWN' && this.state !== 'DEAD' && this.state !== 'ENTER' && this.state !== 'GRABBED';
  }
  bodySolid():boolean {return !this.dead&&!['KNOCKDOWN','DEAD','GRABBED'].includes(this.state)&&!(this.state==='ENTER'&&this.alpha<.5);}

  getHurtbox(): Box | null {
    if (this.state === 'DEAD' || this.state === 'KNOCKDOWN' || this.state === 'ENTER' || this.state === 'GRABBED') return null;
    return this.toWorld(this.def.hurtbox);
  }

  protected setState(s: EnemyState): void {
    if(s!=='ATTACK'||this.state==='ATTACK')this.productionVfx?.stop();
    if(s==='ATTACK'){this.productionTold=false;this.productionHit='';}
    this.state = s;
    this.stateFrame = 0;
    if (s === 'ATTACK') { this.hitList.clear(); this.connected = false; this.told = false; this.landF = -1; if (!this.special && this.def.style === 'captain') this.special = ''; if (this.def.visual?.specialKind === 'heavy_attack') this.heavyArt = !this.heavyArt; }
    if (s === 'POSITION') this.waited = 0;
    if(s==='ATTACK'&&this.special==='tactical'){
      this.tacticalPoint={x:this.target.x,y:this.target.y};this.buffTarget=this.supportAlly()??null;
      const k=this.tacticalKit(),multiple=tacticalKitOptions(this.def.id).length>1;this.tacticalCd=k?(multiple?Math.min(100,k.cooldown):k.cooldown):0;
      if(k&&multiple)this.abilityCooldowns.set(k.animation,k.cooldown);
      this.leapDepth=this.target.y<=this.y?1:-1;if(this.y+this.leapDepth*80>this.world.maxY()-20||this.y+this.leapDepth*80<this.world.minY()+20)this.leapDepth*=-1;
    }
    if (s === 'KNOCKDOWN') { this.groundHits = 0; this.groundInit = false;this.downContactTick=-1; }
  }

  protected faceTarget(): void {
    this.facing = this.target.x >= this.x ? 1 : -1;
  }

  /** Además de bloqueadores: el borde de la plataforma que pisa (navegación vertical). */
  protected blocked(x:number,y:number):boolean{return super.blocked(x,y)||!!this.vnav?.edgeBlocked(this,x,y);}

  protected steer(tx: number, ty: number, speedMul = 1): number {
    const wp=this.vnav?.waypoint;if(wp){tx=wp.x;ty=wp.y;} // ruta hacia otra superficie (plataformas)
    const D = this.def;
    const distance=Math.hypot(tx-this.x,(ty-this.y)*1.4);
    if(this.navigation){const p=this.navigation.next(this,{x:tx,y:ty},this.navigationBounds(true),(x,y)=>this.blocked(x,y));tx=p.x;ty=p.y;}
    const dx = tx - this.x, dy = ty - this.y;
    const d = Math.hypot(dx, dy * 1.4) || 1;
    const sx = (dx / d) * D.speedX * speedMul;
    const sy = (dy / d) * D.speedY * speedMul * 1.4;
    this.vx = approach(this.vx, Math.abs(dx) < 6 ? 0 : sx, D.accel / 60);
    this.vy = approach(this.vy, Math.abs(dy) < 4 ? 0 : sy, D.accel / 60);
    return this.navigation?.remainingDistance??distance;
  }

  private navigationBounds(entry=false){const w=this.world,m=entry?this.boundsMargin:0;return {minX:w.minX()-m,maxX:w.maxX()+m,minY:w.minY(),maxY:w.maxY()};}
  private attackDestination(range:[number,number]):{x:number;y:number} {
    const desired=(range[0]+range[1])/2,original={x:this.target.x-this.facing*desired,y:this.target.y};
    if(!this.navigation)return original;
    const b=this.navigationBounds();let best=original,score=Infinity;
    for(const sign of [this.facing,-this.facing])for(let i=0;i<=12;i++){
      const d=range[0]+(range[1]-range[0])*i/12,p={x:this.target.x-sign*d,y:this.target.y};
      if(p.x<b.minX+24||p.x>b.maxX-24||this.blocked(p.x,p.y))continue;
      const cost=Math.abs(d-desired)+Math.hypot(p.x-this.x,p.y-this.y)*.12+(sign===this.facing?0:140);
      if(cost<score){score=cost;best=p;}
    }return best;
  }
  inCombatView():boolean {return this.x>=this.world.minX()+16&&this.x<=this.world.maxX()-16;}
  private recoverNavigation():void {
    const n=this.navigation;if(!n)return;
    const free=!this.dead&&!this.target.dead&&!this.status.controlLocked&&this.z===0&&this.vz===0&&['IDLE','APPROACH','POSITION'].includes(this.state);
    const action=n.observe(this,this.navigationBounds(),free,(x,y)=>this.blocked(x,y));if(!action)return;
    if(action==='ALTERNATE'||action==='RELEASE'){this.pickSlot();this.depthOffset=this.y>this.target.y?-80:80;}
    if(action==='RELEASE'){this.release();this.plan='';this.special='';this.guardT=0;this.retreatLeft=0;this.setState('APPROACH');this.timer=12;this.cooldown=Math.max(18,this.cooldown);}
    if(action==='RELOCATE'){
      const b=this.navigationBounds(),point=nearestFloor({x:Math.max(b.minX+48,Math.min(b.maxX-48,this.x)),y:this.y},b,(x,y)=>this.blocked(x,y)||this.world.fighters.some(f=>f!==this&&f.bodySolid()&&Math.abs(f.x-x)<this.bodyHalfW+f.bodyHalfW&&Math.abs(f.y-y)<this.bodyHalfD+f.bodyHalfD));
      if(point){this.x=this.prevX=point.x;this.y=this.prevY=point.y;this.vx=this.vy=0;this.boundsMargin=0;this.release();this.plan='';this.special='';this.guardT=0;this.setState('APPROACH');this.timer=12;this.world.effects.dust(this.x,(this.y - this.baseZ),3,35);n.resetProgress();}else n.retryRelocation();
    }
  }

  tick(): void {
    if(this.summonedBy?.dead){this.dead=true;this.removeMe=true;this.release();return;}
    if(this.tacticalCd>0)this.tacticalCd--;
    for(const [ability,t] of this.abilityCooldowns)if(t>0)this.abilityCooldowns.set(ability,t-1);
    if(this.buffOwner?.dead){this.buffT=0;this.buffOwner=null;}
    this.savePrev();
    this.activeHit = null;
    this.rig.tick();
    if (this.flash > 0) this.flash--; // el flash dura 3 frames reales aunque haya hitstop largo
    if(this.guardContactDrawing>0)this.guardContactDrawing--;
    if (this.hitstop > 0) { this.hitstop--; this.jitter ^= 1; this.visual(); return; }
    if (this.vnav&&this.state!=='ENTER'&&this.vnav.update(this as unknown as NavBody)) { this.visual(); this.stateFrame++; return; }
    if(this.guardBreakDrawing>0)this.guardBreakDrawing--;
    this.recoverNavigation();
    this.sinceHit++;
    this.resilience.tick(this.sinceHit>COMBAT.chain.window&&!['HIT','KNOCKDOWN','GRABBED'].includes(this.state));
    if (this.recoil > 0) this.recoil = this.recoil < 0.03 ? 0 : this.recoil * 0.84;
    // una vez dentro de pantalla, los límites son duros (rebotan al ser lanzado; no vaga fuera de cámara)
    const inLo = this.world.minX() + this.edgeInset, inHi = this.world.maxX() - this.edgeInset;
    if (this.boundsMargin > 0 && this.x >= inLo && this.x <= inHi) this.boundsMargin = 0;
    // Enemigo enzarzado fuera del encuadre (se quedó a distancia de golpe justo detrás del
    // muro de la arena): el margen se cierra de forma gradual y lo trae a cámara sin
    // teletransporte. Así nunca se pelea ni se hace juggle fuera de pantalla, y al ser
    // lanzado contra el borde rebota en él (wall bounce) en lugar de perderse.
    else if (this.boundsMargin > 0 && this.state !== 'ENTER' && this.state !== 'GRABBED'
        && (this.sinceHit < 90 || this.state === 'ATTACK' || this.state === 'HIT' || this.state === 'KNOCKDOWN'
          || Math.abs(this.target.x - this.x) < ENGAGED_RANGE)) {
      const outside = Math.max(inLo - this.x, this.x - inHi, 0);
      this.boundsMargin = Math.max(0, Math.min(this.boundsMargin, outside - OFFSCREEN_PULL * TICK_S));
    }
    if (this.invuln > 0) this.invuln--;
    if (this.cooldown > 0) this.cooldown--;
    if (this.guardT > 0 && --this.guardT === 0) this.guardHits = 0;
    if (this.buffT > 0) this.buffT--;
    if (this.blinkCd > 0) this.blinkCd--;
    this.tickSupport();
    this.tickHover();
    const reaction=this.special==='tactical'&&this.tacticalKit()?.kind==='leap'&&this.z>0?null:this.director.coordination.reaction(this);
    if(reaction&&!['HIT','KNOCKDOWN','DEAD','ENTER','GRABBED'].includes(this.state)){
      this.productionVfx?.stop();
      this.release();this.special='';this.state='POSITION';this.cooldown=Math.max(this.cooldown,24);
      this.vx=reaction.vx;this.vy=reaction.vy;this.move(1/60);this.visual();this.stateFrame++;return;
    }

    switch (this.state) {
      case 'IDLE': this.updIdle(); break;
      case 'APPROACH': this.updApproach(); break;
      case 'POSITION': this.updPosition(); break;
      case 'ATTACK': this.updAttack(); break;
      case 'HIT': this.updHit(); break;
      case 'KNOCKDOWN': this.updDown(); break;
      case 'DEAD': this.updDead(); break;
      case 'ENTER': this.updEnter(); break;
      case 'GRABBED': this.updGrabbed(); break;
    }
    if (this.thrownT > 0 && --this.thrownT === 0) this.thrownElectric = false;
    this.stateFrame++;
    this.visual();
    this.tickProductionFx();
  }

  // ------------------------------------------------------------ agarres / lanzamientos / suelo
  grabbable(heavyOK: boolean): boolean {
    const D = this.def;
    if (this.dead || D.boss || this.noGrab || this.hp <= 0) return false;
    if (D.hp >= 300) return false;                // gigantes: nunca
    if (D.hp >= 100 && !heavyOK&&this.resilience.stagger<=0) return false;
    if (this.z > 0 || this.vz > 0 || D.swoop && this.z > 30) return false;
    if (this.state === 'KNOCKDOWN' || this.state === 'DEAD' || this.state === 'ENTER' || this.state === 'GRABBED') return false;
    if (this.state === 'ATTACK' && this.special !== '' ) return false;                 // saltos/disparos en curso
    if (this.state === 'ATTACK' && this.stateFrame >= D.attack.startup) return false;  // golpe activo/recuperación: no
    return true;
  }
  onGrabbed(by: Fighter): void {
    this.release(); this.special = ''; this.guardT = 0; this.plan = ''; this.counterQ = false;
    this.grabber = by; this.grabT = 0; this.hitstunLeft = 0; this.vx = this.vy = this.vz = 0; this.retreatLeft = 0;
    this.boundsMargin = 0; this.facing = by.x >= this.x ? 1 : -1;
    this.setState('GRABBED');
  }
  protected updGrabbed(): void {
    this.grabT++;
    const g = this.grabber as (Fighter & { curMove?: { id: string } | null; md?: { held?: Fighter } }) | null;
    const move = g?.curMove?.id;
    const held = move === 'GRAB' || Boolean(move?.startsWith('VV_') && g?.md?.held === this);
    if (!g || g.dead || !held || this.grabT > 420) this.onGrabEnd('escape', this.facing > 0 ? -1 : 1);
  }
  onGrabEnd(kind: 'escape' | 'killed' | 'drop', dir: 1 | -1): void {
    this.grabber = null; this.z = 0; this.vz = 0;
    if (this.dead || kind === 'killed') { this.vx = dir * 200; this.dead = true; this.bounced = true; this.setState('KNOCKDOWN'); this.timer = 6; return; }
    this.vx = dir * (kind === 'escape' ? 240 : 120); this.invuln = Math.max(this.invuln, 14);
    this.pickSlot(); this.setState('POSITION'); this.timer = Math.floor(rnd(18, 36)); this.cooldown = Math.max(this.cooldown, 36); this.retreatLeft = 10;
  }
  applyDirect(h: HitData): boolean {
    if (this.dead) return false;
    const dmg = Math.max(1, Math.round(h.damage));
    this.hp = Math.max(0, this.hp - dmg);
    this.flash = flashFrames(h.level); this.hitstop = Math.max(this.hitstop, 4 + (h.level === 'heavy' ? 3 : 0));
    this.world.effects.damageText(this.x, this.y - this.z - this.def.hurtbox.h - 20, `${dmg}`, '#ffe14d');
    if (this.hp <= 0) this.dead = true;
    return true;
  }
  onThrown(t: BodyThrow): void {
    this.fallBackward=true;
    this.grabber = null; this.release();
    this.vx = t.dir * Math.abs(t.vx); this.vy = 0; this.vz = t.vz; this.z = Math.max(this.z, 1);
    this.facing = (t.dir > 0 ? -1 : 1);
    this.throwPower = t.power; this.thrownT = COMBAT.thrown.frames;
    this.thrownElectric = t.electric === true;
    this.bowled.clear(); this.bounced = false; this.wallHit = false; this.chain = 0; this.juggle = 0; this.airFrames = 0;
    this.setState('KNOCKDOWN'); this.timer = this.def.downTime;
    this.invuln = 0;
  }
  canBeGroundHit(): boolean {
    return this.state === 'KNOCKDOWN' && !this.dead && !this.def.boss && this.z === 0 && this.vz === 0 && this.groundHits < COMBAT.ground.maxHits && this.timer >= COMBAT.ground.minTimer;
  }
  groundBox(): Box | null {
    if (!this.canBeGroundHit()) return null;
    return { x0: this.x - this.bodyR * 1.4, x1: this.x + this.bodyR * 1.4, b: 0, t: 80 };
  }
  receiveGroundHit(h: HitData, _from: Fighter): boolean {
    if (!this.canBeGroundHit()) return false;
    this.groundHits++;
    const dmg = Math.max(1, Math.round(h.damage));
    this.hp = Math.max(0, this.hp - dmg);
    this.flash = 3;
    if (h.kibaImpact) this.fx.tint = 0xffffff;
    this.hitstop = Math.max(this.hitstop, h.kibaImpact ? victimHitstop(h, FEEL.hitstopScale, this.hp === 0) : 5);
    this.world.effects.damageText(this.x, this.y - 70, `${dmg}`, '#ffe14d');
    this.world.effects.dust(this.x, (this.y - this.baseZ), 4, 60);
    this.vz = Math.max(180, h.knockbackY); this.bounced = true; this.vx = h.dir * Math.max(40, h.knockbackX);
    this.timer = Math.max(this.timer, 16);
    if (this.hp <= 0) this.dead = true;
    return true;
  }

  /** Daño con el potenciador de apoyo aplicado. */
  protected dm(n: number): number { return Math.round(n * (this.buffT > 0 ? 1.3 : 1) * difficulty.cfg.enemyDmgMul); }

  // ------------------------------------------------------------ apoyo / vuelo / guardia / desplazamiento
  /** Apoyo (Oráculo, Sacerdote): potencia periódicamente a un aliado cercano. */
  protected tickSupport(): void {
    if(this.tacticalKit()?.kind==='buff')return;
    const S = this.def.support;
    if (!S || this.dead || this.state === 'ENTER' || this.state === 'HIT' || this.state === 'KNOCKDOWN') return;
    if (--this.supT > 0) return;
    this.supT = S.every;
    const w = this.world;
    const allies = w.fighters.filter((f): f is Enemy => f instanceof Enemy && f !== this && !f.dead && f.state !== 'ENTER' && f.buffT <= 0 && !f.def.support && Math.abs(f.x - this.x) < S.range);
    if (!allies.length) { this.supT = 90; return; }
    const a = allies[Math.floor(Math.random() * allies.length)];
    a.buffT = S.dur;
    const family=this.productionFx.profile?.buff??this.productionFx.profile?.normal;
    if(family&&w.fx?.disponible(family)){a.syncVfxPose();w.fx.attach(family,a,{anchor:'chest',phase:'spawn',phaseOnly:true,durationMs:700,depth:a.y+10});}
    else w.fx?.play('enemy_buff_aura', a.x, a.y, { depth: a.y + 10, maxLoops: 2 });
    w.effects.tintGlow(a.x, a.y - a.z - 170, 280, this.def.tint ?? 0xffffff, 420, 0.7, a.y + 4);
    w.effects.damageText(a.x, a.y - a.z - a.def.hurtbox.h - 30, '¡POTENCIADO!', '#ffe49a');
    w.sfx.play('tell');
  }

  /** Arpía: se mantiene en el aire a poca altura (siempre al alcance de combos) mientras no esté golpeada ni en picado. */
  protected tickHover(): void {
    const P = this.def.swoop;
    if (!P || this.dead) return;
    const free = this.state === 'IDLE' || this.state === 'APPROACH' || this.state === 'POSITION' || (this.state === 'ATTACK' && this.special === 'swoop' && this.stateFrame < P.windup);
    if (!free) return;
    this.hoverPh += 0.06;
    const target = this.hasToken && this.state === 'ATTACK' ? P.hover + 60 : P.hover + Math.sin(this.hoverPh) * 34;
    this.z += Math.max(-260 / 60, Math.min(260 / 60, target - this.z));
    this.vz = 0;
  }

  /** Desplazamiento limitado (Oráculo/Sacerdote): salto corto lejos del jugador, dentro de la pantalla. */
  protected tryBlink(): boolean {
    const B = this.def.blink;
    if (!B || this.blinkCd > 0 || this.status.controlLocked) return false;
    const w = this.world, away = this.x >= this.target.x ? 1 : -1;
    let nx = this.x + away * B.dist;
    if (nx < w.minX() + 60 || nx > w.maxX() - 60) nx = this.x - away * B.dist;
    nx = Math.max(w.minX() + 60, Math.min(w.maxX() - 60, nx));
    this.blinkCd = B.cooldown;
    // Huella de salida: queda la mano del vacio donde estaba, para que el
    // jugador pueda leer que se ha movido y hacia donde.
    w.fx?.play('enemy_void_hand', this.x, this.y, { depth: this.y + 12, scale: 0.8 });
    w.effects.tintGlow(this.x, this.y - 150, 260, this.def.tint ?? 0xffffff, 280, 0.6, this.y + 3);
    w.effects.dust(this.x, (this.y - this.baseZ), 4, 50);
    this.reposition(nx,this.y);this.prevX=this.x;this.prevY=this.y;
    w.effects.tintGlow(this.x, this.y - 150, 300, this.def.tint ?? 0xffffff, 340, 0.8, this.y + 3);
    w.sfx.play('enemyBlink');
    return true;
  }

  /** Elige el especial de esta ficha de ataque (decisión única, no por frame). */
  protected choosePlan(dxT: number): '' | 'shoot' | 'dash' | 'slam' | 'strike' | 'tactical' {
    const D = this.def;
    const options=tacticalKitOptions(D.id);this.selectedTactical=undefined;
    // PODERES. Antes esto hacia `return 'tactical'` sin ninguna condicion en
    // cuanto el enfriamiento estaba listo, asi que el enemigo soltaba su poder
    // SIEMPRE que podia. Ahora pasa por el reparto del arquetipo, por el
    // limite global del encuentro y por la penalizacion de repetir, igual que
    // el resto de opciones: un poder es un momento, no el comportamiento
    // por defecto.
    if(this.tacticalCd<=0)for(const kit of options){
      if(!D.visual?.authoredAnimations?.[kit.animation]||options.length>1&&(this.abilityCooldowns.get(kit.animation)??0)>0||kit.kind==='buff'&&!this.supportAlly()||kit.kind==='summon'&&this.summonsMade>=2)continue;
      // Oportuno = la situacion lo pide, no solo que este disponible.
      const oportuno=dxT>=kit.range[0]-80&&dxT<=kit.range[1]+120
        &&(kit.kind!=='buff'||!!this.supportAlly())
        &&(kit.damage===0||this.targetOpen());
      // Los poderes que QUITAN EL TURNO al jugador (congelar, inmovilizar,
      // maldecir, ralentizar) pasan ademas por un tope mucho mas estricto:
      // encadenarlos entre varios enemigos es lo unico que no se puede hacer.
      const control=kit.kind==='hex'||kit.statuses.some(s=>s==='frozen'||s==='bound'||s==='cursed'||s==='slowed');
      if(!this.repertorio.permitePoder(kit.animation,oportuno,control))continue;
      this.selectedTactical=kit;this.repertorio.registra('poder',kit.animation,control);return 'tactical';
    }
    const context=this.director.coordination;
    // Observable recent jumps influence only existing, telegraphed moves.
    if(this.tactics.antiAir&&context.jumpPressure>=0.66&&D.strike&&dxT>=D.strike.range[0]&&dxT<=D.strike.range[1]&&Math.random()<0.65)return 'strike';
    // ATAQUES AVANZADOS (embestida, golpe al suelo, barrido). Tambien pasan
    // por el reparto: un rusher debe embestir mas que un brawler, y ninguno
    // de los dos debe encadenar lo mismo sin parar.
    const av=this.repertorio.permiteAvanzado();
    if (D.style === 'ranged') {
      if (D.strike && (!D.ranged || Math.random() < (D.strike.p ?? 0.5))) { this.repertorio.registra('avanzado','strike'); return 'strike'; }
      this.repertorio.registra('basico','shoot'); return 'shoot';
    }
    if (av && D.slam && dxT < D.slam.range + 90 && Math.random() < (D.slam.p ?? 0.4)) { this.repertorio.registra('avanzado','slam'); return 'slam'; }
    if (av && D.strike && dxT >= D.strike.range[0] && dxT <= D.strike.range[1] && Math.random() < (D.strike.p ?? 0.3)) { this.repertorio.registra('avanzado','strike'); return 'strike'; }
    if (av && D.dash && dxT >= D.dash.range[0] - 60 && Math.random() < Math.min(0.8,(D.dash.p ?? 0.4)+(context.farPressure?0.2:0))) { this.repertorio.registra('avanzado','dash'); return 'dash'; }
    // Nada especial: combate habitual. Es lo que debe pasar la mayor parte
    // del tiempo y lo que sostiene la pelea cuando todo esta en enfriamiento.
    this.repertorio.registra('basico','normal');
    return '';
  }

  // ------------------------------------------------------------ IA
  protected updIdle(): void {
    this.vx = approach(this.vx, 0, 3000 / 60);
    this.vy = approach(this.vy, 0, 3000 / 60);
    this.faceTarget();
    this.move(1 / 60);
    if (this.target.dead) return;
    if (--this.timer <= 0) { this.pickSlot(); this.setState('APPROACH'); }
  }

  /** Elige lado y profundidad repartiendo a los enemigos alrededor del jugador y respetando los bordes de pantalla. */
  protected pickSlot(): void {
    const w = this.world;
    const peers = w.fighters.filter((f): f is Enemy => f instanceof Enemy && f !== this && !f.dead && f.state !== 'KNOCKDOWN');
    const left = peers.filter((p) => p.x < this.target.x).length, right = peers.length - left;
    let side: 1 | -1 = left === right ? (this.x >= this.target.x ? 1 : -1) : left < right ? -1 : 1;
    if (Math.random() < 0.2) side = (side * -1) as 1 | -1;
    if(Math.random()<this.tactics.flankChance)side=(-this.target.facing) as 1|-1;
    this.slotDist = this.tactics.role==='melee'?rnd(...this.def.ai.slotDist):this.tactics.preferredDistance+rnd(-35,35);
    // esquina: no se coloca detrás del jugador contra el borde (quedaría apilado fuera de alcance visual)
    const roomL = this.target.x - w.minX(), roomR = w.maxX() - this.target.x;
    if (side < 0 && roomL < this.slotDist * 0.7) side = 1;
    else if (side > 0 && roomR < this.slotDist * 0.7) side = -1;
    this.slotSide = side;
    // profundidad: de 4 candidatas, la más alejada de los demás enemigos (no se apilan en la misma fila)
    let best = 0, bestScore = -1;
    for (let i = 0; i < 4; i++) {
      const off = rnd(-85, 85);
      const y = Fighter.clampFloor(this.target.y + off);
      let sc = 999;
      for (const p of peers) sc = Math.min(sc, Math.abs(p.y - y) + (p.slotSide === side ? 0 : 60));
      if (sc > bestScore) { bestScore = sc; best = off; }
    }
    this.depthOffset = best;
  }

  /** Lado en el que está respecto al jugador. */
  get side(): 1 | -1 { return this.x >= this.target.x ? 1 : -1; }

  protected slotX(): number {
    const cover=this.director.coordination.protectedPosition(this,this.target);
    const retreat=this.hp/this.maxHp<this.tactics.retreatThreshold?80:0;
    const feint = this.feintT > 0 ? RING.feintStep * Math.sin(Math.PI * this.feintT / RING.feintTicks) : 0;
    return Math.max(this.world.minX() + 40, Math.min(this.world.maxX() - 40, cover??this.target.x + this.slotSide * (this.slotDist + retreat + this.ring * RING.spacing - feint)));
  }

  protected walkStep(): void {
    this.walkPhase += Math.hypot(this.vx, this.vy) / 60;
  }

  protected updApproach(): void {
    this.faceTarget();
    const tx = this.slotX();
    const ty = Fighter.clampFloor(this.target.y + (this.ring > 0 ? this.ringDepth : this.depthOffset));
    const d = this.steer(tx, ty);
    this.move(1 / 60);
    this.walkStep();
    if (d < 46) { this.setState('POSITION'); this.timer = Math.floor(rnd(...this.def.ai.positionTime) * difficulty.cfg.aggression); }
  }

  protected updPosition(): void {
    const A = this.def.ai;
    this.faceTarget();
    const dxT = Math.abs(this.target.x - this.x);
    // tras atacar, el Stalker se aleja un momento (golpea y se retira)
    if (this.retreatLeft > 0) {
      this.retreatLeft--;
      const away = this.x >= this.target.x ? 1 : -1;
      this.vx = approach(this.vx, away * (A.retreat?.speed ?? 150), this.def.accel / 60);
      this.vy = approach(this.vy, 0, this.def.accel / 60);
      this.move(1 / 60);
      this.walkStep();
      return;
    }
    const D0 = this.def;
    // guardia: levanta el escudo cuando el jugador está cerca y atacando (no es permanente: dura `frames` y tras romperse queda aturdido)
    if (D0.guard && this.resilience.stagger<=0&&this.guardT <= 0 && !this.hasToken && dxT < 330 && Math.random() < D0.guard.chance * (this.target.activeHit ? 6 : 1)) {
      this.guardT = D0.guard.frames; this.guardHits = 0;
      this.world.fx?.play('enemy_magic_shield', this.x + this.facing * 50, this.y - this.z - 120,
        { facing: this.facing, depth: this.y + 26, scale: 0.85, maxLoops: 2 });
      this.world.effects.tintGlow(this.x + this.facing * 70, this.y - this.z - 150, 200, 0xbfd8ff, 220, 0.45, this.y + 3);
    }
    if (this.guardT > 0 && !this.hasToken) { this.vx = approach(this.vx, 0, 2400 / 60); this.vy = approach(this.vy, 0, 2400 / 60); this.move(1 / 60); return; }
    // distancia de seguridad (rango/soporte): huye si el jugador se acerca; si puede, se desplaza (limitado)
    const keepD = D0.style === 'ranged' ? (D0.ranged?.keep ?? D0.strike?.range[0] ?? 340) : 0;
    if (keepD && !this.hasToken && dxT < keepD) {
      if (dxT < keepD * 0.55 && this.tryBlink()) return;
      const away = this.x >= this.target.x ? 1 : -1;
      this.vx = approach(this.vx, away * D0.speedX * 1.35, D0.accel / 60);
      this.vy = approach(this.vy, 0, D0.accel / 60);
      this.move(1 / 60); this.walkStep();
      return;
    }
    if (this.hasToken || (this.cooldown <= 0 && this.timer < A.tokenAtFrame && this.targetOpen() && this.director.request(this))) {
      if (!this.hasToken) { this.wantLeap = D0.style === 'captain' && Math.random() < 0.45; this.plan = this.choosePlan(dxT); }
      this.hasToken = true;
      if (D0.swoop&&this.plan!=='tactical') { // Arpía: asciende, se alinea y pica
        this.faceTarget();
        this.steer(this.target.x - this.facing * 300, this.target.y, 1.1); this.move(1 / 60); this.walkStep();
        if (dxT < 520 && dxT > 200 && Math.abs(this.y - this.target.y) < 80 && this.targetOpen()) { this.special = 'swoop'; this.setState('ATTACK'); }
        else if (this.stateFrame > 240) { this.release(); this.setState('APPROACH'); }
        return;
      }
      const spMode = this.plan || this.specialMode(dxT);
      if(spMode==='tactical'){
        const k=this.tacticalKit()!;const desired=(k.range[0]+k.range[1])/2;
        const aim=this.attackDestination(k.range);this.steer(aim.x,aim.y,A.closeSpeedMul);this.move(1/60);this.walkStep();
        if(dxT>=k.range[0]&&dxT<=k.range[1]&&Math.abs(this.y-this.target.y)<70&&!this.target.dead&&this.targetOpen()){this.special='tactical';this.plan='';this.setState('ATTACK');}
        else if(this.stateFrame>260){this.release();this.plan='';this.setState('APPROACH');}
        return;
      }
      if (spMode) {
        const P = spMode === 'pounce' ? D0.pounce! : spMode === 'dash' ? D0.dash! : spMode === 'slam' ? { range: [D0.slam!.range * 0.4, D0.slam!.range] as [number, number] } : spMode === 'strike' ? D0.strike! : (D0.ranged ?? D0.strike!);
        const desired = (P.range[0] + P.range[1]) / 2;
        const aim=this.attackDestination(P.range);this.steer(aim.x,aim.y,A.closeSpeedMul);
        this.move(1 / 60); this.walkStep();
        if (Math.abs(this.y - this.target.y) <= A.alignY + 12 && dxT >= P.range[0] && dxT <= P.range[1] && !this.target.dead && this.targetOpen()) {
          this.special = spMode; this.plan = ''; this.setState('ATTACK');
        } else if (this.stateFrame > 260) { this.release(); this.setState('APPROACH'); }
        return;
      }
      // se cierra hacia el rango de ataque y se alinea en profundidad
      const attackRange=Math.max(A.attackRange,contactX(this,this.target)+4);
      const tx = this.target.x - this.facing * (attackRange - 10);
      this.steer(tx, this.target.y, A.closeSpeedMul);
      this.move(1 / 60);
      this.walkStep();
      if (Math.abs(this.y - this.target.y) <= A.alignY && dxT <= attackRange + 14 && dxT >= A.attackRange * 0.35 && !this.target.dead && this.targetOpen()) {
        this.special = ''; this.setState('ATTACK');
      } else if (this.stateFrame > 240) { // no consigue llegar: cede la ficha
        this.release(); this.setState('APPROACH');
      }
      return;
    }
    // espera rodeando: pequeños desplazamientos de profundidad
    // en el corro: fila propia (ringDepth) en vez de la profundidad sorteada, y amagos del de primera fila
    if (this.feintT > 0) this.feintT--;
    else if (this.ring === 0 && this.tactics.role === 'melee' && Math.random() < RING.feintChance * (0.5 + this.tactics.aggression)) this.feintT = RING.feintTicks;
    const rowY = this.ring > 0 ? this.ringDepth : this.depthOffset * 0.6;
    const ty = Fighter.clampFloor(this.target.y + rowY + Math.sin(this.stateFrame / (this.def.id === 'stalker' ? 16 : 28)) * 26);
    const tx = this.slotX();
    this.steer(tx, ty, 0.55);
    if (this.def.erratic && Math.random() < this.def.erratic) { this.vy = (Math.random() < 0.5 ? -1 : 1) * 460; this.vx += (Math.random() < 0.5 ? -1 : 1) * 420; }
    this.waited++;
    this.move(1 / 60);
    this.walkStep();
    if (--this.timer <= 0) {
      if (this.cooldown > 0 || Math.random() < 0.5) { this.pickSlot(); this.setState('APPROACH'); } // reposicionarse
      else this.timer = 20;
    }
  }

  /** El jugador es atacable (no está caído/invulnerable): evita golpes desperdiciados y piñas sobre alguien que se levanta. */
  protected targetOpen(): boolean { return !this.target.dead && (this.target.canBeHit() || this.target.invuln <= 14); }

  onHitConnected(v: Fighter, h: import('../config/types').HitData): void {
    this.connected = true;
    if(h.attackId===CHAIN_ATTACK&&v.team==='player')this.chainTether?.capture(v);
    if(this.productionFx.impact(v,h)){this.kitFx?.soltar();this.kitFx=undefined;return;}
    // EXACTAMENTE aquí es cuando el golpe toca. El FX que ya estaba en el aire
    // salta a su fase de impacto y, además, se dibuja el impacto propio del
    // enemigo en el punto de contacto real: ni antes (spoiler) ni después.
    this.kitFx?.impacto(); this.kitFx = undefined;
    const fam = FX_ENEMY_KIT[this.def.id]?.impact;
    if (fam && this.world.fx?.disponible(fam)) {
      const cx = h.px !== undefined ? this.x + (h.px - this.x) * 0.5 + (v.x - this.x) * 0.5 : v.x;
      this.world.fx.play(fam, cx, v.y - Math.min(v.z + (h.py ?? 90), 220),
        { facing: this.facing, depth: v.y + 24 });
    }
  }

  protected release(): void {
    this.hasToken = false;
    this.director.release(this);
  }

  /** ¿Esta ficha de ataque se usa para un especial (salto / disparo) en lugar del golpe cuerpo a cuerpo? */
  protected specialMode(dxT: number): '' | 'pounce' | 'shoot' {
    const D = this.def;
    if (D.style === 'ranged') return 'shoot';
    if (D.pounce && D.style === 'pounce' && dxT > D.ai.attackRange + 70) return 'pounce';
    if (D.pounce && D.style === 'captain' && this.wantLeap && dxT > D.pounce.range[0] - 100) return 'pounce';
    return '';
  }

  /** Inicia la entrada a escena (EnemySpawner). 'edge'/'behind' son entradas caminando (sin estado propio). */
  beginEntry(kind: EntryKind): void {
    this.world.emitWorld?.({kind:'ENEMY_ENTRY',x:this.x,y:this.y,source:this,power:.4});
    this.entry = kind;
    const D = this.def, w = this.world;
    if (kind === 'edge' || kind === 'behind') { this.entry = null; return; }
    this.setState('ENTER');
    this.invuln = 200; this.hasToken = false;
    if (kind === 'door' || kind === 'smoke') {
      this.alpha = 0; this.enterT = this.enterT0 = kind === 'door' ? 40 : 46;
      w.effects.dust(this.x, (this.y - this.baseZ), 5, 60);
      w.effects.tintGlow(this.x, this.y - 140, 260, kind === 'door' ? 0xffc080 : 0x9a70c0, 320, kind === 'door' ? 0.45 : 0.3, this.y + 2);
      // Entrada por portal: el enemigo no 'aparece', ALGO lo trae.
      w.fx?.play('prod_void_portal', this.x, this.y-120, { depth: this.y - 4, maxLoops: 1 });
      if (kind === 'door') w.sfx.play('thud');
    } else if (kind === 'rise' || kind === 'special') {
      // rise: emerge del fondo/suelo · special: aparición con destello y onda
      this.alpha = 0; this.enterT = this.enterT0 = kind === 'rise' ? 54 : 40;
      w.effects.dust(this.x, (this.y - this.baseZ), 8, 90); w.effects.groundRing(this.x, (this.y - this.baseZ), kind === 'rise' ? 90 : 160, 260, 'earth');
      if (kind === 'special') { w.effects.shock(this.x, (this.y - this.baseZ), 1.2); w.effects.tintGlow(this.x, this.y - 150, 340, 0xffe9a0, 380, 0.55, this.y + 2); w.cam.hit(4, 8, 0); w.sfx.play('thud'); }
      else w.sfx.play('wall');
    } else if (kind === 'smash') {
      // irrumpe rompiendo algo: escombros, onda y un salto corto hacia el jugador
      this.z = 150; this.prevZ = 150; this.vz = 260; this.boundsMargin = 300; this.vx = (this.target.x >= this.x ? 1 : -1) * 260;
      w.effects.dust(this.x, (this.y - this.baseZ), 10, 120); w.effects.shock(this.x, (this.y - this.baseZ), 1); w.cam.hit(5, 8, 0); w.sfx.play('wall');
    } else if (kind === 'drop') {
      this.z = 640; this.prevZ = 640; this.vz = 0; this.vx = 0;
    } else if (kind === 'leap') {
      this.boundsMargin = 400;
      this.z = 20; this.vz = 700; this.vx = (this.target.x >= this.x ? 1 : -1) * 560;
      w.sfx.play('whoosh');
    }
    void D;
  }

  protected finishEntry(): void {
    this.alpha = 1; this.entry = null; this.vx = 0; this.vz = 0; this.z = 0;
    this.invuln = Math.min(this.invuln, 8);
    this.pickSlot();
    this.setState('POSITION'); this.timer = 18; this.cooldown = 20;
  }

  protected updEnter(): void {
    const w = this.world;
    this.faceTarget();
    if (this.entry === 'door' || this.entry === 'smoke' || this.entry === 'rise' || this.entry === 'special') {
      this.alpha = Math.min(1, this.alpha + 1 / this.enterT0);
      if (this.entry === 'door') { this.vx = this.facing * 120; this.move(1 / 60); this.walkStep(); }
      if (this.stateFrame % 6 === 0 && (this.entry === 'smoke' || this.entry === 'rise')) w.effects.dust(this.x + rnd(-40, 40), this.y, 1, 60);
      if (--this.enterT <= 0) this.finishEntry();
      return;
    }
    // drop / leap: arco con gravedad
    this.vz -= (this.entry === 'drop' ? 2600 : 1700) / 60;   // drop / leap / smash
    this.z += this.vz / 60;
    this.move(1 / 60);
    if (this.z <= 0 && this.vz < 0) {
      const impact = -this.vz;
      w.effects.shock(this.x, (this.y - this.baseZ), Math.min(1.4, impact / 800));
      w.effects.dust(this.x, (this.y - this.baseZ), 6, 70);
      w.effects.groundRing(this.x, (this.y - this.baseZ), 100, 260, 'earth');
      // Polvo y cascotes REALES al estamparse: la fuerza sale de la caida.
      w.fx?.play('universal_ground_impact', this.x, this.y, { depth: this.y + 16, scale: 0.7 + Math.min(1.1, impact / 700) });
      w.cam.hit(this.entry === 'drop' ? 5 : 3, 7, 0);
      w.sfx.play('thud');
      this.finishEntry();
    }
  }

  protected endSpecial(recoverBonus = 0): void {
    this.release();
    // Si el ataque se corta (aturdido, derribado, el jugador se aleja), la
    // anticipacion NO puede quedarse girando sobre un enemigo que ya no ataca.
    this.tellFx?.soltar(); this.tellFx = undefined;
    this.kitFx?.soltar(); this.kitFx = undefined;
    this.special = '';
    this.selectedTactical=undefined;
    this.cooldown = Math.floor(rnd(...this.def.ai.cooldown) * difficulty.cfg.aggression) + recoverBonus;
    this.pickSlot();
    this.setState('POSITION');
    this.timer = Math.floor(rnd(...this.def.ai.positionTime) * difficulty.cfg.aggression);
    this.retreatLeft = this.def.ai.retreat?.frames ?? 0;
  }

  /** Salto/embestida: anticipación agazapada → salto en arco (hitbox activa en el aire) → aterrizaje con recuperación castigable. */
  protected updPounce(): void {
    const P = this.def.pounce!, f = this.stateFrame, w = this.world;
    if (f < P.windup) {
      this.vx = approach(this.vx, 0, 3500 / 60); this.vy = approach(this.vy, 0, 3500 / 60);
      if (f < 8) this.faceTarget();
      if (!this.told && f >= P.windup - 8) { this.told = true; w.effects.tell(this.x + this.facing * 30, this.y - this.def.hurtbox.h - 6); w.sfx.play('tell'); }
      this.move(1 / 60);
      return;
    }
    if (f === P.windup) { this.vx = this.facing * P.vx; this.vz = P.vz; this.vy = 0; this.z = 1; w.sfx.play('enemyPounce'); w.effects.dust(this.x, (this.y - this.baseZ), 4, 50); }
    if (this.z > 0 || this.vz > 0) {
      this.vz -= 2300 / 60; this.z += this.vz / 60;
      this.move(1 / 60);
      const box = this.toWorld(P.hitbox);
      this.activeHit = { box, hit: { damage: this.dm(P.damage), hitstun: 24, hitstop: 5, knockbackX: P.kbX, knockbackY: 0, knockdown: this.def.style === 'captain', level: 'heavy', shake: { amp: 4, frames: 7 }, dir: this.facing, px: this.facing > 0 ? box.x1 - 20 : box.x0 + 20, py: this.z + 90, attackId: this.def.id.toUpperCase() + '_POUNCE', claw: this.def.style === 'pounce' } };
      if (this.z <= 0) { this.z = 0; this.vz = 0; this.vx *= 0.15; this.landF = f; w.effects.shock(this.x, (this.y - this.baseZ), 0.7); w.effects.dust(this.x, (this.y - this.baseZ), 6, 80);
        w.fx?.play('universal_ground_impact', this.x, this.y, { depth: this.y + 16, scale: 0.85 });
        w.sfx.play('thud'); w.cam.hit(3, 6, 0); }
      return;
    }
    this.vx = approach(this.vx, 0, 3500 / 60); this.move(1 / 60);
    if (this.landF >= 0 && f >= this.landF + P.recover + (this.connected ? 0 : 12)) this.endSpecial(10);
  }

  /** Disparo (Acólito / Arquero / Sacerdote). El Arquero alterna flecha rápida y disparo CARGADO (aviso más largo, más daño y velocidad). */
  protected shotCharged = false;
  private productionVfx?:EnemyAttackVfx;
  private productionTold=false;
  private productionHit='';
  protected get productionFx():EnemyAttackVfx{return this.productionVfx??=new EnemyAttackVfx(this.world,this,this.def.id);}
  get ownImpactFx():boolean{return this.productionFx.available();}
  private tickProductionFx():void {
    const fx=this.productionFx;if(!fx.available())return;
    if(this.state!=='ATTACK'){fx.stop();return;}
    if(this.special==='tactical')return;
    const d=this.def,f=this.stateFrame-1;
    const wind=this.special==='shoot'?d.ranged!.windup+(this.shotCharged?30:0):this.special==='dash'?d.dash!.windup:this.special==='slam'?d.slam!.windup:this.special==='strike'?d.strike!.windup:this.special==='pounce'?d.pounce!.windup:this.special==='swoop'?d.swoop!.windup:d.attack.startup;
    if(!this.productionTold&&f>=Math.max(0,wind-12)&&f<wind){this.productionTold=true;fx.charge(wind-f);}
    if(f>=wind)fx.endCharge();
    if(!this.activeHit||this.special==='shoot'||this.special==='strike')return;
    const key=this.activeHit.hit.attackId+(d.rehit&&f>=wind+d.rehit?':repeat':'');
    if(key===this.productionHit)return;
    this.productionHit=key;
    const frames=this.special==='dash'?d.dash!.dur:this.special==='pounce'||this.special==='swoop'?16:d.attack.active;
    fx.release(this.special==='slam'?'ground':'normal',frames);
  }
  protected updShoot(): void {
    const R = this.def.ranged!, f = this.stateFrame, w = this.world;
    if(f===0)w.sfx.play('enemyCast');
    if (f === 0) this.shotCharged = this.def.id === 'archer' && Math.random() < 0.38;
    const wd = R.windup + (this.shotCharged ? 30 : 0);
    this.vx = approach(this.vx, 0, 3500 / 60); this.vy = approach(this.vy, 0, 3500 / 60);
    if (f < wd - 8) this.faceTarget();
    if (!this.told && f >= wd - 12) { this.told = true; w.effects.tell(this.x + this.facing * 40, this.y - 200); w.sfx.play('tell'); w.effects.tintGlow(this.x + this.facing * 60, this.y - 190, this.shotCharged ? 300 : 180, this.def.proj?.tint ?? 0xb070ff, 380, 0.55, this.y + 2); }
    if (this.shotCharged && f % 7 === 0 && f < wd) w.effects.tintGlow(this.x + this.facing * 60, this.y - 190, 120 + f * 2, 0xcfeaff, 200, 0.4, this.y + 2);
    this.move(1 / 60);
    if (f === wd) {
      const element=this.tacticalKit()&&!this.def.visual?.campaignKeyframes?projectileElement(this.def.id):undefined;
      const o: { tint?: number; size?: number; blue?: boolean; label?: string; kb?: number;statuses?:import('../progression/types').StatusId[];effect?:string } = { ...(this.def.proj ?? {}),...(element?{statuses:[element],effect:element==='burning'?'fire':element==='frozen'?'frost':element==='electrified'?'electric':'curse'}:{}) };
      if (this.shotCharged) { o.size = (o.size ?? 1) * 1.7; o.label = 'CARGADO'; o.kb = 420; o.blue = true; }
      // Proyectil ANIMADO: nace, viaja con su animacion propia y estalla al
      // conectar. Si la familia no existe, se queda el orbe de siempre.
      (o as { fx?: string }).fx = FX_PROYECTIL[this.def.id];
      this.visual(this.stateFrame);
      const origin=this.productionFx.available()?this.productionFx.origin():null;
      this.productionFx.endCharge();
      (o as {fx?:string}).fx=ENEMY_PROFILES[this.def.id]?.projectile??FX_PROYECTIL[this.def.id];
      w.fighters.push(new Projectile(w, origin?.x??this.x+this.facing*70, this.y, Math.max(origin?this.y-origin.y:120+this.baseZ,this.target.baseZ>this.baseZ+40?this.target.baseZ+110:0), this.facing, R.speed * (this.shotCharged ? 1.35 : 1), this.dm(R.damage * (this.shotCharged ? 1.9 : 1)), this, o));
      w.sfx.play('whoosh');
    }
    if (f >= wd + R.recover) this.endSpecial();
  }

  /** Embestida lineal: aviso → carrera con hitbox → recuperación castigable (Sabueso, Lancero, escudazo, desplazamiento del Centinela). */
  protected updDash(): void {
    const P = this.def.dash!, f = this.stateFrame, w = this.world;
    if (f < P.windup) {
      this.vx = approach(this.vx, 0, 3500 / 60); this.vy = approach(this.vy, 0, 3500 / 60);
      if (f < P.windup - 6) this.faceTarget();
      if (!this.told && f >= P.windup - 9) { this.told = true; w.effects.tell(this.x + this.facing * 30, this.y - this.def.hurtbox.h - 6); w.sfx.play('tell'); }
      this.move(1 / 60); return;
    }
    if (f === P.windup) { this.hitList.clear(); this.vx = this.facing * P.speed; w.sfx.play('whoosh'); w.effects.dust(this.x, (this.y - this.baseZ), 4, 60); }
    if (f < P.windup + P.dur) {
      this.vy = approach(this.vy, Math.sign(this.target.y - this.y) * 60, 800 / 60);
      this.move(1 / 60);
      if (f % 4 === 0) w.effects.dust(this.x - this.facing * 40, (this.y - this.baseZ), 1, 50);
      const box = this.toWorld(P.hitbox);
      this.activeHit = { box, hit: { damage: this.dm(P.damage), hitstun: 24, hitstop: 5, knockbackX: P.kbX, knockbackY: 0, knockdown: !!P.knockdown, level: P.knockdown ? 'heavy' : 'medium', shake: { amp: 4, frames: 7 }, dir: this.facing, px: this.facing > 0 ? box.x1 - 20 : box.x0 + 20, py: 110, attackId: this.def.id.toUpperCase() + '_DASH' } };
      return;
    }
    this.vx = approach(this.vx, 0, 3200 / 60); this.move(1 / 60);
    if (f >= P.windup + P.dur + P.recover + (this.connected ? 0 : 10)) this.endSpecial(8);
  }

  /** Golpe al suelo radial (Berserker, Guardián de Mármol): ventana larga y señal en el suelo; saltar lo evita. */
  protected updSlam(): void {
    const P = this.def.slam!, f = this.stateFrame, w = this.world;
    this.vx = approach(this.vx, 0, 3500 / 60); this.vy = approach(this.vy, 0, 3500 / 60);
    if (f < 10) this.faceTarget();
    if (f < P.windup) {
      if (f % 8 === 0) w.effects.tintGlow(this.x, this.y, P.radius * 1.6, 0xffb060, 300, 0.22 + 0.25 * (f / P.windup), this.y + 2);
      if (!this.told && f >= P.windup - 14) { this.told = true; w.effects.tell(this.x, this.y - this.def.hurtbox.h - 6); w.sfx.play('tell');
        // TELEGRAFIA: la runa marca el suelo que va a golpear ANTES del impacto.
        if(!this.productionFx.available(this.productionFx.profile?.ground))w.fx?.play('enemy_infernal_rune', this.x, this.y, { depth: this.y + 8, scale: P.radius / 260, maxLoops: 1 }); }
      this.move(1 / 60); return;
    }
    if (f === P.windup) { this.hitList.clear();
      // El golpe al suelo: polvo y cascotes nacen en el punto de impacto.
      if(!this.productionFx.available(this.productionFx.profile?.ground))w.fx?.play('enemy_heavy_ground_slam', this.x, this.y, { depth: this.y + 20, scale: P.radius / 240 });
      w.effects.shock(this.x, (this.y - this.baseZ), 1.2); w.effects.groundRing(this.x, (this.y - this.baseZ), P.radius * 1.1, 520, 'earth'); w.effects.dust(this.x, (this.y - this.baseZ), 10, 160); w.cam.hit(8, 12, 0); w.sfx.play('thud'); w.sfx.play('explode'); }
    if (f >= P.windup && f < P.windup + 5) {
      const box: Box = { x0: this.x - P.radius, x1: this.x + P.radius, b: 0, t: 95 };
      this.activeHit = { box, hit: { damage: this.dm(P.damage), hitstun: 30, hitstop: 8, knockbackX: 520, knockbackY: 0, knockdown: true, level: 'heavy', shake: { amp: 9, frames: 12 }, dir: this.facing, px: this.x, py: 60, attackId: this.def.id.toUpperCase() + '_SLAM', radial: true } };
    }
    this.move(1 / 60);
    if (f >= P.windup + 5 + P.recover) this.endSpecial(10);
  }

  /** Marca de rayo/zona (Oráculo, Sacerdote, Centinela): bloquea la posición del jugador, aviso claro, impacto retardado. */
  protected updStrike(): void {
    const P = this.def.strike!, f = this.stateFrame, w = this.world;
    this.vx = approach(this.vx, 0, 3500 / 60); this.vy = approach(this.vy, 0, 3500 / 60);
    if (f < P.windup) this.faceTarget();
    if (!this.told && f >= 4) { this.told = true; w.effects.tell(this.x + this.facing * 40, this.y - 230); w.sfx.play('tell'); w.effects.tintGlow(this.x + this.facing * 50, this.y - 210, 200, P.kind === 'aether' ? 0xffe49a : 0x9fd8ff, 420, 0.55, this.y + 2); }
    this.move(1 / 60);
    if (f === P.windup) {
      const x = Math.max(w.minX() + 40, Math.min(w.maxX() - 40, this.target.x)), y = Fighter.clampFloor(this.target.y);
      // La marca en el suelo se ve ANTES de golpear: rayo si es 'bolt',
      // suelo helado si es 'aether'. Telegrafia legible, no un destello.
      if(!this.productionFx.profile?.strike)w.fx?.play(P.kind === 'bolt' ? 'enemy_divine_lightning' : 'enemy_ice_floor', x, y,
        { depth: y + 10, scale: Math.max(0.6, P.r / 260) });
      // Native attack data uses 60 Hz ticks; WorldCtx.strike uses milliseconds,
      // exactly as Boss.strikeAt does. A 58-tick tell must not last 58 ms.
      w.strike?.(x, y, { r: P.r, warn:Math.round(P.warn*1000/60), dmg: this.dm(P.dmg), kind: P.kind, fx:this.productionFx.profile?.strike });
    }
    if (f >= P.windup + P.recover) this.endSpecial();
  }

  /** Picado de la Arpía: sube, avisa, se lanza en línea recta al punto marcado y aterriza expuesta. */
  protected updSwoop(): void {
    const P = this.def.swoop!, f = this.stateFrame, w = this.world;
    if (f < P.windup) {
      this.vx = approach(this.vx, 0, 3500 / 60); this.vy = approach(this.vy, 0, 3500 / 60);
      this.faceTarget();
      if (!this.told && f >= P.windup - 12) { this.told = true; w.effects.tell(this.x, this.y - this.z - this.def.hurtbox.h - 6); w.sfx.play('tell'); }
      this.move(1 / 60); return;
    }
    if (f === P.windup) {
      this.hitList.clear();
      this.swoopTx = this.target.x; this.swoopTy = Fighter.clampFloor(this.target.y);
      const dist = Math.max(120, Math.hypot(this.swoopTx - this.x, (this.swoopTy - this.y) * 1.2));
      this.swoopT = Math.max(14, Math.round(dist / P.speed * 60));
      this.vx = (this.swoopTx - this.x) / (this.swoopT / 60); this.vy = (this.swoopTy - this.y) / (this.swoopT / 60); this.vz = -this.z / (this.swoopT / 60);
      this.facing = this.vx >= 0 ? 1 : -1;
      w.sfx.play('whoosh');
    }
    const t = f - P.windup;
    if (t < this.swoopT) {
      this.z = Math.max(0, this.z + this.vz / 60); this.move(1 / 60);
      if (t % 3 === 0) w.effects.parts.emit({ tex: 'fx_glow', x: this.x, y: this.y - this.z - 60, ms: 220, s0: 0.3, s1: 0.05, a0: 0.4, a1: 0, tint: 0xffc080, add: true, depth: this.y + 1 });
      const box = this.toWorld({ x: -30, w: P.reach + 60, y: 0, h: 200 });
      this.activeHit = { box, hit: { damage: this.dm(P.damage), hitstun: 22, hitstop: 5, knockbackX: P.kbX, knockbackY: 0, knockdown: false, level: 'medium', shake: { amp: 3, frames: 6 }, dir: this.facing, px: this.facing > 0 ? box.x1 - 20 : box.x0 + 20, py: this.z + 90, attackId: 'HARPY_DIVE' } };
      return;
    }
    if (t === this.swoopT) { this.z = 0; this.vz = 0; this.vx *= 0.1; this.vy = 0; w.effects.dust(this.x, (this.y - this.baseZ), 5, 60); w.sfx.play('thud'); }
    this.vx = approach(this.vx, 0, 3500 / 60); this.move(1 / 60);
    if (t >= this.swoopT + P.recover + (this.connected ? -14 : 6)) this.endSpecial(0);
  }

  /** Outfit variants only use abilities for which their own visual contract has art. */
  private tacticalKit(){const k=(this.special==='tactical'||this.plan==='tactical'?this.selectedTactical:undefined)??tacticalKitFor(this.def.id);return k&&this.def.visual?.authoredAnimations?.[k.animation]?k:undefined;}

  /**
   * Lanza el poder animado que le toca a ESTE enemigo en esta fase.
   * Devuelve false si no hay familia o no esta cargada, y entonces el que
   * llama recurre al arte procedural: el combate nunca se queda sin aviso.
   *
   * La altura no es la misma para todos: lo que nace del suelo (slam, zona,
   * onda) se dibuja apoyado; lo que sale del cuerpo (zarpa, carga) se sube a
   * la altura del pecho. Dibujarlo todo al mismo Y es lo que hace que un
   * efecto parezca una calcomania flotando.
   */
  private fxKit(fase:'tell'|'release',x:number,y:number,sostenido:boolean):boolean {
    if(this.productionFx.available()){
      this.visual(this.stateFrame);
      const k=this.tacticalKit();
      if(fase==='release'&&k?.kind==='buff'){this.productionFx.endCharge();return true;}
      return fase==='tell'?this.productionFx.charge(k?.windup??12):this.productionFx.release(k?.kind==='slam'?'ground':'normal',k?.active??6);
    }
    const fam=FX_ENEMY_KIT[this.def.id]?.[fase],w=this.world;
    if(!fam||!w.fx?.disponible(fam))return false;
    const h=sostenido
      // La ANTICIPACION se pega al cuerpo y le sigue: la energia se acumula
      // en el pecho del enemigo, no a una altura fija calculada aparte.
      ? w.fx.play(fam,x,y,{facing:this.facing,depth:this.y+18,follow:this,anchor:'chest',maxLoops:3})
      // La LIBERACION sale al mundo: se queda donde nace el golpe.
      : w.fx.play(fam,x,FX[fam]?.anchor==='ground'?y:y-Math.min(this.bodyHeight*.55,180),
          {facing:this.facing,depth:this.y+18,maxLoops:1});
    if(fase==='tell')this.tellFx=h; else this.kitFx=h;
    return true;
  }

  /** Laboratorio: deja todos sus enfriamientos a cero para poder encadenar. */
  labSinEnfriamiento(): void {
    this.tacticalCd = 0;
    for (const k of [...this.abilityCooldowns.keys()]) this.abilityCooldowns.set(k, 0);
  }

  /**
   * Laboratorio: obliga a este enemigo a ejecutar AHORA un ataque del tipo
   * pedido, saltandose la decision contextual. Sirve para revisar una
   * tecnica concreta sin esperar a que la IA la elija.
   * Devuelve false si el enemigo no tiene nada de ese tipo.
   */
  labForzar(tipo: 'basico' | 'avanzado' | 'poder'): boolean {
    if (this.dead || this.state === 'DEAD' || this.state === 'KNOCKDOWN') return false;
    this.faceTarget();
    this.labSinEnfriamiento();
    if (tipo === 'poder') {
      const kits = tacticalKitOptions(this.def.id);
      const kit = kits.find((k) => this.def.visual?.authoredAnimations?.[k.animation]);
      if (!kit) return false;
      this.selectedTactical = kit; this.special = 'tactical'; this.plan = '';
      this.setState('ATTACK');
      return true;
    }
    if (tipo === 'avanzado') {
      const D = this.def;
      const modo = D.slam ? 'slam' : D.dash ? 'dash' : D.strike ? 'strike' : '';
      if (!modo) return false;
      this.special = modo; this.plan = '';
      this.setState('ATTACK');
      return true;
    }
    this.special = ''; this.plan = '';
    this.setState('ATTACK');
    return true;
  }

  get labTecnicas():string[] {
    const d=this.def;
    return ['NORMAL',...(d.ranged?['shoot']:[]),...(d.dash?['dash']:[]),...(d.slam?['slam']:[]),...(d.strike?['strike']:[]),...(d.pounce?['pounce']:[]),...(d.swoop?['swoop']:[]),...tacticalKitOptions(d.id).map((k,i)=>`kit:${i}:${k.animation}`)];
  }
  labLanzar(id:string):boolean {
    if(this.dead)return false;
    const kit=tacticalKitOptions(this.def.id).find((k,i)=>`kit:${i}:${k.animation}`===id);
    const native=(['shoot','dash','slam','strike','pounce','swoop'] as const).find(n=>n===id);
    if(!kit&&(!native||!this.labTecnicas.includes(id))&&id!=='NORMAL')return false;
    this.tellFx?.soltar();this.kitFx?.soltar();this.labSinEnfriamiento();this.faceTarget();
    this.selectedTactical=kit;this.special=kit?'tactical':native??'';this.plan='';
    this.hitstop=this.freezeT=0;this.setState('ATTACK');return true;
  }

  private supportAlly():Enemy|undefined {
    return this.world.fighters.filter((f):f is Enemy=>f instanceof Enemy&&f!==this&&!f.dead&&!f.removeMe&&!f.def.boss&&!['ENTER','KNOCKDOWN','DEAD'].includes(f.state)&&f.buffT<60&&Math.hypot(f.x-this.x,(f.y-this.y)*2)<650).sort((a,b)=>(b.tactics.role==='heavy'?1:0)-(a.tactics.role==='heavy'?1:0)||Math.abs(a.x-this.x)-Math.abs(b.x-this.x))[0];
  }

  private updTactical():void {
    const k=this.tacticalKit();if(!k){this.endSpecial();return;}
    const f=this.stateFrame,w=this.world,moveStartX=this.x;let hitOriginZ=this.z;this.vx=this.vy=0;
    // Heading and target position lock at anticipation, never track input during impact.
    // ANTICIPACION. Iba condicionada a f===0, que no ocurre nunca: setState
    // deja stateFrame en 0 y el ++ del final de ESE MISMO tick lo sube a 1
    // antes de que esta funcion corra, asi que el aviso no se dibujaba. Se usa
    // el mismo patron !this.told que el resto de especiales del fichero.
    if(!this.told){this.told=true;this.faceTarget();w.sfx.play('tell');
      const groundTarget=k.kind==='hex'||k.kind==='temporal';
      const ax=groundTarget?this.tacticalPoint.x:this.x,ay=groundTarget?this.tacticalPoint.y:this.y;
      if(k.kind==='tether'){
        this.chainTether=new ChainTether(w,this,k.windup,k.reach??390);
        w.fighters.push(this.chainTether);
      }
      // El PNG animado manda; el arte procedural de 4 frames solo entra si esta
      // familia no esta cargada, para no dibujar el mismo aviso dos veces.
      if(!this.fxKit('tell',ax,ay,true))playTacticalEffect(w,k.fx,ax,ay,k.kind==='slam'?600:160,k.windup,this,true);}
    if(f===k.windup){
      this.productionFx.endCharge();
      this.tellFx?.soltar();this.tellFx=undefined;
      const P=FX_ENEMY_KIT[this.def.id];
      if(k.kind==='temporal')w.fighters.push(new TemporalField(w,this.tacticalPoint.x,this.tacticalPoint.y,this));
      if(k.kind==='hex'){w.fighters.push(new TacticalZone(w,k.fx,this.tacticalPoint.x,this.tacticalPoint.y,125,36,128,k.damage,k.statuses,this));
        // La zona respira sola: su familia se repite mientras el suelo hace dano.
        if(!this.productionFx.profile?.zone&&P?.zona&&w.fx?.disponible(P.zona))w.fx.play(P.zona,this.tacticalPoint.x,this.tacticalPoint.y,{depth:this.tacticalPoint.y-2,maxLoops:5});}
      if(k.kind==='volley')for(const depth of [-90,0,90])w.fighters.push(new Projectile(w,this.x+this.facing*85,this.y+depth,120+this.z,this.facing,390,this.dm(k.damage),this,{effect:k.fx,fx:P?.proyectil,team:'enemy',statuses:k.statuses,size:.85,label:'CENIZA'}));
      if(k.kind==='buff'){
        const a=this.buffTarget;if(a&&!a.dead&&Math.hypot(a.x-this.x,a.y-this.y)<650){a.buffT=240;a.buffOwner=this;const family=this.productionFx.profile?.buff;if(family&&w.fx?.disponible(family)){a.syncVfxPose();w.fx.attach(family,a,{anchor:'chest',phase:'loop',maxLoops:5,followMs:750,depth:a.y+12});}else playTacticalEffect(w,k.fx,a.x,a.y-140,220,40,a);}
      }
      if(k.kind==='summon')this.summonMinion();
      if(k.kind==='leap'){this.z=1;this.vz=420;}
      if(k.damage>0&&k.kind!=='hex'&&k.kind!=='tether'){
        const rx=this.x+(k.kind==='slam'?0:this.facing*130),ry=this.y-(k.kind==='slam'?0:130);
        if(!this.fxKit('release',rx,ry,false))playTacticalEffect(w,k.fx,rx,ry,k.kind==='slam'?600:190,22,this,false,true);
      } else if(k.kind==='buff'){this.fxKit('release',this.x,this.y,false);}
      w.sfx.play(k.kind==='slam'?'enemyHeavy':k.kind==='buff'||k.kind==='summon'||k.kind==='hex'||k.kind==='volley'||k.kind==='temporal'?'enemyCast':'enemyPounce');
    }
    if(f>=k.windup&&f<k.windup+k.active){
      if(k.kind==='rush')this.vx=this.facing*1000;
      if(k.kind==='tether'){
        const end=chainEndpoint(this,k.reach??390,w);
        this.activeHit={box:{x0:Math.min(this.x,end),x1:Math.max(this.x,end),b:36,t:176},hit:{
          damage:k.damage,hitstun:14,hitstop:3,knockbackX:0,knockbackY:0,knockdown:false,level:'light',
          shake:{amp:2,frames:3},dir:this.facing,px:end,py:133,attackId:CHAIN_ATTACK,
        }};
      }
      if(['breaker','rush','slam','leap'].includes(k.kind)){
        hitOriginZ=this.z;
        const radius=k.kind==='slam'?300:0,reach=k.reach??(k.kind==='breaker'?250:210);
        const low=this.bodyHeight<250;const box:Box=radius?{x0:this.x-radius,x1:this.x+radius,b:0,t:95}:{x0:this.x+(this.facing>0?0:-reach),x1:this.x+(this.facing>0?reach:0),b:this.z+(k.hitBottom??(low?10:35)),t:this.z+(k.hitTop??(low?150:230))};
        this.activeHit={box,hit:{damage:this.dm(k.damage),hitstun:24,hitstop:5,knockbackX:k.kind==='slam'?650:480,knockbackY:0,knockdown:k.kind==='slam',level:k.kind==='slam'?'heavy':'medium',shake:{amp:k.kind==='slam'?7:3,frames:8},dir:this.facing,px:this.x+this.facing*120,py:80,attackId:this.def.id+'_TACTICAL',fxBlue:k.statuses.includes('electrified'),statuses:k.statuses}};
      }
    }
    if(k.kind==='leap'&&f>=k.windup&&this.z>0){this.vz-=3000/60;this.z=Math.max(0,this.z+this.vz/60);this.vx=this.facing*180;this.vy=this.leapDepth*300;if(this.z===0){this.vz=0;this.vx=this.vy=0;}}
    this.move(1/60);
    if(this.activeHit){const dx=this.x-moveStartX,dz=this.z-hitOriginZ;this.activeHit.box.x0+=dx;this.activeHit.box.x1+=dx;this.activeHit.box.b+=dz;this.activeHit.box.t+=dz;this.activeHit.hit.px+=dx;this.activeHit.hit.py+=dz;}
    if(f>=k.windup+k.active+k.recovery+(this.connected||k.damage===0||k.kind==='hex'?0:12))this.endSpecial();
  }

  private summonMinion():void {
    const w=this.world,alive=w.fighters.filter((f):f is Enemy=>f instanceof Enemy&&!f.dead&&!f.removeMe);
    if(this.summonsMade>=2||alive.length>=8||alive.filter(e=>e.summonedBy).length>=3)return;
    for(const [offset,depth] of [[-300,0],[300,0],[-440,0],[440,0],[-620,0],[620,0],[300,100],[300,-100],[-300,100],[-300,-100]]){
      const x=this.x+offset,y=this.y+depth;if(x<w.minX()+100||x>w.maxX()-100||y<w.minY()+40||y>w.maxY()-40||alive.some(e=>Math.abs(e.x-x)<e.bodyHalfW+100&&Math.abs(e.y-y)<e.bodyHalfD+50)||Math.abs(this.target.x-x)<300&&Math.abs(this.target.y-y)<120)continue;
      const def={...(this.def.id==='voidHerald'?ENEMY_DEFS.fragment:ENEMY_DEFS.corrupted),hp:24,scoreValue:0,drop:undefined};
      const e=new Enemy(w,this.target,this.director,def,this.frames,x,y);e.summonedBy=this;e.beginEntry('smoke');w.fighters.push(e);this.summonsMade++;
      const family=this.productionFx.profile?.summon;if(family&&w.fx?.disponible(family))w.fx.play(family,x,y,{anchor:'ground',maxLoops:4,depth:y+3});else playTacticalEffect(w,'portal',x,y,220,46,e);return;
    }
  }

  protected updAttack(): void {
    if(this.special==='tactical'){this.updTactical();return;}
    if (this.special === 'pounce') { this.updPounce(); return; }
    if (this.special === 'shoot') { this.updShoot(); return; }
    if (this.special === 'dash') { this.updDash(); return; }
    if (this.special === 'slam') { this.updSlam(); return; }
    if (this.special === 'strike') { this.updStrike(); return; }
    if (this.special === 'swoop') { this.updSwoop(); return; }
    const A = this.def.attack;
    const f = this.stateFrame;
    this.vx = approach(this.vx, 0, 3500 / 60);
    this.vy = approach(this.vy, 0, 3500 / 60);
    if (f < 4) this.faceTarget();
    if (!this.told && f >= A.startup - 7) { // telegraph: destello + aviso sonoro justo antes del golpe
      this.told = true;
      this.world.effects.tell(this.x + this.facing * 30, this.y - this.z - this.def.hurtbox.h - 6);
      this.world.sfx.play('tell');
    }
    if (f === A.startup) { this.vx = this.facing * A.lunge; this.world.sfx.play(this.def.armor||this.def.hp>=100?'enemyHeavy':'whoosh'); } // paso/zarpazo
    const RH = this.def.rehit ?? 0;
    if (RH && f === A.startup + RH) { this.hitList.clear(); this.vx = this.facing * A.lunge * 0.7; this.told = true; this.faceTarget(); }
    this.move(1 / 60);
    if ((f >= A.startup && f < A.startup + A.active) || (RH && f >= A.startup + RH && f < A.startup + RH + A.active)) {
      const box = this.toWorld(this.heavyArt && this.def.visual && !this.def.visual.authoredNormal ? { ...A.hitbox, y: 0 } : A.hitbox);
      this.activeHit = {
        box,
        hit: {
          damage: this.dm(A.damage), hitstun: A.hitstun, hitstop: A.hitstop, knockbackX: A.kbX, knockbackY: 0, knockdown: false,
          level: 'medium', shake: { amp: A.shake[0], frames: A.shake[1] }, dir: this.facing,
          px: this.facing > 0 ? box.x1 - 14 : box.x0 + 14, py: (box.b + box.t) / 2, attackId: this.def.id.toUpperCase() + '_ATTACK',
        },
      };
    }
    if (f >= A.total + (this.connected ? 0 : 8)) { // si falla, queda expuesto unos frames más (castigable)
      this.release();
      this.cooldown = Math.floor(rnd(...this.def.ai.cooldown) * difficulty.cfg.aggression);
      this.pickSlot();
      this.setState('POSITION');
      this.timer = Math.floor(rnd(...this.def.ai.positionTime) * difficulty.cfg.aggression);
      this.retreatLeft = this.def.ai.retreat?.frames ?? 0;
    }
  }

  // ------------------------------------------------------------ daño
  softBody(): boolean { return !this.dead && this.state !== 'GRABBED' && this.z < 50 && !this.def.swoop && this.state !== 'KNOCKDOWN' && this.state !== 'HIT' && this.state !== 'ENTER' && !(this.state === 'ATTACK' && this.special === 'pounce'); }

  /** ¿Va lanzado con fuerza suficiente para chocar con otros ("bolos")? */
  get projectile(): boolean {
    return (this.state === 'KNOCKDOWN' || (this.state === 'HIT' && this.z > 0)) && Math.hypot(this.vx, this.z > 0 ? this.vz * 0.3 : 0) >= COMBAT.bowling.minSpeed;
  }

  receiveHit(h: HitData, _from: Fighter): boolean {
    if (!this.canBeHit()) return false;
    const D = this.def, A = D.attack;
    const violent=h.level==='finisher'||h.knockbackX>=560||h.knockbackY>=300;
    // ---- guardia de frente: reduce el daño y no aturde; heavy/finisher o el agotamiento de bloqueos la rompen
    if (this.guardT > 0 && this.state !== 'HIT' && this.state !== 'KNOCKDOWN' && ((h.dir > 0 && this.facing < 0) || (h.dir < 0 && this.facing > 0))) {
      const G = D.guard!;
      this.guardHits+=h.level==='heavy'?2:h.level==='finisher'?3:1;
      const brk = h.level === 'finisher' || this.guardHits >= G.breakAt || (h.level === 'heavy' && this.guardHits >= 2);
      const w = this.world;
      this.sinceHit = 0; this.flash = 2;
      if (!brk) {
        if(G.reflectProjectiles&&_from instanceof Projectile){
          w.fighters.push(new Projectile(w,this.x+this.facing*100,this.y,Math.max(60,h.py),this.facing,460,Math.min(12,Math.max(1,Math.round(h.damage*.7))),this,{effect:'ward',tint:0xf5d786,size:.85,life:90,label:'REFLEJO ENSO'}));
        }
        const d = Math.max(1, Math.round(h.damage * (G.mul ?? 0.2)));
        this.hp = Math.max(1, this.hp - d); this.hitstop = 5; this.vx += h.dir * 70; this.recoil = 0.3;
        if(D.visual?.authoredAnimations?.guardCycle)this.guardContactDrawing=7;
        w.effects.damageText(this.x, this.y - this.z - D.hurtbox.h - 20, 'BLOQUEO', '#bfd8ff');
        const shieldFx = this.productionFx.profile?.guard;
        const point={x:this.x+this.facing*60,y:this.y-this.z-D.hurtbox.h*.55};
        if (energyEffect(w,{shape:'sigil',ramp:'physical',anchor:()=>point,depth:this.y+30,start:3,end:10,size:.59})) {
          h.guardFxHandled=true;
        } else if (shieldFx && this.productionFx.available(shieldFx)) {
          w.fx!.play(shieldFx, this.x + this.facing * 60, this.y - this.z - D.hurtbox.h * .55,
            {phase:'impact', facing:this.facing, depth:this.y+30});
        } else {
          w.effects.tintGlow(this.x + this.facing * 60, this.y - this.z - 150, 210, 0xdbe9ff, 180, 0.8, this.y + 3);
        }
        w.sfx.play('block');
        if (G.counter && this.guardHits >= 2 && !this.hasToken&&this.director.request(this)) { this.hasToken=true;this.guardT = 0; this.guardHits = 0; this.counterQ = true; this.cooldown = 0; this.setState('ATTACK'); this.special = ''; }
        return true;
      }
      // guardia rota: queda abierto (aturdido) y recibe el golpe completo
      this.guardT = 0; this.guardHits = 0;
      if(D.visual?.authoredAnimations?.guardBreak)this.guardBreakDrawing=24;
      this.resilience.stagger=90;
      h={...h,hitstun:Math.max(30,h.hitstun)};
      w.fx?.play('universal_guard_break', this.x, this.y - this.z - D.hurtbox.h * 0.55, { depth: this.y + 30 });
      w.effects.damageText(this.x, this.y - this.z - D.hurtbox.h - 50, '¡GUARDIA ROTA!', '#ffe14d'); w.effects.shock(this.x, (this.y - this.baseZ), 0.8); w.sfx.play('guardBreak');
    }
    const airborne = this.z > 0 || this.vz > 0;
    if (D.kbMul) h = { ...h, knockbackX: h.knockbackX * D.kbMul, knockbackY: h.knockbackY * D.kbMul, knockdown: h.knockdown && (h.level === 'finisher' || this.hp <= h.damage * 1.5) };
    this.chain = this.sinceHit <= COMBAT.chain.window ? this.chain + 1 : 1;
    this.sinceHit = 0;
    if (airborne) this.juggle++;

    // super-armadura: ataques ligeros/medios no interrumpen el golpe en curso
    const armorWindow=!!D.armor&&this.resilience.armor>0&&this.state==='ATTACK'&&this.stateFrame>=2&&this.stateFrame<A.startup+A.active;
    const armorBroken=armorWindow&&this.resilience.chipArmor(h.level);
    if(armorBroken){this.world.sfx.play('guardBreak');this.world.effects.damageText(this.x,this.y-this.z-D.hurtbox.h-50,'ARMADURA ROTA','#ffd4a0');}
    const armored = armorWindow&&!armorBroken
      && (h.level === 'light' || h.level === 'medium') && !h.knockdown;
    const dmg = Math.max(1, Math.round(h.damage * comboScaling(this.chain) * (armored ? COMBAT.armorDamageMul : 1)));
    this.hp = Math.max(0, this.hp - dmg);
    const kill = this.hp <= 0;
    this.hitstop = victimHitstop(h, FEEL.hitstopScale, kill);
    // Remate descendente: la víctima comparte la congelación del atacante. Si se quedaba
    // más tiempo suspendida, Kiba ya estaba cayendo y el golpe se leía desconectado.
    if (!h.kibaImpact && h.attackId === 'AIR_SLAM' && this.z > 0) this.hitstop = Math.min(this.hitstop, Math.max(4, h.hitstop));
    const aerial = h.attackId === 'AIR_ATTACK' || h.attackId === 'AIR_FOLLOW' || h.attackId === 'AIR_SLAM' || h.attackId === 'AIR_KICK';
    this.flash = h.kibaImpact ? 3 : aerial ? Math.min(1, flashFrames(h.level)) : flashFrames(h.level);
    if (h.kibaImpact) this.fx.tint = 0xffffff;
    this.world.effects.damageText(this.x, this.y - this.z - D.hurtbox.h - 20, `${dmg}`, armored ? '#ff9a6a' : h.fxBlue ? '#7fd4ff' : '#ffe14d');
    if (armored && !kill) { this.recoil = 0.45; this.vx += h.dir * 50; return true; }

    this.facing = h.dir > 0 ? -1 : 1;
    this.release(); this.special = ''; this.guardT = 0; this.plan = '';
    this.retreatLeft = 0;
    this.recoil = h.level === 'light' ? 0.5 : h.level === 'medium' ? 0.75 : 1;
    const M = this.massProfile;
    this.vx = h.dir * h.knockbackX * M.kb;
    this.vy = 0;
    // Electricidad de Kiba: en el aire el rayo frena la caída un instante y el cuerpo convulsiona.
    // Solo las técnicas que DESCARGAN rayo (no cada puñetazo de Kiba): si todo electrocutara, nada se distinguiría.
    const electric = !!h.fxBlue && /^(AIR_STORM|LAUNCHER|THUNDER|VOLT|FLASH|RAIJIN|LIGHTNING|WS_|WRATH)/.test(h.attackId);
    this.shockT = electric && (airborne || h.knockbackY > 0) ? COMBAT.juggle.shockHold : 0;
    const down = kill || h.knockdown || this.chain >= COMBAT.chain.limit || JuggleResistance.mustFall(this.juggle);
    if (down) {
      // Patada aérea de derribo contra un rival en el aire: lo clava en diagonal hacia el suelo.
      const kickDown = h.attackId === 'AIR_KICK' && this.z > 40;
      this.pendingSlamLanding = (h.attackId === 'AIR_SLAM' || kickDown) && this.z > 0;
      this.fallBackward=violent;
      const J = COMBAT.juggle;
      this.vz = h.attackId === 'AIR_SLAM' && this.z > 0 ? J.slamVz
        : kickDown ? J.slamVz * 0.72
        : Math.max(J.minDownVz, h.knockbackY > 0 ? h.knockbackY * J.downLaunchMul * M.lift : 0);
      if (!h.knockdown && !kill) this.vx = h.dir * Math.max(h.knockbackX, 320) * M.kb; // caída forzada (anti-infinitos): sale despedido
      this.dead = kill;
      this.chain = 0; this.juggle = 0; this.airFrames = 0;
      this.bounced = false; this.wallHit = false; this.bowled.clear();
      this.setState('KNOCKDOWN');
      this.timer = D.downTime;
    } else {
      this.hitstunLeft = h.hitstun;
      this.hitStart = Math.max(1, h.hitstun);
      const J = COMBAT.juggle, fall = JuggleResistance.lift(this.juggle);
      if (h.knockbackY > 0) this.vz = h.knockbackY * J.launchMul * fall * M.lift; // lanzamiento (Thunder Rising): cada golpe aéreo lanza menos
      else if (airborne) this.vz = Math.max(this.vz, J.airHitLift * fall * M.lift); // golpe en el aire: mantiene el combo, sin infinito
      this.wallHit = false; this.bowled.clear();
      this.setState('HIT');
    }
    return true;
  }

  /** Choque contra el límite de pantalla o un bloqueador mientras sale despedido: rebota, daña un poco y suena. */
  protected onWall(side: 1 | -1, speed: number): void {
    if (this.state !== 'HIT' && this.state !== 'KNOCKDOWN') return;
    const B = COMBAT.bounce;
    if (this.wallHit || speed < B.wallMinSpeed||!this.resilience.takeBounce('wall')) return;
    this.wallHit = true;
    this.hitReaction={kind:'wall',material:'stone',until:12,strength:1};
    this.world.emitWorld?.({kind:'WALL_IMPACT',x:this.x+side*24,y:this.y,contactHeight:this.z+this.def.hurtbox.h*.5,contact:'WALL',source:this,force:speed>850?'MASSIVE':'HEAVY',radius:180,power:1,material:'stone',cameraHandled:true});
    this.vx = -side * speed * B.wallVxMul;
    this.vz = Math.max(this.vz, B.wallPop);
    this.bowled.clear();
    const fxs = this.world.effects;
    fxs.wallImpact(this.x + side * 24, this.y, this.z, side);
    this.world.cam.hit(7, 9, -side);
    this.world.sfx.play('wall');
    this.hitstop = B.wallHitstop;
    this.hp = Math.max(0, this.hp - B.wallDamage);
    fxs.damageText(this.x, this.y - this.z - this.def.hurtbox.h - 20, `${B.wallDamage}`, '#ffb070');
    if (this.hp <= 0) this.dead = true;
    if (this.state === 'HIT') { this.setState('KNOCKDOWN'); this.timer = this.def.downTime; this.bounced = false; }
  }

  protected updHit(): void {
    const J = COMBAT.juggle;
    const air = this.z > 0 || this.vz > 0;
    if (air) {
      this.airFrames++;
      const shock = this.shockT > 0 ? J.shockGravityMul : 1;
      if (this.shockT > 0) this.shockT--;
      const g = JuggleResistance.gravity(this.juggle,this.airFrames,this.massProfile.grav) * shock;
      this.vz -= g / 60;
      this.z += this.vz / 60;
      if (this.z <= 0) {
        const impact = -this.vz;
        this.z = 0; this.vz = 0; this.airFrames = 0; this.juggle = 0; this.shockT = 0;
        if (impact > 560 && !this.dead&&this.resilience.takeBounce('ground')) {
          this.vz = impact * COMBAT.bounce.groundVzMul * this.massProfile.bounce; this.bounced = true; this.wallHit = false; this.bowled.clear();
          this.vx *= COMBAT.bounce.groundVxMul;
          this.landHard(impact);
          this.setState('KNOCKDOWN'); this.timer = this.def.downTime;
          return;
        }
        this.world.effects.dust(this.x, (this.y - this.baseZ), 3, 30);
      }
    }
    this.vx = approach(this.vx, 0, (air ? 500 : 2600) / 60);
    this.move(1 / 60);
    if (this.z <= 0) this.hitstunLeft--; // en el aire no se agota el stun: se puede continuar el combo (con tope de juggle y de tiempo)
    if (this.hitstunLeft <= 0 && this.z <= 0) {
      this.vx = 0;
      this.chain = 0;
      this.pickSlot();
      this.setState('POSITION');
      this.timer = Math.floor(rnd(20, 50));
      this.cooldown = Math.max(this.cooldown, 30);
      this.retreatLeft = 12; // pequeño paso atrás tras recuperarse: no se queda pegado al jugador
    }
  }

  protected landHard(impact: number): void {
    const mass=massClass(this),force=impact>850?'MASSIVE':'HEAVY',c=MassCameraResponse.landing(mass,force);
    const ground = this.y - this.baseZ;
    const position={x:this.x,y:ground-9};
    energyEffect(this.world,{shape:'dust',ramp:'dust',anchor:()=>position,depth:this.y+6,start:3,size:Math.min(1.65,.8+impact/900)});
    if(impact>330)this.world.emitWorld?.({kind:mass==='DIVINE'?'DIVINE_LANDING':'HEAVY_LANDING',x:this.x,y:this.y,contactHeight:this.baseZ,source:this,mass,force,contact:'GROUND',radius:mass==='LIGHT'?90:180,power:Math.min(1.3,impact/700),material:'stone',cameraHandled:true});
    const fxs = this.world.effects;
    fxs.shock(this.x, ground, Math.min(1.6, impact / 700));
    fxs.dust(this.x, ground, mass==='LIGHT'?2:mass==='NORMAL'?3:6, 60);
    if(c.amp>0)this.world.cam.hit(c.amp,c.frames,0);
    if(this.world.sfx.playMass)this.world.sfx.playMass('thud',mass);else this.world.sfx.play('thud');
  }

  protected updDown(): void {
    const B = COMBAT.bounce;
    if(this.z===0&&this.vz===0&&this.downContactTick<0)this.downContactTick=this.stateFrame;
    if (!this.groundInit && this.z === 0 && this.vz === 0) { this.groundInit = true; this.timer += COMBAT.ground.extra; } // ventana extra para ataques de suelo
    if (this.z > 0 || this.vz > 0) {
      const M = this.massProfile;
      this.vz -= COMBAT.juggle.gravity * 1.1 * M.grav / 60;
      this.z += this.vz / 60;
      if (this.z <= 0) {
        const impact = -this.vz;
        const slam = this.pendingSlamLanding;
        this.pendingSlamLanding = false;
        this.z = 0;
        this.downContactTick=this.stateFrame;
        if (!this.bounced && impact > B.groundMinImpact&&this.resilience.takeBounce('ground')) {
          this.bounced = true;
          this.vz = impact * B.groundVzMul * M.bounce;
          this.vx *= B.groundVxMul;
        } else this.vz = 0;
        this.landHard(slam || this.vz > 0 ? impact : Math.min(impact, 300));
        if (this.thrownElectric) {
          this.thrownElectric = false;
          this.world.emitWorld?.({kind:'ELECTRIC_DISCHARGE',x:this.x,y:this.y,contactHeight:this.baseZ,source:this,
            contact:'GROUND',radius:120,power:.62,cameraHandled:true});
        }
        if (slam) {
          this.world.effects.groundRing(this.x, this.y - this.baseZ, 148, 340, 'earth');
          this.world.sfx.playDetail('landHeavy', .28);
          this.hitstop = Math.max(this.hitstop, 5);
        }
      }
    }
    this.vx = approach(this.vx, 0, (this.z > 0 ? 300 : 2200) / 60);
    // No depth drift while prone or getting up after a diagonal attack.
    if(this.navigation){this.vy=0;if(this.z===0&&this.vz===0&&this.timer<=this.def.getUp)this.vx=0;}
    this.move(1 / 60);
    if (this.z === 0 && this.vz === 0) {
      if (--this.timer <= 0) {
        if (this.dead) { this.setState('DEAD'); this.fade = 50; }
        else { this.invuln = 30; this.chain = 0; this.pickSlot(); this.setState('POSITION'); this.timer = 30; this.cooldown = 40; this.retreatLeft = 10; }
      }
    }
  }

  protected updDead(): void {
    if (--this.fade <= 0) this.removeMe = true;
  }

  debugLines(): string[] {
    return [`${this.def.name} ${this.state} hp ${this.hp} token ${this.hasToken}`,...(this.navigation?[`NAV ${JSON.stringify(this.navigation.snapshot)}`]:[])];
  }

  // ------------------------------------------------------------ visual (frames finales + animación sincronizada)
  protected visual(attackFrame?:number): void {
    const D = this.def;
    const poseTick=attackFrame??Math.max(0,this.stateFrame-1);
    const fx = newFx();
    let proceduralFall=false;
    let id = D.idle;
    switch (this.state) {
      case 'IDLE': break;
      case 'APPROACH': case 'POSITION': {
        const moving = Math.hypot(this.vx, this.vy) > 12;
        if (this.guardT > 0) { id = D.visual?.guardPose??D.attack.poses[1][1]; fx.ox = 6; break; }
        if (D.swoop) { fx.rot = Math.sin(this.hoverPh * 2) * 3; }
        if (moving) id = D.walk.frames[Math.floor(this.walkPhase / D.walk.stride) % D.walk.frames.length];
        break;
      }
      case 'ATTACK': {
        const f = attackFrame??(D.visual?poseTick:this.stateFrame), P = D.attack.poses;
        if (this.special === 'dash') { id = f < D.dash!.windup ? P[0][1] : P[3][1]; if (f >= D.dash!.windup) fx.rot = 5; }
        else if (this.special === 'slam') { id = f < D.slam!.windup ? P[1][1] : P[3][1]; fx.oy = f < D.slam!.windup ? -6 * Math.min(1, f / 24) : 0; }
        else if (this.special === 'strike') { id = f < D.strike!.windup ? P[1][1] : P[2][1]; }
        else if (this.special === 'swoop') { id = f < D.swoop!.windup ? P[0][1] : P[3][1]; fx.rot = f >= D.swoop!.windup ? 14 : 0; }
        else
        if (this.special === 'pounce') { id = f < D.pounce!.windup ? P[0][1] : (this.z > 0 || this.vz > 0) ? P[Math.min(3,P.length-1)][1] : P[Math.min(4,P.length-1)][1]; }
        else if (this.special === 'shoot') { id = f < D.ranged!.windup ? P[1][1] : P[2][1]; }
        else for (const [from, pose] of P) if (f >= from) id = pose;
        if (D.visual) {
          const S = D.visual.special;
          if (this.special === 'pounce') id = f < D.pounce!.windup ? S[0] : this.z > 0 || this.vz > 0 || this.activeHit?.hit.attackId.endsWith('_POUNCE') ? S[1] : P[3][1];
          else if(this.special==='dash'&&S.length)id=f<D.dash!.windup?S[0]:f<D.dash!.windup+D.dash!.dur?S[1]:P[3][1];
          else if(this.special==='swoop'&&S.length)id=f<D.swoop!.windup?S[0]:this.z>0||this.activeHit?.hit.attackId==='HARPY_DIVE'?S[1]:P[3][1];
          else if(this.special==='slam'&&S.length)id=f<D.slam!.windup?S[0]:f<D.slam!.windup+7?S[1]:P[3][1];
          else if(this.special==='strike'&&S.length)id=f<D.strike!.windup?S[0]:f<D.strike!.windup+7?S[1]:P[3][1];
          else if (this.special === 'shoot') {
            const wd = D.ranged!.windup;
            id = f < 6 ? P[0][1] : f < wd-10 ? P[1][1] : f < wd ? S[0] : f < wd+2 ? S[1] : f < wd+6 ? P[2][1] : P[3][1];
          } else if (this.heavyArt) id = f < D.attack.startup ? S[0] : f < D.attack.startup+D.attack.active+6 ? S[1] : P[3][1];
        }
        break;
      }
      case 'ENTER': {
        id = this.entry === 'drop' || this.entry === 'leap' || this.entry === 'smash' ? D.attack.poses[3][1] : D.walk.frames[Math.floor(this.walkPhase / D.walk.stride) % D.walk.frames.length];
        fx.alpha = this.alpha;
        break;
      }
      case 'HIT': {
        const n = D.hit.frames.length;
        const t = this.z > 0 ? 0.5 : 1 - this.hitstunLeft / this.hitStart; // progreso del stun
        id = D.hit.frames[Math.min(n - 1, Math.max(0, Math.floor(t * n * 0.999)))];
        fx.rot = this.z > 0 ? -16 - Math.min(24, this.juggle * 5) : -this.recoil * 7;
        fx.ox = -this.recoil * 18;
        if (this.shockT > 0) { // convulsión eléctrica: tirones cortos y destello frío alterno
          const k = this.shockT % 3;
          fx.ox += k === 0 ? 5 : k === 1 ? -4 : 1; fx.rot += k === 1 ? 4 : -3;
          if (this.shockT % 4 < 2 && this.flash <= 0) fx.mul = 0x9fd8ff;
        }
        break;
      }
      case 'GRABBED': {
        id = D.hit.frames[1] ?? D.hit.frames[0];
        fx.rot = -9 + Math.sin(this.grabT / 3) * 2; fx.ox = -10;
        break;
      }
      case 'KNOCKDOWN': case 'DEAD': {
        if(!this.dead&&this.z===0&&this.vz===0&&this.timer<=D.getUp&&D.visual?.getup?.length){
          const frames = D.visual.getup;
          const elapsed = D.getUp - this.timer;
          const index = Math.floor(elapsed * frames.length / Math.max(1, D.getUp));
          id = frames[Math.min(index, frames.length - 1)];
          break;
        }
        if(this.fallBackward&&D.visual&&!D.visual.backward?.length){
          id=D.hit.frames[D.hit.frames.length-1];proceduralFall=true;
          fx.rot=-88*(this.z>0?easeOut(this.stateFrame/14):1);
          fx.groundContact = this.z === 0;
          if(this.state==='DEAD')fx.alpha=this.fade%6<3?.4:1;
          break;
        }
        if (D.visual) {
          const down = this.fallBackward&&D.visual.backward?.length?D.visual.backward:D.visual.knockdown;
          const last=down.length-1;
          // Keep the body airborne while physics still has height. Prone poses
          // begin on ground contact instead of floating high above the shadow.
          const index=this.state==='DEAD'?last:this.z>0||this.vz>0?Math.min(Math.max(0,last-2),Math.floor(Math.max(0,this.stateFrame-1)/5)):Math.max(0,last-1)+(this.downContactTick>=0&&this.stateFrame-this.downContactTick>=5?1:0);
          id = down[index];
          if (this.state === 'DEAD') fx.alpha = this.fade % 6 < 3 ? 0.4 : 1;
          break;
        }
        // No hay asset de caída: última pose de golpe girada (limitación declarada en el README).
        id = D.hit.frames[2];
        const t = easeOut(this.stateFrame / 14);
        fx.rot = (this.fallBackward?-90:90)*(this.state === 'DEAD' ? 1:t);
        fx.groundContact = this.z === 0;
        if (this.state === 'DEAD') fx.alpha = this.fade % 6 < 3 ? 0.4 : 1;
        break;
      }
    }
    const authoredTick=D.visual?.campaignKeyframes&&this.special==='shoot'&&this.shotCharged?Math.max(0,poseTick-30):poseTick;
    const moving = Math.hypot(this.vx, this.vy) > 14;
    const authored=authoredEnemyPose(D,this.state,authoredTick,this.special,this.z,this.vz,this.dead,moving,this.guardT>0);
    if(authored)id=authored;
    const own=D.visual?.authoredAnimations;
    if(this.state==='HIT'&&this.guardBreakDrawing>0&&own?.guardBreak)id=own.guardBreak[this.guardBreakDrawing>13?0:1];
    if(this.guardT>0&&own?.guardCycle){
      if(this.guardContactDrawing>0)id=own.guardCycle[1];
      else if(this.guardT>(D.guard?.frames??0)-7)id=own.guardCycle[0];
    }
    if(this.state==='ENTER'&&own?.ready)id=own.ready[Math.min(3,Math.floor(Math.max(0,this.stateFrame-1)/Math.max(1,this.enterT0)*4))];
    if (this.state === 'KNOCKDOWN' && !this.dead && this.z === 0 && this.vz === 0 &&
        this.timer <= D.getUp && own?.getup?.length) {
      const progress = (D.getUp - this.timer) / Math.max(1, D.getUp);
      id = own.getup[Math.min(own.getup.length - 1, Math.floor(progress * own.getup.length))];
    }
    if(this.state==='ATTACK'&&!this.special&&D.visual?.authoredNormal){for(const [tick,pose] of D.attack.poses)if(poseTick>=tick)id=pose;}
    if(this.state==='ATTACK'&&this.special==='tactical'){
      const k=this.tacticalKit(),f=poseTick,poses=k&&D.visual?.authoredAnimations?.[k.animation];
      if(k&&poses)id=poses[f<k.windup/2?0:f<k.windup?1:f<k.windup+k.active?2:3];
    }
    const conditionPose = this.conditionPose(poseTick, moving);
    if (conditionPose && this.frames[conditionPose]) {
      id = conditionPose;
      fx.ox = fx.oy = fx.rot = 0;
    }
    if (D.visual && !D.visual.preserveMotion && !proceduralFall) fx.rot = 0;
    if (this.flash > 0) fx.tint = 0xffffff;
    else if (this.buffT > 0 && this.buffT % 24 < 14) fx.mul = 0xfff0a0;
    else if (this.guardT > 0) fx.mul = 0xdde8ff;
    else if(D.armor&&this.state==='ATTACK'&&this.resilience.armor>0)fx.mul=this.resilience.armor<3?0xffbc91:0xe6ba8c;
    else if (D.tint !== undefined) fx.mul = D.tint;
    const reaction=this.hitReaction;
    if(this.state==='HIT'&&reaction&&reaction.until>0){
      const k=reaction.until/12;
      if (!conditionPose) {
        fx.rot+=(reaction.kind==='heavy'||reaction.kind==='knockback'?7:reaction.kind==='medium'?3:1)*k*this.facing;
        fx.ox+=(reaction.kind==='electric'?Math.sin(this.stateFrame*2.4)*3:-this.facing*2)*k;
      }
      if(reaction.kind==='electric')fx.mul=0xa9dcff;
      if(reaction.kind==='fire')fx.mul=0xffba8a;
    }
    if (!this.dead && (this.state === 'IDLE' || this.state === 'POSITION' && Math.abs(this.vx) + Math.abs(this.vy) < 55))
      fx.restLight = D.tint ?? (D.armor ? 0xe2c9ab : 0xa7bfd7);
    if (this.thrownElectric && this.state === 'KNOCKDOWN') {
      fx.mul = 0xadd6ff;
      fx.restLight = 0x80c5ff;
    }
    const def = this.frames[id];
    const blend = id === this.frameId ? 0 : this.state === 'HIT' || this.state === 'ATTACK' ? 0 : 1;
    this.rig.setFrame(id, def, blend, false, D.visual && !D.visual.preserveMotion ? 1 : D.bodyScale);
    this.frameId = id;
    this.fx = fx;
  }

  private conditionPose(tick: number, moving: boolean): string | undefined {
    const art = this.def.visual?.authoredAnimations;
    if (!art?.wounded || this.dead || this.z !== 0 || this.vz !== 0 || this.guardT > 0) return;

    if (this.state === 'HIT') {
      if (this.guardBreakDrawing === 0 && this.hitReaction?.kind === 'electric') {
        return art.shocked?.[Math.floor(tick / 4) % 2];
      }
      return;
    }
    if (this.state !== 'IDLE' && this.state !== 'APPROACH' && this.state !== 'POSITION') return;

    if (this.status.controlLocked && this.status.has('frozen')) return art.chilled?.[Math.floor(tick / 8) % 2];
    if (moving) return;
    if (this.status.has('electrified')) return art.shocked?.[Math.floor(tick / 6) % 2];
    if (this.hp / this.maxHp <= .28) return art.wounded[Math.floor(tick / 18) % 2];
  }
}
