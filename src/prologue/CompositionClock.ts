/** El reproductor decide cuándo es seguro avanzar al siguiente elemento. */
export class CompositionClock<T extends { duration: number }> {
  index = 0;
  elapsed = 0;
  paused = false;
  finished = false;

  constructor(private readonly items: readonly T[]) {}

  get current(): T { return this.items[this.index]; }
  get next(): T | undefined { return this.items[this.index + 1]; }

  seek(index: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.items.length) {
      throw new RangeError('Composición fuera de rango');
    }
    this.index = index;
    this.elapsed = 0;
    this.finished = false;
  }

  advance(dt: number): boolean {
    if (this.paused || this.finished || !Number.isFinite(dt) || dt <= 0) return false;
    const before = this.index;
    this.elapsed += dt;
    while (this.elapsed >= this.current.duration) {
      if (!this.next) {
        this.elapsed = this.current.duration;
        this.finished = true;
        break;
      }
      this.elapsed -= this.current.duration;
      this.index++;
    }
    return before !== this.index;
  }
}
