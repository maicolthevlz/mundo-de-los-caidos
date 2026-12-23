import type Phaser from 'phaser';
import humanArt from './ashStreetArt.json';
import { FLOOR, GAME_W } from '../../config/gameConfig';
import type { FrameDef } from '../../config/kibaFrames';
import { quality } from '../../config/quality';
import type { Effects } from '../../core/Effects';
import type { SfxKind } from '../../core/Sfx';
import { ASH_STREET_END } from '../envConfig';

const PEOPLE = ['tendero', 'mensajera', 'mecanico', 'enfermera', 'policia', 'swat'] as const;
type Person = typeof PEOPLE[number];
type Civilian = Exclude<Person, 'policia' | 'swat'>;
type Demon = 'demon' | 'stalker';
type Skin = Person | Demon;
type Role = 'civilian' | 'defender' | 'demon';
type Mode = 'run' | 'wait' | 'aim' | 'fire' | 'strike' | 'hit' | 'fall' | 'down';
type Direction = -1 | 1;
type Beat = 'evacuation' | 'patrol' | 'swat';
const humanFrames = new Map(humanArt.assets.map(({ id, pivot }) =>
  [id, { tex: id, pivotX: pivot[0], pivotY: pivot[1], scale: 1, pack: 'calle-viva' } as FrameDef]));
const personFrame = (skin: Person, index: number) => humanFrames.get('ash_street_' + skin + '_' + index)!;

export function preloadAshStreetLife(scene: Phaser.Scene): void {
  for (const { id, file } of humanArt.assets) {
    if (!scene.textures.exists(id)) scene.load.image(id, new URL(import.meta.env.BASE_URL + file, document.baseURI).href);
  }
}

interface DemonArt { run: readonly string[]; attack: readonly string[]; contact: number; hit: readonly string[]; death: readonly string[] }
const DEMONS: Record<Demon, DemonArt> = {
  demon: {
    run: ['demon_walk_1', 'demon_walk_2', 'demon_walk_3', 'demon_walk_4', 'demon_walk_5'],
    attack: ['demon_attack_1', 'demon_attack_2', 'demon_attack_3', 'demon_attack_4', 'demon_attack_5'],
    contact: .27,
    hit: ['demon_hit_1', 'demon_hit_2'],
    death: ['demon_death_1', 'demon_death_2', 'demon_death_3', 'demon_death_4'],
  },
  stalker: {
    run: ['stalker_v2_walk_1', 'stalker_v2_walk_2', 'stalker_v2_walk_3', 'stalker_v2_walk_4', 'stalker_v2_walk_5', 'stalker_v2_walk_6'],
    attack: ['stalker_v2_attack_1', 'stalker_v2_attack_2', 'stalker_v2_attack_3', 'stalker_v2_attack_4', 'stalker_v2_attack_5', 'stalker_v2_attack_6'],
    contact: .24,
    hit: ['stalker_v2_hit_1', 'stalker_v2_hit_2'],
    death: ['stalker_v2_death_1', 'stalker_v2_death_2', 'stalker_v2_death_3', 'stalker_v2_death_4'],
  },
};

interface UnitSpec {
  skin: Skin;
  role: Role;
  x: number;
  y: number;
  face: Direction;
  speed: number;
  scale: number;
  health: number;
  tint?: number;
  post?: number;
}

interface Unit extends UnitSpec {
  img: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
  mode: Mode;
  age: number;
  pose: number;
  lane: number;
  target?: Unit;
  witness?: Unit;
  checked?: boolean;
  shotIn: number;
  contact: boolean;
  occlusion?: number;
}

const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));
const move = (x: number, goal: number, step: number) => x + clamp(goal - x, -step, step);
const direction = (x: number): Direction => x < 0 ? -1 : 1;
const cel = (list: readonly string[], t: number, fps: number) => list[Math.min(list.length - 1, Math.floor(t * fps))];

export class AshStreetLife {
  private readonly frames: Record<string, FrameDef>;
  private readonly units: Unit[] = [];
  private readonly started = new Set<Beat>();
  private readonly previewSwat: boolean;
  private readonly swatOnThisRun: boolean;
  private elapsed = 0;
  private swatWait = 0;
  private exhausted = false;
  private scroll = 0;
  private readonly counts = { civiliansSpawned: 0, civilianDeaths: 0, policeDeaths: 0, swatDeaths: 0, demonDeaths: 0, patrolShots: 0, swatShots: 0, reactions: 0 };

  constructor(private readonly scene: Phaser.Scene, private readonly effects: Effects, private readonly sfx: (kind: SfxKind) => void) {
    this.frames = scene.registry.get('frames') as Record<string, FrameDef>;
    const query = new URLSearchParams(location.search);
    this.previewSwat = query.get('qa') === '1' && query.get('streetLife') === 'swat';
    this.swatOnThisRun = this.previewSwat || Math.random() < .38;
  }

  update(dt: number, scroll: number, playerX: number, playerY: number): void {
    this.elapsed += dt;
    this.scroll = scroll;
    if (playerX >= ASH_STREET_END + 80) this.exhausted = true;
    if (!this.exhausted) this.checkBeats(playerX, dt);
    for (let i = this.units.length - 1; i >= 0; i--) {
      const unit = this.units[i];
      this.step(unit, dt, playerX, playerY);
      if (unit.x < -180 || unit.x > ASH_STREET_END + 130 || (unit.mode === 'down' && unit.pose >= 5.4) ||
        (this.exhausted && unit.x < scroll - 150)) {
        unit.img.destroy();
        unit.shadow.destroy();
        this.units.splice(i, 1);
      } else {
        const inFront = unit.y > playerY + 4;
        const overlap = inFront ? clamp(1 - Math.abs(unit.x - playerX) / 130, 0, 1)
          * clamp(1 - (unit.y - playerY) / 140, 0, 1) : 0;
        unit.occlusion = move(unit.occlusion ?? 0, overlap, dt * 7);
        this.draw(unit);
      }
    }
  }

  private checkBeats(playerX: number, dt: number): void {
    if (!this.previewSwat && !this.started.has('evacuation') && this.elapsed >= .92 && playerX < 1450) {
      this.started.add('evacuation');
      this.evacuate();
    }
    if (!this.previewSwat && !this.started.has('patrol') && playerX < 2160 &&
      ((playerX >= 1080 && this.elapsed >= 1.6) || this.elapsed >= 6.9)) {
      this.started.add('patrol');
      this.confrontation('patrol', clamp(playerX + 680, 1210, 1870));
    }
    if (!this.swatOnThisRun || this.started.has('swat') || playerX < 2100 || playerX >= ASH_STREET_END) return;
    this.swatWait += dt;
    if (this.swatWait < .44) return;
    this.started.add('swat');
    this.confrontation('swat', clamp(playerX + 340, 2600, 2820));
  }

  private evacuate(): void {
    const lead = this.civilian('mensajera', 754, 949, 1, 341, 1.06);
    const rear = this.civilian('tendero', 536, 864, 1, 248, 1.04);
    const witness = this.civilian('mensajera', 377, 907, 1, 318, .98, 0xdedce3);
    witness.witness = rear;
    this.civilian('mecanico', 1020, 816, 1, 350, .99, 0xd9dee9);
    if (quality.level !== 'low') {
      this.civilian('enfermera', 900, 994, 1, 255, 1.08, 0xe1e6ef);
      this.civilian('mecanico', 1240, 892, 1, 306, 1.02, 0xf1e9d8);
    }
    lead.lane -= 30;
    this.demon('stalker', 188, rear.y, 1, rear, 504, 3);
    if (quality.level !== 'low') this.demon('demon', 450, lead.y, 1, lead, 416, 2);
  }

  private confrontation(beat: 'patrol' | 'swat', center: number): void {
    const special = beat === 'swat';
    const skin = special ? 'swat' : 'policia';
    const runner = this.civilian(special ? 'tendero' : 'mensajera', center + 190, 991, -1, 361, 1.02);
    runner.lane = 955;
    const first = this.spawn({ role: 'defender', skin, x: center - 220, y: 838, face: 1, speed: 261, scale: 1.07, health: 1, post: center - 105 });
    const second = this.spawn({ role: 'defender', skin, x: center - 315, y: 919, face: 1, speed: 278, scale: 1.04, health: 2, post: center - 153, tint: 0xd8e5f4 });
    this.demon('stalker', center + 420, 846, -1, first, 503, special ? 4 : 5);
    this.demon('demon', center + 422, 921, -1, second, special ? 276 : 297, 2);
    if (special) {
      const third = this.spawn({ role: 'defender', skin, x: center - 410, y: 974, face: 1, speed: 259, scale: 1.04, health: 2, post: center - 230, tint: 0xe8eff4 });
      this.demon('demon', center + 450, 976, -1, third, 304, 3);
    }
  }

  private civilian(skin: Civilian, x: number, y: number, face: Direction, speed: number, scale: number, tint = 0xffffff): Unit {
    this.counts.civiliansSpawned++;
    return this.spawn({ role: 'civilian', skin, x, y, face, speed, scale, health: 1, tint });
  }

  private demon(skin: Demon, x: number, y: number, face: Direction, target: Unit, speed: number, health: number): void {
    const unit = this.spawn({ role: 'demon', skin, x, y, face, speed, scale: skin === 'stalker' ? .68 : .8, health });
    unit.target = target;
    if (target.role === 'defender') target.target = unit;
  }

  private spawn(spec: UnitSpec): Unit {
    const img = this.scene.add.image(spec.x, spec.y, '__DEFAULT').setTint(spec.tint ?? 0xe1e7f0);
    const shadow = this.scene.add.image(spec.x, spec.y, 'shadow').setDisplaySize(145, 31).setAlpha(.44);
    const unit: Unit = { ...spec, img, shadow, mode: 'run', age: 0, pose: 0, lane: spec.y, shotIn: .33, contact: false };
    this.units.push(unit);
    return unit;
  }

  private setMode(u: Unit, mode: Mode): void {
    if (u.mode === mode) return;
    u.mode = mode;
    u.pose = 0;
    u.contact = false;
  }

  private step(u: Unit, dt: number, playerX: number, playerY: number): void {
    u.age += dt;
    u.pose += dt;
    u.shotIn -= dt;
    switch (u.mode) {
      case 'down': return;
      case 'fall':
        if (u.pose >= (u.role === 'demon' ? .38 : .46)) {
          this.setMode(u, 'down');
          this.effects.dust(u.x, u.y, 2, 60);
        } else if (u.role !== 'demon') u.x += u.face * (u.role === 'civilian' ? 85 : -60) * dt;
        return;
      case 'hit':
        if (u.pose >= .26) this.setMode(u, u.role === 'defender' ? 'aim' : 'run');
        return;
      case 'wait':
        if (u.pose >= .52) this.setMode(u, 'run');
        return;
      case 'fire':
        if (u.pose >= .18) this.setMode(u, 'aim');
        return;
      case 'strike':
        this.strike(u, dt);
        return;
    }

    if (u.role === 'civilian') {
      const lovedOne = u.witness;
      if (!u.checked && lovedOne && lovedOne.health === 0 && Math.abs(u.x - lovedOne.x) < 130) {
        u.checked = true;
        u.face = direction(lovedOne.x - u.x);
        this.setMode(u, 'wait');
        u.lane -= 35;
        this.counts.reactions++;
      } else {
        u.x += u.face * u.speed * dt;
        const tooClose = Math.abs(u.x - playerX) < 112 && Math.abs(u.y - playerY) < 45;
        u.y = move(u.y, clamp(u.lane + (tooClose ? 48 * direction(u.y - playerY) : 0), FLOOR.top + 32, FLOOR.bottom - 24), 125 * dt);
      }
    } else if (u.role === 'defender') this.defend(u, dt);
    else this.hunt(u, dt);
  }

  private defend(u: Unit, dt: number): void {
    const target = u.target;
    if (!target || !target.img.active || target.health <= 0) {
      this.setMode(u, 'run');
      u.face = -1;
      u.x -= u.speed * dt;
      return;
    }
    const distance = Math.abs(target.x - u.x);
    u.face = direction(target.x - u.x);
    if (u.x < u.post! && distance > 345) {
      this.setMode(u, 'run');
      u.x = move(u.x, u.post!, u.speed * dt);
      return;
    }
    this.setMode(u, 'aim');
    if (u.shotIn > 0 || distance > 430) return;
    this.setMode(u, 'fire');
    u.shotIn = u.skin === 'swat' ? .64 : .88;
    if (u.skin === 'swat') this.counts.swatShots++;
    else this.counts.patrolShots++;
    this.spark(u.x + u.face * (u.skin === 'swat' ? 93 : 106) * u.scale, u.y - 185 * u.scale, u.y + 6, 0xffddad, 1.12);
    this.sound(u.x, 'distant');
    this.impact(target, 0xffc8a0);
  }

  private hunt(u: Unit, dt: number): void {
    const target = u.target;
    if (!target || !target.img.active || target.health <= 0) {
      u.x += u.face * u.speed * .67 * dt;
      return;
    }
    const dx = target.x - u.x;
    u.face = direction(dx);
    u.y = move(u.y, target.y, 214 * dt);
    if (Math.abs(dx) > 117 || Math.abs(target.y - u.y) > 34) {
      u.x += u.face * Math.min(u.speed * dt, Math.abs(dx));
      return;
    }
    this.setMode(u, 'strike');
  }

  private strike(u: Unit, dt: number): void {
    const target = u.target;
    const contact = DEMONS[u.skin as Demon].contact;
    if (!u.contact && target?.img.active && target.health > 0) {
      if (u.pose < contact) {
        u.x = move(u.x, target.x - u.face * 78, 380 * dt);
        u.y = move(u.y, target.y, 128 * dt);
      } else {
        u.contact = true;
        if (Math.abs(u.x - target.x) < 165 && Math.abs(u.y - target.y) < 50) {
          this.impact(target, 0xc1d2eb);
          this.sound(u.x, u.skin === 'stalker' ? 'enemyPounce' : 'enemyHeavy');
        }
      }
    }
    if (u.pose >= .57) this.setMode(u, 'run');
  }

  private impact(u: Unit, color: number): void {
    u.health--;
    this.spark(u.x, u.y - 130, u.y + 7, color, .64);
    if (u.health > 0) {
      if (u.mode !== 'strike') this.setMode(u, 'hit');
      return;
    }
    this.setMode(u, 'fall');
    if (u.role === 'demon') this.counts.demonDeaths++;
    else if (u.role === 'civilian') this.counts.civilianDeaths++;
    else if (u.skin === 'swat') this.counts.swatDeaths++;
    else this.counts.policeDeaths++;
  }

  private spark(x: number, y: number, depth: number, tint: number, scale: number): void {
    if (x < this.scroll || x > this.scroll + GAME_W) return;
    this.effects.parts.emit({ tex: 'fx_glow', x, y, ms: 118, w: 65, h: 49, s0: scale, s1: .12, a0: .78, a1: 0, add: true, tint, depth });
  }

  private sound(x: number, sound: SfxKind): void {
    if (x >= this.scroll && x <= this.scroll + GAME_W) this.sfx(sound);
  }

  private draw(u: Unit): void {
    let art: FrameDef;
    if (u.role === 'demon') {
      const clips = DEMONS[u.skin as Demon];
      let id = clips.run[Math.floor(u.age * 12) % clips.run.length];
      if (u.mode === 'strike') id = cel(clips.attack, u.pose, 12);
      else if (u.mode === 'hit') id = cel(clips.hit, u.pose, 12);
      else if (u.mode === 'fall') id = cel(clips.death, u.pose, 9);
      else if (u.mode === 'down') id = clips.death[clips.death.length - 1];
      art = this.frames[id] ?? this.frames[clips.run[0]];
    } else {
      const civilian = u.role === 'civilian';
      const running = civilian ? 4 : 2;
      const step = (u.age * (civilian ? u.speed / 33 : 7)) + u.y * .04;
      let index = 1 + Math.floor(step) % running;
      if (u.mode === 'aim') index = 3;
      else if (u.mode === 'fire') index = 4;
      else if (u.mode === 'wait' || u.mode === 'hit' || u.mode === 'fall') index = 5;
      else if (u.mode === 'down') index = 6;
      art = personFrame(u.skin as Person, index);
    }
    if (u.img.texture.key !== art.tex) {
      u.img.setTexture(art.tex);
      u.img.setOrigin(art.pivotX / u.img.frame.realWidth, art.pivotY / u.img.frame.realHeight);
    }
    const scale = art.scale * u.scale;
    const alpha = u.mode === 'down' ? clamp((5.4 - u.pose) / 1.15, 0, 1) : 1;
    u.img.setPosition(u.x, u.y).setScale(u.face * scale, scale).setAlpha(alpha * (1 - .72 * (u.occlusion ?? 0)));
    u.shadow.setPosition(u.x, u.y).setAlpha(.44 * alpha);
    if (u.img.depth !== u.y - .05) {
      u.img.setDepth(u.y - .05);
      u.shadow.setDepth(u.y - .15);
    }
  }

  state() {
    return {
      beats: [...this.started],
      swatThisRun: this.swatOnThisRun,
      counts: { ...this.counts },
      actors: this.units.map(u => ({
        skin: u.skin, role: u.role, mode: u.mode, x: Math.round(u.x), y: Math.round(u.y),
        depth: u.img.depth, frame: u.img.texture.key, visible: u.img.visible,
      })),
    };
  }

  destroy(): void {
    for (const u of this.units) {
      u.img.destroy();
      u.shadow.destroy();
    }
    this.units.length = 0;
  }
}
