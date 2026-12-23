import art from '../../assets_src/kiba_canonical_v3/special-poses.json';
import { MOVES } from '../entities/KibaSpecials';
import { type FrameDef, type Timeline, tlPick } from './kibaFrames';

const raijin = MOVES.RAIJIN_DIVE;
const originalRaijinPose = raijin.pose;
const divePoses: Readonly<Record<string, string>> = art.raijin;

/** Sigue las fases físicas de cada movimiento y toma el dibujo del cuerpo canónico. */
export function configureSpecialPoses(
  built: Readonly<Record<string, FrameDef>>,
  authoredLightning: boolean,
  authoredWrath: boolean,
): void {
  const ready = (ids: string[]) => ids.every(id => Boolean(built[id]));

  raijin.pose = ready(Object.values(divePoses))
    ? (fighter, tick) => {
      const phasePose = originalRaijinPose(fighter, tick);
      return divePoses[phasePose] ?? phasePose;
    }
    : originalRaijinPose;

  for (const [id, spec, authored] of [
    ['LIGHTNING_EXECUTION', art.lightning, authoredLightning],
    ['WRATH_OF_THE_STORM', art.wrath, authoredWrath],
  ] as const) {
    if (authored) continue;
    const timeline = spec.timeline as Timeline;
    const recovery = spec.recovery as Timeline;
    if (!ready([...timeline, ...recovery].map(([id]) => id))) continue;

    const move = MOVES[id];
    const lightning = id === 'LIGHTNING_EXECUTION';
    const inbetween = lightning ? 'k3_vida2_7' : 'k3_vida2_5';
    const windupStart = lightning ? 15 : 12;
    const windupEnd = lightning ? 20 : 24;
    move.pose = (_fighter, tick) => built[inbetween] && tick >= windupStart && tick < windupEnd
      ? inbetween : tlPick(timeline, tick);
    if (!move.recovery) continue;
    const retract = lightning ? 'k3_vida2_4' : 'k3_vida2_10';
    const retractEnd = lightning ? 10 : 12;
    move.recovery.pose = tick => {
      if (built[retract] && tick < retractEnd) return retract;
      if (lightning && built.k3_vida2_9 && tick >= 10 && tick < 16) return 'k3_vida2_9';
      return tlPick(recovery, tick);
    };
  }
}
