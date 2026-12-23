// Niveles de calidad visual (F7 los cicla; se guarda en localStorage). Solo afectan a EFECTOS: el gameplay no cambia.
export type QualityLevel = 'low' | 'medium' | 'high';

export interface QualityDef {
  /** Multiplicador de partículas de impacto/polvo. */
  fx: number;
  /** Multiplicador de ceniza/humo/chispas ambientales. */
  ambient: number;
  /** Luces reactivas (destellos que iluminan el entorno). */
  lights: boolean;
  /** Reflejos simulados en el suelo. */
  reflections: boolean;
  /** Número máximo de partículas vivas. */
  maxParticles: number;
}

const DEFS: Record<QualityLevel, QualityDef> = {
  low: { fx: 0.45, ambient: 0.3, lights: false, reflections: false, maxParticles: 180 },
  medium: { fx: 0.75, ambient: 0.65, lights: true, reflections: false, maxParticles: 360 },
  high: { fx: 1, ambient: 1, lights: true, reflections: true, maxParticles: 640 },
};

const KEY = 'emdlc_quality_v1';
let level: QualityLevel = 'high';
let stored = false;
try { const s = localStorage.getItem(KEY); if (s === 'low' || s === 'medium' || s === 'high') { level = s; stored = true; } } catch { /* sin storage */ }

export const quality = {
  mobileDefault(): void { if (!stored) level = 'low'; },
  get level(): QualityLevel { return level; },
  get q(): QualityDef { return DEFS[level]; },
  set(l: QualityLevel): void { level = l; try { localStorage.setItem(KEY, l); } catch { /* */ } },
  cycle(): QualityLevel {
    this.set(level === 'high' ? 'medium' : level === 'medium' ? 'low' : 'high');
    return level;
  },
  /** Cantidad escalada por calidad (mínimo 1 si n>0). */
  n(count: number, kind: 'fx' | 'ambient' = 'fx'): number {
    if (count <= 0) return 0;
    return Math.max(1, Math.round(count * DEFS[level][kind]));
  },
};
