import Phaser from 'phaser';
import { GAME_H, GAME_W } from '../../config/gameConfig';
import { quality } from '../../config/quality';
import type { Effects } from '../../core/Effects';
import type { SfxKind } from '../../core/Sfx';
import manifest from './manifest.json';
import rasterArt from './rasterArt.json';
import claudePainted from './claudePainted.json';
import claudeRefined from './claudeRefined.json';
import rasterCache from './rasterCache.json';
import finishedArt from './finishedArt.json';
import paintedProps from './paintedProps.json';
import textureAliases from './textureAliases.json';
import { VIVID_LEVELS, type AttachDef, type StripDef, type VEventDef } from './levels';
import { actorsForSector, ambientMood, EXPANSION_ASSETS, expansionCues, expansionLayout, expansionPreload, sectorAt, type AmbientCue, type Mood } from './expansion';
import { ASH_STREET_END } from '../envConfig';
import { AshStreetLife, preloadAshStreetLife } from './AshStreetLife';
import { REALM_LIFE, REALM_LIFE_ART, REALM_LIFE_FRAMES, type RealmLifeId, type RealmLifeSpec } from './realmLife';
import { REALM_SCENERY, type RealmSceneryCue } from './realmScenery';
import type { WorldEvent } from '../living/types';

// =====================================================================
//  VIVIDEZ AMBIENTAL · runtime (1.0 + 2.0).
//  1.0: bandas de profundidad, animación ambiental y eventos de trasfondo.
//  2.0: el ambiente REACCIONA (guardianes que despiertan, ojos que siguen,
//       persianas que se cierran, el mundo responde al jefe), EVOLUCIONA con
//       el avance (la ciudad arde, los jardines se marchitan, los portones se
//       abren, la realidad se rompe y se reconstruye) y CUENTA historias
//       (helicópteros, arrastres, peleas en azoteas, ejércitos, derrumbes…).
//  Nada colisiona: todo es decorado detrás de la banda de juego.
// =====================================================================

interface Asset { id: string; level: number; layer: string; canvas: [number, number]; pivot: [number, number]; file: string }
const ASSETS = (manifest as unknown as { assets: Asset[] }).assets;
const RASTER: Record<string, string> = rasterArt;
const REFINED: Record<string, string> = claudeRefined;
const PAINTED: Record<string, string> = claudePainted;
const BAKED: Record<string, string> = rasterCache;
const FINISHED: Record<string, string> = finishedArt;
const PAINTED_PROPS: Record<string, string> = paintedProps;
const STREET_RUNS = ['vw2_1_actors_policia', 'vw2_1_actors_herido']
  .map((id) => [id, id + '_f2', id + '_f3', id + '_f4']);
const HELICOPTER = ['vv1_heli_1', 'vv1_heli_2'];
const BY_ID = new Map([...ASSETS, ...EXPANSION_ASSETS, ...REALM_LIFE_ART].map((a) => [a.id, a]));
const ALIASES: Record<string,string> = textureAliases;
const key = (id: string) => 'vv_' + (ALIASES[id] ?? id);
const STORY_TAGS = new Set(['temple','colossus','giant','volcano','inverted']);

function canonicalArt(asset: Asset): string {
  return PAINTED_PROPS[asset.id] ?? RASTER[asset.id] ?? PAINTED[asset.id] ?? FINISHED[asset.id] ?? BAKED[asset.id] ?? REFINED[asset.id] ?? asset.file;
}

/** IDs que usa un nivel aunque pertenezcan a otro (fragmentos de niveles anteriores, ventanas a otros mundos). */
function levelIds(level: number): Set<string> {
  const L = VIVID_LEVELS[level], s = new Set<string>();
  if (!L) return s;
  for (const st of L.strips) { st.ids.forEach((i) => s.add(i)); st.attach?.forEach((a) => s.add(a.id)); if (st.evolve) s.add(st.evolve.overlay); }
  for (const e of L.events) { Object.values(e.broken ?? {}).forEach((i) => s.add(i)); Object.values(e.overlay ?? {}).forEach((i) => s.add(i)); }
  return s;
}
const WINDOW_IDS: Record<number, string[]> = { 6: ['vv1_skyline_b', 'vv2_peaks_a', 'vv3_floating_temple_a', 'vv4_volcano_a', 'vv5_island_b'] };

/** Encola las texturas del nivel, las comunes y las que pide prestadas a otros niveles (llamar en preload). */
export function preloadVivid(scene: Phaser.Scene, level: number): void {
  if (!VIVID_LEVELS[level]) return;
  if (level === 1) preloadAshStreetLife(scene);
  const extra = levelIds(level); (WINDOW_IDS[level] ?? []).forEach((i) => extra.add(i));
  const newArt = expansionPreload(level, quality.level === 'low');
  const required = new Map([...ASSETS, ...newArt, ...REALM_LIFE_ART].map((a) => [a.id, a]));
  if (level === 1) for (const id of STREET_RUNS.flat()) required.set(id, BY_ID.get(id)!);
  for (const a of required.values()) {
    if (ALIASES[a.id]) continue;
    if (a.level !== 0 && a.level !== level && !extra.has(a.id)) continue;
    if (scene.textures.exists(key(a.id))) continue;
    const file = canonicalArt(a);
    const url = new URL(import.meta.env.BASE_URL + file, document.baseURI).href;
    if (file.endsWith('.svg')) scene.load.svg(key(a.id), url, { width: a.canvas[0], height: a.canvas[1] });
    else scene.load.image(key(a.id), url);
  }
}

interface Kid { img: Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite; def: AttachDef; base: number }
interface Placed { lookX?: number; img: Phaser.GameObjects.Image; id: string; strip: StripDef; baseX: number; baseY: number; ph: number; worldX: number; busy: number; overlay?: Phaser.GameObjects.Image; evo?: Phaser.GameObjects.Image; beacon?: Phaser.GameObjects.Image; kids: Kid[]; done?: boolean; awake?: number; shutterCoverage?: number }
interface Sky { ts: Phaser.GameObjects.TileSprite; strip: StripDef; off: number; base: number }
interface Actor { glow?: Phaser.GameObjects.Image; glowAlpha?: number; img: Phaser.GameObjects.Image; frames: string[]; x: number; y: number; vx: number; t: number; fps: number; life: number; sf: number; vy?: number; pooled?: boolean; onUpdate?: (a: Actor, dt: number) => boolean }
export interface BossState { phase: number; hp: number; defeated: boolean }
interface Host { effects: Effects; sfx: (k: SfxKind) => void; cleanZones: [number, number][]; playerX?: () => number; playerY?: () => number; boss?: () => BossState | null; fighting?: () => boolean }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Remate superior del poste izquierdo de vv1_barricade, en píxeles del lienzo pintado (300×130). */
const SIREN_POST: [number, number] = [105, 59];
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export class VividWorld {
  placed: Placed[] = [];
  private skies: Sky[] = [];
  private flows: Sky[] = [];
  private actors: Actor[] = [];
  private actorPool: Phaser.GameObjects.Image[] = [];
  private expansionTimers: { def: AmbientCue; next: number }[] = [];
  private expansionProps = new Map<string, Placed>();
  private expansionPressure = 0;
  private impactMs = 0;
  private divineMs = 0;
  private mood: Mood = 'exploration';
  private timers: { def: VEventDef; next: number }[] = [];
  private g: Phaser.GameObjects.Graphics;
  private stars: { x: number; y: number; r: number; a: number; dying: number }[] = [];
  private rays: Phaser.GameObjects.Image[] = [];
  private t = 0;
  private scroll = 0;
  private leftAshStreet = false;
  private readonly streetLife?: AshStreetLife;
  private civiliansRan = false;
  /** Progreso del protagonista por el nivel (0–1). */
  progress = 0;
  /** N6: cuánto se ha roto la realidad (0–1) y si ya se reconstruye. */
  private breakK = 0; private lastPhase = 0; private rebuilt = false; private rebuildT = -1;
  readonly stats = { placed: 0, events: {} as Record<string, number>, reactions: {} as Record<string, number> };
  readonly L;

  constructor(private scene: Phaser.Scene, readonly level: number, private worldW: number, private host: Host) {
    this.L = VIVID_LEVELS[level];
    this.g = scene.add.graphics().setDepth(-41).setScrollFactor(0);
    if (!this.L) return;
    if (level === 1) this.streetLife = new AshStreetLife(scene, host.effects, host.sfx);
    const low = quality.level === 'low';
    let seed = level * 7919;
    const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const s of this.L.strips) {
      const ids = s.ids.filter((id) => scene.textures.exists(key(id)));
      if (!ids.length) continue;
      if (s.anim === 'army' && s.when) {
        // El espacio aleatorio del fondo podía dejar al ejército fuera de su ventana.
        const progress = (s.when[0] + s.when[1]) * .5;
        const scroll = Math.max(0,(this.worldW - GAME_W) * progress - GAME_W * .35);
        this.place({...s,depth:-7.9},ids[0],scroll * s.sf + GAME_W / 2,scroll,R);
        continue;
      }
      if (low && (s.band === 'fg' || (s.band === 'far' && s.gap && s.gap > 0.25))) continue;
      if (s.band === 'sky') { this.addSky(s, ids[0], this.skies); continue; }
      if (s.band === 'flow') { this.addSky(s, ids[0], this.flows); continue; }
      const span = s.sf * this.worldW + GAME_W * 1.3;
      let x = -200 + R() * s.spacing[0] * 0.5;
      let i = 0;
      const needsStoryAnchor = STORY_TAGS.has(s.tag ?? '');
      let inReach = false;
      while (x < span) {
        const worldX = s.sf > 0 ? x / s.sf : x;
        const dens = this.density(worldX, s);
        if (R() > (s.gap ?? 0) && dens > 0.12) {
          this.place(s, ids[i++ % ids.length], x, worldX, R);
          inReach ||= x >= 240 && x <= (this.worldW - GAME_W) * s.sf + GAME_W - 240;
        }
        x += rnd(s.spacing[0], s.spacing[1]) / Math.max(0.45, dens);
      }
      if (needsStoryAnchor && !inReach) {
        const scroll = (this.worldW - GAME_W) * .48;
        this.place(s,ids[0],scroll * s.sf + GAME_W * .5,scroll,R);
      }
    }
    for (const e of this.L.events) {
      const first = this.level === 1 && e.kind === 'runners' ? 620
        : this.level === 1 && e.kind === 'heli' ? 1150
        : rnd(e.every[0] * 0.3, e.every[0]);
      this.timers.push({ def: e, next: e.firstAfter ?? first });
    }
    this.mountExpansion(low,R);
    this.mountRealmDetails(low, R);
    if (this.L.ambient?.includes('stars')) for (let i = 0; i < (low ? 40 : 90); i++) this.stars.push({ x: Math.random() * GAME_W, y: Math.random() * 420, r: rnd(0.8, 2.4), a: rnd(0.3, 0.9), dying: 0 });
    if (this.L.ambient?.includes('rays')) for (let i = 0; i < 4; i++) this.rays.push(scene.add.image(0, 0, 'fx_glow').setScrollFactor(0).setDepth(-100).setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff0c0).setAlpha(0).setOrigin(0.5, 0));
    this.stats.placed = this.placed.length;
  }

  private density(x: number, s: StripDef): number {
    const wave = 0.62 + 0.38 * Math.sin(x / 2300 + this.level * 1.7) * Math.cos(x / 5100 + this.level);
    if (s.always || s.band === 'far') return Math.max(0.5, wave);
    for (const [a, b] of this.host.cleanZones) if (x > a && x < b) return s.band === 'mid' ? 0.2 : 0.05;
    return wave;
  }

  private mountExpansion(reduced: boolean, random: () => number): void {
    for (const { id, worldX, strip } of expansionLayout(this.level,this.worldW,reduced,this.host.cleanZones)) {
      if (!this.scene.textures.exists(key(id))) continue;
      const bandOffset = strip.sf < .5 ? GAME_W * .35 : 0;
      this.place(strip,id,worldX * strip.sf + bandOffset,worldX,random);
      this.expansionProps.set(id,this.placed[this.placed.length-1]);
    }
    this.expansionTimers = expansionCues(this.level)
      .filter(cue => this.expansionProps.has(cue.anchor))
      .map(def => ({def,next:def.every[0] * .3}));
  }

  private mountRealmDetails(reduced: boolean, random: () => number): void {
    const realm = REALM_SCENERY[this.level];
    if (!realm) return;

    realm.details.forEach((detail, i) => {
      const id = 'realm_land_' + this.level + '_' + (i + 1);
      if (!this.scene.textures.exists(key(id))) return;
      const sf = detail.parallax ?? 1;
      const spacing = reduced ? 3600 : 2500;
      const strip: StripDef = {
        band: 'mid', ids: [id], y: detail.y, sf, depth: detail.depth, alpha: detail.alpha,
        spacing: [spacing, spacing], scale: [detail.scale * .92, detail.scale],
        tint: realm.tint, anim: detail.anim, tag: detail.reacts ? 'realm-scenery' : undefined,
      };
      this.place(strip, id, detail.x, detail.x / sf, random);
      for (let x = detail.x + spacing; x < (this.worldW - GAME_W) * sf + GAME_W - 120; x += spacing + 360 * random()) {
        const placedX = x + (random() - .5) * 460;
        const worldX = placedX / sf;
        if (worldX >= this.worldW - 160 || this.host.cleanZones.some(([a, b]) => worldX >= a - 140 && worldX <= b + 140)) continue;
        this.place(strip, id, placedX, worldX, random);
      }
    });
  }

  /** Reacciona al bus existente sin modificar luchadores, suelo o temporizadores de combate. */
  observe(event: Pick<WorldEvent,'kind'|'x'|'power'|'sourceId'|'force'>): void {
    if (event.kind === 'BOSS_PHASE') {
      this.divineMs = 5300;
      this.stats.reactions['vivid:'+String(event.sourceId ?? this.level)] = (this.stats.reactions['vivid:'+String(event.sourceId ?? this.level)] ?? 0) + 1;
    } else if (event.force === 'HEAVY' || event.force === 'MASSIVE' || event.force === 'DIVINE'
      || ['HEAVY_IMPACT','GROUND_IMPACT','WALL_IMPACT','ELECTRIC_DISCHARGE','PLAYER_ELECTRIC_IMPACT','FIRE_IMPACT','ULTIMATE_IMPACT','PROP_DESTROYED'].includes(event.kind)) {
      const nearby = [...this.expansionProps.values()].some(p => p.strip.sf >= .85 && Math.abs(p.worldX - event.x) <= 780);
      if (nearby) this.impactMs = Math.max(this.impactMs, Math.min(850, 300 + (event.power ?? .6) * 190));
    }
  }

  private updateExpansion(dt: number): void {
    this.divineMs = Math.max(0,this.divineMs - dt * 1000);
    this.impactMs = Math.max(0,this.impactMs - dt * 1000);
    const fighting = Boolean(this.host.fighting?.()) || this.impactMs > 0;
    this.mood = ambientMood(fighting,this.host.boss?.(),this.divineMs);
    const pressure = this.mood === 'catastrophe' ? 1 : this.mood === 'combat' ? .46 : 0;
    this.expansionPressure += (pressure - this.expansionPressure) * Math.min(1,dt*2.4);
    const limit = quality.level === 'low' ? 1 : 2;
    let active = 0;
    for (const actor of this.actors) if (actor.pooled) active++;
    for (const prop of this.expansionProps.values()) if (prop.busy > 0) active++;
    for (const timer of this.expansionTimers) {
      const anchor = this.expansionProps.get(timer.def.anchor);
      const x = anchor ? anchor.baseX - this.scroll * anchor.strip.sf : -1000;
      if (!anchor || x < 78 || x > GAME_W - 78 || this.mood === 'combat') continue;
      timer.next -= dt * 1000 * (1 + this.expansionPressure*.42);
      if (timer.next > 0 || active >= limit) continue;
      if (this.fireExpansion(timer.def,anchor)) active++;
      timer.next = rnd(timer.def.every[0],timer.def.every[1]) * (quality.level === 'low' ? 1.5 : 1);
    }
  }

  private fireExpansion(cue: AmbientCue, p = this.expansionProps.get(cue.anchor)): boolean {
    if (!p || !p.img.visible || p.busy > 0) return false;
    const low = quality.level === 'low';
    if (cue.action === 'patrol' && this.level !== 1) {
      const candidates = actorsForSector(this.level,p.worldX/this.worldW).filter(a => this.scene.textures.exists(key(a.id)));
      const art = candidates[Math.floor(this.t*3) % candidates.length];
      if (!art) return false;
      const animation = art.animations[0];
      const frames = (animation?.frames ?? [art.id]).filter(id => this.scene.textures.exists(key(id)));
      const dir = this.level === 5 ? -1 : 1;
      const spectral = this.level === 6 || art.id === 'vw2_5_actors_remador';
      const a = this.actor(frames,p.img.x-dir*95,p.baseY-8,{
        sf:p.strip.sf,vx:dir*44,life:4.5,fps:animation?.fps,scale:.48,depth:this.actorDepth,
        flipX:dir<0,flipY:this.level===5,pool:true,backlight:true,
        ...(spectral ? {add:true,fill:0xc1ccff} : {}),
      });
      a.img.setOrigin(art.pivot[0] / art.canvas[0],art.pivot[1] / art.canvas[1]);
      this.fadeLife(a,.6,1.25,spectral ? .48 : .84);
    } else {
      p.busy = 1.7;
      if (cue.action === 'reveal' || cue.action === 'patrol') {
        const tint = [0,0xc87852,0x8ec2da,0xe7c695,0xf39465,0xb29add,0xe1bcdf][this.level];
        this.scene.tweens.add({targets:p.img,alpha:Math.min(.7,(p.strip.alpha ?? .4)*1.27),duration:610,yoyo:true});
        this.emit({tex:'fx_glow',x:p.img.x,y:p.baseY-90,vx:0,vy:0,grav:0,ms:1050,w:low?88:150,h:75,s0:.6,s1:1.1,a0:.25,a1:0,tint,depth:p.img.depth+.005});
      } else {
        const y = p.img.getTopCenter().y ?? p.baseY;
        this.scene.tweens.add({targets:p.img,y:p.baseY+9,rotation:.025,duration:580,yoyo:true,ease:'Sine.easeInOut'});
        for (let i=0;i<(low?2:5);i++) this.emit({tex:'fx_px',x:p.img.x+rnd(-41,41),y,vx:rnd(-21,23),vy:-30,grav:180,ms:rnd(650,1000),w:3,h:8,s0:1,s1:.5,a0:.44,a1:0,tint:0xbcadb3,depth:p.img.depth+.008});
      }
    }
    this.stats.events[cue.id] = (this.stats.events[cue.id] ?? 0) + 1;
    return true;
  }

  private place(s: StripDef, id: string, x: number, worldX: number, R: () => number): void {
    const a = BY_ID.get(id)!, sc = this.scene;
    const y = Array.isArray(s.y) ? s.y[0] + R() * (s.y[1] - s.y[0]) : s.y;
    const defaultScale = id === 'vv1_ambulance' ? 2.05 : 1;
    const scale = s.scale ? s.scale[0] + R() * (s.scale[1] - s.scale[0]) : defaultScale;
    const sfy = s.band === 'far' ? 0 : 1;
    const depth = s.band === 'edge' ? y - 6 : s.depth + R() * 0.01;
    const img = sc.add.image(x, y, key(id)).setOrigin(a.pivot[0] / a.canvas[0], a.pivot[1] / a.canvas[1]).setScale(scale)
      .setScrollFactor(s.sf, sfy).setAlpha(s.alpha ?? 1).setDepth(depth);
    const haze = s.tint ?? (s.band === 'far' ? this.L.haze.far : s.band === 'mid' ? this.L.haze.mid : s.band === 'edge' ? this.L.haze.edge : 0xffffff);
    img.setTint(haze);
    const canFlip = !s.attach && !s.evolve && !s.react && s.anim !== 'fire';
    if (s.flip || (canFlip && s.band !== 'far' && R() < 0.4)) img.setFlipX(true);
    const p: Placed = { img, id, strip: s, baseX: x, baseY: y, ph: R() * 6.28, worldX, busy: 0, kids: [] };
    if (s.evolve && sc.textures.exists(key(s.evolve.overlay))) p.evo = sc.add.image(x, y, key(s.evolve.overlay)).setOrigin(img.originX, img.originY).setScale(scale).setScrollFactor(s.sf, sfy).setDepth(depth + 0.005).setAlpha(0).setTint(haze);
    for (const k of s.attach ?? []) {
      if (!sc.textures.exists(key(k.id))) continue;
      const ka = BY_ID.get(k.id)!;
      const obj = k.anim === 'flow'
        ? sc.add.tileSprite(0, 0, k.w ?? 60, k.h ?? 300, key(k.id)).setOrigin(0.5, 0)
        : sc.add.image(0, 0, key(k.id)).setOrigin(ka.pivot[0] / ka.canvas[0], ka.pivot[1] / ka.canvas[1]);
      obj.setScale(scale).setScrollFactor(s.sf, sfy).setDepth(depth + (k.depth ?? 0.01)).setAlpha(k.alpha ?? s.alpha ?? 1);
      if (!(obj instanceof Phaser.GameObjects.TileSprite)) obj.setTint(haze);
      p.kids.push({ img: obj, def: k, base: 0 });
    }
    this.placed.push(p);
  }

  private addSky(s: StripDef, id: string, list: Sky[]): void {
    const a = BY_ID.get(id)!;
    const ts = this.scene.add.tileSprite(0, s.y as number, GAME_W, s.h ?? a.canvas[1], key(id)).setOrigin(0).setScrollFactor(0).setDepth(s.depth).setAlpha(s.alpha ?? 0.5).setTint(s.band === 'flow' ? (s.tint ?? 0xffffff) : this.L.haze.sky);
    if (s.band === 'flow') ts.setTileScale(1, (s.h ?? a.canvas[1]) / a.canvas[1]);
    list.push({ ts, strip: s, off: Math.random() * a.canvas[0], base: s.alpha ?? 0.5 });
  }

  // ------------------------------------------------------------------ bucle
  update(scrollX: number, dtMs: number): void {
    if (!this.L) return;
    const dt = Math.min(0.05, dtMs / 1000); this.t += dt; this.scroll = scrollX;
    const px = this.host.playerX?.() ?? scrollX + GAME_W / 2;
    this.progress = clamp01(px / Math.max(1, this.worldW - GAME_W));
    if (this.level === 1 && px >= ASH_STREET_END) this.leftAshStreet = true;
    this.streetLife?.update(dt, scrollX, px, this.host.playerY?.() ?? 900);
    this.updateExpansion(dt);
    for (const k of this.skies) { k.off += (k.strip.drift ?? 0) * dt; k.ts.tilePositionX = scrollX * k.strip.sf + k.off; this.windowAlpha(k.ts, k.strip, k.base); }
    for (const k of this.flows) { k.off += (k.strip.speed ?? 20) * dt; k.ts.tilePositionX = scrollX * k.strip.sf + k.off; }
    if (this.L.bossReactive) this.bossReact(dt);
    for (const p of this.placed) this.updatePlaced(p, dt, px);
    this.gust = Math.max(0, this.gust - dt * 0.35);
    this.g.clear();
    this.drawAmbient(dt);
    for (const r of [...this.ripples]) { r.t += dt; const q = r.t / 2.4, R = 20 + 520 * (1 - (1 - q) ** 2), sx = r.x - scrollX * 0.9; for (const k of [0, 0.18]) { const rr = Math.max(4, R * (1 - k)); this.g.lineStyle(3 - k * 6, r.col, Math.max(0, 0.65 * (1 - q))).strokeEllipse(sx, r.y, rr * 2, rr * 0.55); } if (q >= 1) this.ripples.splice(this.ripples.indexOf(r), 1); }
    for (const a of [...this.actors]) {
      a.t += dt; a.x += a.vx * dt; if (a.vy) a.y += a.vy * dt;
      const fr = a.frames[Math.floor(a.t * a.fps) % a.frames.length];
      if (a.fps > 0 && a.img.texture.key !== key(fr) && this.scene.textures.exists(key(fr))) a.img.setTexture(key(fr));
      a.img.setPosition(a.x, a.y); a.glow?.setX(a.x);
      const keep = a.onUpdate ? a.onUpdate(a, dt) : true;
      if (a.glowAlpha !== undefined) a.glow?.setAlpha(a.glowAlpha * a.img.alpha);
      if (!keep || a.t > a.life) { this.retireActor(a); this.actors.splice(this.actors.indexOf(a), 1); }
    }
    for (const tm of this.timers) {
      tm.next -= dtMs;
      if (tm.next > 0) continue;
      const mul = (quality.level === 'low' ? 1.8 : quality.level === 'medium' ? 1.25 : 1) * (1 - (tm.def.escalate ?? 0) * this.progress) * (this.L.bossReactive ? 1 - 0.5 * this.breakK : 1);
      tm.next = rnd(tm.def.every[0], tm.def.every[1]) * Math.max(0.3, mul);
      const isScenery = tm.def.kind === 'realmScenery';
      const eventKey = (isScenery && REALM_SCENERY[this.level]?.cue.id) || tm.def.life || tm.def.kind;
      if (this.fire(tm.def)) this.stats.events[eventKey] = (this.stats.events[eventKey] ?? 0) + 1;
      else if (isScenery) tm.next = 2800;
    }
  }
  private gust = 0;
  private get actorDepth(): number { return this.level === 1 ? -38 : -5.65; }
  private ripples: { x: number; y: number; t: number; col: number }[] = [];

  /** Fundido por tramo de progreso (`when`). */
  private windowAlpha(o: { setAlpha: (v: number) => unknown }, s: StripDef, base: number): number {
    if (!s.when) { if (s.band === 'sky') o.setAlpha(base); return base; }
    const [a, b] = s.when, f = 0.05;
    const k = clamp01((this.progress - a) / f) * clamp01((b - this.progress) / f);
    o.setAlpha(base * k); return base * k;
  }

  private updatePlaced(p: Placed, dt: number, px: number): void {
    const sx = p.baseX - this.scroll * p.strip.sf;
    const isExpansion = this.expansionProps.has(p.id);
    const margin = isExpansion ? p.img.displayWidth * .5 + 48 : 900;
    const vis = sx > -margin && sx < GAME_W + margin;
    p.img.setVisible(vis); for (const k of p.kids) k.img.setVisible(vis); p.evo?.setVisible(vis); if (p.overlay) p.overlay.setVisible(vis && p.overlay.alpha > 0.01);
    if (!vis) {
      if (isExpansion && p.busy > 0) p.busy = Math.max(0,p.busy - dt);
      return;
    }
    const attenuation = isExpansion ? 1 - this.expansionPressure * (p.strip.sf < .5 ? .2 : .37) : 1;
    const a = this.windowAlpha(p.img, p.strip, (p.strip.alpha ?? 1) * attenuation);
    if (isExpansion && p.busy <= 0) p.img.setAlpha(a);
    if (p.evo) { const e = p.strip.evolve!, k = clamp01((this.progress - e.from) / Math.max(0.01, e.to - e.from)); p.evo.setAlpha(a * k); if (e.replace) p.img.setAlpha(a * (1 - k)); if (p.id === 'vv1_tower' && p.evo.alpha > 0.2 && Math.random() < 0.08 * p.evo.alpha) this.towerSmoke(p); }
    if (p.busy > 0) { p.busy -= dt; this.syncKids(p, dt); return; }
    switch (p.strip.anim) {
      case 'sway': p.img.setRotation(Math.sin(this.t * 1.1 + p.ph) * 0.025 * (1 + this.gust * 3)); break;
      case 'bob': p.img.setY(p.baseY + Math.sin(this.t * 0.6 + p.ph) * 10); break;
      case 'spin': p.img.setRotation(p.img.rotation + dt * 0.08 * (p.ph > 3 ? 1 : -1)); p.img.setY(p.baseY + Math.sin(this.t * 0.8 + p.ph) * 8); break;
      case 'flicker': if (Math.random() < 0.02) p.img.setAlpha(0.55 + Math.random() * 0.45); else if (p.img.alpha < 1 && Math.random() < 0.15) p.img.setAlpha(1); break;
      case 'fire': if (Math.random() < 0.5) this.flame(p); break;
      case 'tornado': p.img.setX(p.baseX + Math.sin(this.t * 0.07 + p.ph) * 220).setRotation(Math.sin(this.t * 0.9 + p.ph) * 0.05).setScale(p.img.scaleX, p.img.scaleY); if (Math.random() < 0.2) this.emit({ tex: 'fx_smoke', x: p.img.x, y: p.baseY - 10, vx: rnd(-60, 60), vy: rnd(-40, -10), grav: 0, ms: 1600, s0: 0.6, s1: 1.6, a0: 0.25, a1: 0, tint: 0x6a6070, depth: p.img.depth + 0.1 }); break;
      case 'army': p.img.setX(p.baseX + Math.sin(this.t * 0.25 + p.ph) * 40 * (p.img.flipX ? -1 : 1)); if (Math.random() < 0.05) this.emit({ tex: 'fx_px', x: p.img.x + rnd(-300, 300) * p.img.scaleX, y: p.baseY - rnd(20, 90) * p.img.scaleY, vx: 0, vy: 0, grav: 0, ms: 300, w: 4, h: 4, s0: 1, s1: 0, a0: 1, a1: 0, tint: 0xffffff, add: true, depth: p.img.depth + 0.1 }); break;
      case 'breathe': p.img.setScale(p.img.scaleX, Math.abs(p.img.scaleX) * (1 + Math.sin(this.t * 1.4 + p.ph) * 0.012)); break;
    }
    if (p.strip.tag === 'siren') this.siren(p);
    if (p.strip.react) this.react(p, px);
    this.syncKids(p, dt);
  }

  /** Hijas: siguen al padre (posición, escala, volteo) y animan su parte. */
  private syncKids(p: Placed, dt: number): void {
    if (!p.kids.length) return;
    const flip = p.img.flipX ? -1 : 1, s = p.img.scaleY, cosr = Math.cos(p.img.rotation), sinr = Math.sin(p.img.rotation);
    for (const k of p.kids) {
      const dx = k.def.dx * s * flip, dy = k.def.dy * s;
      k.img.setPosition(p.img.x + dx * cosr - dy * sinr, p.img.y + dx * sinr + dy * cosr);
      if (!k.img.visible) continue;
      switch (k.def.anim) {
        case 'shutter': {
          const panel = k.img as Phaser.GameObjects.Image;
          const height = Math.max(1, Math.round(panel.height * (p.shutterCoverage ?? .06)));
          const hidden = panel.height - height;
          panel.setCrop(0, hidden, panel.width, height);
          panel.y -= hidden * panel.scaleY;
          break;
        }
        case 'swing': k.img.setRotation(Math.sin(this.t * 1.6 + p.ph) * (0.05 + this.gust * 0.12)); break;
        case 'clockLong': k.base += dt * (Math.sin(this.t * 0.7) > 0.6 ? -3 : 0.9); k.img.setRotation(k.base); break;
        case 'clockShort': k.base += dt * (Math.sin(this.t * 0.45 + 1) > 0.7 ? 2.2 : 0.12); k.img.setRotation(k.base); break;
        case 'flow': (k.img as Phaser.GameObjects.TileSprite).tilePositionY -= (k.def.speed ?? 240) * dt * (1 + this.gust * 1.5); k.img.setRotation(this.gust * 0.12 * Math.sin(this.t * 3)); break;
        case 'gateL': case 'gateR': { const open = clamp01(this.progress * 1.25 - 0.05); (k.img as Phaser.GameObjects.Image).setScale(s * (1 - 0.82 * open) * (k.def.anim === 'gateR' ? -1 : 1), s); break; }
        case 'orbit': { const n = 5, i = ((k.def.i ?? 0) + this.runeShift) % n, ang = -Math.PI / 2 + (i / n) * Math.PI * 2 + this.t * 0.15 * (this.rebuilt ? 0 : 1); const R = 150 * s * (1 + this.breakK * 0.5 * Math.sin(this.t * 2 + i)); k.img.setPosition(p.img.x + Math.cos(ang) * R, p.img.y + Math.sin(ang) * R); break; }
        case 'pupil': k.img.setX(k.img.x + (p.lookX ?? 0) * 14 * p.img.scaleX); break;
      }
    }
  }
  private runeShift = 0;

  /** Reacciones al protagonista. */
  private react(p: Placed, px: number): void {
    const near = Math.abs(px - (p.baseX / Math.max(0.01, p.strip.sf))) ;
    if (p.strip.react === 'guardian') {
      const want = near < 520 ? 1 : 0; p.awake = (p.awake ?? 0) + (want - (p.awake ?? 0)) * 0.06;
      if (!p.overlay && this.scene.textures.exists(key('vv4_guardian_eyes'))) p.overlay = this.scene.add.image(p.img.x, p.img.y, key('vv4_guardian_eyes')).setOrigin(p.img.originX, p.img.originY).setScale(p.img.scaleX, p.img.scaleY).setScrollFactor(p.strip.sf, 1).setDepth(p.img.depth + 0.01).setBlendMode(Phaser.BlendModes.ADD);
      p.overlay?.setAlpha(p.awake * (0.7 + 0.3 * Math.sin(this.t * 6))).setVisible(p.awake > 0.02);
      // la cabeza (toda la estatua, sutil) se vuelve hacia el protagonista
      p.img.setRotation(p.awake * Math.sign(px - p.baseX) * 0.025);
      if (want && !(p.done)) { p.done = true; this.host.sfx('templeRumble'); this.stats.reactions.guardian = (this.stats.reactions.guardian ?? 0) + 1; for (let i = 0; i < 10; i++) this.emit({ tex: 'fx_px', x: p.img.x + rnd(-40, 40), y: p.img.y - rnd(0, 400), vx: rnd(-30, 30), vy: rnd(40, 160), grav: 600, ms: 1000, w: 5, h: 5, s0: 1, s1: 0.5, a0: 1, a1: 0, tint: 0x6a5a58, depth: p.img.depth + 0.1 }); }
      if (!want) p.done = false;
    } else if (p.strip.react === 'watch') {
      const sx = p.baseX - this.scroll * p.strip.sf, look = Math.max(-1, Math.min(1, ((px - this.scroll) - sx) / 900));
      const open = clamp01(Math.sin(this.t * 0.3 + p.ph) * 2 + 0.6);
      p.img.setAlpha((p.strip.alpha ?? 1) * open);
      p.lookX = look; for (const k of p.kids) if (k.def.anim === 'pupil') k.img.setAlpha(open);
      if (open > 0.9 && !p.done) { p.done = true; this.stats.reactions.watch = (this.stats.reactions.watch ?? 0) + 1; } else if (open < 0.1) p.done = false;
    } else if (p.strip.react === 'shutter') {
      const panel = p.kids[0]?.img as Phaser.GameObjects.Image | undefined; if (!panel) return;
      if (!p.done && near < 760 && p.img.visible) this.shutterClose(p);
    }
  }

  private shutterClose(p: Placed): void {
    p.done = true;
    p.shutterCoverage = .06;
    this.stats.reactions.shutter = (this.stats.reactions.shutter ?? 0) + 1;
    this.scene.time.delayedCall(1300, () => {
      this.host.sfx('gateGroan');
      this.scene.tweens.add({ targets: p, shutterCoverage: 1, duration: 950, ease: 'Quad.easeIn' });
    });
  }

  private screenToWorld(sx: number, sf: number): number { return sx + this.scroll * sf; }
  private emit(o: Parameters<Effects['parts']['emit']>[0]): void { this.host.effects.parts.emit(o); }
  private pick(tag: string): Placed | undefined {
    const c = this.placed.filter((p) => p.strip.tag === tag && p.busy <= 0 && !p.done && p.img.visible && p.img.alpha > 0.2 && (p.baseX - this.scroll * p.strip.sf) > 80 && (p.baseX - this.scroll * p.strip.sf) < GAME_W - 80);
    return c.sort((a, b) => Math.abs(a.baseX - this.scroll * a.strip.sf - GAME_W / 2) - Math.abs(b.baseX - this.scroll * b.strip.sf - GAME_W / 2))[0];
  }
  private actor(frames: string[], x: number, y: number, o: { sf: number; vx: number; vy?: number; life: number; fps?: number; scale?: number; depth: number; tint?: number; alpha?: number; flipX?: boolean; flipY?: boolean; add?: boolean; fill?: number; sfy?: number; pool?: boolean; backlight?: boolean }): Actor {
    const recycled = o.pool ? this.actorPool.pop() : undefined;
    const img = (recycled?.setTexture(key(frames[0])).setPosition(x,y).setActive(true).setVisible(true).setRotation(0).setFlip(false,false)
      ?? this.scene.add.image(x, y, key(frames[0])))
      .setScrollFactor(o.sf, o.sfy ?? (o.sf < 0.5 ? 0 : 1)).setDepth(o.depth).setScale((o.scale ?? 1) * (o.flipX ? -1 : 1), (o.scale ?? 1) * (o.flipY ? -1 : 1)).setAlpha(o.alpha ?? 1);
    if (o.fill !== undefined) img.setTintFill(o.fill); else img.setTint(o.tint ?? this.L.actorTint);
    img.setBlendMode(o.add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    const a: Actor = { img, frames, x, y, vx: o.vx, vy: o.vy, t: o.pool ? 0 : Math.random(), fps: o.fps ?? 0, life: o.life, sf: o.sf, pooled: o.pool };
    if (o.backlight && this.L.backlight !== undefined) {
      a.glowAlpha = .32;
      a.glow = this.scene.add.image(x, y - img.displayHeight * .38, 'fx_glow')
        .setScrollFactor(img.scrollFactorX,img.scrollFactorY).setDepth(o.depth - .05)
        .setDisplaySize(Math.min(210,img.displayWidth * 1.25),Math.min(254,img.displayHeight))
        .setTint(this.L.backlight).setBlendMode(Phaser.BlendModes.ADD).setAlpha(a.glowAlpha * img.alpha);
    }
    this.actors.push(a); return a;
  }
  private retireActor(a: Actor): void {
    a.glow?.destroy();
    if (!a.pooled || this.actorPool.length >= 4) { a.img.destroy(); return; }
    this.scene.tweens.killTweensOf(a.img);
    a.img.setActive(false).setVisible(false).clearTint();
    this.actorPool.push(a.img);
  }
  private fadeLife(a: Actor, inS: number, outS: number, base: number): void { a.onUpdate = (q) => { q.img.setAlpha(base * clamp01(q.t / inS) * clamp01((q.life - q.t) / outS)); return true; }; }

  // ------------------------------------------------------------------ ambiente continuo
  private drawAmbient(dt: number): void {
    const amb = this.L.ambient ?? [];
    if (amb.includes('papers') && Math.random() < dt * 1.2) { const y = rnd(620, 980); this.emit({ tex: 'TEMP_paper', x: this.scroll + GAME_W + 40, y, vx: -rnd(260, 420), vy: rnd(-40, 20), grav: 30, ms: 6000, w: rnd(16, 26), h: rnd(20, 30), s0: 1, s1: 1, a0: 0.85, a1: 0.5, depth: y + 2 }); }
    if (amb.includes('embers') && Math.random() < dt * 9) this.emit({ tex: 'fx_px', x: this.scroll + rnd(-100, GAME_W + 200), y: rnd(-40, 300), vx: rnd(-60, -10), vy: rnd(60, 140), grav: 10, ms: 5200, w: rnd(3, 6), h: rnd(3, 6), s0: 1, s1: 0.3, a0: 1, a1: 0, tint: Math.random() < 0.5 ? 0xff9a40 : 0xff5a1a, add: true, depth: 9300 });
    if (amb.includes('stars')) {
      for (const st of this.stars) {
        if (st.dying > 0) { st.dying -= dt; if (st.dying <= 0) { st.x = Math.random() * GAME_W; st.y = Math.random() * 420; st.a = 0; } }
        else st.a = Math.min(0.9, st.a + dt * 0.3);
        const a = st.dying > 0 ? st.a * clamp01(st.dying / 1.2) : st.a;
        this.g.fillStyle(0xffffff, a * (0.7 + 0.3 * Math.sin(this.t * 3 + st.x))).fillCircle(st.x, st.y, st.r);
      }
    }
    if (amb.includes('rays')) this.rays.forEach((r, i) => { const x = GAME_W * (0.15 + i * 0.24) + Math.sin(this.t * 0.07 + i) * 140; r.setPosition(x, -40).setDisplaySize(170 + 60 * Math.sin(this.t * 0.3 + i), 1100).setRotation(0.32 + Math.sin(this.t * 0.05 + i * 2) * 0.08).setAlpha((0.1 + 0.08 * Math.sin(this.t * 0.4 + i * 1.7)) * (this.rebuilt ? 2 : 1)); });
  }
  private towerSmoke(p: Placed): void {
    const top = p.img.getTopCenter();
    this.emit({ tex: 'fx_smoke', x: (top.x ?? 0) + rnd(-40, 40), y: (top.y ?? 0) + 20, vx: rnd(-20, -5), vy: rnd(-40, -20), grav: 0, ms: 6000, s0: 0.8, s1: 3.2, a0: 0.35, a1: 0, tint: 0x2a2228, depth: p.img.depth - 0.1 });
  }

  // ------------------------------------------------------------------ N6: el entorno responde al jefe
  private bossReact(dt: number): void {
    const b = this.host.boss?.() ?? null;
    if (b && !b.defeated) {
      const want = 0.25 + (1 - b.hp) * 0.75;
      this.breakK += (want - this.breakK) * Math.min(1, dt * 0.8);
      if (b.phase !== this.lastPhase) { if (this.lastPhase > 0) this.phaseShift(b.phase); this.lastPhase = b.phase; }
    } else if (b?.defeated && !this.rebuilt) { this.rebuilt = true; this.rebuildT = 0; this.reconstruct(); }
    else if (!b && !this.rebuilt) this.breakK = Math.max(0.12 * this.progress, this.breakK - dt * 0.05);
    if (this.rebuilt) { this.rebuildT += dt; this.breakK = Math.max(0, this.breakK - dt * 0.25); }
    const sky = this.skies.find((k) => k.strip.tag === 'fracture');
    if (sky) sky.ts.setAlpha(sky.base * (0.6 + this.breakK * 1.6));
    for (const p of this.placed) if (p.strip.band === 'far' && p.strip.sf < 0.3) p.img.setTint(Phaser.Display.Color.GetColor(Math.round(216 - this.breakK * 40), Math.round(200 - this.breakK * 70 + (this.rebuilt ? 40 * clamp01(this.rebuildT / 4) : 0)), Math.round(232 - this.breakK * 30)));
    if (this.breakK > 0.4 && Math.random() < dt * this.breakK * 2) this.fire({ kind: 'ripple', every: [0, 0] });
  }
  private phaseShift(phase: number): void {
    this.stats.reactions.phase = (this.stats.reactions.phase ?? 0) + 1;
    this.scene.cameras.main.flash(360, 200, 180, 255, false);
    this.host.sfx('realityCrack');
    this.fire({ kind: 'fracture', every: [0, 0] }); this.fire({ kind: 'gods', every: [0, 0] }); this.fire({ kind: 'window', every: [0, 0] });
    this.runeShift += 2;
    for (const p of this.placed) if (p.strip.anim === 'bob' && p.img.visible) this.scene.tweens.add({ targets: p.img, y: p.baseY - rnd(40, 120), duration: 900, yoyo: true, ease: 'Sine.easeOut' });
    void phase;
  }
  /** Tras la victoria: la realidad se recompone (fracturas se cierran, piezas vuelven a su sitio, luz dorada). */
  private reconstruct(): void {
    this.stats.reactions.rebuild = 1;
    this.host.sfx('heal');
    for (const p of this.placed) {
      if (p.strip.band === 'mid' && p.strip.anim === 'bob') this.scene.tweens.add({ targets: p.img, y: p.baseY + 30, rotation: 0, duration: 2600, ease: 'Sine.easeInOut' });
      if (p.id === 'vv6_obelisk_split') this.scene.tweens.add({ targets: p.img, scaleX: p.img.scaleX * 0.94, duration: 2600 });
    }
    for (let i = 0; i < 60; i++) this.scene.time.delayedCall(i * 40, () => this.emit({ tex: 'fx_px', x: this.scroll + rnd(0, GAME_W), y: rnd(300, 900), vx: rnd(-20, 20), vy: rnd(-80, -30), grav: -10, ms: 3000, w: 5, h: 5, s0: 1, s1: 0.3, a0: 1, a1: 0, tint: i % 2 ? 0xffe49a : 0xffffff, add: true, depth: 9000 }));
    if (this.rays.length === 0) for (let i = 0; i < 4; i++) this.rays.push(this.scene.add.image(0, 0, 'fx_glow').setScrollFactor(0).setDepth(-100).setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff0c0).setAlpha(0).setOrigin(0.5, 0));
    (this.L.ambient ??= []).includes('rays') || this.L.ambient.push('rays');
  }

  // ------------------------------------------------------------------ eventos
  private fire(e: VEventDef): boolean {
    const E = this.host.effects;
    switch (e.kind) {
      case 'runners': return this.level === 1 ? this.streetRunners() : this.runners(e.count ?? [1, 3], false, e.tint);
      case 'hunt': return this.level === 1 ? false : this.runners([1, 2], true, e.tint);
      case 'echoes': return this.runners([2, 4], false, 0x9ad8ff, true);
      case 'flyers': return this.flyers(e);
      case 'realmLife': return e.life ? this.crossRealm(e.life) : false;
      case 'realmScenery': {
        const cue = REALM_SCENERY[this.level]?.cue;
        return cue ? this.playRealmScenery(cue) : false;
      }
      case 'strike': {
        const p = this.pick(e.tag!); if (!p) return false;
        const broken = e.broken?.[p.id]; if (!broken || !this.scene.textures.exists(key(broken))) return false;
        p.done = true; p.busy = 9999;
        const top = p.img.getTopCenter();
        this.bolt(top.x!, top.y!, p.strip.sf);
        this.scene.time.delayedCall(90, () => {
          p.img.setTexture(key(broken)); p.id = broken;
          for (let i = 0; i < 22; i++) this.emit({ tex: 'fx_px', x: top.x! + rnd(-50, 50), y: top.y! + rnd(0, 160), vx: rnd(-260, 260), vy: rnd(-420, -60), grav: 1100, ms: 1500, w: rnd(6, 16), h: rnd(6, 16), s0: 1, s1: 0.6, a0: 1, a1: 0, tint: i % 3 ? 0x6a7080 : 0x9fe6ff, depth: p.img.depth + 1 });
          for (let i = 0; i < 6; i++) this.emit({ tex: 'fx_smoke', x: top.x! + rnd(-30, 30), y: top.y! + 120, vx: rnd(-20, 20), vy: rnd(-70, -30), grav: 0, ms: 2600, s0: 0.8, s1: 2.4, a0: 0.45, a1: 0, tint: 0x3a3e48, depth: p.img.depth + 0.5 });
          this.pulseRunes();
        });
        return true;
      }
      case 'pulse': {
        const p = this.pick(e.tag!); if (!p) return false;
        const ov = e.overlay?.[p.id]; if (!ov || !this.scene.textures.exists(key(ov))) return false;
        this.overlayPulse(p, ov, 2600); return true;
      }
      case 'gust': {
        this.gust = 1; this.host.sfx('wind' as SfxKind);
        for (let i = 0; i < 26; i++) this.emit({ tex: 'fx_flake', x: rnd(-100, 300) + this.scroll, y: rnd(620, 1000), vx: rnd(500, 900), vy: rnd(-80, 40), grav: 40, ms: 2200, s0: rnd(0.6, 1.2), s1: 0.4, a0: 0.8, a1: 0, tint: i % 2 ? 0xe8f0ff : 0x8a9a7a, depth: 9400 });
        return true;
      }
      case 'burst': return this.burst(e);
      case 'collapse': {
        const sx = rnd(300, GAME_W - 300), wx = this.screenToWorld(sx, 1), col = e.fx === 'gold' ? [0xe8e4d8, 0xd8c070] : [0x5a5652, 0x6a4a3a];
        for (let k = 0; k < 3; k++) this.scene.time.delayedCall(k * 160, () => { for (let i = 0; i < 10; i++) this.emit({ tex: 'fx_px', x: wx + rnd(-60, 60), y: rnd(120, 300), vx: rnd(-40, 40), vy: rnd(200, 420), grav: 1200, ms: 1300, w: rnd(6, 18), h: rnd(6, 18), s0: 1, s1: 0.7, a0: 1, a1: 0.4, tint: col[i % 2], depth: -40 }); });
        this.scene.time.delayedCall(700, () => { E.dust(wx, 770, 10, 160); if (e.fx === 'gold') for (let i = 0; i < 14; i++) this.emit({ tex: 'fx_px', x: wx + rnd(-90, 90), y: rnd(700, 770), vx: rnd(-30, 30), vy: rnd(-60, -10), grav: -10, ms: 2400, w: 4, h: 4, s0: 1, s1: 0.5, a0: 0.9, a1: 0, tint: 0xffe49a, add: true, depth: -39 }); });
        this.host.sfx('wall'); return true;
      }
      case 'giant': {
        const sx = rnd(400, GAME_W - 400), sf = 0.12; if (!this.scene.textures.exists(key('vv_giant_far'))) return false;
        const img = this.scene.add.image(this.screenToWorld(sx, sf), 720, key('vv_giant_far')).setOrigin(0.5, 1).setScrollFactor(sf, 0).setDepth(-106).setAlpha(0).setTint(this.L.haze.far).setScale(1.1);
        this.scene.tweens.add({ targets: img, alpha: 0.42, duration: 3800, yoyo: true, hold: 2600, ease: 'Sine.easeInOut', onComplete: () => img.destroy() });
        return true;
      }
      case 'ripple': this.ripples.push({ x: this.screenToWorld(rnd(200, GAME_W - 200), 0.9), y: rnd(420, 700), t: 0, col: this.level === 6 ? 0xd9c8ff : 0xb08aff }); this.host.sfx('voidTone'); return true;
      case 'fracture': {
        const sky = this.skies.find((k) => k.strip.tag === 'fracture'); if (!sky) return false;
        this.scene.tweens.add({ targets: sky, base: sky.base * 1.6, duration: 380, yoyo: true, hold: 500, ease: 'Quad.easeOut' });
        this.host.sfx('realityCrack'); return true;
      }
      case 'reassemble': {
        const cands = this.placed.filter((p) => p.strip.tag === e.tag && p.img.visible && p.busy <= 0).slice(0, 4); if (!cands.length) return false;
        for (const p of cands) { p.busy = 3.4; this.scene.tweens.add({ targets: p.img, x: p.baseX + rnd(-160, 160), y: p.baseY + rnd(-120, 60), rotation: rnd(-2, 2), duration: 1400, ease: 'Sine.easeOut', yoyo: true, hold: 400 }); }
        this.host.sfx('voidChime'); return true;
      }
      case 'chains': {
        const c = this.placed.filter((p) => p.strip.tag === 'chains' && p.img.visible); if (!c.length) return false;
        for (const p of c) { p.busy = 1.2; this.scene.tweens.add({ targets: p.img, rotation: rnd(-0.08, 0.08), y: p.baseY - 26, duration: 160, yoyo: true, repeat: 2 }); }
        this.host.sfx('chainRattle'); return true;
      }
      // ----------------------------------------------------------- 2.0 · historias
      case 'heli': {
        if (this.actors.some((a) => a.frames === HELICOPTER)) return false;
        const intro = !this.stats.events.heli && !this.leftAshStreet;
        const dir = intro || Math.random() < .5 ? -1 : 1;
        const sf = .35, speed = 245, y = intro ? 206 : rnd(194, 263);
        const entry = intro ? GAME_W - 115 : dir < 0 ? GAME_W + 200 : -200;
        const x = this.screenToWorld(entry, sf);
        const a = this.actor(HELICOPTER, x, y, {
          sf, vx: dir * speed, life: (GAME_W + 460) / speed, fps: 16,
          scale: 1.53, depth: -42, tint: 0xf4f7ff, flipX: dir < 0,
        });
        a.onUpdate = (q) => {
          q.img.y = y + Math.sin(q.t * 1.1) * 9;
          return true;
        };
        this.host.sfx('machinery'); return true;
      }
      case 'explosion': {
        const sx = rnd(200, GAME_W - 200), y = rnd(380, 560), x = this.screenToWorld(sx, 0.24);
        const glow = this.scene.add.image(x, y, 'fx_glow').setScrollFactor(0.24, 0).setDepth(-94).setBlendMode(Phaser.BlendModes.ADD).setTint(0xff9a40).setDisplaySize(900, 520).setAlpha(0.9);
        this.scene.tweens.add({ targets: glow, alpha: 0, duration: 1600, ease: 'Quad.easeOut', onComplete: () => glow.destroy() });
        for (let i = 0; i < 26; i++) this.emit({ tex: 'fx_px', x: this.scroll + sx, y, vx: rnd(-200, 200), vy: rnd(-320, -60), grav: 220, ms: 1600, w: rnd(4, 9), h: rnd(4, 9), s0: 1, s1: 0.2, a0: 1, a1: 0, tint: i % 2 ? 0xffd27a : 0xff5a12, add: true, depth: -93 });
        this.scene.time.delayedCall(500, () => this.host.sfx('distant')); return true;
      }
      case 'drag': {
        const dir = Math.random() < 0.5 ? 1 : -1, sf = 0.93, base = 748, x0 = this.screenToWorld(GAME_W / 2 + rnd(-300, 300), sf);
        const d = this.actor(['vv_demon_run_1', 'vv_demon_run_2'], x0, base, {
          sf, vx: dir * 145, life: 7.5, fps: 6, scale: .66,
          depth: this.actorDepth, flipX: dir < 0, backlight: true,
        });
        d.img.setOrigin(.5, .965);
        this.host.sfx('enemyHeavy'); return true;
      }
      case 'roofFight': {
        const roof = this.placed.find((p) => {
          const sx = p.img.x - this.scroll * p.strip.sf;
          return p.id === 'vv1_tower' && p.img.visible && sx > 265 && sx < GAME_W - 265;
        });
        if (!roof) return false;
        const frames = ['vv_demon_run_1', 'vv_demon_strike', 'vv_demon_run_2'];
        const top = roof.img.getTopCenter();
        for (const dir of [-1, 1]) {
          const a = this.actor(frames, top.x - dir * 30, Math.max(78, top.y + 26), {
            sf: roof.strip.sf, vx: 0, life: 4.4, fps: 3, scale: .24,
            depth: roof.img.depth + .03, tint: this.L.haze.far, flipX: dir < 0,
          });
          a.img.setOrigin(.5, .965);
          a.onUpdate = (q) => {
            q.img.x = q.x + dir * Math.sin(q.t * 3.9) * 13;
            return true;
          };
        }
        return true;
      }
      case 'avalanche': {
        const sf = 0.16, x = this.screenToWorld(rnd(200, GAME_W - 400), sf), y = rnd(380, 460);
        const a = this.actor(['vv2_snow_slide'], x, y, { sf, vx: 60, vy: 40, life: 7, scale: 0.6, depth: this.L.storyDepth ?? -104.5, alpha: 0, tint: 0xffffff });
        this.fadeLife(a, 0.8, 2, 0.85); this.scene.time.delayedCall(600, () => this.host.sfx('distant')); return true;
      }
      case 'giantWalk': {
        const dir = Math.random() < 0.5 ? 1 : -1, sf = 0.16, x = this.screenToWorld(dir > 0 ? -200 : GAME_W + 200, sf);
        const a = this.actor(['vv2_giant_1', 'vv2_giant_2'], x, 690, { sf, vx: dir * 38, life: 30, fps: 0.8, scale: 0.75, depth: (this.L.storyDepth ?? -104.5) - 0.3, flipX: dir < 0, tint: this.L.haze.far, alpha: 0 });
        this.fadeLife(a, 2, 3, 0.75); a.img.setOrigin(0.5, 0.994);
        let step = 0; const base = a.onUpdate!; a.onUpdate = (q, dt) => { base(q, dt); const s = Math.floor(q.t * 1.6); if (s !== step) { step = s; this.scene.cameras.main.shake(120, 0.0012); } return true; };
        this.host.sfx('templeRumble'); return true;
      }
      case 'rockfall': {
        const sf = 0.3, sx = rnd(300, GAME_W - 300), x = this.screenToWorld(sx, sf);
        const a = this.actor(['vv2_boulder'], x, 300, { sf, vx: rnd(-60, 60), vy: 0, life: 2.4, scale: 0.6, depth: this.L.storyDepth ?? -96, tint: this.L.haze.far });
        a.onUpdate = (q, dt) => { q.vy = (q.vy ?? 0) + 900 * dt; q.img.setRotation(q.img.rotation + dt * 4); if (q.y > 690) { this.emit({ tex: 'fx_smoke', x: this.scroll + (q.x - this.scroll * sf), y: 690, vx: 0, vy: -30, grav: 0, ms: 1800, s0: 0.6, s1: 2.4, a0: 0.4, a1: 0, tint: 0xc8d0dc, depth: -96 }); return false; } return true; };
        this.host.sfx('wall'); return true;
      }
      case 'templeCollapse': {
        const p = this.pick('temple'); if (!p) return false;
        p.busy = 9999; p.done = true; this.host.sfx('templeRumble');
        p.kids.forEach((k, i) => { const fall = k.def.id === 'vv3_tmpl_roof' ? 1 : 0; this.scene.tweens.add({ targets: k.img, y: k.img.y + 220 + i * 20, rotation: (i % 2 ? 1 : -1) * rnd(0.3, 1.3) * (fall ? 0.4 : 1), alpha: 0.1, delay: 300 + i * 180 + fall * 700, duration: 1800, ease: 'Quad.easeIn' }); });
        this.scene.time.delayedCall(1200, () => { const t = p.img.getTopCenter(); for (let i = 0; i < 6; i++) this.emit({ tex: 'fx_smoke', x: t.x! + rnd(-200, 200) * p.img.scaleX, y: t.y! - rnd(0, 60), vx: rnd(-10, 10), vy: rnd(-20, -6), grav: 0, ms: 5000, s0: 1, s1: 3, a0: 0.45, a1: 0, tint: 0xe8dcd0, depth: -104 }); });
        return true;
      }
      case 'statueShed': {
        const p = this.pick('colossus'); if (!p) return false;
        p.busy = 2.5; this.scene.tweens.add({ targets: p.img, x: p.img.x + 3, duration: 60, yoyo: true, repeat: 6 });
        const t = p.img.getTopCenter(), h = p.img.displayHeight;
        for (let i = 0; i < 18; i++) this.emit({ tex: 'fx_px', x: t.x! + rnd(-60, 60) * p.img.scaleX, y: t.y! + rnd(0.1, 0.5) * h, vx: rnd(-40, 40), vy: rnd(20, 120), grav: 500, ms: 2400, w: rnd(5, 12), h: rnd(5, 12), s0: 1, s1: 0.6, a0: 1, a1: 0, tint: i % 2 ? 0xe8e0d0 : 0xb0a898, depth: p.img.depth + 0.1 });
        this.host.sfx('wall'); return true;
      }
      case 'armyClash': {
        const c = this.placed.filter((p) => p.strip.anim === 'army' && p.img.visible && p.img.alpha > .1); if (!c.length) return false;
        for (const p of c) { const t = p.img.getCenter(); for (let i = 0; i < 20; i++) this.scene.time.delayedCall(i * 90, () => this.emit({ tex: 'fx_px', x: t.x! + rnd(-200, 200) * p.img.scaleX, y: t.y! + rnd(-30, 20), vx: 0, vy: rnd(-30, 0), grav: 0, ms: 350, w: 5, h: 5, s0: 1, s1: 0, a0: 1, a1: 0, tint: 0xffffff, add: true, depth: p.img.depth + 0.1 })); }
        this.host.sfx('distant'); return true;
      }
      case 'archFall': {
        const sf = 0.18, id = Math.random() < 0.5 ? 'vv3_floating_temple_a' : 'vv3_floating_temple_b'; if (!this.scene.textures.exists(key(id))) return false;
        const a = this.actor([id], this.screenToWorld(rnd(300, GAME_W - 300), sf), rnd(220, 320), { sf, vx: rnd(-20, 20), vy: 30, life: 9, scale: 0.5, depth: -105.5, tint: this.L.haze.far, alpha: 0.8 });
        a.onUpdate = (q, dt) => { q.vy = (q.vy ?? 0) + 18 * dt; q.img.setRotation(q.img.rotation + dt * 0.05).setAlpha(0.8 * clamp01((q.life - q.t) / 3)); return true; };
        return true;
      }
      case 'strain': {
        const p = this.pick('giant'); if (!p) return false;
        p.busy = 2.2; this.scene.tweens.add({ targets: p.img, y: p.baseY - 30, scaleX: p.img.scaleX * 1.03, duration: 500, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' });
        this.scene.cameras.main.shake(400, 0.0018); this.host.sfx('chainRattle'); this.scene.time.delayedCall(300, () => this.host.sfx('herculesRoar')); return true;
      }
      case 'souls': {
        const n = Math.round(rnd(2, 4));
        for (let i = 0; i < n; i++) {
          const x = this.screenToWorld(rnd(200, GAME_W - 200), 0.95);
          const a = this.actor(['vv4_soul'], x, 770, { sf: 0.95, vx: rnd(-10, 10), vy: -rnd(40, 70), life: 5, scale: 0.8, depth: this.actorDepth, add: true, fill: 0x9ad8ff, alpha: 0 });
          a.onUpdate = (q) => { const k = q.t / q.life; q.img.setAlpha(0.6 * Math.sin(Math.PI * k)); if (k > 0.55) q.vy = 140; return true; }; // algo las arrastra de vuelta
        }
        this.host.sfx('voidBreath'); return true;
      }
      case 'volcanoCrumble': {
        const p = this.pick('volcano'); if (!p) return false;
        p.busy = 4; const t = p.img.getTopCenter();
        for (let k = 0; k < 14; k++) this.scene.time.delayedCall(k * 80, () => this.emit({ tex: 'fx_px', x: t.x! + rnd(-60, 60), y: t.y! + rnd(0, 60), vx: rnd(-90, 90), vy: rnd(-60, 40), grav: 260, ms: 3000, w: rnd(8, 16), h: rnd(8, 16), s0: 1, s1: 0.5, a0: 1, a1: 0, tint: k % 2 ? 0x3a2020 : 0xff6a1a, depth: -104 }));
        this.scene.tweens.add({ targets: p.img, y: p.baseY + 14, duration: 1800, ease: 'Quad.easeIn' });
        this.host.sfx('infernalRumble'); return true;
      }
      case 'door': {
        const sf = 0.9, x = this.screenToWorld(rnd(300, GAME_W - 300), sf), y = rnd(560, 700);
        const d = this.actor(['vv5_door'], x, y, { sf, vx: 0, life: 6, scale: 0.8, depth: -5.9, tint: this.L.haze.mid, alpha: 0 });
        d.img.setOrigin(0.5, 0.99);
        const light = this.actor(['vv5_door_light'], x, y, { sf, vx: 0, life: 6, scale: 0.8, depth: -5.88, add: true, alpha: 0, tint: 0xffffff });
        light.img.setOrigin(0.5, 0.99);
        d.onUpdate = (q) => { const k = q.t; q.img.setAlpha(clamp01(k / 0.8) * clamp01((5 - k) / 0.6)).setScale(0.8 * (k > 4.4 ? Math.max(0.05, 1 - (k - 4.4) / 0.6) : 1), 0.8); light.img.setAlpha(k > 1.4 && k < 4.6 ? 0.9 * Math.sin(Math.PI * (k - 1.4) / 3.2) : 0).setScale(q.img.scaleX, 0.8); return true; };
        this.scene.time.delayedCall(1400, () => this.host.sfx('voidChime')); return true;
      }
      case 'walkers': {
        const p = this.pick('inverted'); if (!p) return false;
        const sf = p.strip.sf, b = p.img.getBottomCenter(), y = (b.y ?? 0) - 2;
        for (let i = 0; i < 2; i++) { const dir = i ? -1 : 1, x = (b.x ?? 0) - dir * 180 * p.img.scaleX; const a = this.actor(['vv_npc_run_1', 'vv_npc_run_2', 'vv_npc_run_3'], x + this.scroll * 0, y, { sf, sfy: 0, vx: dir * 30, life: 10, fps: 4, scale: 0.35 * p.img.scaleX, depth: p.img.depth + 0.01, flipX: dir < 0, flipY: true, tint: 0x8a7ab0 }); a.img.setOrigin(0.5, 0.965); this.fadeLife(a, 1, 1.5, 0.9); }
        return true;
      }
      case 'warp': {
        const far = this.placed.filter((p) => p.strip.band === 'far' && p.img.visible); if (!far.length) return false;
        for (const p of far) { p.busy = 2.4; this.scene.tweens.add({ targets: p.img, scaleX: p.img.scaleX * 1.12, scaleY: p.img.scaleY * 0.9, rotation: rnd(-0.12, 0.12), duration: 1100, yoyo: true, ease: 'Sine.easeInOut' }); }
        this.host.sfx('voidTone'); return true;
      }
      case 'starsVanish': { const live = this.stars.filter((s) => s.dying <= 0); for (let i = 0; i < 12 && live.length; i++) live.splice(Math.floor(Math.random() * live.length), 1)[0].dying = rnd(0.8, 1.6); return true; }
      case 'gods': {
        const ids = ['vv6_god_titan', 'vv6_god_thunder', 'vv6_god_sky', 'vv6_god_storm', 'vv6_god_sage'].filter((i) => this.scene.textures.exists(key(i))); if (!ids.length) return false;
        const id = ids[Math.floor(Math.random() * ids.length)], sf = 0.2;
        const a = this.actor([id], this.screenToWorld(rnd(300, GAME_W - 300), sf), 700, { sf, vx: 0, life: 6, scale: 1.1, depth: -7.85, add: true, alpha: 0, fill: 0xb8d8ff });
        a.img.setOrigin(0.5, 0.99); this.fadeLife(a, 1.5, 2, 0.47); this.host.sfx('divineHum'); return true;
      }
      case 'memory': {
        // Recuerdo de un protagonista: su propia figura (fotograma real del juego) brilla un instante en una grieta.
        const frames = this.scene.registry.get('frames') as Record<string, { tex: string }> | undefined;
        const ids = ['idle_1', 'soren_idle_1', 'luna_idle_01', 'azael_idle_01'].map((i) => frames?.[i]?.tex).filter((t): t is string => !!t && this.scene.textures.exists(t));
        if (!ids.length) return false;
        const tex = ids[Math.floor(Math.random() * ids.length)], sf = 0.5, x = this.screenToWorld(rnd(300, GAME_W - 300), sf), y = rnd(420, 600);
        const img = this.scene.add.image(x, y, tex).setScrollFactor(sf, 0).setDepth(-102).setTintFill(0xd9f0ff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setScale(0.45);
        this.scene.tweens.add({ targets: img, alpha: 0.6, duration: 1200, yoyo: true, hold: 1800, ease: 'Sine.easeInOut', onComplete: () => img.destroy() });
        this.ripples.push({ x: this.screenToWorld(x - this.scroll * sf, 0.9), y, t: 0, col: 0xd9f0ff });
        return true;
      }
      case 'window': return this.fractureWindow();
      case 'collision': {
        if (!this.scene.textures.exists(key('vv6_body_a'))) return false;
        const y = rnd(140, 260), cx = rnd(500, GAME_W - 500);
        const a = this.scene.add.image(cx - 500, y, key('vv6_body_a')).setScrollFactor(0).setDepth(-111).setScale(0.5).setAlpha(0.85);
        const b = this.scene.add.image(cx + 500, y + 30, key('vv6_body_b')).setScrollFactor(0).setDepth(-111).setScale(0.38).setAlpha(0.85);
        this.scene.tweens.add({ targets: a, x: cx - 40, duration: 5200, ease: 'Sine.easeIn' });
        this.scene.tweens.add({ targets: b, x: cx + 30, y, duration: 5200, ease: 'Sine.easeIn', onComplete: () => {
          const fl = this.scene.add.image(cx, y, 'fx_glow').setScrollFactor(0).setDepth(-110).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(700, 500).setTint(0xfff0e0);
          this.scene.tweens.add({ targets: fl, alpha: 0, duration: 2200, onComplete: () => fl.destroy() });
          for (let i = 0; i < 40; i++) { const ang = (i / 40) * Math.PI * 2; this.emit({ tex: 'fx_px', x: this.scroll + cx, y, vx: Math.cos(ang) * rnd(80, 260), vy: Math.sin(ang) * rnd(40, 160), grav: 0, ms: 3000, w: rnd(4, 9), h: rnd(4, 9), s0: 1, s1: 0.4, a0: 1, a1: 0, tint: i % 2 ? 0xd0e8ff : 0xffb070, add: true, depth: -110 }); }
          this.scene.tweens.add({ targets: [a, b], alpha: 0, scale: 0.2, duration: 1400, onComplete: () => { a.destroy(); b.destroy(); } });
          this.host.sfx('distant');
        } });
        return true;
      }
      case 'reorder': this.runeShift += 1 + Math.floor(Math.random() * 3); this.host.sfx('riftPulse'); return true;
    }
    return false;
  }

  /** Grieta con forma de esquirla que deja ver un escenario anterior (máscara) durante unos segundos. */
  private fractureWindow(): boolean {
    const ids = (WINDOW_IDS[this.level] ?? []).filter((i) => this.scene.textures.exists(key(i))); if (!ids.length) return false;
    const id = ids[Math.floor(Math.random() * ids.length)], cx = rnd(400, GAME_W - 400), cy = rnd(260, 460), R = rnd(170, 240);
    const pts: Phaser.Math.Vector2[] = []; for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + rnd(-0.2, 0.2); pts.push(new Phaser.Math.Vector2(cx + Math.cos(a) * R * rnd(0.7, 1.1), cy + Math.sin(a) * R * rnd(0.7, 1.1))); }
    const shape = this.scene.make.graphics({}, false); shape.fillStyle(0xffffff).fillPoints(pts, true);
    const bg = this.scene.add.rectangle(cx, cy, R * 2.4, R * 2.4, this.level === 6 ? 0x2a2240 : 0x000000).setScrollFactor(0).setDepth(-101.1).setAlpha(0);
    const a = BY_ID.get(id)!, img = this.scene.add.image(cx, cy + R * 0.6, key(id)).setScrollFactor(0).setDepth(-101).setOrigin(0.5, a.pivot[1] / a.canvas[1]).setScale(Math.min(1, (R * 2.2) / a.canvas[0])).setAlpha(0);
    const mask = shape.createGeometryMask(); bg.setMask(mask); img.setMask(mask);
    const edge = this.scene.add.graphics().setScrollFactor(0).setDepth(-100.9).setAlpha(0); edge.lineStyle(5, 0xffffff, 1).strokePoints(pts, true).lineStyle(14, 0xc9b2ff, 0.4).strokePoints(pts, true);
    this.scene.tweens.add({ targets: [bg, img, edge], alpha: 0.85, duration: 700, yoyo: true, hold: 2600, ease: 'Sine.easeInOut', onComplete: () => { bg.destroy(); img.destroy(); edge.destroy(); shape.destroy(); } });
    this.host.sfx('realityCrack'); return true;
  }

  /** Una única evacuación, en la acera de la primera calle. */
  private streetRunners(): boolean {
    if (this.civiliansRan || this.leftAshStreet) return false;
    this.civiliansRan = true;
    STREET_RUNS.forEach((frames, i) => {
      const x = this.screenToWorld(GAME_W * (.25 + i * .10), 1);
      if (x >= ASH_STREET_END) return;
      const art = BY_ID.get(frames[0])!;
      const a = this.actor(frames, x, 752 + i * 7, {
        sf: 1, vx: 277 + i * 25, life: 5.8, fps: 10 + i,
        scale: 1.06 - i * .045, depth: this.actorDepth, tint: 0xe5e8ee,
      });
      a.t = i * .14;
      a.img.setOrigin(art.pivot[0] / art.canvas[0], art.pivot[1] / art.canvas[1]);
      a.onUpdate = (q) => !this.leftAshStreet && q.x < ASH_STREET_END;
    });
    return true;
  }

  /** Personas (y a veces un demonio cazador) que cruzan por detrás de la banda de juego. */
  private runners(count: [number, number], hunt: boolean, tint?: number, ghost = false): boolean {
    const n = Math.round(rnd(count[0], count[1])), dir = Math.random() < 0.5 ? 1 : -1, sf = 0.93, base = 748 + rnd(-6, 10), S = 0.62;
    const startSx = dir > 0 ? -120 : GAME_W + 120;
    const col = tint ?? this.L.actorTint;
    const mk = (frames: string[], delay: number, speed: number, life: number, scale = S) => {
      const x0 = this.screenToWorld(startSx - dir * delay * speed, sf);
      const img = this.scene.add.image(x0, base, key(frames[0])).setOrigin(0.5, 0.965).setScale(scale * (dir > 0 ? 1 : -1), scale).setScrollFactor(sf, 1).setDepth(this.actorDepth).setTint(col).setAlpha(ghost ? 0.5 : 0.92);
      if (ghost) img.setTintFill(col).setAlpha(0.32).setBlendMode(Phaser.BlendModes.ADD);
      const back = this.L.backlight;
      const glow = back && !ghost ? this.scene.add.image(x0, base - 70 * scale / S, 'fx_glow').setScrollFactor(sf, 1).setDepth(this.actorDepth - 0.05).setDisplaySize(240 * scale / S, 180 * scale / S).setTint(back).setAlpha(0.3).setBlendMode(Phaser.BlendModes.ADD) : undefined;
      const a: Actor = { img, glow, frames, x: x0, y: base, vx: dir * speed, t: Math.random(), fps: 9, life, sf };
      this.actors.push(a); return a;
    };
    const run = ['vv_npc_run_1', 'vv_npc_run_2', 'vv_npc_run_3'];
    const life = (GAME_W + 500) / 260 + 1;
    for (let i = 0; i < n; i++) mk(run, i * 0.55, 250 + rnd(-20, 30), life);
    if (hunt && !ghost) {
      const victim = mk(run, n * 0.55 + 0.3, 235, life);
      const demon = mk(['vv_demon_run_1', 'vv_demon_run_2'], n * 0.55 + 1.3, 300, life + 3, S * 1.05);
      let state = 0;
      victim.onUpdate = (a) => { const sx = a.x - this.scroll * sf; if (state === 0 && ((dir > 0 && sx > GAME_W * 0.55) || (dir < 0 && sx < GAME_W * 0.45))) { state = 1; a.vx = 0; a.frames = ['vv_npc_down']; a.img.setTexture(key('vv_npc_down')); } return true; };
      demon.onUpdate = (a) => {
        if (state === 1 && Math.abs(a.x - victim.x) < 70) { state = 2; a.vx = 0; a.frames = ['vv_demon_strike']; a.fps = 0; this.host.sfx('enemyPounce'); this.scene.time.delayedCall(1300, () => { state = 3; a.frames = ['vv_demon_run_1', 'vv_demon_run_2']; a.fps = 9; a.vx = dir * 320; }); }
        return true;
      };
    }
    return true;
  }

  private crossRealm(id: RealmLifeId): boolean {
    const spec: RealmLifeSpec = REALM_LIFE[id];
    const frames = REALM_LIFE_FRAMES[id];
    const art = BY_ID.get(frames[0]);
    if (!art || art.level !== this.level || frames.some(frame => !this.scene.textures.exists(key(frame)))) return false;
    if (this.actors.some(a => a.frames === frames)) return false;
    const boss = this.host.boss?.();
    if (boss && !boss.defeated && !spec.glide) return false;

    const members = quality.level === 'low' ? Math.min(2, spec.members) : spec.members;
    const dir = (this.stats.events[id] ?? 0) % 2 === 0 ? -1 : 1;
    const inset = spec.entryInset ?? 200;
    const lead = dir < 0 ? GAME_W - inset : inset;
    for (let i = 0; i < members; i++) {
      const offset = i * spec.gap;
      const x = this.screenToWorld(lead - dir * offset, spec.parallax);
      const y = spec.y + (i % 2 === 0 ? i * spec.spread * .56 : -spec.spread);
      const speed = spec.speed * (1 + i * .024);
      const life = (GAME_W + offset + 475) / speed;
      const a = this.actor(frames, x, y, {
        sf: spec.parallax, vx: dir * speed, life, fps: spec.fps,
        depth: spec.depth + i * .008, tint: spec.tint, alpha: 0,
        scale: spec.scale * (1 - i * .075), flipX: dir < 0, flipY: spec.inverted && i === 1,
      });
      a.t = i * .087;
      a.img.setOrigin(art.pivot[0] / art.canvas[0], art.pivot[1] / art.canvas[1]);
      a.onUpdate = q => {
        const screenX = q.x - this.scroll * spec.parallax;
        if (dir * (screenX - GAME_W / 2) > GAME_W / 2 + 250) return false;
        const progress = clamp01((q.t - 1.05) / 1.05);
        const crossing = clamp01(q.t / q.life);
        const drift = spec.glide ? Math.sin(q.t * spec.glide[1] + i * 1.4) * spec.glide[0]
          : -Math.sin(progress * Math.PI) * (spec.bound ?? 0);
        q.img.setY(q.y + drift - (spec.rise ?? 0) * crossing);
        q.vx = dir * speed * (1 + (spec.surge ?? 0) * Math.sin(q.t * 3.8 + i * 1.9));
        q.img.setAlpha(spec.opacity * clamp01(q.t / .34) * clamp01((q.life - q.t) / .8));
        return true;
      };
    }
    return true;
  }

  private playRealmScenery(cue: RealmSceneryCue): boolean {
    const boss = this.host.boss?.();
    const anchor = this.pick('realm-scenery');
    if (!anchor || (boss && !boss.defeated)) return false;
    const low = quality.level === 'low';
    const onScreen = (p: Placed) => {
      const x = p.baseX - this.scroll * p.strip.sf;
      return p.strip.tag === 'realm-scenery' && p.img.visible && x >= 80 && x <= GAME_W - 80;
    };
    const props = cue.turn && !low ? this.placed.filter(p => p.busy <= 0 && onScreen(p)).slice(0, 2) : [anchor];
    for (const [i, p] of props.entries()) {
      p.busy = (cue.duration + i * 180) / 1000 + .08;
      if (cue.turn) this.scene.tweens.add({
        targets: p.img, y: p.baseY - cue.lift * (1 - i * .23),
        rotation: p.img.rotation + cue.turn * (i ? -1 : 1),
        ease: 'Sine.easeInOut', duration: cue.duration / 2, delay: i * 180, yoyo: true,
      });
    }
    this.host.sfx(cue.sound);
    if (cue.kind === 'lift') return true;

    const streams = low ? 4 : 8;
    const snow = cue.kind === 'snow';
    const water = cue.kind === 'water';
    for (let n = 0; n < streams; n++) this.scene.time.delayedCall(n * cue.duration / streams, () => {
      for (const p of props) {
        if (!p.img.active || !onScreen(p)) continue;
        const x = this.screenToWorld(p.img.x - this.scroll * p.strip.sf, 1);
        const y = p.img.y - p.img.displayHeight * (water ? .69 : .87);
        for (let j = 0; j < (low ? 2 : 4); j++) this.emit({
          tex: snow ? 'fx_flake' : 'fx_px', x: x + rnd(-27, 30), y: y + rnd(-8, 14),
          vx: snow ? rnd(112, 295) : water ? rnd(15, 108) * (p.img.flipX ? -1 : 1) : rnd(-34, 46),
          vy: snow ? rnd(0, 32) : water ? rnd(-88, -34) : rnd(-170, -93),
          grav: water ? 430 : snow ? 20 : -28, ms: water ? 780 : 1050,
          w: water ? rnd(2, 4) : rnd(4, 9), h: water ? rnd(4, 8) : rnd(4, 12),
          s0: 1, s1: .28, a0: snow ? .72 : .92, a1: 0,
          tint: snow ? 0xe4f0ff : water ? 0x9bd4ea : (j % 2 ? 0xff9043 : 0xffbe68),
          add: cue.kind === 'embers', depth: p.img.depth + .04,
        });
      }
    });
    return true;
  }

  private flyers(e: VEventDef): boolean {
    const n = Math.round(rnd(...(e.count ?? [2, 4]))), dir = Math.random() < 0.5 ? 1 : -1, birds = this.level === 3;
    const frames = birds ? ['vv_bird_1', 'vv_bird_2'] : ['vv_flyer_1', 'vv_flyer_2'], sf = birds ? 0.2 : 0.3, y0 = rnd(140, 380);
    for (let i = 0; i < n; i++) {
      const sx = (dir > 0 ? -160 : GAME_W + 160) - dir * i * rnd(40, 90), x = this.screenToWorld(sx, sf), y = y0 + rnd(-40, 40) + (i % 2) * 20;
      const img = this.scene.add.image(x, y, key(frames[0])).setScrollFactor(sf, 0).setDepth(-103).setScale((birds ? 0.9 : 0.5) * dir, birds ? 0.9 : 0.5).setTint(e.tint ?? this.L.actorTint).setAlpha(0.85);
      this.actors.push({ img, frames, x, y, vx: dir * rnd(160, 230), t: Math.random(), fps: birds ? 6 : 4, life: (GAME_W + 600) / 160, sf });
    }
    return true;
  }

  private burst(e: VEventDef): boolean {
    const E = this.host.effects;
    if (e.fx === 'fireColumn' || e.fx === 'void' || e.fx === 'energy') {
      const sx = rnd(250, GAME_W - 250), x = this.screenToWorld(sx, 0.95), y = 760;
      if (e.fx === 'fireColumn') { for (let k = 0; k < 8; k++) this.scene.time.delayedCall(k * 90, () => { for (let i = 0; i < 8; i++) this.emit({ tex: 'fx_px', x: x + rnd(-26, 26), y, vx: rnd(-40, 40), vy: rnd(-900, -600), grav: 300, ms: 1100, w: rnd(6, 12), h: rnd(10, 22), s0: 1, s1: 0.3, a0: 1, a1: 0, tint: i % 2 ? 0xffa040 : 0xff5a12, add: true, depth: -5.5 }); }); E.glow(x, 600, 260, 520, 0.55, -5.5); this.host.sfx('distantFire'); }
      else { const col = e.fx === 'void' ? 0xb08aff : 0x9ad8ff; for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; this.emit({ tex: 'fx_px', x, y: rnd(500, 650), vx: Math.cos(a) * rnd(160, 320), vy: Math.sin(a) * rnd(80, 200), grav: 0, ms: 1400, w: 5, h: 5, s0: 1, s1: 0.2, a0: 1, a1: 0, tint: col, add: true, depth: -5.5 }); } E.glow(x, 580, 300, 300, 0.5, -5.5); }
      return true;
    }
    const p = this.pick(e.tag ?? ''); if (!p) return false;
    const top = p.img.getTopCenter(), bot = p.img.getBottomCenter(), d = p.img.depth + 0.5;
    switch (e.fx) {
      case 'steam': for (let k = 0; k < 6; k++) this.scene.time.delayedCall(k * 120, () => this.emit({ tex: 'fx_smoke', x: (p.strip.tag === 'pipe' ? top.x! + 50 : bot.x!) + rnd(-14, 14), y: p.strip.tag === 'pipe' ? top.y! + 20 : bot.y! - 10, vx: rnd(-20, 20) + (p.strip.tag === 'pipe' ? 60 : 0), vy: rnd(-120, -70), grav: -10, ms: 2000, s0: 0.4, s1: 1.5, a0: 0.24, a1: 0, tint: 0xdbe8ee, depth: d })); this.host.sfx('steam'); p.busy = 2; return true;
      case 'fire': p.busy = 6; for (let k = 0; k < 30; k++) this.scene.time.delayedCall(k * 150, () => { this.flame(p, 1.6); if (k % 3 === 0) this.emit({ tex: 'fx_smoke', x: top.x! + rnd(-30, 30), y: top.y!, vx: rnd(-10, 20), vy: rnd(-60, -30), grav: 0, ms: 3000, s0: 0.8, s1: 2.6, a0: 0.35, a1: 0, tint: 0x2a242c, depth: d - 1 }); }); this.host.sfx('distantFire'); return true;
      case 'lamp': {
        p.busy = 9999; p.done = true; const ly = top.y! + 90 * p.img.scaleY, lx = p.img.flipX ? top.x! - 47 : top.x! + 47;
        for (let i = 0; i < 24; i++) this.emit({ tex: 'fx_px', x: lx, y: ly, vx: rnd(-260, 260), vy: rnd(-300, 60), grav: 900, ms: 900, w: 4, h: 4, s0: 1, s1: 0.4, a0: 1, a1: 0, tint: i % 2 ? 0xffe090 : 0xffa040, add: true, depth: d });
        E.glow(lx, ly, 260, 260, 0.9, d); this.host.sfx('glassBreak');
        if (this.scene.textures.exists(key('vv1_lamp_broken'))) p.img.setTexture(key('vv1_lamp_broken'));
        return true;
      }
      case 'gold': for (let i = 0; i < 20; i++) this.emit({ tex: 'fx_px', x: top.x! + rnd(-60, 60), y: top.y! + rnd(0, 300), vx: rnd(-20, 20), vy: rnd(-40, -10), grav: -8, ms: 3000, w: 4, h: 4, s0: 1, s1: 0.4, a0: 0.9, a1: 0, tint: i % 2 ? 0xffe49a : 0xfff0c0, add: true, depth: d }); return true;
      case 'eruption': {
        const cx = top.x!, cy = top.y! + 10; p.busy = 4;
        for (let k = 0; k < 10; k++) this.scene.time.delayedCall(k * 110, () => { for (let i = 0; i < 6; i++) this.emit({ tex: 'fx_px', x: cx + rnd(-30, 30), y: cy, vx: rnd(-160, 160), vy: rnd(-420, -220), grav: 380, ms: 1800, w: rnd(4, 8), h: rnd(4, 8), s0: 1, s1: 0.3, a0: 1, a1: 0, tint: i % 2 ? 0xffb040 : 0xff4a10, add: true, depth: -104 }); });
        for (let i = 0; i < 5; i++) this.emit({ tex: 'fx_smoke', x: cx + rnd(-30, 30), y: cy - 20, vx: rnd(-10, 10), vy: rnd(-50, -30), grav: 0, ms: 5000, s0: 1, s1: 3.5, a0: 0.5, a1: 0, tint: 0x2a1818, depth: -104.5 });
        this.host.sfx('infernalRumble'); return true;
      }
      case 'lava': {
        p.busy = 2.5; if (!p.overlay) p.overlay = this.scene.add.image(p.img.x, p.img.y, key('vv4_furnace_glow')).setOrigin(p.img.originX, p.img.originY).setScale(p.img.scaleX, p.img.scaleY).setScrollFactor(p.strip.sf, 1).setDepth(p.img.depth + 0.01).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD);
        this.scene.tweens.add({ targets: p.overlay, alpha: 1, duration: 300, yoyo: true, hold: 700 });
        const mouth = p.img.getBottomCenter(); for (let i = 0; i < 26; i++) this.emit({ tex: 'fx_px', x: mouth.x! + rnd(-40, 40), y: mouth.y! - 90, vx: rnd(-200, 200) * (p.img.flipX ? -1 : 1), vy: rnd(-260, -60), grav: 500, ms: 1200, w: 5, h: 5, s0: 1, s1: 0.2, a0: 1, a1: 0, tint: i % 2 ? 0xffb040 : 0xff5a12, add: true, depth: d });
        this.host.sfx('distantFire'); return true;
      }
    }
    return false;
  }

  private bolt(x: number, y: number, sf: number): void {
    const sx = x - this.scroll * sf, g = this.scene.add.graphics().setScrollFactor(0).setDepth(-5.4);
    let px = sx + rnd(-60, 60), py = -20; const pts: [number, number][] = [[px, py]];
    while (py < y) { py += rnd(40, 80); px += rnd(-40, 40) + (sx - px) * 0.25; pts.push([px, Math.min(py, y)]); }
    for (const [w, c, a] of [[14, 0x9fd8ff, 0.35], [5, 0xffffff, 1]] as [number, number, number][]) { g.lineStyle(w, c, a).beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const [a1, b1] of pts) g.lineTo(a1, b1); g.strokePath(); }
    this.scene.cameras.main.flash(140, 200, 220, 255, false);
    this.host.sfx('zeusLightning');
    this.scene.tweens.add({ targets: g, alpha: 0, duration: 420, delay: 120, onComplete: () => g.destroy() });
  }

  private pulseRunes(): void { for (const p of this.placed) if (p.strip.tag === 'rune' && p.img.visible) this.overlayPulse(p, 'vv2_runes_glow', 2000); }

  private overlayPulse(p: Placed, ov: string, ms: number): void {
    if (!this.scene.textures.exists(key(ov))) return;
    if (!p.overlay) p.overlay = this.scene.add.image(p.img.x, p.img.y, key(ov)).setOrigin(p.img.originX, p.img.originY).setScale(p.img.scaleX, p.img.scaleY).setFlipX(p.img.flipX).setScrollFactor(p.strip.sf, 1).setDepth(p.img.depth + 0.01).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD);
    p.overlay.setPosition(p.img.x, p.img.y);
    this.scene.tweens.add({ targets: p.overlay, alpha: 1, duration: ms * 0.3, yoyo: true, hold: ms * 0.3, ease: 'Sine.easeInOut' });
  }

  private flame(p: Placed, k = 1): void {
    const top = p.img.getTopCenter(), y = top.y! + (p.id === 'vv4_brazier' ? 22 : p.id === 'vv2_altar' ? 40 : 10) * p.img.scaleY;
    this.emit({ tex: 'fx_px', x: top.x! + rnd(-18, 18) * k, y, vx: rnd(-14, 14), vy: rnd(-160, -90) * k, grav: -40, ms: 700, w: rnd(6, 12), h: rnd(10, 18), s0: 1, s1: 0.2, a0: 1, a1: 0, tint: Math.random() < 0.5 ? 0xffb040 : 0xff6a1a, add: true, depth: p.img.depth + 0.4 });
  }

  /**
   * Baliza portátil sobre el poste izquierdo de la barricada policial. Antes el destello
   * rojo/azul se emitía a 60 px del borde superior del dibujo, donde no hay nada: flotaba
   * en el aire sobre la calle. Ahora nace de una lámpara dibujada y anclada al poste
   * (respeta escala, volteo y profundidad), con un halo pequeño que no tapa el combate.
   */
  private siren(p: Placed): void {
    const img = p.img;
    if (!img.visible || img.alpha < 0.2) { p.beacon?.setVisible(false); return; }
    if (!p.beacon) p.beacon = this.scene.add.image(0, 0, this.beaconTexture()).setOrigin(0.5, 1).setScrollFactor(img.scrollFactorX, img.scrollFactorY);
    const a = BY_ID.get(p.id)!, sx = img.scaleX * (img.flipX ? -1 : 1), sy = img.scaleY;
    const lx = img.x + (SIREN_POST[0] - a.pivot[0]) * sx, ly = img.y + (SIREN_POST[1] - a.pivot[1]) * sy;
    const phase = (this.t * 2.2 + p.ph) % 1, red = phase < 0.5, lit = (phase % 0.5) < 0.32;
    p.beacon.setPosition(lx, ly).setScale(Math.abs(img.scaleX)).setDepth(img.depth + 0.02).setVisible(true).setAlpha(img.alpha)
      .setTint(lit ? (red ? 0xff5a4a : 0x6a9aff) : 0x9a8f86);
    if (!lit || Math.random() > 0.55) return;
    const lensY = ly - 7 * sy;
    this.emit({ tex: 'fx_glow', x: lx, y: lensY, vx: 0, vy: 0, grav: 0, ms: 150, w: 54, h: 30, s0: 1, s1: 1.25, a0: 0.5, a1: 0, tint: red ? 0xff2a2a : 0x2a6aff, add: true, depth: img.depth + 0.5 });
    // reflejo tenue en el asfalto mojado, justo bajo la barricada
    if (Math.random() < 0.35) this.emit({ tex: 'fx_glow', x: lx + rnd(-10, 10), y: img.y + 4, vx: 0, vy: 0, grav: 0, ms: 180, w: 90, h: 14, s0: 1, s1: 1.1, a0: 0.18, a1: 0, tint: red ? 0xff2a2a : 0x2a6aff, add: true, depth: img.depth - 0.5 });
  }

  /** Textura de la baliza (carcasa oscura + domo traslúcido; el color lo pone el tinte). */
  private beaconTexture(): string {
    const k = 'vv_siren_beacon';
    if (this.scene.textures.exists(k)) return k;
    const g = this.scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x1a1714, 1).fillRoundedRect(1, 10, 14, 5, 1.5);           // base
    g.fillStyle(0x3a332c, 1).fillRect(2, 10, 12, 1);                         // canto iluminado de la base
    g.fillStyle(0xf2f2f2, 1).fillEllipse(8, 8, 11, 9);                       // domo (se tiñe)
    g.fillStyle(0xffffff, 1).fillEllipse(6, 6, 3, 2);                        // brillo especular
    g.lineStyle(1, 0x0c0b0e, 0.9).strokeEllipse(8, 8, 11, 9);
    g.generateTexture(k, 16, 16); g.destroy();
    return k;
  }

  /** Forzar un evento (QA). */
  trigger(kind: string): boolean {
    const expansion = expansionCues(this.level).find(cue => cue.id === kind);
    if (expansion) return this.fireExpansion(expansion);
    const isRealmCue = REALM_SCENERY[this.level]?.cue.id === kind;
    const e = this.L?.events.find(q => q.kind === kind || q.life === kind || (isRealmCue && q.kind === 'realmScenery'))
      ?? { kind: kind as VEventDef['kind'], every: [0, 0] as [number, number] };
    return this.fire(e);
  }
  /** QA: simular el jefe (fase/vida/victoria) para ver la reacción del entorno. */
  qaBoss(b: BossState | null): void { this.host.boss = () => b; }

  state(): object { return { level: this.level, placed: this.stats.placed, actors: this.actors.length, events: this.stats.events, reactions: this.stats.reactions, progress: Math.round(this.progress * 100) / 100, breakK: Math.round(this.breakK * 100) / 100, rebuilt: this.rebuilt, skies: this.skies.length, flows: this.flows.length,
    streetLife: this.streetLife?.state(),
    expansion: { sector: sectorAt(this.level,this.progress), mood:this.mood, placed:this.expansionProps.size,
      visible:[...this.expansionProps.values()].filter(p => p.img.visible).length, pool:this.actorPool.length,
      textures:EXPANSION_ASSETS.filter(a => a.level === this.level && !ALIASES[a.id] && this.scene.textures.exists(key(a.id))).length } }; }

  destroy(): void {
    this.streetLife?.destroy();
    for (const p of this.placed) { p.img.destroy(); p.overlay?.destroy(); p.evo?.destroy(); for (const k of p.kids) k.img.destroy(); }
    for (const k of [...this.skies, ...this.flows]) k.ts.destroy();
    for (const a of this.actors) { a.img.destroy(); a.glow?.destroy(); }
    for (const img of this.actorPool) img.destroy();
    this.actorPool = [];
    this.expansionProps.clear();
    for (const a of [...EXPANSION_ASSETS, ...REALM_LIFE_ART]) {
      if (a.level === this.level && !ALIASES[a.id] && this.scene.textures.exists(key(a.id))) this.scene.textures.remove(key(a.id));
    }
    for (const r of this.rays) r.destroy();
    this.g.destroy(); this.placed = []; this.skies = []; this.flows = []; this.actors = []; this.rays = [];
  }
}
export const GAME_HEIGHT = GAME_H;
