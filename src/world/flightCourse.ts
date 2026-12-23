// =====================================================================
//  Operación Campaña Legendaria · §36 GRAN VIAJE CELESTIAL — recorrido por etapas.
//  El piloto de Codex (DragonFlight) recorría 6 350 px (~15 s). Este módulo
//  genera, de forma determinista, un vuelo de ~4–5 min en seis etapas con la
//  misma física y los mismos tipos de obstáculo (columna, rayo, arpía, arco),
//  más ráfagas en la tormenta y el leviatán en la etapa E.
//  Velocidad de crucero del piloto: ~7 px/tick ≈ 420 px/s.
// =====================================================================

export type ObstacleKind = 'column' | 'bolt' | 'harpy' | 'arch';
export interface FlightObstacle { kind: ObstacleKind; at: number; height: number }
export interface FlightStage { id: 'A' | 'B' | 'C' | 'D' | 'E' | 'F'; label: string; from: number; to: number; gusts?: boolean; boss?: boolean }

const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const ALT = [260, 640] as const; // banda útil de altitud del piloto (215–680)

const STAGES: FlightStage[] = [];
let cursor = 0;
const stage = (id: FlightStage['id'], label: string, len: number, extra: Partial<FlightStage> = {}): FlightStage => {
  const s = { id, label, from: cursor, to: cursor + len, ...extra }; cursor += len; STAGES.push(s); return s;
};
const A = stage('A', 'DESPEGUE · EL CIELO SE ABRE', 14000);
const B = stage('B', 'RUINAS FLOTANTES', 26000);
const C = stage('C', 'INVASIÓN AÉREA', 26000);
const D = stage('D', 'TORMENTA CELESTIAL', 24000, { gusts: true });
const E = stage('E', 'LEVIATÁN CELESTIAL', 4000, { boss: true });
const F = stage('F', 'DESCENSO AL PALACIO', 6500);

const obs: FlightObstacle[] = [];
const r = rng(36);
const h = (lo: number = ALT[0], hi: number = ALT[1]) => Math.round(lo + r() * (hi - lo));
// A · aprendizaje: pocos obstáculos, alturas que cambian con suavidad.
for (let x = A.from + 1800, k = 0; x < A.to - 600; x += 1500, k++) obs.push({ kind: k % 3 === 2 ? 'arch' : 'column', at: x, height: 300 + Math.round(Math.sin(k * 0.9) * 140 + 160) });
// B · ruinas: puertas (arco alto + columna baja), pasillos alternos.
for (let x = B.from + 700, k = 0; x < B.to - 500; x += 720 + Math.round(r() * 160), k++) {
  if (k % 4 === 3) { obs.push({ kind: 'arch', at: x, height: h(470, 620) }); obs.push({ kind: 'column', at: x + 260, height: h(250, 330) }); x += 260; }
  else obs.push({ kind: k % 2 ? 'arch' : 'column', at: x, height: h() });
}
// C · invasión: oleadas de arpías (se fijan a tu carril al acercarse) con columnas que cierran huecos.
for (let x = C.from + 600, k = 0; x < C.to - 500; x += 520 + Math.round(r() * 140), k++) obs.push({ kind: k % 5 === 4 ? 'column' : 'harpy', at: x, height: h() });
// D · tormenta: rayos anunciados y escombros; las ráfagas (DragonFlight) empujan la altitud.
for (let x = D.from + 500, k = 0; x < D.to - 500; x += 470 + Math.round(r() * 160), k++) obs.push({ kind: k % 3 === 1 ? 'column' : 'bolt', at: x, height: h(290, 620) });
// F · descenso: un par de arcos que marcan la entrada al palacio.
obs.push({ kind: 'arch', at: F.from + 1600, height: 420 }, { kind: 'arch', at: F.from + 3600, height: 360 });

export const FLIGHT_STAGES: readonly FlightStage[] = STAGES;
export const FLIGHT_OBSTACLES: readonly FlightObstacle[] = obs;
export const FLIGHT_COURSE = cursor;
export const flightStageAt = (course: number): FlightStage => STAGES.find((s) => course < s.to) ?? STAGES[STAGES.length - 1];
