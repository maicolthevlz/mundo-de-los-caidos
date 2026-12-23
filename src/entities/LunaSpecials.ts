import { HitSpec, MoveDef, MoveHost } from './KibaSpecials';
import { TICK } from '../config/gameConfig';
import {playerCharge,playerField} from '../core/PlayerProductionFx';

// =====================================================================
//  PODERES DE LUNA LUNA — fuego y tiempo.
//
//  Identidad frente a Kiba y Soren: Kiba es electricidad e impacto directo;
//  Soren es cadena y alcance; Luna CONTROLA EL ESPACIO. Su fuego deja una zona
//  que sigue quemando y su poder de tiempo RALENTIZA en vez de dañar.
//
//  Anti-abuso (los topes de la capa de progresión siguen mandando): la
//  ralentización es temporal, tiene coste y NO se acumula consigo misma —
//  congelar a un jefe indefinidamente está prohibido por diseño.
// =====================================================================

const FIRE = 0xff6a2a, EMBER = 0xffb060, VIOLET = 0xe8bb65;
const mid = (k: MoveHost, h: number) => k.y - k.z - h;
const approach = (v: number, t: number, d: number) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

/** Pose por fase: las 4 poses de cada animación se reparten por el movimiento. */
const pose4 = (anim: string, f: number, total: number): string => {
  const i = Math.min(3, Math.max(0, Math.floor((f / Math.max(1, total)) * 4)));
  return `luna_${anim}_0${i + 1}`;
};

// ---------------------------------------------------------------- FUEGO
const EM = { prep: 10, cast: 6, total: 46, reach: 300, dmg: 13 };
const LUNA_EMBER: MoveDef = {
  id: 'LUNA_EMBER' as MoveDef['id'], label: 'Brasa Carmesí', state: 'SPECIAL', meter: 'energy', cost: 22, blend: 2,
  start(k) {
    k.md = { lit: false };
    const ax = k.axis();
    if (ax.x !== 0) k.facing = ax.x > 0 ? 1 : -1;
    k.vx = 0; k.vy *= 0.25;
  },
  tick(k, f) {
    k.vx = approach(k.vx, 0, 8000 * TICK);
    k.vy = approach(k.vy, 0, 8000 * TICK);
    const w = k.world;
    // FORMACION. La llama nace EN LA MANO y crece ahi mientras Luna prepara el
    // brazo. Se usa la MISMA familia que luego sale volando, reproducida solo
    // en su fase de nacimiento: asi la carga y el proyectil no pueden
    // desencajar en forma, color ni tamano, porque son el mismo dibujo.
    if (f === 1) {
      (k.md as Record<string, unknown>).llama = w.fx?.attach('prod_luna_firebolt', k, {
        anchor: 'hand', phase: 'spawn', phaseOnly:true,durationMs:(EM.prep+EM.cast-2)*1000/60, depth: k.y + 30,
      });
    }
    if (f === 2) w.effects.glow(k.x + k.facing * 40, mid(k, 150), 90, 120, 0.4);
    if (f === EM.prep) {
      k.md.llama?.soltar();k.md.llama=undefined;
      // La onda de llamas nace en la MANO y avanza por el suelo.
      k.md.wave=w.fx?.attach('prod_luna_flame_arc',k,{anchor:'hand',depth:k.y+26,followMs:100,durationMs:260});
      w.sfx.play('whoosh_heavy');
      w.cam.hit(3, 6, k.facing);
      w.effects.glow(k.x + k.facing * 90, mid(k, 140), 260, 200, 0.8);
    }
    // frente de llamas que avanza: alcanza más lejos que un golpe normal
    if (f >= EM.prep && f < EM.prep + EM.cast) {
      const g = (f - EM.prep + 1) / EM.cast;
      const len = EM.reach * g;
      k.hitList.clear();
      for (const v of k.victims) k.hitList.add(v);
      const hit: HitSpec = {
        damage: EM.dmg, hitstun: 26, hitstop: 7, kbX: 340, kbY: 0,
        level: 'heavy', shake: [5, 8],
      };
      k.strike({ x: 24, w: len, y: 60, h: 190 }, hit, 'LUNA_EMBER');
      // Al final del frente, la brasa se desprende y VIAJA: nace, vuela con su
      // animacion propia y estalla al conectar (fases del FxPlayer).
      if (f === EM.prep + EM.cast - 1) {
        // LIBERACION. La brasa sale DE LA MANO, no 300 px por delante: antes
        // aparecia al final del frente de llamas y se leia como un objeto
        // distinto que surgia de la nada. Se corta la llama de carga en el
        // mismo instante, asi que el ojo ve una sola cosa que se desprende.
        const mano = k.socketAt?.(LUNA_EMBER.pose(k,f),'hand') ?? k.socket('hand');
        (((k.md as Record<string, unknown>).llama) as { soltar?: () => void } | undefined)?.soltar?.();
        (k.md as Record<string, unknown>).llama = undefined;
        k.spawnProjectile?.({
          x: mano ? mano.x : k.x + k.facing * 70,
          y: k.y,
          // La altura sale de la mano real del frame, no de un 150 fijo.
          z: mano ? Math.max(40, k.y - mano.y) : 150,
          dir: k.facing, speed: 620,
          dmg: 9, fx: 'prod_luna_firebolt', tint: 0xff6a2a, fire: true, label: 'BRASA' });
      }
      if (f % 2 === 0) {
        w.effects.tintGlow(k.x + k.facing * (40 + len * 0.6), mid(k, 110), 200 + len * 0.3, FIRE, 240, 0.5, k.y + 2);
        w.effects.arcs(k.x + k.facing * (40 + len * 0.5), mid(k, 120), 3, 120, k.facing, 1.1, [FIRE, EMBER]);
      }
    }
  },
  pose: (_k, f) => `luna_fire_0${f<5?1:f<EM.prep?2:f<EM.prep+EM.cast?3:4}`,
  done: (_k, f) => f >= EM.total,
  canMoveCancel: (_k, f) => f >= EM.total - 10,
  // Si la tecnica se corta antes de soltar (golpe recibido, derribo), la
  // llama de la mano NO puede quedarse encendida: un efecto en bucle no
  // termina solo.
  end(k) {
    (((k.md as Record<string, unknown>).llama) as { soltar?: () => void } | undefined)?.soltar?.();
    (k.md as Record<string, unknown>).llama = undefined;
  },
};

// ---------------------------------------------------------------- TIEMPO
const TM = { prep: 14, burst: 8, total: 58, radius: 330, slowFrames: 110 };
const LUNA_CHRONO: MoveDef = {
  id: 'LUNA_CHRONO' as MoveDef['id'], label: 'Arena Detenida', state: 'SPECIAL', meter: 'energy', cost: 26, blend: 2,
  start(k) { k.md = {}; k.vx = 0; k.vy *= 0.2; k.md.field=playerField(k,'prod_luna_chrono_field',TM.radius*2,{phase:'spawn',phaseOnly:true,durationMs:TM.prep*1000/60}); },
  tick(k, f) {
    k.vx = approach(k.vx, 0, 9000 * TICK);
    k.vy = approach(k.vy, 0, 9000 * TICK);
    const w = k.world;
    if (f === 4) w.effects.glow(k.x, mid(k, 150), 140, 160, 0.45);
    if (f === TM.prep) {
      // Anillo temporal: se queda abierto mientras dura la ralentizacion.
      k.md.field?.parar();k.md.field=playerField(k,'prod_luna_chrono_field',TM.radius*2,{phase:'loop',maxLoops:8,maxDurationMs:TM.slowFrames*1000/60});
      // Dos capas: la grieta temporal (golpe seco) y el tiempo detenido
      // (velo que se queda). Juntas leen como 'el instante se ha parado'.
      w.sfx.play('whoosh');
      w.cam.hit(4, 8, 0);
      w.effects.groundRing(k.x, (k.y - k.baseZ), TM.radius, 620, 'time');
      w.effects.tintGlow(k.x, mid(k, 120), TM.radius * 1.6, VIOLET, 560, 0.42, k.y + 2);
      w.screen?.pulseVignette?.(0.34, 520);
    }
    // El pulso NO hace daño: ralentiza. Es control, no castigo.
    if (f >= TM.prep && f < TM.prep + TM.burst) {
      k.hitList.clear();
      for (const v of k.victims) k.hitList.add(v);
      const hit: HitSpec = {
        damage: 4, hitstun: 20, hitstop: 4, kbX: 150, kbY: 0,
        level: 'light', shake: [3, 5], radial: true,
      };
      k.strike({ x: -TM.radius, w: TM.radius * 2, y: 20, h: 240 }, hit, 'LUNA_CHRONO');
    }
    if (f % 6 === 0 && f < TM.total - 8) w.effects.arcs(k.x, mid(k, 130), 2, 150, 0, Math.PI * 2, [VIOLET, 0xe8d8ff]);
  },
  onHit(k){for(const v of k.victims){const s=(v as unknown as {status?:{apply(id:string,n:number):void}}).status;s?.apply('timeMarked',1);s?.apply('slowed',1);}},
  pose: (_k, f) => `luna_time_0${f<7?1:f<TM.prep?2:f<TM.prep+TM.burst?3:4}`,
  done: (_k, f) => f >= TM.total,
  canMoveCancel: (_k, f) => f >= TM.total - 12,
};

// ---------------------------------------------------------------- SUPER
const SU = { prep: 20, hits: [34, 44, 54], total: 104, radius: 420 };
const LUNA_INFERNO: MoveDef = {
  id: 'LUNA_INFERNO' as MoveDef['id'], label: 'Hora Final', state: 'SUPER', meter: 'super', cost: 100, blend: 2,
  start(k) { k.md = {}; k.vx = 0; k.vy = 0; k.world.freezeEnemies(26);
    // Aura que la envuelve durante todo el super, pegada a ella.
    k.md.aura=playerField(k,'prod_luna_inferno',SU.radius*2,{phase:'spawn',phaseOnly:true,durationMs:SU.prep*1000/60}); },
  tick(k, f) {
    k.vx = approach(k.vx, 0, 12000 * TICK);
    const w = k.world;
    if (f === 6) { w.sfx.play('superReady'); w.effects.glow(k.x, mid(k, 170), 220, 240, 0.7); }
    if (f === SU.prep) {
      k.md.aura?.parar();k.md.aura=playerField(k,'prod_luna_inferno',SU.radius*2,{phase:'loop',maxLoops:12});
      w.sfx.play('superClimax');
      w.cam.hit(12, 18, 0);
      w.effects.shock(k.x, (k.y - k.baseZ), 2.0);
      w.screen?.pulseVignette?.(0.5, 900);
    }
    for (const at of SU.hits) {
      if (f === at) {
        const n = SU.hits.indexOf(at);
        k.hitList.clear();
        const ultimo = n === SU.hits.length - 1;
        // Una explosion por oleada, creciendo: la ultima es la grande.
        k.md.aura?.parar();k.md.aura=playerField(k,'prod_luna_inferno',SU.radius*2,{phase:'impact',durationMs:300});
        const hit: HitSpec = {
          damage: ultimo ? 26 : 14, hitstun: ultimo ? 44 : 24, hitstop: ultimo ? 12 : 7,
          kbX: ultimo ? 700 : 220, kbY: ultimo ? 340 : 0, knockdown: ultimo,
          level: ultimo ? 'finisher' : 'heavy', shake: ultimo ? [12, 16] : [6, 9],
          radial: true, super: true,
        };
        k.strike({ x: -SU.radius, w: SU.radius * 2, y: 10, h: 300 }, hit, 'LUNA_INFERNO');
        w.effects.groundRing(k.x, (k.y - k.baseZ), SU.radius * (0.6 + n * 0.22), 540, 'fire');
        w.effects.tintGlow(k.x, mid(k, 130), SU.radius * (1.2 + n * 0.3), FIRE, 520, 0.55, k.y + 2);
        w.cam.hit(ultimo ? 16 : 7, ultimo ? 22 : 10, 0);
      }
    }
    if (f % 3 === 0 && f > SU.prep && f < SU.total - 14) {
      w.effects.arcs(k.x, mid(k, 140), 4, 220, 0, Math.PI * 2, [FIRE, EMBER]);
    }
  },
  pose: (_k, f) => `luna_super_0${f<10?1:f<SU.hits[0]?2:f<=SU.hits[2]?3:4}`,
  done: (_k, f) => f >= SU.total,
};

export const LUNA_MOVES: Record<string, MoveDef> = {
  LUNA_EMBER, LUNA_CHRONO, LUNA_INFERNO,
};
