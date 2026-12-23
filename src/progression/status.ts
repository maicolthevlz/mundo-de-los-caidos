import { STATUS_DEFS } from './data';
import { PROGRESSION_CAPS, type StatusDef, type StatusId } from './types';

// =====================================================================
//  StatusEffectSystem — estados elementales sobre CUALQUIER luchador.
//
//  Diseño deliberado:
//   · una bolsa por luchador (sin registro global que haya que limpiar);
//   · congelación fija XY por 320 ms; inmunidad de 1800 ms evita encadenarla.
//     Ataques, defensa y movimiento vertical siguen disponibles;
//   · los jefes aplican `resist`, así que un estado nunca los anula;
//   · caduca por tiempo real de juego, no por frames, para que el
//     hitstop y la cámara lenta no alarguen los estados sin querer.
// =====================================================================

interface Entry { stacks: number; leftMs: number; dpsAcc: number }

export class StatusBag {
  private rootMs=0;private rootImmunityMs=0;
  get controlLocked(){return this.rootMs>0;}
  get needsTick(){return this.m.size>0||this.rootImmunityMs>0||this.rootMs>0;}
  private m = new Map<StatusId, Entry>();
  /** 0 = inmune · 1 = afectado por completo. Los jefes usan PROGRESSION_CAPS.bossStatusResist. */
  resist = 1;

  /** Aplica (o renueva) un estado. `durationMul` lo alargan las bendiciones. */
  apply(id: StatusId, stacks = 1, durationMul = 1): void {
    const d = STATUS_DEFS[id];
    if (!d || this.resist <= 0) return;
    if(id==='frozen'||id==='bound'){if(this.rootImmunityMs>0)return;this.rootMs=this.resist>=1?320:0;this.rootImmunityMs=1800;}
    const ms = d.durationMs * durationMul * this.resist;
    const e = this.m.get(id);
    if (e) {
      e.stacks = Math.min(d.maxStacks, e.stacks + stacks);
      e.leftMs = Math.max(e.leftMs, ms);        // renovar nunca ACORTA
    } else {
      this.m.set(id, { stacks: Math.min(d.maxStacks, stacks), leftMs: ms, dpsAcc: 0 });
    }
  }

  has(id: StatusId): boolean { return (this.m.get(id)?.stacks ?? 0) > 0; }
  stacks(id: StatusId): number { return this.m.get(id)?.stacks ?? 0; }
  clear(id?: StatusId): void { if (id) this.m.delete(id); else {this.m.clear();this.rootImmunityMs=0;}if(!id||id==='frozen'||id==='bound')this.rootMs=0; }
  get active(): StatusId[] { return [...this.m.keys()]; }

  /** Daño recibido ×este factor. */
  get damageTakenMul(): number {
    let mul = 1;
    for (const [id, e] of this.m) mul += (STATUS_DEFS[id].damageTakenMul ?? 0) * e.stacks;
    return mul;
  }

  /** Slow acotado; la breve raíz de hielo tiene su propio límite e inmunidad. */
  get speedMul(): number {
    if(this.controlLocked)return 0;
    let cut = 0;
    for (const [id, e] of this.m) cut += (STATUS_DEFS[id].slowMul ?? 0) * e.stacks;
    return 1 - Math.min(PROGRESSION_CAPS.slow, cut);
  }

  /** Resistencia al stagger ×este factor (menor = se rompe antes). */
  get staggerResistMul(): number {
    let cut = 0;
    for (const [id, e] of this.m) cut += (STATUS_DEFS[id].staggerResistMul ?? 0) * e.stacks;
    return Math.max(0.5, 1 - cut);
  }

  /**
   * Avanza el tiempo. Devuelve el daño por quemadura acumulado este tick
   * (el llamante decide cómo aplicarlo, para no acoplar esto a Fighter).
   */
  tick(dtMs: number): number {
    this.rootMs=Math.max(0,this.rootMs-dtMs);this.rootImmunityMs=Math.max(0,this.rootImmunityMs-dtMs);
    if (!this.m.size) return 0;
    let burn = 0;
    for (const [id, e] of [...this.m]) {
      const d: StatusDef = STATUS_DEFS[id];
      if (d.dps) { e.dpsAcc += (d.dps * e.stacks * dtMs) / 1000; const whole = Math.floor(e.dpsAcc); if (whole > 0) { burn += whole; e.dpsAcc -= whole; } }
      e.leftMs -= dtMs;
      if (e.leftMs <= 0) this.m.delete(id);
    }
    return burn;
  }

  /** Para el HUD: iconos activos con sus acumulaciones. */
  hud(): { id: StatusId; icon: string; color: number; stacks: number }[] {
    const out: { id: StatusId; icon: string; color: number; stacks: number }[] = [];
    for (const [id, e] of this.m) { const d = STATUS_DEFS[id]; out.push({ id, icon: d.icon, color: d.color, stacks: e.stacks }); }
    return out;
  }
}
