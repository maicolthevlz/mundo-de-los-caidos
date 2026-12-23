import { progression } from './runtime';
import { relics } from './relics';

// =====================================================================
//  FASE 4 — PerfectDodge · Overdrive · ComboReward.
//  Tres sistemas pequeños que comparten fichero porque comparten ciclo de
//  vida (se reinician juntos al empezar nivel / morir) y se alimentan de
//  los mismos eventos de combate. Cero dependencias de Phaser.
// =====================================================================

// ---------------------------------------------------------------------
//  ESQUIVA PERFECTA
//  No añade botón: se arma al iniciar la CARRERA (dash), que el jugador ya
//  tiene en teclado (P/Shift o doble toque) y en móvil (doble toque lateral).
//  Esquivar "muy cerca del impacto" = el golpe enemigo iba a conectar
//  mientras la ventana estaba abierta.
// ---------------------------------------------------------------------
export const DODGE = {
  /** Ventana base desde que arranca el dash (ms). Las bendiciones la amplían. */
  windowMs: 130,
  /** Tiempo mínimo entre dos esquivas perfectas: el dash no es invulnerabilidad. */
  cooldownMs: 900,
  /** Cámara lenta del acierto (frames de sim y escala). */
  slowFrames: 6,
  slowScale: 0.65,
};

export const OVERDRIVE = {
  max: 100,
  /** Ganancia por golpe conectado. */
  perHit: 1.6,
  /** Extra por usar un movimiento DISTINTO al anterior (premia variar). */
  varietyBonus: 1.1,
  perKill: 6,
  perPerfectDodge: 9,
  /** Duración del estado (ms). */
  durationMs: 10000,
  /** Modificadores mientras dura (moderados a propósito: nada de ×2). */
  damageMul: 1.15,
  speedMul: 1.12,
  energyMul: 1.5,
  /** Los golpes pesados aplican Electrificado mientras dura (Kiba). */
  heavyApplies: true,
};

/** Hitos de combo y lo que conceden. Se pierden al recibir daño. */
export const COMBO_TIERS = [
  { hits: 20, label: 'FLUJO', energyMul: 1.25, desc: 'más energía por golpe' },
  { hits: 40, label: 'ÍMPETU', energyMul: 1.25, speedMul: 1.08, desc: 'más movilidad' },
  { hits: 60, label: 'FEROCIDAD', energyMul: 1.25, speedMul: 1.08, damageMul: 1.08, desc: 'más daño' },
  { hits: 100, label: 'TRASCENDENCIA', energyMul: 1.4, speedMul: 1.1, damageMul: 1.12, empowered: true, desc: 'el siguiente especial sale potenciado' },
] as const;

class CombatProgression {
  // --- esquiva
  private dodgeArmedMs = 0;
  private dodgeCdMs = 0;
  /** Frames de cámara lenta que la escena debe aplicar (los consume y los pone a 0). */
  pendingSlow = 0;
  lastDodgeOk = false;

  // --- overdrive
  meter = 0;
  activeMs = 0;
  private lastMoveId = '';

  // --- combo
  private comboHits = 0;
  tier = -1;
  /** El siguiente especial sale potenciado (hito de 100). */
  empowered = false;

  reset(): void {
    this.dodgeArmedMs = this.dodgeCdMs = 0;
    this.pendingSlow = 0; this.lastDodgeOk = false;
    this.meter = 0; this.activeMs = 0; this.lastMoveId = '';
    this.comboHits = 0; this.tier = -1; this.empowered = false;
  }

  tick(dtMs: number): void {
    if (this.dodgeArmedMs > 0) this.dodgeArmedMs -= dtMs;
    if (this.dodgeCdMs > 0) this.dodgeCdMs -= dtMs;
    if (this.activeMs > 0) this.activeMs = Math.max(0, this.activeMs - dtMs);
  }

  // ------------------------------------------------------------------ esquiva
  /** El jugador ha iniciado la carrera: se abre la ventana. */
  armDodge(): void {
    if (this.dodgeCdMs > 0) return;
    this.dodgeArmedMs = DODGE.windowMs + progression.dodgeWindowBonusMs();
  }

  /**
   * Un golpe enemigo iba a conectar. Devuelve true si se convierte en ESQUIVA
   * PERFECTA (el golpe no se aplica). La escena pone los FX.
   */
  tryPerfectDodge(): { ok: boolean; energy: number } {
    if (this.dodgeArmedMs <= 0 || this.dodgeCdMs > 0) return { ok: false, energy: 0 };
    this.dodgeArmedMs = 0;
    this.dodgeCdMs = DODGE.cooldownMs;
    this.pendingSlow = DODGE.slowFrames;
    this.lastDodgeOk = true;
    this.addMeter(OVERDRIVE.perPerfectDodge);
    const { energy } = progression.onPerfectDodge();   // Paso del Vacío / Eco de Susanoo
    return { ok: true, energy };
  }

  get dodgeWindowOpen(): boolean { return this.dodgeArmedMs > 0; }

  // ------------------------------------------------------------------ overdrive
  private addMeter(n: number): void {
    if (this.activeMs > 0) return;                     // mientras dura no se recarga
    this.meter = Math.min(OVERDRIVE.max, this.meter + n * relics.overdriveMul);
  }
  onHitLanded(moveId: string): void {
    const variety = moveId && moveId !== this.lastMoveId ? OVERDRIVE.varietyBonus : 0;
    this.lastMoveId = moveId;
    this.addMeter(OVERDRIVE.perHit + variety);
  }
  onKill(): void { this.addMeter(OVERDRIVE.perKill); }

  get ready(): boolean { return this.meter >= OVERDRIVE.max && this.activeMs <= 0; }
  get active(): boolean { return this.activeMs > 0; }
  /** Intenta activar. Devuelve false si no está llena o ya está activo. */
  activate(): boolean {
    if (!this.ready) return false;
    this.meter = 0;
    this.activeMs = OVERDRIVE.durationMs;
    return true;
  }

  // ------------------------------------------------------------------ combo
  /** Lo llama la escena cuando el contador de combo del arcade cambia. */
  setCombo(hits: number): void {
    this.comboHits = hits;
    let t = -1;
    for (let i = 0; i < COMBO_TIERS.length; i++) if (hits >= COMBO_TIERS[i].hits) t = i;
    if (t > this.tier && t >= 0) {
      this.tier = t;
      const def = COMBO_TIERS[t];
      if ('empowered' in def && def.empowered) this.empowered = true;
    } else if (hits === 0) { this.tier = -1; this.empowered = false; }
  }
  /** El combo se rompió (daño recibido): se pierden los beneficios. */
  breakCombo(): void { this.comboHits = 0; this.tier = -1; this.empowered = false; }
  consumeEmpowered(): boolean { if (!this.empowered) return false; this.empowered = false; return true; }
  get comboTier(): (typeof COMBO_TIERS)[number] | null { return this.tier >= 0 ? COMBO_TIERS[this.tier] : null; }

  // ------------------------------------------------------------------ modificadores combinados
  /** Daño saliente de ESTA capa (se multiplica con el de marcas/bendiciones). */
  damageMul(): number {
    let m = 1;
    if (this.activeMs > 0) m *= OVERDRIVE.damageMul;
    const t = this.comboTier;
    if (t && 'damageMul' in t && t.damageMul) m *= t.damageMul;
    return m;
  }
  energyMul(): number {
    let m = 1;
    if (this.activeMs > 0) m *= OVERDRIVE.energyMul;
    const t = this.comboTier;
    if (t && 'energyMul' in t && t.energyMul) m *= t.energyMul;
    return m * progression.electricEnergyMul();
  }
  speedMul(): number {
    let m = 1;
    if (this.activeMs > 0) m *= OVERDRIVE.speedMul;
    const t = this.comboTier;
    if (t && 'speedMul' in t && t.speedMul) m *= t.speedMul;
    return m;
  }

  /** Iconos del HUD. */
  hud(): { icon: string; label: string; stacks: number; color: number }[] {
    const out: { icon: string; label: string; stacks: number; color: number }[] = [];
    if (this.activeMs > 0) out.push({ icon: '★', label: 'OVERDRIVE', stacks: Math.ceil(this.activeMs / 1000), color: 0xffe14d });
    const t = this.comboTier;
    if (t) out.push({ icon: '▲', label: t.label, stacks: 1, color: 0x9fd8ff });
    if (this.empowered) out.push({ icon: '✦', label: 'POTENCIADO', stacks: 1, color: 0xff9a3a });
    return out;
  }

  debug(): string {
    return `OD ${Math.round(this.meter)}/${OVERDRIVE.max}${this.activeMs > 0 ? ' ACTIVO ' + Math.ceil(this.activeMs / 1000) + 's' : ''}`
      + ` · combo ${this.comboHits} (${this.comboTier?.label ?? '—'})${this.empowered ? ' ✦' : ''}`
      + ` · dodge ${this.dodgeArmedMs > 0 ? 'ABIERTA' : this.dodgeCdMs > 0 ? 'cd' : 'lista'}`;
  }
}

export const combatProg = new CombatProgression();
