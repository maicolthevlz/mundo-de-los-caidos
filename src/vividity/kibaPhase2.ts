import type Phaser from 'phaser';
import type { FrameDef } from '../config/kibaFrames';

const query = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search);
export const kibaPhase2Enabled = query?.get('qaKiba') === '1' && query.get('kibaArt') === 'phase2';
const width = 520;
const height = 732;
const pivotX = 268;
const pivotY = 707;
const scale = .4817035352491213;

const sequence = (name: string, numbers: readonly number[]) =>
  numbers.map(n => name + '_' + String(n).padStart(2, '0'));
const walk = sequence('walk', [1, 2, 3, 4, 5]);
const idle = sequence('idle', [1, 4, 5, 6]);
const punch = sequence('attack_punch', [1, 2, 3]);
const kick = sequence('attack_kick', [1, 2, 3]);
const grab = sequence('grab', [1, 2, 3]);
const special = sequence('special', [1, 2, 3]);
const wolfIdle = sequence('werewolf', [1, 2]);
const wolfTransform = ['idle_01', ...sequence('werewolf_transform', [1, 2, 3, 4]), 'werewolf_01'];
const hit = ['hit_light_01', 'hit_heavy_01', 'hit_heavy_02'];
const fixed = ['crouch_01', 'guard_01', 'jump_01', 'jump_02', 'jump_03', 'fall_01', 'knockdown_01', 'getup_01'];
const sprites = new Set([...walk, ...idle, 'idle_02', 'idle_03', ...punch, ...kick, ...grab,
  ...special, ...wolfIdle, ...wolfTransform, ...hit, ...fixed]);
const effectFor: Record<string, string> = {
  attack_punch_02: 'punch', attack_kick_02: 'kick', special_02: 'special',
  werewolf_transform_03: 'transform', jump_03: 'landing',
};
const effectKey = (name: string) => 'kp2_fx_' + name;
const textureKey = (name: string) => 'kp2_' + name;

export function queueKibaPhase2(loader: Phaser.Loader.LoaderPlugin): void {
  if (!kibaPhase2Enabled) return;
  const path = loader.path;
  loader.setPath('');
  const base = new URL((import.meta.env?.BASE_URL ?? '/') + 'assets/qa/kiba-phase2/', document.baseURI);
  for (const name of sprites) loader.image(textureKey(name), new URL('sprites/' + name + '.png', base).href);
  for (const name of new Set(Object.values(effectFor)))
    loader.image(effectKey(name), new URL('effects/' + name + '.png', base).href);
  loader.setPath(path);
}

export function buildKibaPhase2(textures: Phaser.Textures.TextureManager, frames: Record<string, FrameDef>): void {
  if (!kibaPhase2Enabled) return;
  for (const name of sprites) {
    const tex = textureKey(name);
    if (!textures.exists(tex)) throw Error('Missing Kiba QA PNG: ' + name);
    const image = textures.getFrame(tex);
    if (!image || image.realWidth !== width || image.realHeight !== height)
      throw Error('Kiba QA PNG outside master canvas: ' + name);
    textures.get(tex).setFilter(0);
    frames[tex] = { tex, pivotX, pivotY, scale, width, pack: 'kiba-phase2-qa' };
  }
}

interface Pose {
  state: string;
  stateFrame: number;
  idleTick: number;
  walkPhase: number;
  wolf: boolean;
  enteringWolf: boolean;
  transformFrames: number;
  attackFrame: number;
  attackStartup?: number;
  attackActive?: number;
  move?: string;
  moveFrame: number;
}

function pick(clip: readonly string[], frame: number, duration: number): string {
  return clip[Math.min(clip.length-1, Math.floor(Math.max(0, frame)*clip.length/Math.max(1, duration)))];
}

export function kibaPhase2Pose(pose: Pose): string | undefined {
  let cel: string | undefined;
  const f = pose.stateFrame;
  if (pose.state === 'TRANSFORM') {
    const index = Math.min(wolfTransform.length-1, Math.floor(f*wolfTransform.length/pose.transformFrames));
    cel = wolfTransform[pose.enteringWolf ? index : wolfTransform.length-1-index];
  } else if (pose.wolf) {
    if (pose.state === 'IDLE') cel = pick(wolfIdle, pose.idleTick % 78, 78);
  } else {
    switch (pose.state) {
      case 'IDLE': cel = pick(idle, pose.idleTick % 72, 72); break;
      case 'WALK': cel = pick(walk, pose.walkPhase % 270, 270); break;
      case 'JUMP_START': cel = 'jump_01'; break;
      case 'JUMP': case 'FALL': cel = 'jump_02'; break;
      case 'LAND': cel = 'jump_03'; break;
      case 'HIT': cel = hit[0]; break;
      case 'HEAVY_HIT': cel = hit[f < 5 ? 1 : 2]; break;
      case 'KNOCKBACK': cel = 'fall_01'; break;
      case 'KNOCKDOWN': cel = f < 6 ? 'fall_01' : 'knockdown_01'; break;
      case 'GROUND': cel = 'knockdown_01'; break;
      case 'GET_UP': cel = f < 8 ? 'knockdown_01' : 'getup_01'; break;
      case 'GRAB': cel = pick(grab, f, 22); break;
      case 'ATTACK_1': case 'ATTACK_2': case 'ATTACK_3': case 'ATTACK_4': {
        const clip = pose.state === 'ATTACK_3' || pose.state === 'ATTACK_4' ? kick : punch;
        const tick = Math.max(0, pose.attackFrame-1);
        const startup = pose.attackStartup ?? 7;
        const active = pose.attackActive ?? 4;
        cel = clip[tick < startup ? 0 : tick < startup+active ? 1 : 2];
        break;
      }
      case 'SPECIAL':
        if (pose.move === 'GRAB') cel = pick(grab, pose.moveFrame, 23);
        if (pose.move === 'GROUND_ATTACK') cel = pick(['crouch_01', 'special_02', 'special_03'], pose.moveFrame, 31);
        if (pose.move && !pose.move.startsWith('VV_') && ['FLASH_FANG', 'THUNDER_RISING', 'VOLT_BREAKER'].includes(pose.move))
          cel = pick(special, pose.moveFrame, 32);
        break;
    }
  }
  return cel ? textureKey(cel) : undefined;
}

export function playKibaPhase2Fx(scene: Phaser.Scene, pose: string, x: number, y: number, facing: number, depth: number): void {
  const name = effectFor[pose.slice(4)];
  if (!name || !scene.textures.exists(effectKey(name))) return;
  const sprite = scene.add.image(x, y, effectKey(name)).setOrigin(pivotX/width, pivotY/height)
    .setScale(scale*facing, scale).setDepth(depth+.25);
  scene.tweens.add({ targets: sprite, alpha: 0, duration: 150, onComplete: () => sprite.destroy() });
}
