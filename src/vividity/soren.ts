import { SOREN_CONFIG } from '../config/characters';
import { SOREN_ART, type SorenAnimation } from '../config/sorenArt';
import { SOREN_TECHS } from '../config/techs';
import type { FrameDef } from '../config/kibaFrames';
import { hasVividPlate, poseAt, sequenceTimeline, vividFrames } from './art';

const CLIPS = {
  idle: 'sorenIdle', walk: 'sorenWalk', run: 'sorenRun',
  jump: 'sorenJump', fall: 'sorenFall', land: 'sorenLand',
  basic_combo: 'sorenCombo1', heavy_attack: 'sorenCombo4',
  run_attack: 'sorenRunAttack', launcher: 'sorenLauncher',
  air_attack: 'sorenAir', ground_attack: 'sorenGround',
  hit: 'sorenHit', heavy_hit: 'sorenHeavy', knockdown: 'sorenDown',
  get_up: 'sorenGetUp', death: 'sorenDeath', grab: 'sorenGrab',
  throw: 'sorenThrow', victory: 'sorenVictory', void_chain_pull: 'sorenPull',
  crimson_maelstrom: 'sorenMael', ultimate: 'sorenUltimate',
} as const;

export function configureVividitySoren(built: Record<string, FrameDef>): void {
  const sequences = Object.entries(CLIPS).map(([id, clip]) => [id, vividFrames(clip)] as const);
  if (sequences.some(([, ids]) => !ids.length || ids.some(id => !built[id]))) return;
  const c = SOREN_CONFIG;
  const t = SOREN_TECHS;
  const legacyHurtbox = c.hurtbox;
  c.hurtbox = id => {
    if (id.startsWith('vv_sorenDown') || id.startsWith('vv_sorenDeath')) return legacyHurtbox('soren_kd_6');
    if (id.startsWith('vv_sorenGetUp')) return legacyHurtbox('soren_kd_4');
    if (/^vv_soren(Jump|Air|Fall)/.test(id)) return legacyHurtbox('soren_jump_3');
    return legacyHurtbox(id);
  };
  const original = SOREN_ART.animations;
  const animations: Record<string, SorenAnimation> = {};
  // These controllers sample six explicit phases with their own combat timing.
  const phaseCels: Record<string, readonly number[]> = {
    void_chain_pull: [0, 1, 2, 4, 7, 8],
    crimson_maelstrom: [0, 2, 3, 4, 5, 9],
    ultimate: [0, 2, 6, 7, 10, 12],
    throw: [0, 1, 2, 4, 6, 7],
  };
  for (const [id, ids] of sequences) {
    const authored = hasVividPlate(CLIPS[id as keyof typeof CLIPS]);
    const cels = authored ? ids : phaseCels[id]?.map(index => ids[index]) ?? ids;
    animations[id] = { frames: cels, frameRate: 15, starts: cels.map((_, index) => index * 4) };
  }
  for (const name of ['knockdown', 'get_up', 'death']) {
    if (original[name]) animations[name + '_back'] = original[name];
  }
  SOREN_ART.animations = animations;

  c.idle.frames = animations.idle.frames;
  c.idle.durations = [17, 10, 12, 14, 10, 13];
  c.idle.breathe = 0;
  c.walk.frames = animations.walk.frames;
  t.run.frames = animations.run.frames;
  c.jump = [0, 2, 4, 0, 2, 0].map((i, slot) =>
    animations[slot < 3 ? 'jump' : slot < 5 ? 'fall' : 'land'].frames[i]
  ) as typeof c.jump;

  for (let n = 1; n <= 4; n++) {
    const move = c.attacks['ATTACK_' + n];
    const key = 'sorenCombo' + n;
    const total = move.startup + move.active + move.recovery;
    move.anim = sequenceTimeline(key, total, move.startup);
    move.animation = move.anim.find(([, at]) => at === move.startup)?.[0] ?? poseAt(key, move.startup, total);
  }
  for (const [key, move] of [['sorenRunAttack', t.runAtk], ['sorenLauncher', t.launcher],
    ['sorenAir', t.air.a], ['sorenGround', t.ground]] as const) {
    move.anim = sequenceTimeline(key, move.startup + move.active + move.recovery, move.startup);
    move.fx = undefined;
  }
  const frame = (clip: string, i: number) => vividFrames(clip)[i];
  const kd = c.ko;
  Object.assign(kd, {
    procedural: false, light: frame('sorenHit', 1), heavy: frame('sorenHeavy', 1), stagger: frame('sorenHeavy', 2),
    launch: frame('sorenDown', 1), fall: frame('sorenDown', 2), impact: frame('sorenDown', 3),
    settle: frame('sorenDown', 3), lying: frame('sorenDown', 4), rise: frame('sorenGetUp', 6),
    kneel: frame('sorenGetUp', 3), hitSeq: sequenceTimeline('sorenHit', 18),
    impactSeq: [[frame('sorenDown', 3), 0], [frame('sorenDown', 4), 4]],
    dyingSeq: sequenceTimeline('sorenDeath', 28), deadSeq: [[frame('sorenDeath', 5), 0]],
    getUp: vividFrames('sorenGetUp').map((id, i) => ({ id, f: i < 4 ? 3 : 4 })), getUpFrames: 28,
  });
  t.grab.reachAnim = sequenceTimeline('sorenGrab', t.grab.reachFrames);
  t.grab.holdPose = frame('sorenGrab', 3);
  t.grab.holdAnim = [[frame('sorenGrab', 3), 0], [frame('sorenGrab', 4), 3]];
  t.grab.holdFx = undefined;
  t.grab.throwF.pose = t.grab.throwB.pose = [frame('sorenThrow', 1), frame('sorenThrow', 4)];
  t.victory.anim = sequenceTimeline('sorenVictory', 100);
  t.victory.poses = [frame('sorenVictory', 7)];
  t.victory.rot = t.victory.ox = t.victory.oy = 0;
}
