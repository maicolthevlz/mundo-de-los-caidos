import type { FrameDef } from './kibaFrames';

export const KIBA_RUN_CYCLE_DISTANCE = 360;
const FIRST_FLIGHT_LIFT = 24;

// Each half starts at contact, then carries weight, pushes off, and passes through flight.
const cycle = [
  { start: 0, frame: 'k3_run_6', lift: 0 },
  { start: .1, frame: 'k3_vida2_6', fallback: 'k3_run_2', lift: 0 },
  { start: .23, frame: 'k3_run_4', lift: 0 },
  { start: .34, frame: 'k3_run_1', lift: 0 },
  { start: .42, frame: 'k3_run_3', lift: FIRST_FLIGHT_LIFT },
  { start: .5, frame: 'k3_vida2_11', fallback: 'k3_run_6', lift: 0 },
  { start: .6, frame: 'k3_vida2_15', fallback: 'k3_vida2_6', lift: 0 },
  { start: .73, frame: 'k3_vida2_12', fallback: 'k3_run_4', lift: 0 },
  { start: .84, frame: 'k3_vida2_13', fallback: 'k3_run_5', lift: 0 },
  { start: .92, frame: 'k3_vida2_14', fallback: 'k3_run_3', lift: 39 },
] as const;

export function kibaRunPose(distance: number, frames: Readonly<Record<string, FrameDef>>): { id: string; lift: number } {
  const phase = distance % KIBA_RUN_CYCLE_DISTANCE / KIBA_RUN_CYCLE_DISTANCE;
  let index = cycle.length - 1;
  while (index > 0 && cycle[index].start > phase) index--;
  const pose = cycle[index];
  const id = 'fallback' in pose && !frames[pose.frame] ? pose.fallback : pose.frame;
  // Register the flight cels against the preceding push-off's source ground line.
  return { id, lift: id === 'k3_run_3' ? FIRST_FLIGHT_LIFT : pose.lift };
}
