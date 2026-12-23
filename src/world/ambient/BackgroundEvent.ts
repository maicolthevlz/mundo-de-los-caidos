/**
 * BackgroundEvent — REUTILIZABLE. Evento ambiental programado de un sector: se dispara
 *   · por posición (`atX`: la primera vez que el jugador pasa por esa x),
 *   · por señal manual (`trigger(id)`: inicio de oleada, destruir un prop, etc.),
 *   · o de forma recurrente (`every` ms aleatorio dentro de `range` de x).
 * `run` recibe el contexto del nivel (efectos, luces, props de fondo, cámara…).
 */
export interface BgEventDef<C> {
  id: string;
  atX?: number;
  every?: [number, number];
  range?: [number, number];
  once?: boolean;
  run: (ctx: C) => void;
}

export class BackgroundEvents<C> {
  private done = new Set<string>();
  private next = new Map<string, number>();
  constructor(private defs: BgEventDef<C>[], private ctx: C) {}

  update(playerX: number, dtMs: number): void {
    for (const d of this.defs) {
      if (d.atX !== undefined && playerX >= d.atX && !this.done.has(d.id)) { this.done.add(d.id); d.run(this.ctx); }
      if (d.every && d.range && playerX >= d.range[0] && playerX <= d.range[1]) {
        const t = (this.next.get(d.id) ?? (d.every[0] + Math.random() * (d.every[1] - d.every[0]))) - dtMs;
        if (t <= 0) { d.run(this.ctx); this.next.set(d.id, d.every[0] + Math.random() * (d.every[1] - d.every[0])); } else this.next.set(d.id, t);
      }
    }
  }
  trigger(id: string): void {
    for (const d of this.defs) if (d.id === id && !(d.once && this.done.has(id))) { this.done.add(id); d.run(this.ctx); }
  }
  reset(): void { this.done.clear(); this.next.clear(); }
}
