import { KIBA_CONFIG } from './characters';
import { KIBA_TECHS } from './techs';
import { configureSpecialPoses } from './kibaSpecialPoses';
import { AssetsMeta, FrameDef, Timeline, tlPick } from './kibaFrames';
import { MOVES } from '../entities/KibaSpecials';

export interface CanonicalAnimation { name: string; frameCount: number; frames: string[]; starts: number[]; frameRate: number; timeline?: Timeline }
export interface CanonicalManifest extends AssetsMeta {
  animations: Record<string, CanonicalAnimation>;
  portrait?: { id: string; crop: { x: number; y: number; side: number } };
  pendingAnimations: string[];
}

export const KIBA_ART: { animations: Record<string, CanonicalAnimation> } = { animations: {} };
export const canonicalTimeline = (name: string): Timeline | undefined => {
  const a = KIBA_ART.animations[name];
  return a?.timeline ?? a?.frames.map((id, i) => [id, a.starts[i]] as [string, number]);
};
export const canonicalPose = (name: string, tick: number): string | undefined => {
  const tl = canonicalTimeline(name);
  return tl ? tlPick(tl, tick) : undefined;
};

/** Called once after PNG loading. Only complete sequences replace Kiba's existing art. */
export function configureCanonicalKiba(meta: CanonicalManifest, built: Record<string, FrameDef>): void {
  KIBA_ART.animations = meta.animations;
  const a = meta.animations;
  if (a.idle) {
    const breath = [14, 11, 8, 13, 10, 16];
    KIBA_CONFIG.idle.frames = [...a.idle.frames];
    KIBA_CONFIG.idle.durations = a.idle.frames.map((_, index) => breath[index] ?? 12);
    if (built.k3_vida2_3) {
      KIBA_CONFIG.idle.frames.splice(1, 0, 'k3_vida2_3');
      KIBA_CONFIG.idle.durations.splice(0, 1, 9, 5);
    }
  }
  if (a.landing && built.k3_vida2_1 && built.k3_vida2_2) {
    KIBA_ART.animations = { ...a, landing: {
      ...a.landing,
      timeline: [['k3_jump_6', 0], ['k3_landing_1', 2], ['k3_vida2_1', 3], ['k3_vida2_2', 4], ['k3_landing_3', 6]],
    } };
  }
  if (a.run) KIBA_TECHS.run.frames = a.run.frames;
  if (a.walk) KIBA_CONFIG.walk.frames = a.walk.frames;
  if (a.jump) KIBA_CONFIG.jump = [a.jump.frames[0], a.jump.frames[2], a.jump.frames[3], a.jump.frames[3], a.jump.frames[4], a.jump.frames[5]];
  for (let i = 1; i <= 4; i++) {
    const anim = a['combo' + i], attack = KIBA_CONFIG.attacks['ATTACK_' + i];
    if (anim) { attack.anim = canonicalTimeline('combo' + i); attack.animation = anim.frames[2]; }
  }
  const tech = [['runatk', KIBA_TECHS.runAtk], ['launcher', KIBA_TECHS.launcher], ['ground', KIBA_TECHS.ground], ['air', KIBA_TECHS.air.a]] as const;
  for (const [name, move] of tech) if (a[name]) move.anim = canonicalTimeline(name);
  if (a.hit) { KIBA_CONFIG.ko.hitSeq = canonicalTimeline('hit'); KIBA_CONFIG.ko.light = a.hit.frames[0]; }
  if (a.heavy) { KIBA_CONFIG.ko.heavy = a.heavy.frames[0]; KIBA_CONFIG.ko.stagger = a.heavy.frames[3]; }
  if (a.knockback) { KIBA_CONFIG.ko.launch = a.knockback.frames[0]; KIBA_CONFIG.ko.fall = a.knockback.frames[2]; }
  if (a.kd) {
    const [,, landing, brace, roll, prone] = a.kd.frames;
    KIBA_CONFIG.ko.impactSeq = [[landing, 0], [brace, 4], [roll, 8], [prone, 13]];
    KIBA_CONFIG.ko.lying = prone;
  }
  if (a.getup) {
    const [, , , kneel, rise, stand] = a.getup.frames;
    const brace = a.kd?.frames[3] ?? kneel;
    const roll = a.kd?.frames[4] ?? brace;
    KIBA_CONFIG.ko.getUp = [
      { id: KIBA_CONFIG.ko.lying, f: 8 }, { id: roll, f: 8 }, { id: brace, f: 9 },
      { id: kneel, f: 10 }, { id: rise, f: 12 }, { id: stand, f: 13 },
    ];
    KIBA_CONFIG.ko.getUpFrames = 60;
  }
  if (a.death) {
    KIBA_CONFIG.ko.dyingSeq = a.death.frames.slice(0, 6).map((id, i) => [id, i * 3]);
    KIBA_CONFIG.ko.deadSeq = a.death.frames.slice(-2).map((id, i) => [id, i * 5]);
  }
  if (a.grab) {
    const f = a.grab.frames, g = KIBA_TECHS.grab;
    g.reachAnim = [[f[0], 0], [f[1], 1], [f[2], 3]];
    // Cel 4 includes a second body. The victim is rendered by its own rig.
    g.holdAnim = [[f[1], 0], [f[4], 1]]; g.holdPose = f[1];
    g.holdFx = undefined;
  }
  if (a.victory) { KIBA_TECHS.victory.anim = canonicalTimeline('victory'); KIBA_TECHS.victory.poses = [a.victory.frames[4]]; }
  for (const [name, id] of [['flash', 'FLASH_FANG'], ['thunder', 'THUNDER_RISING'], ['volt', 'VOLT_BREAKER'], ['lightning', 'LIGHTNING_EXECUTION'], ['wrath', 'WRATH_OF_THE_STORM']] as const) {
    if (a[name]) MOVES[id].pose = (_k, tick) => canonicalPose(name, tick)!;
  }
  if (a.lightning && MOVES.LIGHTNING_EXECUTION.recovery) MOVES.LIGHTNING_EXECUTION.recovery.pose = tick => a.lightning.frames[tick < 10 ? 8 : 9];
  if (a.wrath && MOVES.WRATH_OF_THE_STORM.recovery) MOVES.WRATH_OF_THE_STORM.recovery.pose = tick => a.wrath.frames[tick < 12 ? 8 : 9];
  configureSpecialPoses(built, Boolean(a.lightning), Boolean(a.wrath));
  if (a.transform && KIBA_CONFIG.cinematics) delete KIBA_CONFIG.cinematics.TRANSFORM_WOLF;
  if (meta.portrait && built[meta.portrait.id]) {
    built.kiba_portrait = { ...built[meta.portrait.id], scale: 1, pack: 'portrait', portraitCrop: meta.portrait.crop };
  }
}
