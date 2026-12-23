import { blessingById, markById } from './data';
import { loadout } from './loadout';
import { relics } from './relics';
import { PROGRESSION_CAPS, type BlessingDef, type MarkDef } from './types';

// =====================================================================
//  ProgressionRuntime — estado VIVO de la build durante una partida.
//  Es el único sitio que combina Marca + Bendiciones y el único que
//  calcula multiplicadores. Las escenas sólo llaman a sus ganchos.
//
//  Reglas de seguridad (sección 21 del encargo):
//   · todo multiplicador pasa por PROGRESSION_CAPS;
//   · las acumulaciones tienen tope y cooldown interno;
//   · morir limpia; terminar un encuentro reduce.
//  Si no hay nada equipado, TODOS los ganchos son identidad: el juego se
//  comporta exactamente igual que antes.
// =====================================================================

class ProgressionRuntime {
  private mark: MarkDef | null = null;
  private blessings: BlessingDef[] = [];

  /** Acumulaciones de la marca (p. ej. FuriaDeAsgard). */
  stacks = 0;
  private leftMs = 0;
  private cdMs = 0;
  /** Cooldowns de bendiciones con disparo puntual. */
  private afterDodgeMs = 0;
  private dodgeEnergyCdMs = 0;
  /** Lo consume el siguiente ataque pesado (Eco de Susanoo). */
  private echoReady = false;

  /** Prepara la build del personaje al empezar el nivel. */
  begin(char: string): void {
    const l = loadout.for(char);
    this.mark = l.mark ? markById(l.mark) ?? null : null;
    this.blessings = l.blessings.map((b) => blessingById(b)).filter(Boolean) as BlessingDef[];
    this.reset();
  }

  reset(): void { this.stacks = 0; this.leftMs = 0; this.cdMs = 0; this.afterDodgeMs = 0; this.dodgeEnergyCdMs = 0; this.echoReady = false; }

  get markDef(): MarkDef | null { return this.mark; }
  get active(): boolean { return !!this.mark || this.blessings.length > 0; }
  private fx<K extends keyof BlessingDef['fx']>(k: K): BlessingDef['fx'][K] | undefined {
    for (const b of this.blessings) if (b.fx[k] !== undefined) return b.fx[k];
    return undefined;
  }

  // ---------------------------------------------------------------- tiempo
  tick(dtMs: number): void {
    if (this.cdMs > 0) this.cdMs -= dtMs;
    if (this.afterDodgeMs > 0) this.afterDodgeMs -= dtMs;
    if (this.dodgeEnergyCdMs > 0) this.dodgeEnergyCdMs -= dtMs;
    if (this.stacks > 0) {
      this.leftMs -= dtMs;
      if (this.leftMs <= 0) { this.stacks = 0; this.leftMs = 0; }
    }
  }

  // ---------------------------------------------------------------- ganchos de la partida
  /**
   * El jugador ha recibido daño REAL de un enemigo.
   * Filtros del encargo: nada de chip damage, nada mientras es invulnerable,
   * nada de daño ambiental y cooldown interno entre acumulaciones.
   */
  onPlayerDamaged(amount: number, o: { fromEnemy: boolean; invulnerable: boolean }): boolean {
    const m = this.mark;
    if (!m || m.trigger !== 'PLAYER_DAMAGE_RECEIVED') return false;
    if (!o.fromEnemy || o.invulnerable) return false;
    if (amount < m.minDamage) return false;
    if (this.cdMs > 0) return false;
    const was = this.stacks;
    this.stacks = Math.min(m.maxStacks, this.stacks + 1);
    this.cdMs = m.internalCooldownMs;
    // refresco PARCIAL: encadenar golpes no mantiene la furia eternamente
    this.leftMs = this.stacks > was ? m.durationMs : Math.max(this.leftMs, m.durationMs * m.refreshFrac);
    return this.stacks > was;
  }

  /** Curarse consume furia: cierra el bucle "quedarse a 1 HP y curarse". */
  onPlayerHealed(): void {
    const m = this.mark;
    if (!m || this.stacks <= 0) return;
    this.stacks = Math.max(0, this.stacks - m.stacksLostOnHeal);
    if (this.stacks === 0) this.leftMs = 0;
  }

  onPlayerDeath(): void { this.reset(); }
  /**
   * Al limpiar un encuentro la furia baja (no se hereda intacta al siguiente).
   * Devuelve la vida que curan las reliquias, para que la escena la aplique por
   * su cauce normal (y cuente como curación: la furia también baja por eso).
   */
  onEncounterCleared(): number {
    this.stacks = Math.max(0, this.stacks - 2); if (!this.stacks) this.leftMs = 0;
    return relics.healOnClear;
  }

  /** Esquiva perfecta: arma el Eco de Susanoo y devuelve la energía del Paso del Vacío. */
  onPerfectDodge(): { energy: number } {
    const ad = this.fx('afterDodge');
    if (ad && this.afterDodgeMs <= 0) { this.echoReady = true; this.afterDodgeMs = ad.cooldownMs; }
    const de = this.fx('dodgeEnergy');
    let energy = 0;
    if (de && this.dodgeEnergyCdMs <= 0) { energy = de.amount; this.dodgeEnergyCdMs = de.cooldownMs; }
    return { energy };
  }

  // ---------------------------------------------------------------- modificadores
  /** Daño que SALE del jugador. Acotado por PROGRESSION_CAPS.outgoingDamage. */
  outgoingDamageMul(o: { heavy?: boolean } = {}): number {
    let mul = 1;
    if (this.mark) mul += this.mark.damagePerStack * this.stacks;
    if (o.heavy && this.echoReady) { const ad = this.fx('afterDodge'); if (ad) mul *= ad.damageMul; }
    mul *= relics.damageMul;    // las reliquias entran AQUÍ, antes del tope común
    return Math.min(PROGRESSION_CAPS.outgoingDamage, mul);
  }

  /** Consume el Eco (lo llama el ataque pesado al conectar). Devuelve el multiplicador de alcance. */
  consumeEcho(): number {
    if (!this.echoReady) return 1;
    this.echoReady = false;
    return this.fx('afterDodge')?.rangeMul ?? 1;
  }
  get echoArmed(): boolean { return this.echoReady; }

  /** Daño que RECIBE el jugador (Corazón del Infierno). */
  incomingDamageMul(hpFrac: number): number {
    const lh = this.fx('lowHp');
    const bendicion = !lh || hpFrac > lh.hpUnder ? 0 : lh.reduce;
    // Bendición y reliquias se SUMAN y luego se recortan juntas: apilar coraza
    // nunca pasa del 35% declarado, así que no existe la build invulnerable.
    const total = bendicion + (1 - relics.incomingMul);
    return 1 - Math.min(PROGRESSION_CAPS.incomingReduce, total);
  }

  staggerMul(): number {
    let mul = this.fx('staggerMul') ?? 1;
    if (this.mark?.staggerPerStack) mul += this.mark.staggerPerStack * this.stacks;
    return Math.min(1.5, mul);
  }
  propDamageMul(): number { return (this.fx('propDamageMul') ?? 1) * relics.propDamageMul; }
  knockbackMul(): number { return 1 - (this.fx('knockbackResist') ?? 0); }
  /** Empuje que INFLIGE el jugador (reliquias). Distinto de knockbackMul, que es el que aguanta. */
  outgoingKnockbackMul(): number { return relics.knockbackMul; }
  electricEnergyMul(): number { return (this.fx('electricEnergyMul') ?? 1) * relics.energyMul; }
  electrifiedDurationMul(): number { return this.fx('electrifiedDurationMul') ?? 1; }
  /** ms extra de ventana de esquiva perfecta (Clarividencia de Buda + reliquias). */
  dodgeWindowBonusMs(): number { return (this.fx('dodgeWindowMs') ?? 0) + relics.dodgeWindowBonusMs; }
  /** 0–1: cuánto más visibles son los avisos enemigos. */
  telegraphBoost(): number { return this.fx('telegraphBoost') ?? 0; }

  /** Para el HUD: iconos de la capa de progresión. */
  hud(): { icon: string; label: string; stacks: number; color: number }[] {
    const out: { icon: string; label: string; stacks: number; color: number }[] = [];
    if (this.mark && this.stacks > 0) out.push({ icon: this.mark.icon, label: 'FURIA', stacks: this.stacks, color: 0xff7a30 });
    if (this.echoReady) out.push({ icon: '⟡', label: 'ECO', stacks: 1, color: 0x9fd8ff });
    out.push(...relics.hud());
    return out;
  }

  /** Línea de depuración. */
  debug(): string {
    if (!this.active) return 'PROGRESIÓN: sin equipar';
    const m = this.mark ? `${this.mark.name} ${this.stacks}/${this.mark.maxStacks} (${Math.round(this.leftMs)}ms)` : 'sin marca';
    return `${m} · dmg×${this.outgoingDamageMul().toFixed(2)} · bendiciones ${this.blessings.length}`;
  }
}

export const progression = new ProgressionRuntime();
