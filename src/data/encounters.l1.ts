import { EnemyId } from '../config/enemyDefs';
import { EntryKind } from '../config/types';

// =====================================================================
//  NIVEL 1 — ENCUENTROS DISEÑADOS (datos). Nada de "enemigo cada X píxeles": cada encuentro bloquea la cámara en `at`,
//  lanza oleadas concretas con entradas variadas y libera el avance al despejarlas.
//  Máx. 3–5 enemigos simultáneos (`maxAlive`): los siguientes de la cola entran cuando caen otros (refuerzos).
//  Entradas: edge (borde) · behind (desde detrás de un objeto/fondo) · door (puerta) · drop (cae de arriba) · leap (salta desde fuera) · smoke (emerge del humo)
// =====================================================================
export type BossId = 'hercules' | 'thor' | 'zeus' | 'herald' | 'custodian'
  // NIVEL 4 · INFIERNO — 'azael' es PREBOSS (no muere: se retira) y 'susanoo' el jefe
  | 'gatekeeper' | 'azael' | 'susanoo'
  // NIVEL 5 · VACÍO ETERNO
  | 'ascended' | 'buda'
  // MINI NIVEL 6 · EL ORIGEN ROTO
  | 'azaelFinal';
export interface WaveSpawn {
  kind: EnemyId;
  entry?: EntryKind;
  side?: 'L' | 'R';
  /** Retraso en frames desde el inicio de la oleada (si no hay hueco, espera). */
  at?: number;
  /** Posición horizontal en pantalla (0–1920) para door/drop/smoke. */
  x?: number;
  /** Fracción de vida con la que entra (enemigos heridos / refuerzos). */
  hp?: number;
}
export interface WaveData {
  policy?:import('../world/living/EncounterDirector').EncounterPolicy;
  spawns: WaveSpawn[];
  maxAlive?: number;
  /** Eventos de sector (SectorRuntime.trigger) al empezar la oleada. */
  events?: string[];
  /** Aviso corto (opcional). */
  label?: string;
}
export interface EncounterData {
  id: string;
  sector: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';
  label: string;
  /** Scroll de cámara en el que se bloquea la pantalla. */
  at: number;
  waves: WaveData[];
  alarm?: boolean;
  /** Eventos al empezar el encuentro. */
  events?: string[];
  /** Eventos al despejarlo. */
  onClear?: string[];
  /** Guarda checkpoint al despejarlo. */
  checkpoint?: string;
  /** Pelea de jefe: la oleada es el controlador del boss. */
  boss?: BossId;
  final?: boolean;
  /** Minijefe: al caer, el encuentro se da por despejado y el nivel sigue (no es el final). */
  mini?: boolean;
}

const E = (kind: EnemyId, entry: EntryKind = 'edge', side: 'L' | 'R' = 'R', at = 0, extra: Partial<WaveSpawn> = {}): WaveSpawn => ({ kind, entry, side, at, ...extra });

export const ENCOUNTERS_L1: EncounterData[] = [
  // ---------------- A · CALLE PRINCIPAL: enseñar el combate ----------------
  { id: 'A1', sector: 'A', label: 'CALLE PRINCIPAL', at: 800, waves: [
    { spawns: [E('demon', 'edge', 'R'), E('demon', 'edge', 'L', 50), E('demon', 'edge', 'R', 110)], maxAlive: 3 },
    { spawns: [E('demon', 'edge', 'L'), E('demon', 'edge', 'R', 40), E('stalker', 'edge', 'R', 120)], maxAlive: 3 },
  ] },
  { id: 'A2', sector: 'A', label: 'CALLE PRINCIPAL', at: 2700, waves: [
    { spawns: [E('demon', 'behind', 'R'), E('stalker', 'edge', 'L', 60), E('demon', 'edge', 'R', 130)], maxAlive: 3 },
  ] },
  { id: 'A3', sector: 'A', label: 'CALLE PRINCIPAL', at: 3700, waves: [
    { spawns: [E('demon', 'edge', 'R'), E('stalker', 'smoke', 'L', 50, { x: 420 }), E('demon', 'edge', 'R', 120), E('stalker', 'edge', 'L', 190)], maxAlive: 4 },
  ] },
  // ---------------- B · CALLEJÓN: presión en espacio estrecho ----------------
  { id: 'B1', sector: 'B', label: 'CALLEJÓN', at: 5800, events: ['alleyAmbush'], waves: [
    { spawns: [E('stalker', 'edge', 'R'), E('stalker', 'edge', 'L', 25), E('demon', 'door', 'R', 70, { x: 1500 }), E('demon', 'edge', 'L', 120)], maxAlive: 4 },
    { spawns: [E('beast', 'leap', 'R', 0), E('stalker', 'edge', 'L', 60), E('demon', 'edge', 'R', 100)], maxAlive: 3 },
  ] },
  // ---------------- C · DESCENSO: emboscada corta ----------------
  { id: 'C1', sector: 'C', label: 'DESCENSO', at: 8900, waves: [
    { spawns: [E('demon', 'edge', 'L'), E('widow', 'edge', 'R', 40), E('beast', 'drop', 'R', 80, { x: 1350 })], maxAlive: 3 },
  ] },
  // ---------------- D · ALCANTARILLADO: primera mezcla táctica (priorizar al Acólito) ----------------
  { id: 'D1', sector: 'D', label: 'ALCANTARILLADO', at: 10700, alarm: true, waves: [
    { spawns: [E('demon', 'edge', 'R'), E('demon', 'edge', 'L', 40), E('beast', 'leap', 'R', 100)], maxAlive: 3 },
    { spawns: [E('acolyte', 'smoke', 'R', 0, { x: 1560 }), E('demon', 'edge', 'L', 30), E('stalker', 'edge', 'R', 80), E('beast', 'drop', 'L', 140, { x: 500 })], maxAlive: 4 },
  ] },
  // ---------------- E · PLANTA INDUSTRIAL: encuentro fuerte con hazards (oleadas 1–2) ----------------
  { id: 'E1', sector: 'E', label: 'CÁMARA DE VÁLVULAS', at: 13650, alarm: true, events: ['machineStart'], waves: [
    { spawns: [E('demon', 'edge', 'R'), E('jailer', 'edge', 'L', 40), E('stalker', 'door', 'R', 90, { x: 1650 })], maxAlive: 3 },
    { spawns: [E('beast', 'leap', 'L'), E('acolyte', 'smoke', 'R', 40, { x: 1500 }), E('demon', 'edge', 'R', 100)], maxAlive: 4, events: ['factoryWave2'] },
  ] },
  // ---------------- E · oleada 3: ÉLITE (hazards en pleno combate) ----------------
  { id: 'E2', sector: 'E', label: 'SALA DE GENERADORES', at: 15000, alarm: true, checkpoint: 'factoryOut', waves: [
    { spawns: [E('brute', 'drop', 'R', 0, { x: 1300 }), E('stalker', 'edge', 'L', 160), E('demon', 'edge', 'R', 240)], maxAlive: 3, events: ['factoryWave3'], label: 'ÉLITE' },
  ] },
  // ---------------- F · SALIDA A SUPERFICIE: transición, enemigos heridos / refuerzos ----------------
  { id: 'F1', sector: 'F', label: 'SUBIDA', at: 16700, waves: [
    { spawns: [E('demon', 'leap', 'L', 0, { hp: 0.6 }), E('stalker', 'edge', 'R', 50, { hp: 0.7 }), E('demon', 'smoke', 'R', 110, { x: 1550 })], maxAlive: 3 },
  ] },
  // ---------------- G · CALLE DESTRUIDA: más duro; Capitán Ceniza como último gran obstáculo ----------------
  { id: 'G1', sector: 'G', label: 'CALLE DESTRUIDA', at: 18500, events: ['ruinsAmbush'], waves: [
    { spawns: [E('stalker', 'edge', 'L'), E('siren', 'edge', 'R', 25), E('beast', 'leap', 'R', 70), E('demon', 'behind', 'L', 120)], maxAlive: 4 },
    { spawns: [E('brute', 'drop', 'R', 0, { x: 1250 }), E('acolyte', 'edge', 'L', 40), E('stalker', 'edge', 'R', 150)], maxAlive: 3 },
  ] },
  { id: 'G2', sector: 'G', label: 'CAPITÁN CENIZA', at: 20300, events: ['captainIntro'], onClear: ['preBoss'], waves: [
    { spawns: [E('warden', 'drop', 'R', 0, { x: 1350 }), E('demon', 'edge', 'L', 80), E('stalker', 'edge', 'R', 130), E('acolyte', 'smoke', 'L', 200, { x: 380 })], maxAlive: 4, label: 'CAPITÁN CENIZA' },
  ] },
  // ---------------- H · ARENA FINAL: HÉRCULES ----------------
  { id: 'H1', sector: 'H', label: 'ARENA FINAL', at: 21300, alarm: false, boss: 'hercules', final: true, events: ['bigDestruction'], waves: [] },
];
