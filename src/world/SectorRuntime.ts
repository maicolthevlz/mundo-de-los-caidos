import Phaser from 'phaser';
import { GAME_W, GAME_H } from '../config/gameConfig';
import { quality } from '../config/quality';
import type { AudioHooks } from '../core/audioHooks';
import type { SfxKind } from '../core/Sfx';
import type { Effects } from '../core/Effects';
import type { Fighter } from '../core/Fighter';
import { tex } from './zoneTextures';
import { AmbientParticles, AmbientSpec } from './ambient/AmbientParticles';
import { ScriptedEnvironmentEventSystem } from './living/ScriptedEnvironmentEventSystem';
import type {WorldEvent} from './living/types';
import {surfaceAt} from './living/materials';
import { EnvironmentalAnimation } from './ambient/EnvironmentalAnimation';
import { FlickeringLight } from './ambient/FlickeringLight';
import { HazardDef, HazardManager } from './ambient/Hazard';
import type { HazardArt } from './ambient/Hazard';
import { FarLifeDef, FgDef, AnimDef, LightDef, PartDef, SectorDef } from './sectors';
import { makeFactoryTextures } from './factoryTextures';
import {nativeKey} from './definitive/catalog';
import {APOCALYPSE_ART} from '../apocalypse/art';
import { envKey } from './envConfig';
import { RouteDetails } from './ambient/RouteDetails';
import { SECTOR_DIRECTION, type SectorDirection } from '../data/sectorDirection';

export interface RuntimeCtx {
  detailLevel?: number;
  fx?:import('../core/FxPlayer').FxPlayer;
  hanging?: Record<'chain' | 'flag', { key: string; height: number }>;
  hazardArt?: HazardArt;
  effects: Effects;
  audio: AudioHooks;
  fighters: () => Fighter[];
  player: () => Fighter;
  playerHurt: () => void;
  /** Shake de pantalla (Phaser camera.shake: ms, intensidad). */
  shake: (ms: number, intensity: number) => void;
  /** Efectos de escenario (fondo/clima) disparados por eventos de datos: action 'stageFx'. */
  stageFx?: (name: string, args: Record<string, unknown>) => void;
}

interface AnimInst { def: AnimDef; anims: EnvironmentalAnimation[]; objs: Phaser.GameObjects.GameObject[]; lights: FlickeringLight[] }
interface LightInst { def: LightDef; light: FlickeringLight; x: number; y: number }
interface PartInst { def: PartDef; p: AmbientParticles; follow: boolean; direction?: SectorDirection }
type Args = Record<string, unknown>;

const MAXH_FG = 340;

/**
 * SectorRuntime — instancia y mantiene vivo TODO el ambiente del nivel a partir de SECTORS_L1 (datos):
 * luces con parpadeo propio, objetos animados, partículas ambientales por sector, hazards, eventos programados,
 * primer plano ocasional, capa lejana de ciudad (torres con balizas, ventanas, humo, voladores, destellos) y
 * el ambiente sonoro del sector actual. LevelScene sólo llama a update() y trigger().
 */
export class SectorRuntime {
  private lights: LightInst[] = [];
  private anims: AnimInst[] = [];
  private parts: PartInst[] = [];
  private fg: { o: Phaser.GameObjects.Image; a?: EnvironmentalAnimation }[] = [];
  private far: { x: number; lights: FlickeringLight[]; objs: Phaser.GameObjects.GameObject[] }[] = [];
  private flyers: { img: Phaser.GameObjects.Image; v: number; ph: number; y0: number; span: number }[] = [];
  private farParts: AmbientParticles[] = [];
  readonly hazards: HazardManager;
  private events: ScriptedEnvironmentEventSystem<SectorRuntime>;
  private reactionAt=-99999;
  private t = 0;
  private scroll = 0;
  private cur = '';
  private flashRect: Phaser.GameObjects.Rectangle;
  private details?: RouteDetails;
  machinesOn = false;

  constructor(private scene: Phaser.Scene, private defs: SectorDef[], farDefs: FarLifeDef[], private c: RuntimeCtx) {
    makeFactoryTextures(scene);
    if (c.detailLevel) this.details = new RouteDetails(scene, c.detailLevel, defs,
      (x, y) => this.c.effects.parts.environmentSampler?.(x, y));
    this.makeFarTextures();
    this.flashRect = scene.add.rectangle(0, 0, GAME_W, GAME_H, 0xff8a40, 0).setOrigin(0).setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(-99.5);
    const hz: HazardDef[] = [];
    const evDefs = [];
    for (const s of defs) {
      for (const l of s.lights) this.buildLight(l, s);
      for (const a of s.anim) this.buildAnim(a);
      for (const p of s.parts) this.buildPart(p, c.detailLevel ? SECTOR_DIRECTION[c.detailLevel]?.[s.id] : undefined);
      for (const f of s.foreground) this.buildFg(f);
      hz.push(...s.hazards);
      for (const e of s.events) evDefs.push({ id: e.id, atX: e.atX, every: e.every, range: e.range, once: !e.every, run: (rt: SectorRuntime) => rt.act(e.action, e.args ?? {}) });
    }
    for (const f of farDefs) this.buildFar(f);
    this.hazards = new HazardManager(scene, hz, {
      effects: c.effects, fx:c.fx, sfx: { play: (k) => c.audio.play(k) }, fighters: c.fighters, player: c.player,
      playerHurt: () => c.playerHurt(), shake: (ms, i) => c.shake(ms * 16, i * 0.0004),
    }, c.hazardArt);
    // la prensa no actúa hasta que arranca la maquinaria
    for (const h of this.hazards.list) if (h.def.kind === 'press') h.enabled = false;
    this.events = new ScriptedEnvironmentEventSystem<SectorRuntime>(evDefs, this);
    for(const p of [...this.parts.map(p=>p.p),...this.farParts])p.environmentSampler=(x,y)=>this.c.effects.parts.environmentSampler?.(x,y);
  }

  // =================================================================== luces
  private buildLight(d: LightDef, s: SectorDef): void {
    const sc = this.scene, col = d.color ?? 0xffe0a0, depthBase = d.depth;
    const glow = (x: number, y: number, size: number, a: number, depth: number, h = 1) => sc.add.image(x, y, 'fx_glow').setDisplaySize(size, size * h).setTint(col).setAlpha(a).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth);
    const parts: { img: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle; base: number }[] = [];
    let onSpark: (() => void) | undefined, lx = d.x, ly = d.y;
    const broken = d.mode === 'broken';
    switch (d.kind) {
      case 'post': {
        const top = d.y - 430;
        if(sc.textures.exists(nativeKey('column'))&&sc.textures.exists('apoc_post_intact')){
          const f=APOCALYPSE_ART.frames.post_intact,scale=430/(f.h-24);
          const post=sc.add.image(d.x,d.y,'apoc_post_intact').setOrigin(f.px/f.w,f.py/f.h).setScale(scale).setDepth(d.y-.5);
          if(broken)post.setTint(0x666a74);lx=d.x+(210-f.px)*scale;ly=d.y+(130-f.py)*scale;
        }else{
          sc.add.rectangle(d.x - 7, top, 14, 430, 0x15171d).setOrigin(0).setDepth(d.y - 0.5);
          sc.add.rectangle(d.x - 7, top, 60, 10, 0x15171d).setOrigin(0).setDepth(d.y - 0.5);
          const head = sc.add.image(d.x + 38, top + 6, 'l1_lamp').setOrigin(0.5, 0).setScale(0.8).setDepth(d.y - 0.4);
          if (broken) head.setTint(0x666a74);lx = d.x + 38; ly = top + 66;
        }
        parts.push({ img: glow(lx, ly, 300, 0.7, d.y - 0.3), base: 0.7 });
        const poolY = d.y + 96;
        const reach = poolY - ly;
        parts.push({ img: sc.add.image(lx, ly + 6, 'TEMP_cone').setOrigin(0.5, 0).setDisplaySize(450, reach)
          .setTint(col).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(d.y - 0.6), base: 0.24 });
        parts.push({ img: glow(lx, poolY, 610, 0.29, 9, 0.4), base: 0.29 });
        parts.push({ img: glow(lx, poolY - 36, 240, 0.17, 9.05, 0.21), base: 0.17 });
        break;
      }
      case 'hang': {
        sc.add.rectangle(d.x - 1.5, 0, 3, d.y + 14, 0x14161c).setOrigin(0).setDepth(depthBase ?? -73.2);
        const head = sc.add.image(d.x, d.y + 12, 'l1_lamp').setOrigin(0.5, 0).setDepth(depthBase ?? -73.1);
        if (broken) head.setTint(0x666a74);
        lx = d.x; ly = d.y + 90;
        parts.push({ img: glow(lx, ly, 280, 0.6, (depthBase ?? -73) - 0.1), base: 0.6 });
        parts.push({ img: sc.add.image(lx, ly + 6, 'TEMP_cone').setOrigin(0.5, 0).setDisplaySize(430, 660).setTint(col).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD).setDepth((depthBase ?? -73) - 0.3), base: 0.32 });
        parts.push({ img: glow(lx + 20, 930, 550, 0.25, 9, 0.38), base: 0.25 });
        break;
      }
      case 'beacon': {
        sc.add.image(d.x, d.y, 'TEMP_beacon').setOrigin(0.5, 0.8).setDepth(depthBase ?? -73).setTint(col === 0xff3a2a ? 0xff5a4a : 0xffffff);
        parts.push({ img: glow(d.x, d.y - 14, 170, 0.9, (depthBase ?? -73) + 0.1), base: 0.9 });
        parts.push({ img: glow(d.x, d.y - 14, 460, 0.22, (depthBase ?? -73) - 0.1), base: 0.22 });
        break;
      }
      case 'neon': {
        const img = sc.add.image(d.x, d.y, d.img ?? 'l1_neon').setDepth(depthBase ?? 706);
        parts.push({ img, base: 1 });
        parts.push({ img: glow(d.x, d.y, d.size ?? 320, 0.3, (depthBase ?? 706) - 0.1), base: 0.3 });
        break;
      }
      case 'glow': parts.push({ img: glow(d.x, d.y, d.size ?? 500, 0.35, depthBase ?? -72), base: 0.35 }); break;
    }
    if (broken && (d.kind === 'post' || d.kind === 'hang')) {
      const P = this.c.effects.parts;
      onSpark = () => { for (let i = 0; i < 6; i++) P.emit({ tex: 'fx_px', x: lx, y: ly, vx: Phaser.Math.Between(-90, 90), vy: -Phaser.Math.Between(20, 120), grav: 520, ms: 600, w: 4, h: 4, s0: 1, s1: 0.4, a0: 1, a1: 0, tint: 0xffc060, add: true, depth: 9000 }); };
    }
    const L = new FlickeringLight(parts, d.mode, d.seed ?? 1, d.speed ?? 1);
    if (onSpark) L.onSpark = onSpark;
    if (d.mode === 'buzz' && d.kind !== 'beacon') L.onBuzz = () => { if (Math.abs(this.c.player().x - d.x) < 700) this.c.audio.play('lightBuzz'); };
    this.lights.push({ def: d, light: L, x: lx, y: ly });
    void s;
  }

  // =================================================================== objetos animados
  private buildAnim(d: AnimDef): void {
    const sc = this.scene, depth = d.depth ?? -73, s = d.s ?? 1;
    const inst: AnimInst = { def: d, anims: [], objs: [], lights: [] };
    const add = <T extends Phaser.GameObjects.GameObject>(o: T) => { inst.objs.push(o); return o; };
    const A = (o: ConstructorParameters<typeof EnvironmentalAnimation>[0], kind: ConstructorParameters<typeof EnvironmentalAnimation>[1], amp = d.amp ?? 1, speed = d.speed ?? 1) => {
      const a = new EnvironmentalAnimation(o, kind, amp, speed); if (d.off) { a.active = false; a.power = 0; } inst.anims.push(a); return a;
    };
    if (this.c.hanging && (d.kind === 'chain' || d.kind === 'flag')) {
      const asset = this.c.hanging[d.kind];
      const flag = d.kind === 'flag';
      const image = add(sc.add.image(d.x, d.y, asset.key).setOrigin(.5, 0).setDepth(flag ? -32 : depth));
      image.setScale(s * asset.height / image.height);
      A(image, flag ? 'flap' : 'sway', d.amp ?? (flag ? 4 : 2), d.speed ?? (flag ? 1.2 : .9));
      this.anims.push(inst);
      return;
    }
    switch (d.kind) {
      case 'fan': {
        add(sc.add.image(d.x, d.y, 'TEMP_factory_fan_frame').setScale(s).setDepth(depth - 0.1));
        const f = add(sc.add.image(d.x, d.y, 'TEMP_factory_fan').setScale(s * 0.9).setDepth(depth)) as Phaser.GameObjects.Image; A(f, 'spin', 1, d.speed ?? 1); break;
      }
      case 'valve': { const v = add(sc.add.image(d.x, d.y, 'TEMP_valve').setScale(s).setDepth(depth)) as Phaser.GameObjects.Image; A(v, 'spin', 0.5, d.speed ?? 0.4); break; }
      case 'gauge': {
        add(sc.add.image(d.x, d.y, 'TEMP_factory_gauge').setScale(s).setDepth(depth));
        const n = add(sc.add.image(d.x, d.y, 'TEMP_factory_needle').setOrigin(0.5, 0.9).setScale(s).setDepth(depth + 0.1).setAngle(-20)) as Phaser.GameObjects.Image; A(n, 'sway', 12, 1.8); break;
      }
      case 'generator': { const g = add(sc.add.image(d.x, d.y, 'l1_factory_generator').setOrigin(0.5, 1).setScale(s * (d.flip ? -1 : 1), s).setDepth(depth)) as Phaser.GameObjects.Image; A(g, 'shake', d.amp ?? 3, 1.4); break; }
      case 'monitor': { const m = add(sc.add.image(d.x, d.y, 'l1_factory_monitor').setScale(s).setDepth(depth)) as Phaser.GameObjects.Image; A(m, 'blink', 1, 0.7); break; }
      case 'panel': {
        add(sc.add.image(d.x, d.y, 'l1_factory_panel').setOrigin(0.5, 1).setScale(s).setDepth(depth));
        for (let i = 0; i < 4; i++) {
          const r = sc.add.rectangle(d.x - 40 * s + i * 26 * s, d.y - 120 * s + (i % 2) * 22 * s, 9, 9, [0xff3030, 0x30ff60, 0xffc030, 0x30c0ff][i]).setBlendMode(Phaser.BlendModes.ADD).setDepth(depth + 0.1);
          add(r); inst.lights.push(new FlickeringLight([{ img: r, base: 0.9 }], i % 2 ? 'blink' : 'buzz', d.x + i * 3, 0.5 + i * 0.2));
        }
        break;
      }
      case 'hangSign': { const h = add(sc.add.image(d.x, d.y, 'l1_sign_hang').setOrigin(0.5, 0).setScale(s).setDepth(depth)) as Phaser.GameObjects.Image; if (d.tint) h.setTint(d.tint); A(h, 'sway', d.amp ?? 3, d.speed ?? 1); break; }
      case 'chain': { const h = add(sc.add.image(d.x, d.y, 'TEMP_factory_chain').setOrigin(0.5, 0).setScale(s).setDepth(depth)) as Phaser.GameObjects.Image; A(h, 'sway', d.amp ?? 2, d.speed ?? 0.9); break; }
      case 'cable': { const h = add(sc.add.image(d.x, d.y, 'TEMP_cable').setOrigin(0.5, 0).setScale(s, s * 1.1).setDepth(depth)) as Phaser.GameObjects.Image; A(h, 'sway', d.amp ?? 2, d.speed ?? 1); break; }
      case 'shakeDoor': { const h = add(sc.add.image(d.x, d.y, 'l1_door').setOrigin(0.5, 1).setScale(s).setDepth(depth)) as Phaser.GameObjects.Image; if (d.tint) h.setTint(d.tint); A(h, 'door', d.amp ?? 3, 1); break; }
      case 'dumpster': add(sc.add.image(d.x, d.y, 'l1_dumpster').setOrigin(0.5, 1).setScale(s).setDepth(depth)); break;
      case 'flag': { const r = add(sc.add.rectangle(d.x, d.y, 38 * s, 130 * s, 0x5a1a1a).setOrigin(0.5, 0).setDepth(depth)) as Phaser.GameObjects.Rectangle; A(r, 'flap', d.amp ?? 4, 1.2); break; }
    }
    this.anims.push(inst);
  }

  // =================================================================== partículas ambientales
  private buildPart(d: PartDef, direction?: SectorDirection): void {
    const sc = this.scene, y = d.y ?? 0, h = d.h ?? 20;
    const burstOnly = d.rate === 0;
    const area = burstOnly
      ? () => ({ x: d.x0, y, w: d.x1 - d.x0, h })
      : () => { const a = Math.max(d.x0, this.scroll - 120), b = Math.min(d.x1, this.scroll + GAME_W + 120); return { x: a, y, w: Math.max(1, b - a), h }; };
    const spec = this.preset(d.preset, area, d.rate ?? 1);
    const p = new AmbientParticles(sc, { ...spec, depth: d.depth ?? spec.depth });
    if (burstOnly) p.on = false;
    this.parts.push({ def: d, p, follow: !burstOnly, direction });
  }

  private preset(k: PartDef['preset'], area: AmbientSpec['area'], rate: number): AmbientSpec {
    const base = { area, rate };
    switch (k) {
      case 'papers': return { ...base, key: 'TEMP_paper', max: 16, vx: [-170, -80], vy: [-20, 30], size: [16, 26], alpha: [0.55, 0.9], life: [8, 13], depth: 760, sway: 50, swayHz: 0.7, spin: [-4, 4], windK: 1 };
      case 'drips': return { ...base, key: 'TEMP_drop', max: 22, vx: [0, 0], vy: [560, 720], size: [5, 6], alpha: [0.6, 0.95], life: [1.15, 1.4], depth: 700 };
      case 'ripples': return { ...base, key: 'fx_ring', max: 18, vx: [0, 0], vy: [0, 0], size: [20, 70], alpha: [0.22, 0.42], life: [0.8, 1.3], grow: 1.4, squash: 0.3, tint: [0xaadcff], add: true, depth: 9.5 };
      case 'steamLow': return { ...base, key: 'fx_smoke', max: 18, vx: [-12, 12], vy: [-75, -38], size: [50, 100], alpha: [0.14, 0.27], life: [2.2, 3.4], grow: 1.8, tint: [0xdbe8ee], depth: 8900, sway: 14, swayHz: 0.5, windK: 0.3 };
      case 'sparks': return { ...base, key: 'fx_px', max: 28, vx: [-230, 230], vy: [-320, -40], size: [3, 5], alpha: [0.8, 1], life: [0.45, 0.9], tint: [0xffe090, 0xffa040], add: true, depth: 9000, twinkle: true };
      case 'dust': return { ...base, key: 'fx_flake', max: 18, vx: [-8, 8], vy: [20, 60], size: [4, 8], alpha: [0.25, 0.5], life: [4, 7], tint: [0xb0a8a0], depth: 760, sway: 10, swayHz: 0.4, spin: [-2, 2] };
      case 'embers': return { ...base, key: 'fx_px', max: 40, vx: [-30, 60], vy: [-120, -50], size: [3, 6], alpha: [0.5, 1], life: [2.5, 4.5], tint: [0xff9a40, 0xff6a20, 0xffc060], add: true, depth: 9500, twinkle: true, sway: 20, windK: 0.6 };
      case 'smokeLow': return { ...base, key: 'fx_smoke', max: 14, vx: [8, 26], vy: [-42, -24], size: [150, 260], alpha: [0.12, 0.26], life: [6, 9], grow: 1.6, tint: [0x2a242c, 0x3a2a2a], depth: -79, windK: 0.6 };
      case 'mist': return { ...base, key: 'fx_smoke', max: 12, vx: [10, 30], vy: [-8, -2], size: [200, 320], alpha: [0.05, 0.1], life: [5, 8], grow: 0.6, tint: [0x9ab4c0], depth: 8900, squash: 0.5 };
      case 'ash': return { ...base, key: 'fx_flake', max: 34, vx: [-70, -20], vy: [30, 80], size: [6, 12], alpha: [0.3, 0.6], life: [8, 12], tint: [0xcfc6c0], depth: 9400, sway: 30, swayHz: 0.4, spin: [-3, 3], windK: 0.7 };
      case 'leaves': return { ...base, key: 'fx_flake', max: 26, vx: [-170, -80], vy: [10, 50], size: [10, 18], alpha: [0.55, 0.9], life: [6, 10], tint: [0x6a7a3a, 0x8a6a30, 0x4a5a2a], depth: 9400, sway: 40, swayHz: 0.9, spin: [-5, 5], windK: 1.2 };
      case 'gold': return { ...base, key: 'fx_px', max: 34, vx: [-8, 14], vy: [-26, -8], size: [3, 6], alpha: [0.4, 0.95], life: [4, 8], tint: [0xffe49a, 0xfff0c0], add: true, depth: 9450, twinkle: true, sway: 14, windK: 0.2 };
      case 'wisps': return { ...base, key: 'fx_smoke', max: 12, vx: [8, 26], vy: [-6, 2], size: [260, 420], alpha: [0.06, 0.13], life: [8, 13], grow: 0.5, tint: [0xdde8f6, 0xf0ead8], depth: 8900, squash: 0.45, windK: 0.4 };
      case 'petals': return { ...base, key: 'fx_flake', max: 22, vx: [-60, -20], vy: [14, 40], size: [8, 14], alpha: [0.5, 0.85], life: [7, 11], tint: [0xf4d8e0, 0xf8ecc8, 0xe8c0c8], depth: 9400, sway: 36, swayHz: 0.6, spin: [-3, 3], windK: 0.9 };
      case 'marble': return { ...base, key: 'fx_px', max: 50, vx: [-20, 20], vy: [380, 640], size: [5, 14], alpha: [0.8, 1], life: [1.2, 1.7], tint: [0xe8e4d8, 0xa8a49c, 0xd8c070], depth: 9300 };
      case 'spray': return { ...base, key: 'fx_smoke', max: 14, vx: [-20, 20], vy: [-60, -20], size: [60, 130], alpha: [0.1, 0.2], life: [2, 3.5], grow: 1.8, tint: [0xf0f6ff], depth: 8900 };
      case 'rubble': return { ...base, key: 'fx_px', max: 60, vx: [-30, 30], vy: [500, 800], size: [6, 16], alpha: [0.8, 1], life: [1.2, 1.7], tint: [0x4a4048, 0x6a5a58, 0x2a2428], depth: 9300 };
    }
  }

  // =================================================================== primer plano
  private buildFg(d: FgDef): void {
    const sf = d.sf ?? 1.22, key = d.key;
    const im = this.scene.add.image(GAME_W / 2 + sf * (d.x - GAME_W / 2), d.y, key).setOrigin(d.origin?.[0] ?? 0.5, d.origin?.[1] ?? 0).setScrollFactor(sf, 1).setDepth(50000).setAlpha(d.a ?? 0.9);
    const maxS = MAXH_FG / im.frame.realHeight;
    im.setScale(Math.min(d.s ?? 1, maxS) * (d.flip ? -1 : 1), Math.min(d.s ?? 1, maxS));
    if (d.tint) im.setTint(d.tint); else im.setTint(0x6a6a74);
    this.fg.push({ o: im, a: d.sway ? new EnvironmentalAnimation(im, 'sway', d.sway, 0.8) : undefined });
  }

  // =================================================================== ciudad lejana (A y G)
  private makeFarTextures(): void {
    for (let v = 0; v < 4; v++) {
      tex(this.scene, `TEMP_tower_${v}`, 150, 420, (c, w, h) => {
        const r = ((v + 3) * 9301 + 49297) % 233280 / 233280;
        const tw = 90 + v * 14, th = 240 + v * 40, x0 = (w - tw) / 2;
        c.fillStyle = '#1b1020'; c.fillRect(x0, h - th, tw, th);
        c.fillStyle = '#2a1830'; c.fillRect(x0, h - th, 6, th);
        for (let y = h - th + 18; y < h - 16; y += 22) for (let x = x0 + 12; x < x0 + tw - 14; x += 18) { if (((x * 13 + y * 7 + v * 31) % 11) < 3) { c.fillStyle = `rgba(255,${150 + ((x + y) % 80)},60,0.75)`; c.fillRect(x, y, 7, 11); } }
        c.strokeStyle = '#120a16'; c.lineWidth = 4; c.beginPath(); c.moveTo(w / 2, h - th); c.lineTo(w / 2, h - th - 40 - r * 20); c.stroke();
        c.fillStyle = '#120a16'; c.fillRect(x0 + 8, h - th - 8, 18, 8); c.fillRect(x0 + tw - 30, h - th - 12, 22, 12);
      });
    }
    tex(this.scene, 'TEMP_flyer', 44, 18, (c, w, h) => {
      c.fillStyle = '#05030a'; c.beginPath(); c.moveTo(0, 4); c.quadraticCurveTo(12, 0, w / 2, 9); c.quadraticCurveTo(w - 12, 0, w, 4); c.quadraticCurveTo(w - 14, 10, w / 2, 14); c.quadraticCurveTo(14, 10, 0, 4); c.fill();
    });
  }

  private buildFar(f: FarLifeDef): void {
    const sc = this.scene, SF = 0.3;
    const x0 = SF * f.x0 - 100, x1 = SF * f.x1 + GAME_W + 100, step = (x1 - x0) / f.towers;
    for (let i = 0; i < f.towers; i++) {
      const v = (i * 7 + f.x0) % 4 | 0, x = x0 + i * step + ((i * 53) % 40);
      const t = sc.add.image(x, 700, `TEMP_tower_${Math.abs(v)}`).setOrigin(0.5, 1).setScrollFactor(SF, 1).setDepth(-97).setTint(f.burn ? 0x6a3030 : 0x5a3a58).setAlpha(0.95);
      const grp = { x, lights: [] as FlickeringLight[], objs: [t] as Phaser.GameObjects.GameObject[] };
      const th = 240 + Math.abs(v) * 40;
      const bl = sc.add.image(x, 700 - th - 28, 'fx_glow').setDisplaySize(40, 40).setTint(0xff2010).setBlendMode(Phaser.BlendModes.ADD).setScrollFactor(SF, 1).setDepth(-96.9);
      grp.lights.push(new FlickeringLight([{ img: bl, base: 1 }], 'blink', i * 2.3, 0.7)); grp.objs.push(bl);
      for (let k = 0; k < 2; k++) {
        const wx = x - 30 + k * 36 + ((i * 17) % 10), wy = 700 - 40 - ((i * 31 + k * 57) % (th - 60));
        const w = sc.add.rectangle(wx, wy, 8, 12, 0xffb060).setBlendMode(Phaser.BlendModes.ADD).setScrollFactor(SF, 1).setDepth(-96.8);
        grp.lights.push(new FlickeringLight([{ img: w, base: 0.7 }], (i + k) % 3 === 0 ? 'fail' : 'buzz', i * 5 + k, 0.6)); grp.objs.push(w);
      }
      this.far.push(grp);
    }
    for (let i = 0; i < f.flyers; i++) {
      const img = sc.add.image(0, 0, 'TEMP_flyer').setScrollFactor(SF, 1).setDepth(-96).setAlpha(0.85).setScale(0.7 + (i % 3) * 0.3);
      this.flyers.push({ img, v: 28 + i * 9, ph: i * 1.7, y0: 150 + (i * 67) % 260, span: 0 });
      this.flyers[this.flyers.length - 1].span = x1 - x0; img.x = x0 + (i * 311) % (x1 - x0);
    }
    for (let i = 0; i < f.smoke; i++) {
      const bx = x0 + ((i + 1) / (f.smoke + 1)) * (x1 - x0);
      void bx;
    }
    if (f.smoke) this.farParts.push(new AmbientParticles(sc, {
      key: 'fx_smoke', max: 16 + f.smoke * 3, rate: f.smoke * 0.9, area: () => ({ x: SF * this.scroll - 100, y: 690, w: GAME_W + 200, h: 20 }),
      vx: [6, 18], vy: [-34, -18], size: [140, 240], alpha: [0.18, 0.3], life: [8, 13], tint: f.burn ? [0x4a2a24, 0x2a1a1c] : [0x2a2030, 0x3a2430], depth: -96.5, scroll: SF, grow: 1.4, windK: 0.5,
    }));
  }

  // =================================================================== acciones de eventos
  private lightById(id: string): LightInst | undefined { return this.lights.find((l) => l.def.id === id); }
  private shakeBy(ms: number, i: number) { this.c.shake(ms, i); }
  private screenFlash(power: number): void {
    this.flashRect.setAlpha(0.28 * power); this.scene.tweens.add({ targets: this.flashRect, alpha: 0, duration: 700, ease: 'Cubic.easeOut' });
  }
  private burstParts(id: string, n: number, x?: number): void {
    const p = this.parts.find((q) => q.def.id === id); if (!p) return;
    const was = p.p.on; p.p.on = false; p.p.burst(n); p.p.on = was; void x;
  }

  private act(action: string, a: Args): void {
    const A = this.c;
    switch (action) {
      // Sonido ambiental por datos: `{ action: 'sfx', args: { name: 'distantThunder' } }`.
      // Con `every: [min,max]` + `range` da ambiente orgánico sin escribir código por nivel.
      case 'sfx': { A.audio.play(a.name as SfxKind); break; }
      case 'lightExplode': {
        this.scene.time.delayedCall((a.delay as number) ?? 0, () => {
          const l = this.lightById(a.id as string); if (!l) return;
          l.light.explode();
          A.effects.tintGlow(l.x, l.y, 320, 0xffc060, 260, 0.7, 9100);
          const P = A.effects.parts;
          for (let i = 0; i < 18; i++) P.emit({ tex: 'fx_px', x: l.x, y: l.y, vx: Phaser.Math.Between(-260, 260), vy: -Phaser.Math.Between(40, 340), grav: 760, ms: 900, w: 4, h: 4, s0: 1, s1: 0.4, a0: 1, a1: 0, tint: i % 2 ? 0xffe090 : 0xffa040, add: true, depth: 9000 });
          A.audio.play('explode'); this.shakeBy(260, 0.004);
        });
        break;
      }
      case 'columnFall': { // columna que cae con AVISO: marca dorada en el suelo → impacto (daño) → escombros. Visual + hazard 'aether' de un solo golpe
        const x = a.x as number, y = (a.y as number) ?? 900, key = envKey('prop_column_marble_intact');
        this.strike(x, y, { r: 120, warn: 1100, dmg: 14, kind: 'aether', life: 360 });
        A.audio.play('tell');
        if (this.scene.textures.exists(key)) {
          const img = this.scene.add.image(x, -380, key).setOrigin(0.5, 1).setDepth(y + 4).setRotation(-0.05);
          this.scene.tweens.add({ targets: img, y, rotation: 0.12, duration: 1100, ease: 'Quad.easeIn', onComplete: () => {
            A.effects.dust(x, y, 12, 200); A.effects.shock(x, y, 1); this.shakeBy(420, 0.005); A.audio.play('explode');
            const P = A.effects.parts; for (let i = 0; i < 26; i++) P.emit({ tex: 'fx_px', x: x + Phaser.Math.Between(-90, 90), y: y - Phaser.Math.Between(0, 200), vx: Phaser.Math.Between(-200, 200), vy: -Phaser.Math.Between(60, 360), grav: 900, ms: 1300, w: Phaser.Math.Between(6, 16), h: Phaser.Math.Between(6, 16), s0: 1, s1: 0.5, a0: 1, a1: 0, tint: i % 2 ? 0xe8e4d8 : 0xa8a49c, depth: y + 8 });
            this.scene.tweens.add({ targets: img, alpha: 0, duration: 500, onComplete: () => img.destroy() });
          } });
        }
        break;
      }
      case 'stageFx': A.stageFx?.(a.name as string, a); break;
      case 'flash': this.screenFlash((a.power as number) ?? 1); if (a.shake) this.shakeBy(260, 0.002 * (a.shake as number)); A.audio.play('distant'); break;
      case 'strikeAt': this.strike(a.x as number, (a.y as number) ?? 900, { r: (a.r as number) ?? 120, warn: (a.warn as number) ?? 700, dmg: (a.dmg as number) ?? 0, kind: (a.kind as 'bolt' | 'aether') ?? 'bolt' }); break;
      case 'distantBlast': { const p = (a.power as number) ?? 1; this.screenFlash(p); this.shakeBy(280 * p, 0.0018 * p); A.audio.play('distant'); for (const q of this.parts) if (q.def.preset === 'dust' && Math.abs(this.scroll - q.def.x0) < 4000) q.p.burst(6); break; }
      case 'lightsFail': {
        const ids = a.ids as string[], ms = (a.ms as number) ?? 2000;
        for (const id of ids) { const l = this.lightById(id); if (l) { l.light.mode = 'broken'; l.light.onSpark = undefined; } }
        A.audio.play('lightBuzz'); this.shakeBy(160, 0.002);
        this.scene.time.delayedCall(ms, () => { for (const id of ids) { const l = this.lightById(id); if (l) l.light.restore(l.def.mode); } A.audio.play('lightBuzz'); });
        break;
      }
      case 'dumpsterShove': {
        const inst = this.anims.find((q) => q.def.id === a.id); const o = inst?.objs[0] as Phaser.GameObjects.Image | undefined; if (!o) break;
        this.scene.tweens.add({ targets: o, x: o.x + (a.dx as number), duration: 520, ease: 'Cubic.easeOut' });
        this.scene.time.delayedCall(80, () => { A.audio.play('thud'); A.effects.dust(o.x, o.y, 6, 70); });
        break;
      }
      case 'hazardsAll': { for (const id of a.ids as string[]) { const h = this.hazards.byId(id); if (h) h.trigger(); } A.audio.play('steam'); break; }
      case 'preBoss': {
        this.shakeBy(1600, 0.004); A.audio.play('distant'); this.screenFlash(0.6);
        for (const q of this.parts) if (q.def.preset === 'embers' || q.def.preset === 'ash') { const was = q.p.on; q.p.on = false; q.p.burst(24); q.p.on = was; }
        break;
      }
      case 'forceHazard': { const h = this.hazards.byId(a.id as string); if (h) { h.trigger(); A.audio.play('steam'); } break; }
      case 'machineStart': {
        if (this.machinesOn) break;
        this.machinesOn = true;
        for (const inst of this.anims) if (inst.def.tag === 'machine') for (const an of inst.anims) an.active = true;
        for (const h of this.hazards.list) if (h.def.kind === 'press') h.enabled = true;
        A.audio.play('machinery'); this.scene.time.delayedCall(450, () => A.audio.play('machinery')); this.shakeBy(500, 0.0035);
        this.burstParts('fSteam1', 10);
        break;
      }
      case 'sparkBurst': {
        if (!this.machinesOn) break;
        this.burstParts(a.part as string, 12); A.effects.tintGlow(a.x as number, 700, 240, 0xffc060, 200, 0.6, 9100); A.audio.play('zap');
        break;
      }
      case 'tremor': { const p = (a.power as number) ?? 1; this.shakeBy((a.ms as number) ?? 1000, 0.003 * p); A.audio.play('distant'); for (const q of this.parts) if (q.def.preset === 'dust' && Math.abs(this.scroll - q.def.x0) < 2500) q.p.burst(14); for (const l of this.lights) if (Math.abs(l.x - this.scroll) < 2000 && l.def.mode !== 'broken') l.light.mode = 'fail'; this.scene.time.delayedCall(2200, () => { for (const l of this.lights) if (l.def.mode !== 'broken' && l.light.mode === 'fail' && l.def.mode !== 'fail') l.light.restore(l.def.mode); }); break; }
      case 'collapse': {
        const x = a.x as number, P = A.effects.parts;
        for (let i = 0; i < 40; i++) P.emit({ tex: 'fx_smoke', x: x + Phaser.Math.Between(-200, 200), y: Phaser.Math.Between(300, 700), vx: Phaser.Math.Between(-40, 40), vy: Phaser.Math.Between(-20, 80), ms: 2600, s0: 1.2, s1: 3.6, a0: 0.5, a1: 0, tint: 0x5a4a50, depth: 8900, windK: 0.2 });
        this.burstParts('x', 0); this.shakeBy(800, 0.005); A.audio.play('explode'); this.screenFlash(0.5);
        break;
      }
      case 'bigDestruction': {
        this.shakeBy(1500, 0.007); A.audio.play('bossIntro'); this.screenFlash(1.6);
        const rain = this.parts.find((q) => q.def.id === 'arenaRain');
        for (let k = 0; k < 4; k++) this.scene.time.delayedCall(k * 380, () => { if (rain) { const was = rain.p.on; rain.p.on = false; rain.p.burst(22); rain.p.on = was; } A.audio.play('explode'); this.shakeBy(500, 0.005); });
        break;
      }
    }
  }

  // --- efectos disparados por destruibles (panel eléctrico, tubería dañada, máquina)
  sparkBurstAt(x: number, y: number, n = 16): void {
    const P = this.c.effects.parts;
    for (let i = 0; i < n; i++) P.emit({ tex: 'fx_px', x, y, vx: Phaser.Math.Between(-300, 300), vy: -Phaser.Math.Between(40, 380), grav: 780, ms: 900, w: 4, h: 4, s0: 1, s1: 0.4, a0: 1, a1: 0, tint: i % 2 ? 0xffe090 : 0x9fd8ff, add: true, depth: 9000 });
    this.c.effects.glow(x, y, 300, 240, 0.8, 9100); this.c.audio.play('zap');
  }
  /** Apagón local: las luces cercanas fallan un momento (consecuencia ambiental de romper un panel). */
  blackout(x: number, ms: number): void {
    const hit = this.lights.filter((l) => Math.abs(l.x - x) < 1000 && l.def.mode !== 'broken');
    for (const l of hit) { l.light.mode = 'fail'; }
    this.scene.time.delayedCall(ms, () => { for (const l of hit) l.light.restore(l.def.mode); });
  }
  /** Fuga de vapor temporal: hazard 'pipe' con aviso previo; dura `ms` y se retira. */
  steamLeak(x: number, y: number, ms: number): void {
    this.hazards.addTemp({ id: `leak_${Math.round(x)}_${this.t | 0}`, kind: 'pipe', x, y: Math.max(800, Math.min(1000, y)), w: 150, d: 52, cycle: [650, ms, 1e9], damage: 5, phase: 1e9 }, ms + 2600);
    this.c.audio.play('steam');
  }

  /** Rayo/zona temporal con AVISO (hazard 'bolt'|'aether'): lo usan los jefes (world.strike), los eventos y los destruibles. */
  strike(x: number, y: number, o: { r: number; warn: number; dmg: number; kind?: 'bolt' | 'aether'; life?: number; fx?:string }): void {
    const kind = o.kind ?? 'bolt', act = kind === 'aether' ? (o.life ?? 2600) : 380;
    this.hazards.addTemp({ id: `st_${Math.round(x)}_${this.t | 0}_${Math.random().toString(36).slice(2, 5)}`, kind, x, y: Math.max(790, Math.min(1000, y)), w: o.r * 2, d: Math.max(46, o.r * 0.42), cycle: [o.warn, act, 1e9], damage: o.dmg, phase: 1e9, fx:o.fx }, o.warn + act + 700);
  }

  /** Dispara por id los eventos "de señal" (Stage.events) y también cualquiera registrado por id. */
  trigger(id: string): void { this.events.trigger(id); }
  react(ev:WorldEvent,level:number):void {
    if(ev.kind.startsWith('TIME_')||ev.sourceId?.toLowerCase()==='buda')return;
    if(ev.kind==='FOOTSTEP'||ev.force==='LIGHT'||ev.force==='MEDIUM')return;
    if (ev.contact === 'GROUND') this.details?.react(ev);
    const radius=ev.radius??500;
    for(const l of this.lights)if(Math.abs(l.x-ev.x)<radius)l.light.impulse(ev.kind==='ULTIMATE_START'?650:320);
    for(const a of this.anims)if(Math.abs(a.def.x-ev.x)<radius)for(const anim of a.anims)anim.impulse((ev.power??1)*(1-Math.abs(a.def.x-ev.x)/radius));
    if(ev.kind==='PLAYER_ELECTRIC_IMPACT'&&surfaceAt(level,ev.x,ev.y)==='water'&&this.t-this.reactionAt>3000){
      this.reactionAt=this.t;
      // A visible, harmless discharge responds to player electricity; it cannot punish its owner.
      this.strike(ev.x,ev.y,{r:100,warn:700,dmg:0,kind:'bolt'});
    }
    if(ev.kind==='BOSS_PHASE'){
      this.c.stageFx?.(level===2?'stormUp':level===3?'lightning':'collapse',{k:1,power:1});
      if(level===2||level===3){const x=Math.max(this.scroll+200,Math.min(this.scroll+1720,ev.x+260));this.strike(x,970,{r:100,warn:1400,dmg:6,kind:level===3?'aether':'bolt',life:1400});}
    }
  }
  get recentEvents():readonly string[]{return this.events.recent;}

  // =================================================================== update
  update(scrollX: number, playerX: number, dtMs: number, wind = 0): void {
    this.t += dtMs; this.scroll = scrollX;
    this.details?.update(scrollX, dtMs, wind);
    const L = scrollX - 400, R = scrollX + GAME_W + 400;
    const dens = quality.level === 'low' ? 0.4 : quality.level === 'medium' ? 0.7 : 1;
    for (const l of this.lights) if (l.x > L - 800 && l.x < R + 800) l.light.update(this.t, dtMs);
    for (const a of this.anims) {
      if (a.def.x < L || a.def.x > R) continue;
      const sample=this.c.effects.parts.environmentSampler?.(a.def.x,a.def.y);
      for (const an of a.anims){an.timeScale=sample?.timeScale??1;an.windBias=Math.max(-6,Math.min(6,(sample?.windX??0)/60));an.update(this.t, dtMs);}
      for (const li of a.lights) li.update(this.t, dtMs);
    }
    for (const p of this.parts) {
      const near = p.def.x1 > L && p.def.x0 < R;
      const profile = p.follow ? p.direction : undefined;
      const breath = profile ? .66 + .33 * (.5 + .5 * Math.sin(this.t / (profile.period * 1000) * Math.PI * 2 + p.def.x0 * .002)) : 1;
      p.p.density = dens * breath;
      if (p.follow) p.p.on = near;
      if (near || p.p) p.p.update(dtMs, wind);
    }
    for (const f of this.fg) f.a?.update(this.t, dtMs);
    for (const g of this.far) if (g.x - 0.3 * scrollX > -300 && g.x - 0.3 * scrollX < GAME_W + 300) for (const l of g.lights) l.update(this.t, dtMs);
    for (const f of this.flyers) { f.img.x += f.v * dtMs / 1000; f.img.y = f.y0 + Math.sin(this.t / 600 + f.ph) * 22; f.img.setScale(f.img.scaleX, 0.8 + 0.4 * Math.abs(Math.sin(this.t / 90 + f.ph))); const rel = f.img.x - 0.3 * scrollX; if (rel > GAME_W + 200) f.img.x -= GAME_W + 600; if (rel < -400) f.img.x += GAME_W + 600; }
    for (const p of this.farParts) { p.density = dens; p.update(dtMs, wind); }
    this.hazards.update(dtMs, scrollX);
    this.events.update(playerX, dtMs);
    // ambiente sonoro del sector actual
    const s = this.defs.find((q) => playerX >= q.x0 && playerX < q.x1) ?? this.defs[this.defs.length - 1];
    if (s.id !== this.cur) { this.cur = s.id; this.c.audio.ambient(s.ambient); }
    void GAME_H;
  }

  /** Para QA: cuenta objetos vivos por categoría. */
  stats() { return { lights: this.lights.length, anims: this.anims.length, parts: this.parts.length, hazards: this.hazards.list.length, far: this.far.length, fg: this.fg.length, details: this.details?.debug }; }

  destroy(): void { this.details?.destroy(); this.hazards.destroy(); for (const p of this.parts) p.p.destroy(); for (const p of this.farParts) p.destroy(); }
}
