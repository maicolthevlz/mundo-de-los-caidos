import Phaser from 'phaser';
import type { Blocker, Fighter, WorldCtx } from '../core/Fighter';
import { session } from '../flow/session';
import { loadout } from '../progression/loadout';
import { artKey } from './art/provisional';
import { showCampaignState, stateKey } from './art/loader';
import { Mechanism } from './Mechanism';
import { AvalancheRun } from './AvalancheRun';
import { BeastFight } from './BeastFight';
import { ElevatorRide, type ElevatorHost } from './ElevatorRide';
import { LavaAscent } from './LavaAscent';
import type { AmbushDef, CameraZone, CampaignSection, GateDef, PitDef, PlatformDef, PuzzleDef, PuzzleEffect } from './types';

/** Cota que devuelve el suelo dentro de un foso: muy por debajo, para que la caída sea larga y visible. */
const PIT_FLOOR = -2400;
/** Altura absoluta (bajo el suelo) a la que una caída en foso cuenta como perdida. */
const PIT_LOSS = -170;
/** Tolerancia de escalón al buscar la superficie bajo los pies. */
const STEP = 14;

export interface LivePlatform { def: PlatformDef; x: number; y0: number; y1: number; top: number; active: boolean; blocker: Blocker | null; rails: Blocker[]; railImgs: Phaser.GameObjects.Image[]; standT: number; goneT: number; sunk: number; iceHp: number; loadT: number;
  topImg: Phaser.GameObjects.TileSprite; front: Phaser.GameObjects.TileSprite; topKey: string; frontKey: string; shade: Phaser.GameObjects.Ellipse | null; t: number; riseT: number }
interface LivePit { def: PitDef; water: Phaser.GameObjects.TileSprite | null; foam: Phaser.GameObjects.TileSprite | null; bed: Phaser.GameObjects.Graphics; drained: boolean; level: number }
interface LiveGate { def: GateDef; frame: Phaser.GameObjects.Image; panel: Phaser.GameObjects.Image; mask: Phaser.GameObjects.Graphics; open: boolean; blocker: Blocker | null }

interface Host extends Omit<ElevatorHost, 'player'> { player: () => Fighter; pickup: (id: import('../arcade/loot').PickupId, x: number, y: number) => void;
  hurtPlayer: (dmg: number) => void; checkpoint: (id: string) => void; hurt: (dmg: number, lethal: boolean) => void; encounterActive?: () => boolean; nextEncounterAt?: () => number }

/**
 * Operación Campaña Legendaria · capa jugable de un nivel: plataformas (estáticas, móviles, ocultas), fosos
 * (agua/vacío/lava con reaparición segura), compuertas, mecanismos y acertijos. Se monta por datos sobre
 * cualquier escena de nivel, expone `ctx.floorAt` y guarda los acertijos resueltos en el checkpoint.
 */
export class CampaignLayer {
  readonly platforms: LivePlatform[] = [];
  readonly pits: LivePit[] = [];
  readonly gates = new Map<string, LiveGate>();
  readonly mechanisms = new Map<string, Mechanism>();
  readonly solved = new Set<string>();
  /** Plataformas ocultas que un acertijo ya desbloqueó (se restauran al reiniciar un tramo). */
  readonly unlocked = new Set<string>();
  /** Plataformas de una secuencia que aún no ha empezado (o ya terminó): ninguna regla las muestra. */
  readonly dormant = new Set<string>();
  readonly elevators: ElevatorRide[] = [];
  readonly lavas: LavaAscent[] = [];
  readonly avalanches: AvalancheRun[] = [];
  readonly beasts: BeastFight[] = [];
  private readonly ambushes: AmbushDef[] = [];
  private readonly fired = new Set<string>();
  readonly camZones: CameraZone[] = [];
  private camZone: CameraZone | null = null;
  private camBounds: Phaser.Geom.Rectangle | null = null;
  private readonly puzzles: PuzzleDef[] = [];
  private progress = new Map<string, string[]>();
  private hints = new Map<string, Phaser.GameObjects.Image[]>();
  private safe = { x: 0, y: 0 };
  private lossT = 0;
  /** Registro de acontecimientos para QA (no afecta al juego). */
  readonly log: string[] = [];

  constructor(private host: Host, readonly sections: CampaignSection[]) {
    const s = host.scene;
    for (const sec of sections) {
      for (const p of sec.pits ?? []) this.pits.push(this.makePit(p));
      for (const p of sec.platforms ?? []) this.platforms.push(this.makePlatform(p));
      for (const g of sec.gates ?? []) this.gates.set(g.id, this.makeGate(g));
      for (const m of sec.mechanisms ?? []) {
        const on = m.on ? this.platforms.find((p) => p.def.id === m.on) : undefined;
        const mech = new Mechanism(host.ctx, m, on ? on.top : 0);
        mech.onToggle = (me) => this.onMechanism(me);
        this.mechanisms.set(m.id, mech); host.fighters.push(mech);
      }
      for (const z of sec.puzzles ?? []) {
        this.puzzles.push(z);
        if (z.hint) {
          const plate = s.add.image(z.hint.x, z.hint.y, artKey(z.hint.art)).setOrigin(0.5, 1).setDepth(z.hint.y - 2);
          const lamps = z.hint.lamps.map(([lx, ly]) => s.add.image(z.hint!.x - 130 + lx, z.hint!.y - 150 + ly, artKey('lamp_off')).setScale(0.62).setDepth(z.hint!.y - 1));
          this.hints.set(z.id, [plate, ...lamps]);
          if (z.hint.targets) { // diales objetivo sobre la losa (misma lectura que los diales del suelo)
            const g = s.add.graphics().setDepth(z.hint.y - 0.5); this.frostG.push(g);
            const defs = (sec.mechanisms ?? []).filter((m) => z.needs.includes(m.id)).sort((a, b) => z.needs.indexOf(a.id) - z.needs.indexOf(b.id));
            defs.forEach((m, i) => {
              // Cada dial va bajo el piloto de su pieza (mismo orden que la pista) y se encoge si hay muchas piezas.
              const n = m.positions ?? 2, t = m.target ?? n - 1, lamp = z.hint!.lamps[i] ?? [130, 46];
              const step = defs.length > 1 ? Math.abs((z.hint!.lamps[1]?.[0] ?? 202) - (z.hint!.lamps[0]?.[0] ?? 58)) : 120;
              const R = Math.max(12, Math.min(20, step / 2 - 6)), cx = z.hint!.x - 130 + lamp[0], cy = z.hint!.y - 150 + 86;
              g.fillStyle(0x0b0a08, 0.7).fillCircle(cx, cy, R + 2).lineStyle(3, 0xd4a93c, 0.9).strokeCircle(cx, cy, R);
              for (let j = 0; j < n; j++) { const b = (j / n) * Math.PI * 2 - Math.PI / 2; g.fillStyle(0x6a6250, 1).fillCircle(cx + Math.cos(b) * (R - 4), cy + Math.sin(b) * (R - 4), 2); }
              const a = (t / n) * Math.PI * 2 - Math.PI / 2, L = R - 3;
              g.lineStyle(4, 0xffd54a, 1).lineBetween(cx, cy, cx + Math.cos(a) * L, cy + Math.sin(a) * L);
              g.fillStyle(0xffd54a, 1).fillCircle(cx + Math.cos(a) * L, cy + Math.sin(a) * L, 4);
            });
          }
        }
      }
    }
    for (const sec of sections) this.camZones.push(...(sec.cameraZones ?? []));
    for (const sec of sections) this.ambushes.push(...(sec.ambushes ?? []));
    for (const p of this.platforms) if (p.def.ice?.thick) { p.topImg.setTint(0x8fb2d4); p.front.setTint(0x7d9fc2); } // grueso: más oscuro y legible
    this.frost();
    for (const sec of sections) for (const e of sec.elevators ?? []) this.elevators.push(new ElevatorRide(host, e, (session.campaignSolved ?? []).includes(e.id)));
    for (const sec of sections) for (const l of sec.lavaAscents ?? []) this.lavas.push(new LavaAscent(host, this, l, (session.campaignSolved ?? []).includes(l.id)));
    for (const sec of sections) for (const b of sec.beasts ?? []) this.beasts.push(new BeastFight(host, this, b, (session.campaignSolved ?? []).includes(b.id)));
    for (const sec of sections) for (const a of sec.avalanches ?? []) this.avalanches.push(new AvalancheRun(host, this, a, (session.campaignSolved ?? []).includes(a.id)));
    host.ctx.floorAt = (x, y, zAbs) => this.floorAt(x, y, zAbs);
    host.ctx.campaignNav = {
      surfaces: () => this.platforms.filter((p) => p.active && p.riseT <= 0).map((p) => ({ id: p.def.id, x0: p.x, x1: p.x + p.def.w, y0: p.y0, y1: p.y1, top: p.top })),
      floorAt: (x, y, z) => this.floorAt(x, y, z),
      shake: (sf) => this.shake(sf.id),
    };
    // Restauración de checkpoint: los acertijos ya resueltos se aplican sin animación (nunca se repiten).
    for (const id of session.campaignSolved ?? []) {
      const z = this.puzzles.find((p) => p.id === id);
      if (z) this.solve(z, false);
    }
  }

  // ------------------------------------------------------------------ suelo
  floorAt(x: number, y: number, zAbs: number): number {
    let best = -Infinity;
    for (const p of this.platforms) {
      if (!p.active || x < p.x || x > p.x + p.def.w || y < p.y0 || y > p.y1) continue;
      if (p.top <= zAbs + STEP && p.top > best) best = p.top;
    }
    if (best > -Infinity) return Math.max(best, this.groundAt(x, y));
    return this.groundAt(x, y);
  }
  private groundAt(x: number, y: number): number {
    for (const p of this.pits) if (!p.def.off && x > p.def.x0 && x < p.def.x1 && y > p.def.y0 && y < p.def.y1) return PIT_FLOOR;
    return 0;
  }

  // ------------------------------------------------------------------ construcción
  private makePlatform(d: PlatformDef): LivePlatform {
    const s = this.host.scene, depth = d.y1 - d.y0, thick = d.floating ? d.thick ?? 44 : d.top;
    const topKey = artKey(`plat_top_${d.material}`), frontKey = artKey(`plat_front_${d.material}`);
    const topImg = s.add.tileSprite(d.x, d.y0 - d.top, d.w, depth, topKey).setOrigin(0, 0);
    const front = s.add.tileSprite(d.x, d.y1 - d.top, d.w, Math.max(8, thick), frontKey).setOrigin(0, 0);
    topImg.tileScaleY = depth / 128;
    if (d.material === 'obsidian') {
      topImg.tilePositionX = front.tilePositionX = d.x % 256;
    }
    const shade = d.floating ? s.add.ellipse(d.x + d.w / 2, (d.y0 + d.y1) / 2, d.w * 0.92, depth * 0.8, 0x000000, 0.28) : null;
    const railImgs = (d.rail === 'both' ? ['left', 'right'] : d.rail ? [d.rail] : []).flatMap((side) => [d.y0 + 10, (d.y0 + d.y1) / 2, d.y1 - 6].map((ry) => s.add.image(side === 'left' ? d.x + 6 : d.x + d.w - 6, ry - d.top, artKey('rail_iron')).setOrigin(0.5, 146 / 150).setDepth(ry - 1)));
    const lp: LivePlatform = { def: d, x: d.x, y0: d.y0, y1: d.y1, top: d.top, active: !d.hidden, blocker: null, rails: [], railImgs, standT: 0, goneT: 0, sunk: 0, iceHp: d.ice?.hp ?? 0, loadT: 0, topImg, front, topKey, frontKey, shade, t: 0, riseT: d.hidden ? -1 : 0 };
    if (d.hidden) { lp.top = d.top - (d.rise ?? 90); this.setVisible(lp, false); }
    this.place(lp);
    if (lp.active) this.syncBlocker(lp);
    return lp;
  }
  private setVisible(p: LivePlatform, v: boolean): void { p.topImg.setVisible(v); p.front.setVisible(v); p.shade?.setVisible(v); }
  private place(p: LivePlatform): void {
    const d = p.def, thick = d.floating ? d.thick ?? 44 : Math.max(8, p.top);
    p.topImg.setPosition(p.x, p.y0 - p.top).setDepth(p.y0 - 3);
    p.front.setPosition(p.x, p.y1 - p.top).setDepth(p.y1 - 2);
    p.front.height = thick;
    // El frente se dibuja por delante de lo que está DETRÁS de la plataforma y por detrás de quien la pisa o está delante.
    p.shade?.setPosition(p.x + d.w / 2, (p.y0 + p.y1) / 2).setDepth(p.y0 - 4);
  }
  private syncBlocker(p: LivePlatform): void {
    const w = this.host.ctx.blockers;
    if (p.blocker) { const i = w.indexOf(p.blocker); if (i >= 0) w.splice(i, 1); p.blocker = null; }
    if (!p.active) return;
    const d = p.def;
    p.blocker = { ledge: true, x0: p.x + 18, x1: p.x + d.w - 18, y0: p.y0 + 6, y1: p.y1 - 6, h: p.top - 2, floor: d.floating ? p.top - (d.thick ?? 44) : undefined };
    w.push(p.blocker);
    for (const r of p.rails) { const i = w.indexOf(r); if (i >= 0) w.splice(i, 1); }
    p.rails = [];
    for (const side of d.rail === 'both' ? ['left', 'right'] : d.rail ? [d.rail] : []) {
      const rx = side === 'left' ? p.x - 6 : p.x + d.w + 6;
      p.rails.push({ x0: rx - 4, x1: rx + 4, y0: p.y0, y1: p.y1, h: p.top + 2000, floor: p.top - 12 });
    }
    w.push(...p.rails);
  }
  private makePit(d: PitDef): LivePit {
    const s = this.host.scene, w = d.x1 - d.x0, h = d.y1 - d.y0;
    const bed = s.add.graphics().setDepth(d.y0 - 6);
    if (d.kind === 'lava') return { def: d, water: null, foam: null, bed, drained: false, level: 1 }; // la lava la dibuja su secuencia
    if (d.kind === 'crevasse') { // grieta de hielo: fondo azul negro, paredes de hielo y labio nevado
      bed.fillGradientStyle(0x2a4a6a, 0x2a4a6a, 0x02060c, 0x02060c, 1).fillRect(d.x0, d.y0, w, h);
      for (let i = 0; i < 6; i++) bed.fillStyle(0x9fd4ff, 0.35).fillTriangle(d.x0 + (i + 0.2) * w / 6, d.y0 + 8, d.x0 + (i + 0.5) * w / 6, d.y0 + 40 + (i % 3) * 14, d.x0 + (i + 0.8) * w / 6, d.y0 + 8);
      for (const ex of [d.x0, d.x1]) { bed.fillStyle(0xbfe4ff, 0.9).fillRect(ex - 7, d.y0, 14, h); bed.fillStyle(0xffffff, 0.8).fillRect(ex - 7, d.y0, 4, h); }
      bed.fillStyle(0xf2f8ff, 1).fillRect(d.x0 - 12, d.y1 - 6, w + 24, 14);
      return { def: d, water: null, foam: null, bed, drained: false, level: 1 };
    }
    // Cauce: paredes interiores en perspectiva (oscuras) y labio frontal; el agua se dibuja encima.
    bed.fillStyle(0x0d1412, 1).fillRect(d.x0, d.y0, w, h);
    bed.fillGradientStyle(0x2b2f2a, 0x2b2f2a, 0x0b0f0d, 0x0b0f0d, 1).fillRect(d.x0, d.y0, w, 46);
    bed.fillStyle(0x45443f, 1).fillRect(d.x0 - 10, d.y1 - 4, w + 20, 14);
    bed.fillStyle(0xd6d3c8, 0.25).fillRect(d.x0 - 10, d.y1 - 4, w + 20, 3);
    for (const ex of [d.x0, d.x1]) { bed.fillStyle(0x34332f, 1).fillRect(ex - 6, d.y0, 12, h); bed.fillStyle(0xd6d3c8, 0.2).fillRect(ex - 6, d.y0, 3, h); }
    let water: Phaser.GameObjects.TileSprite | null = null, foam: Phaser.GameObjects.TileSprite | null = null;
    if (d.kind === 'water') {
      water = s.add.tileSprite(d.x0, d.y0 + 30, w, h - 30, artKey('water_sewer')).setOrigin(0, 0).setDepth(d.y0 - 5);
      foam = s.add.tileSprite(d.x0, d.y0 + 18, w, 40, artKey('water_foam')).setOrigin(0, 0).setDepth(d.y0 - 4);
    }
    return { def: d, water, foam, bed, drained: false, level: 1 };
  }
  private makeGate(d: GateDef): LiveGate {
    const s = this.host.scene;
    const frame = s.add.image(d.x, d.y, artKey('sluice_frame')).setOrigin(190 / 380, 630 / 640).setDepth(d.y - 14);
    const closedY = d.y - 10, openY = d.y - 520;
    const panel = s.add.image(d.x, d.start === 'open' ? openY : closedY, artKey('sluice_panel')).setOrigin(0.5, 1).setDepth(d.y - 15);
    // La hoja que sube se recorta dentro del hueco del marco (no asoma por encima de la viga).
    const mask = s.make.graphics({}, false).fillRect(d.x - 128, d.y - 540, 256, 530);
    panel.setMask(mask.createGeometryMask());
    const g: LiveGate = { def: d, frame, panel, mask, open: d.start === 'open', blocker: null };
    this.gateBlock(g);
    return g;
  }
  private gateBlock(g: LiveGate): void {
    const w = this.host.ctx.blockers;
    if (g.blocker) { const i = w.indexOf(g.blocker); if (i >= 0) w.splice(i, 1); g.blocker = null; }
    if (g.def.blocks && !g.open) { g.blocker = { x0: g.def.x - 70, x1: g.def.x + 70, y0: -1e4, y1: 1e4, h: 1e5 }; w.push(g.blocker); }
  }

  // ------------------------------------------------------------------ acertijos
  private onMechanism(m: Mechanism): void {
    this.log.push(`${m.def.id}:${m.on ? 'on' : 'off'}`);
    if (m.def.label) this.host.banner(m.def.kind === 'valve' || m.def.kind === 'lever' ? m.def.label + (m.on ? ' · ABIERTA' : ' · CERRADA') : m.def.label);
    for (const z of this.puzzles) {
      if (this.solved.has(z.id) || !z.needs.includes(m.def.id)) continue;
      if (z.ordered) {
        const seq = this.progress.get(z.id) ?? [];
        const expect = z.needs[seq.length];
        if (m.on && m.def.id === expect) seq.push(m.def.id);
        else if (m.on) { // fuera de orden: todo vuelve a cero con aviso visible (nunca queda bloqueado)
          for (const id of z.needs) this.mechanisms.get(id)?.set(false, true);
          seq.length = 0; this.host.ctx.sfx.play('tell'); this.log.push(`${z.id}:reinicio`);
        }
        this.progress.set(z.id, seq);
      }
      this.lampsFor(z);
      const ok = z.ordered ? (this.progress.get(z.id)?.length ?? 0) === z.needs.length : z.needs.every((id) => this.mechanisms.get(id)?.on);
      if (ok) this.solve(z, true);
    }
  }
  private lampsFor(z: PuzzleDef): void {
    const imgs = this.hints.get(z.id);
    if (!imgs) return;
    const n = this.solved.has(z.id) ? z.needs.length : z.needs.filter((id) => this.mechanisms.get(id)?.on).length;
    if (z.hint?.art === 'hint_counterweight') {
      const steps = this.solved.has(z.id) ? z.needs.length : this.progress.get(z.id)?.length ?? n;
      showCampaignState(imgs[0], z.hint.art, Math.min(2, steps));
    }
    imgs.slice(1).forEach((im, i) => im.setTexture(artKey(i < n ? 'lamp_on' : 'lamp_off')));
  }
  private solve(z: PuzzleDef, fx: boolean): void {
    if (this.solved.has(z.id)) return;
    this.solved.add(z.id);
    for (const id of z.needs) { const m = this.mechanisms.get(id); if (m && !m.on) m.set(true, false); }
    // Un acertijo resuelto se queda resuelto: sus mecanismos ya no se pueden revertir.
    for (const id of z.needs) { const m = this.mechanisms.get(id); if (m) m.canBeHit = () => false; }
    this.lampsFor(z);
    this.log.push(`${z.id}:resuelto`);
    const list = (session.campaignSolved ??= []);
    if (!list.includes(z.id)) list.push(z.id);
    for (const e of z.effects) this.apply(e, fx);
  }
  private apply(e: PuzzleEffect, fx: boolean): void {
    const s = this.host.scene;
    if ('gate' in e) {
      const g = this.gates.get(e.gate); if (!g) return;
      g.open = e.to === 'open';
      const y = g.open ? g.def.y - 520 : g.def.y - 10;
      if (fx) { s.tweens.add({ targets: g.panel, y, duration: 1600, ease: 'Sine.InOut' }); this.host.ctx.sfx.play('gateGroan'); } else g.panel.y = y;
      this.gateBlock(g);
    } else if ('drain' in e) {
      const p = this.pits.find((q) => q.def.id === e.drain); if (!p) return;
      p.drained = true;
      if (p.water && p.foam) {
        const h = p.def.y1 - p.def.y0;
        if (fx) { s.tweens.add({ targets: [p.water, p.foam], alpha: 0.18, duration: 2600 }); s.tweens.add({ targets: p.water, y: p.def.y0 + h * 0.62, height: h * 0.38, duration: 2600, ease: 'Sine.In' }); s.tweens.add({ targets: p.foam, y: p.def.y0 + h * 0.56, duration: 2600 }); }
        else { p.water.setAlpha(0.18).setPosition(p.def.x0, p.def.y0 + h * 0.62); p.water.height = h * 0.38; p.foam.setAlpha(0.18).setY(p.def.y0 + h * 0.56); }
      }
    } else if ('platform' in e) {
      const p = this.platforms.find((q) => q.def.id === e.platform); if (!p) return;
      this.unlocked.add(p.def.id);
      if (p.active) return;
      p.active = true; this.setVisible(p, true);
      if (fx) { p.riseT = 1; this.host.ctx.sfx.play('machinery'); }
      else { p.top = p.def.top; this.place(p); this.syncBlocker(p); }
    } else if ('banner' in e) { if (fx) this.host.banner(e.banner); }
    else if ('sfx' in e) { if (fx) this.host.ctx.sfx.play(e.sfx); }
    else if ('shake' in e) { if (fx) s.cameras.main.shake(300, 0.002 * e.shake); }
    else if ('reward' in e) {
      if (!fx) return; // la recompensa se entrega una vez; al reanudar un checkpoint ya se cobró
      if (e.reward.shards) { loadout.addShards(e.reward.shards); this.host.ctx.effects.damageText(e.reward.x, e.reward.y - 360, `+${e.reward.shards} ✦`, '#ffd966'); }
      if (e.reward.pickup) this.host.pickup(e.reward.pickup, e.reward.x, e.reward.y);
      this.host.ctx.sfx.play('secretFound'); this.host.banner('¡SECRETO ENCONTRADO!');
    } else if ('move' in e) {
      const p = this.platforms.find((q) => q.def.id === e.move); if (!p) return;
      const to = { x: p.def.x + (e.dx ?? 0), top: p.def.top + (e.dtop ?? 0) };
      (p.def as { x: number; top: number }).x = to.x; (p.def as { x: number; top: number }).top = to.top; // nueva posición de reposo (persistente)
      if (!fx) { p.x = to.x; p.top = to.top; this.place(p); this.syncBlocker(p); return; }
      const st = { x: p.x, top: p.top };
      s.tweens.add({ targets: st, x: to.x, top: to.top, duration: e.ms ?? 1600, ease: 'Sine.InOut', onUpdate: () => { p.x = st.x; p.top = st.top; this.place(p); this.syncBlocker(p); } });
      this.host.ctx.sfx.play('machinery');
    }
  }

  // ------------------------------------------------------------------ simulación
  /** Antes de mover a los luchadores: plataformas móviles y emergentes; arrastra a quien las pisa. */
  /** Reloj de la capa (ms de simulación). */
  private clock = 0;
  preTick(dtMs: number): void {
    this.clock += dtMs;
    for (const l of this.lavas) if (l.tick(dtMs)) { const list = (session.campaignSolved ??= []); if (!list.includes(l.def.id)) list.push(l.def.id); this.log.push(`${l.def.id}:resuelto`); }
    for (const b of this.beasts) if (b.tick(dtMs)) { const list = (session.campaignSolved ??= []); if (!list.includes(b.def.id)) list.push(b.def.id); this.log.push(`${b.def.id}:resuelto`); }
    for (const a of this.avalanches) if (a.tick(dtMs)) { const list = (session.campaignSolved ??= []); if (!list.includes(a.def.id)) list.push(a.def.id); this.log.push(`${a.def.id}:resuelto`); }
    for (const e of this.elevators) if (e.tick(dtMs)) { const list = (session.campaignSolved ??= []); if (!list.includes(e.def.id)) list.push(e.def.id); this.log.push(`${e.def.id}:resuelto`); }
    const kiba = this.host.player();
    for (const p of this.platforms) {
      if (!p.active) continue;
      const d = p.def;
      let nx = p.x, ny0 = p.y0, ntop = p.top;
      if (p.riseT > 0) { // emerge desde abajo hasta su cota
        ntop = Math.min(d.top, p.top + (d.rise ?? 90) * dtMs / 1400);
        if (ntop >= d.top) p.riseT = 0;
      } else if (d.motion) {
        p.t += dtMs;
        const k = Math.sin(((p.t + (d.motion.phase ?? 0)) / d.motion.period) * Math.PI * 2);
        nx = d.x + (d.motion.dx ?? 0) * k; ny0 = d.y0 + (d.motion.dy ?? 0) * k; ntop = d.top + (d.motion.dz ?? 0) * k;
      } else continue;
      const dx = nx - p.x, dy = ny0 - p.y0;
      const riding = kiba.z <= 0 && Math.abs(kiba.baseZ - p.top) < 4 && kiba.x >= p.x && kiba.x <= p.x + d.w && kiba.y >= p.y0 && kiba.y <= p.y1;
      p.x = nx; p.y0 = ny0; p.y1 = ny0 + (d.y1 - d.y0); p.top = ntop;
      if (riding) { kiba.x += dx; kiba.y += dy; kiba.prevX += dx; kiba.prevY += dy; }
      this.place(p); this.syncBlocker(p);
    }
    this.iceTick(dtMs);
    for (const p of this.platforms) { // intermitentes: ventanas temporales / suelo dimensional
      const b = p.def.blink; if (!b || this.dormant.has(p.def.id) || (p.def.hidden && !this.unlocked.has(p.def.id))) continue;
      const c = (this.clock + (b.phase ?? 0)) % (b.on + b.off), visible = c < b.on, warn = visible && c > b.on - 600;
      if (visible && !p.active) { this.show(p); }
      else if (!visible && p.active) { this.remove(p, false); }
      if (p.active) { const a = warn ? 0.35 + 0.65 * Math.abs(Math.sin(c / 70)) : 1; p.topImg.setAlpha(a); p.front.setAlpha(a); }
    }
    for (const p of this.platforms) { // plataformas que ceden bajo el peso (cadenas, losas sobre lava)
      if (!p.def.sink || !p.active || p.def.motion) continue;
      const on = kiba.z <= 0 && Math.abs(kiba.baseZ - p.top) < 4 && kiba.x >= p.x && kiba.x <= p.x + p.def.w && kiba.y >= p.y0 && kiba.y <= p.y1;
      const max = p.def.sinkMax ?? 90, prev = p.sunk;
      p.sunk = on ? Math.min(max, p.sunk + p.def.sink * dtMs / 1000) : Math.max(0, p.sunk - p.def.sink * 0.6 * dtMs / 1000);
      if (p.sunk !== prev) { p.top = p.def.top - p.sunk; this.place(p); this.syncBlocker(p); if (on && Math.random() < 0.05) this.host.ctx.sfx.play('chain'); }
    }
    for (const p of this.platforms) {
      if (!p.def.crumble) continue;
      if (!p.active) { if (p.def.respawn && p.goneT > 0 && (p.goneT -= dtMs) <= 0) this.show(p); continue; }
      const on = kiba.z <= 0 && Math.abs(kiba.baseZ - p.top) < 4 && kiba.x >= p.x && kiba.x <= p.x + p.def.w && kiba.y >= p.y0 && kiba.y <= p.y1;
      if (on || p.standT > 0) p.standT += dtMs;
      if (p.standT > 0) { const k = Math.min(1, p.standT / p.def.crumble); p.topImg.x = p.x + Math.sin(p.standT / 22) * 3 * k; p.front.x = p.topImg.x; }
      if (p.standT >= p.def.crumble) { this.remove(p, true); this.host.ctx.sfx.play('woodBreak'); p.standT = 0; p.goneT = p.def.respawn ?? 0; this.log.push(`desmorona:${p.def.id}`); }
    }
    for (const p of this.pits) {
      if (!p.water || !p.foam || p.drained) continue;
      const v = (p.def.flow ?? 60) * dtMs / 1000;
      p.water.tilePositionX -= v; p.foam.tilePositionX -= v * 1.6;
    }
  }

  /** Cámara vertical por zonas: anticipa hacia arriba al subir y hacia abajo al caer; fuera, la terrestre. */
  private camera(): void {
    const k = this.host.player(), cam = this.host.ctx.cam, main = this.host.scene.cameras.main;
    const z = this.camZones.find((c) => !c.off && k.x >= c.x0 && k.x <= c.x1) ?? null;
    if (z !== this.camZone) {
      if (z && !this.camBounds) { this.camBounds = new Phaser.Geom.Rectangle(main.getBounds().x, main.getBounds().y, main.getBounds().width, main.getBounds().height); main.setBounds(this.camBounds.x, z.minScrollY - 60, this.camBounds.width, this.camBounds.height - (z.minScrollY - 60 - this.camBounds.y)); }
      if (!z && this.camBounds) { main.setBounds(this.camBounds.x, this.camBounds.y, this.camBounds.width, this.camBounds.height); this.camBounds = null; cam.verticalTarget = null; }
      this.camZone = z; this.log.push(`camara:${z ? 'vertical' : 'terrestre'}`);
    }
    if (!z) return;
    const abs = k.z + k.baseZ, screenY = k.y - abs;
    const lead = z.lead ?? 360, falling = k.vz < -200 && k.z > 40;
    const want = screenY - (falling ? 420 : 520 + lead * 0.35); // protagonista en el tercio inferior: se ve lo que viene arriba
    cam.verticalTarget = Math.max(z.minScrollY, Math.min(cam.baseY, want));
  }

  /** Después de mover a los luchadores: caídas en fosos y última posición segura. */
  postTick(): void {
    this.camera();
    const k = this.host.player();
    for (const a of this.ambushes) if (!this.fired.has(a.id) && k.x >= a.x - 1500 && !k.dead) {
      if (this.host.enemiesReady?.(a.spawns.map(spawn => spawn.kind)) === false || k.x < a.x) continue;
      this.fired.add(a.id); this.log.push(`emboscada:${a.id}`);
      for (const sp of a.spawns) this.host.spawn(sp.kind, sp.x, sp.y, sp.entry);
    }
    if (this.lossT > 0) { this.lossT--; return; }
    const abs = k.z + k.baseZ;
    if (k.z <= 0 && k.baseZ >= 0 && !k.dead) { this.safe.x = k.x; this.safe.y = k.y; }
    if (abs > PIT_LOSS || k.dead) return;
    const pit = this.pits.find((p) => k.x > p.def.x0 - 40 && k.x < p.def.x1 + 40);
    this.log.push(`caida:${pit?.def.id ?? "?"}@${Math.round(k.x)},${Math.round(k.y)} z${Math.round(k.z)} b${Math.round(k.baseZ)} ${(k as unknown as {state?:string}).state ?? ""}`);
    const e = this.host.ctx.effects;
    e.dust(k.x, pit ? pit.def.y0 + 30 : k.y, 8, 90);
    this.host.ctx.sfx.play(pit?.def.kind === 'lava' ? 'explode' : 'steam');
    this.host.hurtPlayer(pit?.def.damage ?? 10);
    // Reaparece en el último punto pisado (lejos del borde para no volver a caer en bucle).
    const back = pit ? (this.safe.x < (pit.def.x0 + pit.def.x1) / 2 ? -90 : 90) : 0;
    k.x = k.prevX = this.safe.x + back; k.y = k.prevY = this.safe.y;
    // Si ese punto también es agua (lago con varios agujeros), a la orilla más cercana.
    if (pit && this.groundAt(k.x, k.y) === PIT_FLOOR && this.floorAt(k.x, k.y, 0) === PIT_FLOOR) { k.x = k.prevX = this.safe.x < (pit.def.x0 + pit.def.x1) / 2 ? pit.def.x0 - 80 : pit.def.x1 + 80; }
    k.z = k.prevZ = 0; k.vz = 0; k.vx = 0; k.vy = 0;
    k.baseZ = k.prevBaseZ = Math.max(0, this.floorAt(k.x, k.y, 1e4) === PIT_FLOOR ? 0 : this.floorAt(k.x, k.y, 1e4));
    k.invuln = Math.max(k.invuln, 90);
    this.lossT = 20;
  }

  // ------------------------------------------------------------------ API para secuencias (lava, colapsos…)
  platform(id: string): LivePlatform | undefined { return this.platforms.find((p) => p.def.id === id); }
  /** Muestra/activa una plataforma al instante (sin emerger). */
  show(p: LivePlatform): void { for (const m of this.mechanisms.values()) if (m.def.on === p.def.id) m.setShown(true);
    p.active = true; p.riseT = 0; p.top = p.def.top; p.x = p.def.x; p.y0 = p.def.y0; p.y1 = p.def.y1; p.goneT = 0; p.standT = 0; this.setVisible(p, true); this.skin(p, 'normal'); this.place(p); this.syncBlocker(p); }
  /** Retira una plataforma (con fragmentos si `fx`). */
  remove(p: LivePlatform, fx: boolean): void {
    for (const m of this.mechanisms.values()) if (m.def.on === p.def.id) m.setShown(false);
    if (!p.active) return;
    p.active = false; this.setVisible(p, false); this.syncBlocker(p);
    if (fx) { const e = this.host.ctx.effects; for (let i = 0; i < 4; i++) e.debris(p.x + p.def.w * (0.2 + i * 0.2), p.y1 - p.top, i % 2 ? 1 : -1, 2); e.dust(p.x + p.def.w / 2, p.y1 - p.top, 6, p.def.w * 0.5); }
  }
  /** Cambia la cota de una plataforma (hundimiento) arrastrando a quien la pisa. */
  setTop(p: LivePlatform, top: number): void { p.top = top; this.place(p); this.syncBlocker(p); }
  /** Piel de la plataforma según la fase de contacto con la lava. */
  skin(p: LivePlatform, st: 'normal' | 'hot' | 'cracked', heat = 0, hue = 0xff7a4a): void {
    const m = p.def.material, cracked = st === 'cracked';
    if (hue === 0xff7a4a && (cracked || (m === 'obsidian' && st === 'hot'))) {
      const state = cracked ? 'agrietada' : 'caliente';
      const top = stateKey('plat_top_obsidian_hot', state);
      const front = stateKey('plat_front_obsidian_hot', state);
      const textures = this.host.scene.textures;
      if (textures.exists(top) && textures.exists(front)) {
        this.setPlatformTextures(p, top, front);
        p.topImg.clearTint();
        p.front.clearTint();
        return;
      }
    }
    const top = artKey(cracked ? 'plat_top_obsidian_hot' : `plat_top_${m}`), front = artKey(cracked ? 'plat_front_obsidian_hot' : `plat_front_${m}`);
    this.setPlatformTextures(p, top, front);
    if (st === 'normal') { p.topImg.clearTint(); p.front.clearTint(); return; }
    const c = Phaser.Display.Color.Interpolate.ColorWithColor(Phaser.Display.Color.ValueToColor(0xffffff), Phaser.Display.Color.ValueToColor(hue), 100, Math.round(heat * 100));
    const tint = Phaser.Display.Color.GetColor(c.r, c.g, c.b);
    p.topImg.setTint(tint); p.front.setTint(tint);
  }

  private setPlatformTextures(p: LivePlatform, top: string, front: string): void {
    // TileSprite.texture es el lienzo interno que Phaser usa para repetir la imagen.
    if (p.topKey !== top) {
      p.topImg.setTexture(top);
      p.topKey = top;
    }
    if (p.frontKey !== front) {
      p.front.setTexture(front);
      p.frontKey = front;
    }
  }

  // ------------------------------------------------------------------ hielo
  /** Altura máxima de la fase aérea en curso de cada luchador (para detectar aterrizajes fuertes). */
  private airPeak = new WeakMap<Fighter, number>();
  private iceTick(dtMs: number): void {
    const fs = this.host.fighters, kiba = this.host.player();
    const landed = new Set<Fighter>();
    for (const f of fs) {
      if (f.z > 0) this.airPeak.set(f, Math.max(this.airPeak.get(f) ?? 0, f.z));
      else { if ((this.airPeak.get(f) ?? 0) > 90) landed.add(f); this.airPeak.delete(f); }
    }
    for (const p of this.platforms) {
      const ice = p.def.ice; if (!ice) continue;
      if (!p.active) { if (p.goneT > 0 && (p.goneT -= dtMs) <= 0) { this.show(p); p.iceHp = ice.hp; this.iceSkin(p); this.log.push(`recongela:${p.def.id}`); } continue; }
      if (ice.thick) continue;
      let heavyOn = false;
      for (const f of fs) {
        if (f.dead || f.team === 'neutral') continue;
        const on = Math.abs(f.baseZ - p.top) < 4 && f.x >= p.x && f.x <= p.x + p.def.w && f.y >= p.y0 && f.y <= p.y1;
        if (!on) continue;
        if (landed.has(f)) this.iceHit(p, f.x, f.y); // aterrizaje fuerte (caída > 90 px) de cualquiera, también enemigos lanzados
        if ((f as Fighter & { vnav?: { profile: { kind: string } } }).vnav?.profile.kind === 'heavy' && f.z <= 0) heavyOn = true;
      }
      if (heavyOn) { p.loadT += dtMs; if (p.loadT > 1500) { p.loadT = 0; this.iceHit(p, p.x + p.def.w / 2, (p.y0 + p.y1) / 2); } }
      const onP = kiba.z <= 0 && Math.abs(kiba.baseZ - p.top) < 4 && kiba.x >= p.x && kiba.x <= p.x + p.def.w && kiba.y >= p.y0 && kiba.y <= p.y1;
      if (p.iceHp <= 1 && onP) { p.standT += dtMs; p.topImg.x = p.x + Math.sin(p.standT / 30) * 2; if (p.standT > 1200) this.iceBreak(p); }
      else if (!onP) { p.standT = 0; p.topImg.x = p.x; }
    }
  }
  /**
   * Acabado del lago helado (solo visual): juntas de placa quebradas en vez de bordes rectos, nieve en las
   * orillas y brillo de escarcha. Una capa por fila de profundidad para no tapar a quien está delante.
   */
  private frostG: Phaser.GameObjects.Graphics[] = [];
  private frost(): void {
    const ice = this.platforms.filter((p) => p.def.ice);
    if (!ice.length) return;
    const s = this.host.scene, rows = [...new Set(ice.map((p) => p.def.y0))].sort((a, b) => a - b);
    let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const y0 of rows) {
      const g = s.add.graphics().setDepth(y0 - 2); this.frostG.push(g);
      for (const p of ice.filter((q) => q.def.y0 === y0)) {
        const { x, w } = p.def, y1 = p.def.y1;
        // juntas quebradas en los cuatro bordes (tapan el corte recto del tile)
        g.lineStyle(5, 0xeaf6ff, 0.85);
        const jag = (x0: number, ya: number, x1: number, yb: number) => { g.beginPath(); g.moveTo(x0, ya); const n = 6; for (let i = 1; i <= n; i++) g.lineTo(x0 + (x1 - x0) * i / n + (r() - 0.5) * 10, ya + (yb - ya) * i / n + (r() - 0.5) * 10); g.strokePath(); };
        jag(x, y0, x + w, y0); jag(x, y1, x + w, y1); jag(x, y0, x, y1); jag(x + w, y0, x + w, y1);
        g.lineStyle(2, 0x2b5876, 0.35); jag(x + 4, y0 + 4, x + w - 4, y0 + 6);
        for (let i = 0; i < 3; i++) g.fillStyle(0xffffff, 0.35 + r() * 0.3).fillEllipse(x + 15 + r() * (w - 30), y0 + 12 + r() * (y1 - y0 - 24), 20 + r() * 26, 3 + r() * 3); // escarcha
      }
    }
    // nieve en la orilla del fondo y en los extremos del lago
    for (const pit of this.pits) {
      if (!ice.some((p) => p.x < pit.def.x1 && p.x + p.def.w > pit.def.x0)) continue;
      const g = s.add.graphics().setDepth(pit.def.y0 - 1); this.frostG.push(g);
      for (let x = pit.def.x0 - 30; x < pit.def.x1 + 30; x += 34) g.fillStyle(0xf4fbff, 0.95).fillEllipse(x, pit.def.y0 + 22 + r() * 8, 60 + r() * 30, 22 + r() * 10);
      for (const ex of [pit.def.x0, pit.def.x1]) for (let y = pit.def.y0 + 30; y < pit.def.y1; y += 40) g.fillStyle(0xeef7ff, 0.9).fillEllipse(ex + (r() - 0.5) * 14, y, 34 + r() * 16, 44 + r() * 10);
    }
  }

  private iceHit(p: LivePlatform, x: number, y: number): void {
    if (!p.active || p.def.ice?.thick) return;
    p.iceHp--; this.host.ctx.sfx.play('glassBreak'); this.host.ctx.effects.dust(x, y - p.top, 4, 50);
    this.log.push(`hielo:${p.def.id}:${p.iceHp}`);
    if (p.iceHp <= 0) this.iceBreak(p); else this.iceSkin(p);
  }
  private iceBreak(p: LivePlatform): void {
    this.remove(p, true); p.goneT = p.def.ice?.refreeze ?? 9000; p.standT = 0;
    this.host.ctx.sfx.play('steam'); this.host.ctx.effects.dust(p.x + p.def.w / 2, p.y1 - 4, 10, p.def.w * 0.6);
    this.log.push(`rompe:${p.def.id}`);
  }
  private iceSkin(p: LivePlatform): void {
    const max = p.def.ice?.hp ?? 3, k = p.iceHp;
    const id = k >= max ? 'plat_top_ice' : k > 1 ? 'plat_top_ice_cracked' : 'plat_top_ice_fractured';
    const state = stateKey(id, k <= 1 ? 'fracturado' : max - k > 1 ? 'debilitado' : 'agrietado');
    const top = this.host.scene.textures.exists(state) ? state : artKey(id);
    this.setPlatformTextures(p, top, p.frontKey);
  }

  /** Sacudida visual de una plataforma (golpe de un pesado en su base). */
  shake(id: string): void {
    const p = this.platforms.find((q) => q.def.id === id); if (!p) return;
    const s = this.host.scene;
    for (const o of [p.topImg, p.front]) s.tweens.add({ targets: o, x: o.x + 7, duration: 45, yoyo: true, repeat: 3 });
    this.host.ctx.effects.dust(p.x + p.def.w / 2, p.y1 - p.top, 6, p.def.w * 0.4);
    this.log.push(`sacudida:${id}`);
  }

  /** Estado para QA y contratos. */
  state(): object {
    return {
      solved: [...this.solved],
      mechanisms: [...this.mechanisms.values()].map((m) => ({ id: m.def.id, on: m.on, x: m.x, y: m.y, z: m.baseZ })),
      platforms: this.platforms.map((p) => ({ id: p.def.id, active: p.active, x: Math.round(p.x), y0: Math.round(p.y0), y1: Math.round(p.y1), w: p.def.w, top: Math.round(p.top) })),
      pits: this.pits.map((p) => ({ id: p.def.id, off: !!p.def.off, drained: p.drained, x0: p.def.x0, x1: p.def.x1, y0: p.def.y0, y1: p.def.y1 })),
      gates: [...this.gates.values()].map((g) => ({ id: g.def.id, open: g.open })),
      elevators: this.elevators.map((e) => e.state()),
      lavas: this.lavas.map((l) => l.state()),
      avalanches: this.avalanches.map((a) => a.state()),
      beasts: this.beasts.map((b) => b.state()),
      log: this.log.slice(-200),
    };
  }

  destroy(): void {
    delete this.host.ctx.floorAt; delete this.host.ctx.campaignNav;
    if (this.camBounds) { this.host.scene.cameras.main.setBounds(this.camBounds.x, this.camBounds.y, this.camBounds.width, this.camBounds.height); this.host.ctx.cam.verticalTarget = null; }
    for (const p of this.platforms) { p.topImg.destroy(); p.front.destroy(); p.shade?.destroy(); for (const im of p.railImgs) im.destroy(); for (const r of p.rails) { const i = this.host.ctx.blockers.indexOf(r); if (i >= 0) this.host.ctx.blockers.splice(i, 1); } if (p.blocker) { const i = this.host.ctx.blockers.indexOf(p.blocker); if (i >= 0) this.host.ctx.blockers.splice(i, 1); } }
    for (const p of this.pits) { p.water?.destroy(); p.foam?.destroy(); p.bed.destroy(); }
    for (const g of this.frostG) g.destroy();
    for (const g of this.gates.values()) { g.frame.destroy(); g.panel.destroy(); g.mask.destroy(); }
    for (const l of this.hints.values()) for (const im of l) im.destroy();
    for (const e of this.elevators) e.destroy();
    for (const l of this.lavas) l.destroy();
    for (const a of this.avalanches) a.destroy();
    for (const b of this.beasts) b.destroy();
  }
}
