import { HitLevel, RelBox } from '../config/types';
import type { WaveSpec } from '../core/Shockwave';
import { DIVINE_ATTACKS } from './divineAttacks';

// =====================================================================
//  HÉRCULES — datos del boss (movimientos). Pesado: todo con ANTICIPACIÓN larga y clara.
//  Frames @60 Hz. Cajas relativas a los pies, mirando a la derecha (px de pantalla, ya a escala del boss).
//  La lógica (decisión, poise, fases, muerte) está en entities/Hercules.ts; aquí solo números.
// =====================================================================
export interface HHit {
  at: number; dur: number; box: RelBox;
  dmg: number; stun: number; kbX: number; kbY: number; level: HitLevel; knockdown: boolean;
  radial?: boolean; shake: [number, number]; hitstop: number;
  /** FX al empezar la ventana: suelo (onda + escombros), ninguno. */
  fx?: 'ground' | 'groundBig' | 'none';
  lunge?: number;
  /** Demonic ground rupture: VFX and damage use this exact ground box. */
  groundWave?: boolean;
}
export interface HMove {
  id: string; name: string;
  total: number;
  /** Frame en el que aparece el aviso (destello + sonido). */
  tellAt: number;
  hits: HHit[];
  /** [desde frame, pose del arte]. */
  poses: [number, string][];
  /** Frames extra tras `total` en los que queda expuesto si NO conectó (castigo). */
  whiffPunish: number;
  /**
   * ONDA DE CHOQUE que recorre el suelo (core/Shockwave.ts). Hércules es un titán:
   * sus golpes al suelo ahora PROPAGAN, en vez de quedarse en el cráter.
   */
  wave?: WaveSpec[];
  /** Hit and wave times are relative to physical floor contact for a leap. */
  leap?: {at:number;vz:number;travel:number};
}

const A = (n: number) => `demon_attack_${n}`;

export const H_MOVES: Record<string, HMove> = {
  herculesRend: DIVINE_ATTACKS.herculesRend,
  herculesAbyss: DIVINE_ATTACKS.herculesAbyss,
  titanDescent: {
    id:'titanDescent',name:'DESCENSO DEL TITAN',total:46,tellAt:8,whiffPunish:36,
    leap:{at:26,vz:1450,travel:260},poses:[[0,A(1)],[14,A(2)],[28,A(4)],[34,A(5)]],
    hits:[{at:0,dur:5,box:{x:-180,w:360,y:0,h:130},dmg:15,stun:34,kbX:620,kbY:160,level:'finisher',knockdown:true,radial:true,shake:[9,12],hitstop:9,fx:'groundBig'}],
    wave:[{at:0,presentationHandled:true,speed:12,range:620,w:110,h:100,dmg:9,kb:380,kbY:70,stun:24,knockdown:true,level:'heavy',depth:60,tint:0xd7aa7b,both:true}],
  },
  breaker: {
    id:'breaker',name:'QUEBRANTADOR TITANICO',total:124,tellAt:10,whiffPunish:24,
    poses:[[0,A(1)],[32,A(3)],[64,A(4)],[70,A(5)]],
    hits:[
      {at:32,dur:5,box:{x:30,w:290,y:100,h:300},dmg:10,stun:40,kbX:140,kbY:340,level:'heavy',knockdown:false,shake:[6,8],hitstop:6,lunge:200},
      {at:64,dur:6,box:{x:-190,w:480,y:0,h:140},dmg:17,stun:36,kbX:600,kbY:150,level:'finisher',knockdown:true,radial:true,shake:[10,12],hitstop:10,fx:'groundBig'},
    ],
  },
  abyssFault: {
    id:'abyssFault',name:'FRACTURA ABISAL',total:150,tellAt:14,whiffPunish:24,
    poses:[[0,A(1)],[18,A(2)],[42,A(4)],[90,A(5)]],
    hits:[
      {at:42,dur:5,box:{x:-160,w:320,y:0,h:100},dmg:9,stun:24,kbX:280,kbY:0,level:'heavy',knockdown:false,radial:true,shake:[6,8],hitstop:6,fx:'ground',groundWave:true},
      {at:60,dur:5,box:{x:170,w:210,y:0,h:105},dmg:10,stun:26,kbX:350,kbY:0,level:'heavy',knockdown:false,radial:true,shake:[7,9],hitstop:7,fx:'ground',groundWave:true},
      {at:78,dur:6,box:{x:380,w:230,y:0,h:110},dmg:13,stun:32,kbX:520,kbY:180,level:'heavy',knockdown:true,radial:true,shake:[9,12],hitstop:8,fx:'ground',groundWave:true},
    ],
  },
  combo: {
    id: 'combo', name: 'COMBO PESADO', total: 150, tellAt: 12, whiffPunish: 14,
    poses: [[0, A(1)], [16, A(2)], [24, A(3)], [34, A(2)], [52, A(3)], [64, A(2)], [88, A(4)], [100, A(5)]],
    hits: [
      { at: 24, dur: 5, box: { x: 30, w: 300, y: 90, h: 260 }, dmg: 9, stun: 22, kbX: 260, kbY: 0, level: 'medium', knockdown: false, shake: [4, 7], hitstop: 6, lunge: 220 },
      { at: 56, dur: 5, box: { x: 30, w: 300, y: 90, h: 260 }, dmg: 9, stun: 22, kbX: 260, kbY: 0, level: 'medium', knockdown: false, shake: [4, 7], hitstop: 6, lunge: 220 },
      { at: 92, dur: 6, box: { x: 30, w: 340, y: 80, h: 280 }, dmg: 15, stun: 34, kbX: 560, kbY: 0, level: 'heavy', knockdown: true, shake: [8, 10], hitstop: 9, fx: 'ground', lunge: 300 },
    ],
  },
  combo4: {
    id: 'combo4', name: 'COMBO FURIOSO', total: 132, tellAt: 8, whiffPunish: 8,
    poses: [[0, A(1)], [10, A(2)], [18, A(3)], [28, A(2)], [38, A(3)], [50, A(2)], [76, A(4)], [88, A(5)]],
    hits: [
      { at: 18, dur: 4, box: { x: 30, w: 300, y: 90, h: 260 }, dmg: 9, stun: 20, kbX: 240, kbY: 0, level: 'medium', knockdown: false, shake: [4, 6], hitstop: 5, lunge: 260 },
      { at: 40, dur: 4, box: { x: 30, w: 300, y: 90, h: 260 }, dmg: 9, stun: 20, kbX: 240, kbY: 0, level: 'medium', knockdown: false, shake: [4, 6], hitstop: 5, lunge: 260 },
      { at: 62, dur: 4, box: { x: 30, w: 320, y: 90, h: 260 }, dmg: 10, stun: 20, kbX: 240, kbY: 0, level: 'medium', knockdown: false, shake: [4, 6], hitstop: 5, lunge: 200 },
      // 4.º golpe RETRASADO (finta): rompe el ritmo de quien esquiva por inercia
      { at: 90, dur: 6, box: { x: 30, w: 360, y: 80, h: 290 }, dmg: 17, stun: 36, kbX: 640, kbY: 260, level: 'heavy', knockdown: true, shake: [9, 11], hitstop: 10, fx: 'ground', lunge: 320 },
    ],
  },
  slam: {
    id: 'slam', name: 'GOLPE AL SUELO', total: 120, tellAt: 18, whiffPunish: 0,
    poses: [[0, A(1)], [20, A(2)], [40, A(3)], [48, A(4)], [60, A(5)]],
    hits: [
      { at: 46, dur: 5, box: { x: -200, w: 400, y: 0, h: 95 }, dmg: 16, stun: 36, kbX: 520, kbY: 0, level: 'heavy', knockdown: true, radial: true, shake: [10, 12], hitstop: 9, fx: 'groundBig' },
    ],
  },
  slam2: {
    id: 'slam2', name: 'GOLPE DEVASTADOR', total: 150, tellAt: 14, whiffPunish: 0,
    poses: [[0, A(1)], [16, A(2)], [34, A(3)], [42, A(4)], [78, A(2)], [96, A(3)], [104, A(5)]],
    hits: [
      { at: 38, dur: 5, box: { x: -210, w: 420, y: 0, h: 95 }, dmg: 16, stun: 36, kbX: 520, kbY: 0, level: 'heavy', knockdown: true, radial: true, shake: [10, 12], hitstop: 9, fx: 'groundBig' },
      { at: 98, dur: 6, box: { x: -330, w: 660, y: 0, h: 100 }, dmg: 20, stun: 40, kbX: 640, kbY: 160, level: 'finisher', knockdown: true, radial: true, shake: [14, 16], hitstop: 12, fx: 'groundBig' },
    ],
  },
  /**
   * TITÁN QUE PARTE LA TIERRA — especial de largo alcance (fase 1 y 2).
   * Hércules levanta los dos puños y revienta el suelo: el cráter manda un frente
   * a cada lado. Es su respuesta al jugador que se queda lejos pegando y corriendo.
   * Aviso largo (tellAt 16 + 44 frames hasta el impacto) para que se pueda leer.
   */
  titanQuake: {
    id: 'titanQuake', name: 'LA TIERRA SE PARTE', total: 170, tellAt: 16, whiffPunish: 30,
    poses: [[0, A(1)], [18, A(2)], [44, A(4)], [60, A(3)], [112, A(5)]],
    hits: [
      { at: 44, dur: 6, box: { x: -240, w: 480, y: 0, h: 120 }, dmg: 14, stun: 32, kbX: 460, kbY: 0, level: 'heavy', knockdown: false, radial: true, shake: [12, 14], hitstop: 10, fx: 'groundBig' },
    ],
    wave: [{ at: 46, speed: 16, range: 1200, w: 190, h: 260, dmg: 15, kb: 600, stun: 32, knockdown: true, level: 'heavy', both: true, tint: 0xffa060, attackId: 'HERCULES_QUAKE' }],
  },
  /** FASE 2: doble frente escalonado. Más castigo, pero sigue habiendo hueco entre ondas. */
  abyssWave: {
    id: 'abyssWave', name: 'GRIETA DEL ABISMO', total: 210, tellAt: 18, whiffPunish: 34,
    poses: [[0, A(1)], [20, A(2)], [48, A(4)], [66, A(3)], [110, A(4)], [150, A(5)]],
    hits: [
      { at: 48, dur: 6, box: { x: -220, w: 440, y: 0, h: 115 }, dmg: 13, stun: 30, kbX: 420, kbY: 0, level: 'heavy', knockdown: false, radial: true, shake: [11, 13], hitstop: 9, fx: 'groundBig' },
    ],
    wave: [
      { at: 50, speed: 15, range: 1150, w: 180, h: 250, dmg: 13, kb: 520, stun: 30, level: 'heavy', both: true, tint: 0xa3222d, attackId: 'HERCULES_ABYSS' },
      { at: 112, speed: 19, range: 1400, w: 210, h: 280, dmg: 18, kb: 700, stun: 36, knockdown: true, level: 'finisher', both: true, tint: 0xff5a2a, attackId: 'HERCULES_ABYSS2' },
    ],
  },
  grab: {
    id: 'grab', name: 'AGARRE', total: 92, tellAt: 8, whiffPunish: 16,
    poses: [[0, A(1)], [10, A(2)], [26, A(3)], [34, A(4)], [50, A(5)]],
    // caja BAJA: saltar la evita (escape defensivo)
    hits: [{ at: 28, dur: 5, box: { x: 20, w: 190, y: 0, h: 150 }, dmg: 18, stun: 40, kbX: 700, kbY: 300, level: 'heavy', knockdown: true, shake: [9, 12], hitstop: 12, fx: 'ground', lunge: 140 }],
  },
  punch: {
    id: 'punch', name: 'PUÑETAZO', total: 104, tellAt: 14, whiffPunish: 12,
    poses: [[0, A(1)], [14, A(2)], [32, A(3)], [40, A(4)], [60, A(5)]],
    hits: [{ at: 34, dur: 6, box: { x: 40, w: 360, y: 100, h: 200 }, dmg: 14, stun: 34, kbX: 860, kbY: 340, level: 'heavy', knockdown: true, shake: [10, 12], hitstop: 10, lunge: 380 }],
  },
  shove: {
    id: 'shove', name: 'EMPUJÓN', total: 40, tellAt: 0, whiffPunish: 0,
    poses: [[0, A(2)], [8, A(3)]],
    hits: [{ at: 8, dur: 4, box: { x: -170, w: 340, y: 0, h: 260 }, dmg: 4, stun: 18, kbX: 620, kbY: 0, level: 'medium', knockdown: false, radial: true, shake: [5, 8], hitstop: 5, fx: 'ground' }],
  },
};

export const H_TUNING = {
  hp: 520,
  /** Daño recibido (la armadura del titán). */
  damageMul: 0.8,
  vulnerableMul: 1.3,
  poiseMax: 110,
  poiseGainPerResist: 45,
  poiseCap: 260,
  poiseRegen: 0.2,
  poiseRegenDelay: 100,
  poise: { light: 5, medium: 8, heavy: 14, finisher: 26 } as Record<HitLevel, number>,
  staggerFrames: 120,
  postStaggerInvuln: 50,
  phase2At: 0.5,
  transitionFrames: 110,
  think: [46, 24] as [number, number],
  speed: [150, 205] as [number, number],
  chargeSpeed: [900, 1050] as [number, number],
  recoverMul: [1, 0.72] as [number, number],
};
