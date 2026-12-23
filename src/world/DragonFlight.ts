import type Phaser from 'phaser';
import type {Kiba} from '../entities/Kiba';
import type {InputManager} from '../core/InputManager';
import {GAME_H,GAME_W} from '../config/gameConfig';
import {arcade} from '../arcade/ArcadeState';
import {ArcadeSequence} from './ArcadeSequence';
import {FLIGHT_COURSE,FLIGHT_OBSTACLES,flightStageAt,type ObstacleKind} from './flightCourse';
import {FlightLeviathan} from './FlightLeviathan';
import {showBanner} from '../ui/debugBus';
import {flightImage,flightTexture,mouth,pose,riderHands,type FlightTexture} from './FlightArt';
import {applyRiderPose,riderPose,usesKibaRiderArt,type RideState} from '../apocalypse/RiderPoses';
import type {CharacterConfig} from '../config/characters';
import type {FrameDef} from '../config/kibaFrames';

export const FLIGHT_CHECKPOINT='puente-vuelo';
export const FLIGHT_START_SCROLL=14080;
const LANE_CENTER=685;
const COURSE=FLIGHT_COURSE;
const WORLD_TRAVEL=1250;
const APPROACH=78, MOUNT=49, TAKEOFF=70, LAND=90, DISMOUNT=47;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const ease=(q:number)=>q*q*(3-2*q);
const wingbeat:FlightTexture[]=['dragon-aile-haute','dragon-aile-entre1','dragon-aile-milieu','dragon-aile-entre2',
  'dragon-aile-basse','dragon-aile-entre3','dragon-aile-remonte','dragon-aile-entre4'];

// Recorrido por etapas (Operación Campaña Legendaria): ~4–5 min en seis etapas; ver flightCourse.ts.
const obstacles=FLIGHT_OBSTACLES;

const textures:Record<ObstacleKind,FlightTexture>={column:'colonne-aerienne',bolt:'foudre-aerienne',harpy:'harpie-aile',arch:'arche-fracturee'};
const widths={column:172,bolt:160,harpy:254,arch:271};
const halfBounds={column:[65,65],bolt:[46,138],harpy:[82,65],arch:[75,128]};
type Leg='approach'|'mount'|'takeoff'|'flight'|'land'|'dismount';

/** The world player remains the source of HP, controls and checkpoints. The air stage owns its presentation. */
export class DragonFlight {
  readonly sequence=new ArcadeSequence();
  phase:Leg='approach';
  course=0;
  private age=0;
  private readonly layer:Phaser.GameObjects.Layer;
  private readonly sky:Phaser.GameObjects.Image;
  /** Cielo opaco de fondo: en vuelo no se ve NADA del suelo (pavimento, bancos, jarrones). */
  private readonly skyBase:Phaser.GameObjects.Graphics;
  private readonly islands:Phaser.GameObjects.Image[];
  private readonly clouds:Phaser.GameObjects.Image[];
  private readonly nearClouds:Phaser.GameObjects.Image[];
  private readonly mount:Phaser.GameObjects.Image;
  private readonly rider:Phaser.GameObjects.Image;
  private readonly flame:Phaser.GameObjects.Image;
  private readonly markers:Phaser.GameObjects.Graphics;
  private readonly reins:Phaser.GameObjects.Graphics;
  private readonly actors:Phaser.GameObjects.Image[];
  private readonly defeated=new Set<number>();
  private readonly harpyLanes=new Map<number,number>();
  private origin=0;
  private steer=0;
  private forward=0;
  private vertical=0;
  private altitude=445;
  private landingAltitude=445;
  private hitCooldown=0;
  private shot=0;
  private dodge=0;
  private dodgeCooldown=0;
  private readonly visuals={traversed:0,hit:0,shot:0,evade:0,harpies:0};
  /** Desplazamiento del cielo (sigue aunque el recorrido se detenga ante el leviatán). */
  private scroll=0;
  /** Obstáculos del recorrido (solo lectura: QA y futuras ayudas de accesibilidad). */
  readonly obstaclesList=obstacles;
  private lev?:FlightLeviathan;
  private stageId='';
  private gustT=0;private gustDir=0;
  /** Jinete: Kiba/Brann con las poses pintadas; el resto del reparto con sus propios dibujos (RiderPoses). */
  private who?:{cfg:CharacterConfig;frames:Record<string,FrameDef>};

  constructor(private readonly scene:Phaser.Scene){
    this.layer=scene.add.layer().setDepth(12900).setVisible(false);
    const img=(id:FlightTexture)=>{
      const sprite=flightImage(scene,id).setScrollFactor(0);
      this.layer.add(sprite);return sprite;
    };
    this.skyBase=scene.add.graphics().setScrollFactor(0);this.layer.add(this.skyBase);
    this.skyBase.fillGradientStyle(0x5d78ad,0x5d78ad,0xc8d6ea,0xc8d6ea,1).fillRect(-60,-60,GAME_W+120,GAME_H+120);
    this.sky=img('ciel-lointain').setOrigin(0).setScale(Math.max((GAME_W+600)/scene.textures.get('flight_ciel-lointain').getSourceImage().width,(GAME_H+150)/scene.textures.get('flight_ciel-lointain').getSourceImage().height));
    this.islands=[img('ile-temple'),img('ile-temple')];
    this.clouds=[img('nuages-mi-distance'),img('nuages-mi-distance'),img('nuages-mi-distance')];
    this.markers=scene.add.graphics().setScrollFactor(0);this.layer.add(this.markers);
    this.actors=obstacles.map(({kind})=>img(textures[kind]));
    this.mount=img('dragon-modele');
    this.reins=scene.add.graphics().setScrollFactor(0);this.layer.add(this.reins);
    this.rider=img('kiba-assis');this.flame=img('souffle-dragon');
    this.nearClouds=[img('nuages-proches'),img('nuages-proches')];
  }

  start(player:Kiba):void {
    this.origin=player.x;this.who={cfg:player.cfg,frames:player.frameTable};
    this.course=this.forward=this.vertical=this.steer=this.hitCooldown=this.shot=this.dodge=this.dodgeCooldown=0;
    this.altitude=445;this.landingAltitude=445;
    Object.assign(this.visuals,{traversed:0,hit:0,shot:0,evade:0,harpies:0});
    this.defeated.clear();this.harpyLanes.clear();this.sequence.start();this.enter('approach');
    this.scroll=0;this.stageId='';this.gustT=0;this.lev?.destroy();this.lev=undefined;
    this.layer.setVisible(true);
    player.vx=player.vy=player.vz=0;
    this.draw(player);
  }

  private enter(phase:Leg):void {this.phase=phase;this.age=0;}

  tick(player:Kiba,input:InputManager):boolean {
    if(this.sequence.state!=='running')return false;
    if(player.dead){this.sequence.fail();this.finish(player);return false;}
    this.sequence.tick();this.age++;
    if(this.phase==='approach'&&(input.consume('jump',5)&&this.age>46||this.age>=APPROACH))this.enter('mount');
    else if(this.phase==='mount'&&this.age>=MOUNT)this.enter('takeoff');
    else if(this.phase==='takeoff'){
      player.z=ease(clamp(this.age/TAKEOFF,0,1))*this.altitude;
      if(this.age>=TAKEOFF)this.enter('flight');
    }else if(this.phase==='flight')this.fly(player,input);
    else if(this.phase==='land'){
      player.z=this.landingAltitude*(1-ease(clamp(this.age/LAND,0,1)));
      if(this.age>=LAND){
        player.z=0;player.x=this.origin+WORLD_TRAVEL;
        player.world.effects.dust(player.x,player.y,9,170);
        this.enter('dismount');
      }
    }else if(this.phase==='dismount'&&this.age>=DISMOUNT){this.sequence.clear();this.finish(player);return false;}
    player.mountedPresentation=this.phase!=='approach';
    player.facing=1;
    input.tickAges();
    this.draw(player);
    return true;
  }

  private fly(player:Kiba,input:InputManager):void {
    const axis=input.axis();
    this.forward+=(7+axis.x*2.9-this.forward)*.12;
    this.vertical+=(axis.y*7.9-this.vertical)*.22;
    this.steer=clamp(this.steer+axis.x*5.7,-175,205);
    this.altitude=clamp(this.altitude-this.vertical,215,680);
    if(this.hitCooldown>0)this.hitCooldown--;
    if(this.shot>0)this.shot--;
    if(this.dodge>0)this.dodge--;
    if(this.dodgeCooldown>0)this.dodgeCooldown--;
    if((input.consume('dash',6)||input.consume('jump',6))&&this.dodgeCooldown===0){
      this.dodge=19;this.dodgeCooldown=53;this.visuals.evade++;
    }
    this.course+=this.forward+(this.dodge>0?3.2:0);
    this.scroll+=this.forward+(this.dodge>0?3.2:0);
    const st=flightStageAt(this.course);
    if(st.id!==this.stageId){this.stageId=st.id;showBanner(st.label,140);}
    if(st.gusts){ // tormenta: ráfagas anunciadas que empujan la altitud
      this.gustT++;const c=this.gustT%300;
      if(c===200){this.gustDir=Math.random()<.5?-1:1;showBanner(this.gustDir<0?'¡RÁFAGA DESCENDENTE!':'¡RÁFAGA ASCENDENTE!',50);}
      if(c>240)this.altitude=clamp(this.altitude+this.gustDir*3.2,215,680);
    }
    if(st.boss){ // leviatán: el recorrido no avanza hasta derrotarlo
      if(!this.lev){this.lev=new FlightLeviathan(this.scene,this.layer);this.lev.start();}
      if(this.lev.active){
        this.course=Math.min(this.course,st.to-400);
        const rx=LANE_CENTER+this.steer,ry=900-this.altitude;
        this.lev.tick({x:rx,y:ry,dodging:this.dodge>0,strike:this.shot===19,mouth:{x:rx+170,y:ry-30}},(dmg,id)=>this.hurtRider(player,dmg,id));
      }
    }
    player.x=this.origin+clamp(this.course/COURSE,0,1)*WORLD_TRAVEL;
    player.z=this.altitude;
    if(input.consume('attack',6)&&this.shot===0){this.shot=29;this.visuals.shot++;}
    const strike=this.shot===19;
    for(const [i,h] of obstacles.entries()){
      if(this.defeated.has(i))continue;
      const dx=h.at-this.course-this.steer, z=this.obstacleHeight(i,dx);
      if(strike&&h.kind!=='bolt'&&h.kind!=='arch'&&dx>42&&dx<540&&Math.abs(z-this.altitude)<105){
        this.defeated.add(i);this.visuals.traversed++;
        if(h.kind==='harpy')this.visuals.harpies++;
        continue;
      }
      const [rx,ry]=halfBounds[h.kind];
      if(this.hitCooldown||this.dodge||Math.abs(dx)>rx||Math.abs(z-this.altitude)>ry)continue;
      player.invuln=0;
      if(player.receiveHit({damage:h.kind==='bolt'?20:15,hitstun:16,hitstop:0,knockbackX:0,knockbackY:0,level:'medium',
        knockdown:false,shake:{amp:2,frames:4},dir:-1,px:player.x,py:player.z,attackId:'DRAGON_'+h.kind},player)){
        arcade.playerHurt();this.hitCooldown=75;this.visuals.hit++;
      }
    }
    if(this.course>=COURSE){this.landingAltitude=this.altitude;this.enter('land');}
  }

  /** Daño al jinete (mismo criterio que los obstáculos del piloto). */
  private hurtRider(player:Kiba,dmg:number,id:string):boolean {
    if(this.hitCooldown)return false;
    player.invuln=0;
    if(player.receiveHit({damage:dmg,hitstun:16,hitstop:0,knockbackX:0,knockbackY:0,level:'medium',knockdown:false,shake:{amp:2,frames:4},dir:-1,px:player.x,py:player.z,attackId:'DRAGON_'+id},player)){
      arcade.playerHurt();this.hitCooldown=75;this.visuals.hit++;return true;
    }
    return false;
  }

  private obstacleHeight(index:number,dx:number):number {
    const h=obstacles[index];
    if(h.kind!=='harpy')return h.height;
    if(!this.harpyLanes.has(index)&&dx<355)this.harpyLanes.set(index,this.altitude);
    const lane=this.harpyLanes.get(index);
    return lane===undefined?h.height+Math.sin(this.sequence.age*.09+index)*68:
      h.height+(lane-h.height)*ease(clamp((355-dx)/285,0,1));
  }

  private draw(player:Kiba):void {
    const phase=this.phase,t=this.age;
    const q=phase==='takeoff'?ease(clamp(t/TAKEOFF,0,1)):phase==='land'?1-ease(clamp(t/LAND,0,1)):phase==='flight'?1:0;
    const cam=this.scene.cameras.main;
    const groundX=player.x-cam.scrollX;
    const groundY=player.y-cam.scrollY;
    const flyX=LANE_CENTER+this.steer,flyY=900-(phase==='land'?this.landingAltitude:this.altitude);
    const x=groundX+(flyX-groundX)*q, y=groundY-145+(flyY-groundY+145)*q;
    const mountX=phase==='approach'?groundX+145+(1-ease(clamp(t/APPROACH,0,1)))*350:x;
    const mountY=phase==='approach'?groundY-145-(1-ease(clamp(t/APPROACH,0,1)))*510:y;
    this.skyBase.setAlpha(q>0?Math.min(1,q*1.6):0);
    this.sky.setPosition(-85-this.scroll*.058,-57).setAlpha(q);
    this.islands.forEach((im,i)=>{
      const px=((i*1320+820-this.scroll*.24+2660*40)%2660)-220;
      im.setPosition(px,405+i*270).setDisplaySize(685+i*120,(685+i*120)*im.height/im.width).setAlpha(q*(.63+i*.16));
    });
    this.clouds.forEach((im,i)=>{
      const px=((i*1130+520-this.scroll*.55+3600*40)%3600)-1100;
      im.setPosition(px,690+i*135).setDisplaySize(1420,1420*im.height/im.width).setAlpha(q*.78);
    });
    this.nearClouds.forEach((im,i)=>{
      const px=((i*1560+340-this.scroll*1.28+3160*80)%3160)-1190;
      const band=phase==='flight'?q*.43:Math.min(1,q*3)*.82;
      im.setPosition(px,phase==='flight'?815+i*140:640+i*170).setDisplaySize(1580,1580*im.height/im.width).setAlpha(band);
    });
    this.markers.clear();
    this.drawObstacles(phase==='flight');
    if(phase==='flight'&&this.stageId==='D'&&this.gustT%300>200){ // aviso de ráfaga: estelas en su sentido
      const k=(this.gustT%300-200)/100;
      for(let i=0;i<7;i++){const y=140+i*130,x=((this.sequence.age*22+i*300)%2200)-140;this.markers.lineStyle(4,0xe7f2ff,.25+.35*k).lineBetween(x,y,x+180,y+this.gustDir*-40);}
    }
    const wing=Math.floor(this.sequence.age/3)%wingbeat.length;
    let dragon:FlightTexture=wingbeat[wing];
    let rider:FlightTexture='kiba-assis';
    if(phase==='approach')dragon=t<APPROACH-32?'dragon-prend-sol':'dragon-sol';
    else if(phase==='mount'||phase==='dismount'){
      dragon='dragon-sol';rider=phase==='mount'?'kiba-montage':'kiba-descend';
      if(phase==='mount'&&t>31)rider='kiba-assis';
    }else if(phase==='land'){
      dragon=t>LAND-16?'dragon-sol':'dragon-prend-sol';rider='kiba-bas';
    }else if(phase==='takeoff'){dragon=t<18?'dragon-prend-sol':dragon;rider='kiba-cabre';}
    else if(this.hitCooldown>62){dragon='dragon-subit';rider='kiba-impact';}
    else if(this.shot>19){dragon='dragon-charge';rider='kiba-penche';}
    else if(this.shot>4){dragon='dragon-crache';rider='kiba-penche';}
    else if(this.dodge>0){dragon='dragon-pique';rider='kiba-penche';}
    else if(Math.abs(this.vertical)>2.8){dragon=this.vertical<0?'dragon-monte':'dragon-pique';rider=this.vertical<0?'kiba-cabre':'kiba-bas';}
    else if(this.sequence.age%108>=79){dragon='dragon-plane';}
    else if(this.forward>8.2)rider='kiba-penche';
    else rider=wing>=3&&wing<=5?'kiba-aile-absorption':wing===7||wing===0?'kiba-aile-impulsion':'kiba-assis';
    pose(this.mount,dragon,.81);
    this.mount.setPosition(mountX,mountY);
    const mountBlend=phase==='mount'?1-ease(clamp(t/31,0,1)):0;
    const dismountBlend=phase==='dismount'?ease(clamp(t/DISMOUNT,0,1)):0;
    const rx=mountX-145*mountBlend+150*dismountBlend,ry=mountY+133*Math.max(mountBlend,dismountBlend);
    const who=this.who,painted=!who||usesKibaRiderArt(who.cfg.id);
    let hand:{x:number;y:number}|undefined;
    if(painted){
      pose(this.rider,rider,.48);this.rider.setPosition(rx,ry);
      if(who&&who.cfg.id!=='KIBA'&&who.cfg.tint!==undefined)this.rider.setTint(who.cfg.tint);else this.rider.clearTint();
      hand=riderHands(this.rider,rider);
    }else{
      const st:RideState=rider==='kiba-impact'?'hurt':rider==='kiba-penche'?(this.shot>4?'attack':'lean'):rider==='kiba-cabre'?'brake':rider==='kiba-bas'?'air':'base';
      const p=riderPose(this.scene,who.frames,who.cfg,st,.62);
      // Sentado en la silla: los pies cuelgan por el flanco del dragón (mismo asiento que el dibujo de Kiba).
      const bob=rider==='kiba-aile-impulsion'?-6:rider==='kiba-aile-absorption'?5:0;
      if(p){applyRiderPose(this.rider,p,rx+6,ry+62+bob);hand={x:this.rider.x+48,y:this.rider.y-this.rider.displayHeight*.55};}
    }
    this.rider.setVisible(phase!=='approach');
    const tip=mouth(this.mount,dragon);
    this.reins.clear();
    if(hand&&this.rider.visible){
      const buckle={x:tip.x-44,y:tip.y+12};
      this.reins.lineStyle(5,0x251721,.89).beginPath().moveTo(hand.x,hand.y)
        .lineTo((hand.x+buckle.x)/2,(hand.y+buckle.y)/2+8).lineTo(buckle.x,buckle.y).strokePath();
    }
    if(phase==='flight'&&this.shot<=19&&this.shot>4){
      const cel=this.shot>15?'souffle-jet':this.shot>8?'souffle-dragon':'souffle-dissipe';
      const reach=this.shot>15?310:435;
      this.flame.setTexture(flightTexture(cel)).setOrigin(.04,.53).setPosition(tip.x,tip.y)
        .setDisplaySize(reach,reach*this.flame.height/this.flame.width).setAlpha(Math.min(1,(this.shot-4)/9)).setVisible(true);
    }else this.flame.setVisible(false);
  }

  private drawObstacles(active:boolean):void {
    for(const [i,h] of obstacles.entries()){
      const im=this.actors[i],dx=h.at-this.course;
      if(!active||this.defeated.has(i)||dx< -320||dx>1250){im.setVisible(false);continue;}
      const x=LANE_CENTER+dx,y=900-this.obstacleHeight(i,dx-this.steer);
      const warn=h.kind==='bolt'&&(dx-this.steer>95);
      const width=widths[h.kind];
      if(h.kind==='harpy'){
        const committed=this.harpyLanes.has(i)&&dx-this.steer<150;
        const id=committed?'harpie-pique':this.sequence.age%20<10?'harpie-aile':'harpie-remonte';
        im.setTexture(flightTexture(id));
      }
      im.setPosition(x,y).setDisplaySize(width,width*im.height/im.width).setVisible(!warn);
      if(h.kind==='column'||h.kind==='arch')im.setAngle(Math.sin(this.sequence.age*.021+i)*17);
      if(h.kind==='harpy'&&this.harpyLanes.has(i))im.setAngle(-Math.sin((dx-this.steer)/150)*12);
      if(warn){
        this.markers.lineStyle(3,0xe7daff,.7).lineBetween(x,Math.max(46,y-260),x,Math.min(GAME_H-46,y+230));
        this.markers.lineStyle(5,0xc4b1ff,.71).strokeEllipse(x,y,105,255);
      }else if(h.kind==='harpy'&&dx-this.steer>185&&this.harpyLanes.has(i)){
        this.markers.lineStyle(3,0xf5aa74,.75).lineBetween(x-80,y,x-245,y);
      }
    }
  }

  private finish(player:Kiba):void {
    player.mountedPresentation=false;
    player.shadow.setVisible(true);
    if(this.sequence.state==='cleared')player.x+=150;
    player.z=player.prevZ=0;player.vx=player.vy=player.vz=0;
    this.layer.setVisible(false);
  }

  get stats(){return {...this.visuals,phase:this.phase,distance:Math.round(this.course),course:COURSE,stage:this.stageId,boss:this.lev?{hp:this.lev.hp,phase:this.lev.phase,...this.lev.log}:null};}
  destroy():void{this.lev?.destroy();this.layer.destroy();}
}
