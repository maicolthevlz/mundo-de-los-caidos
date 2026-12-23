import type { LavaAscentDef, LavaStage } from '../LavaAscent';
import type { CameraZone, PitDef, PlatformDef } from '../types';
import type { Material } from '../art/svgKit';

// =====================================================================
//  Generador de escapes verticales (lava, vacío) para datos de campaña.
//  Zigzag por tramos con escalones de 75 px (personaje más torpe: 88 px) y
//  huecos de 30 px entre losas; cada tramo termina en una zona segura ancha.
//  Variantes por tramo: plataformas intermitentes (ventanas de tiempo),
//  losas que ceden, móviles y que se desmoronan.
// =====================================================================

export interface AscentStageSpec {
  id: string; label: string; speed: number; steps: number;
  kind?: 'plain' | 'blink' | 'sink' | 'moving' | 'crumble';
  eruptions?: number[];
  spawns?: LavaStage['spawns'];
}

export function buildAscent(o: {
  prefix: string; x0: number; x1: number; camX: number; trigger: number; exitX: number;
  material: Material; theme: 'lava' | 'void'; intro: string; stages: AscentStageSpec[];
}): { platforms: PlatformDef[]; pit: PitDef; zone: CameraZone; ascent: LavaAscentDef } {
  const plats: PlatformDef[] = [], ids: string[] = [];
  const Y0 = 845, Y1 = 955, lo = o.camX + 260, hi = o.camX + 1700;
  let n = 0, top = 0, x = lo + 300, dir = 1;
  const add = (p: Omit<PlatformDef, 'material'> & { material?: Material }) => { const q = { material: o.material, ...p } as PlatformDef; plats.push(q); ids.push(q.id); return q; };
  add({ id: `${o.prefix}_floor`, x: o.x0, w: o.x1 - o.x0, y0: 780, y1: 1015, top: 0 });
  const stages: LavaStage[] = [];
  let restart = `${o.prefix}_floor`;
  for (const st of o.stages) {
    stages.push({ id: st.id, label: st.label, restart, speed: st.speed, spawns: st.spawns, eruptions: st.eruptions?.map((ex, i) => ({ x: ex, period: 3400 + i * 300, phase: i * 1100 })) });
    for (let i = 0; i < st.steps; i++) {
      top += 75; x += dir * 250;
      if (x > hi) { x = hi - 250; dir = -1; } else if (x < lo) { x = lo + 250; dir = 1; }
      const extra: Partial<PlatformDef> =
        st.kind === 'blink' ? { blink: { on: 2600, off: 1400, phase: (i % 2) * 1800 } } :
        st.kind === 'sink' ? { sink: 34, sinkMax: 12 } :
        st.kind === 'moving' && i % 3 === 1 ? { motion: { dx: 90, period: 4000 + i * 200 } } :
        st.kind === 'crumble' ? { crumble: 560 } : {};
      add({ id: `${o.prefix}_${String(++n).padStart(2, '0')}`, x: Math.round(x - 110), w: 220, y0: Y0, y1: Y1, top, floating: true, thick: 40, ...extra });
    }
    top += 75; x += dir * 260; if (x > hi) { x = hi - 260; dir = -1; } else if (x < lo) { x = lo + 260; dir = 1; }
    restart = `${o.prefix}_safe${stages.length}`;
    add({ id: restart, x: Math.round(x - 180), w: 360, y0: 820, y1: 980, top, floating: true, thick: 44 });
  }
  const exit = plats[plats.length - 1];
  exit.id = `${o.prefix}_exit`; ids[ids.length - 1] = exit.id; exit.rail = 'right';
  const zone: CameraZone = { id: `${o.prefix}_cam`, off: true, x0: o.x0 - 150, x1: o.x1 + 150, minScrollY: -(top + 900), lead: 360 };
  const pit: PitDef = { id: `${o.prefix}_pit`, x0: o.x0 - 50, x1: o.x1 + 50, y0: 760, y1: 1030, kind: o.theme === 'void' ? 'void' : 'lava', damage: 20, off: true };
  const ascent: LavaAscentDef = { id: `${o.prefix}_ascent`, x0: o.x0, x1: o.x1, camX: o.camX, trigger: o.trigger, exit: exit.id, exitX: o.exitX,
    cameraZone: zone.id!, pit: pit.id, startLava: -260, platforms: ids, stages, theme: o.theme, intro: o.intro };
  return { platforms: plats, pit, zone, ascent };
}
