import { Action, ACTIONS } from '../config/controls';

// =====================================================================
//  TouchInput — estado de entrada táctil, SIN nada de DOM ni de Phaser.
//  El overlay (TouchControls) escribe aquí; InputManager lee. Así el
//  jugador (Kiba, Soren, Brann) no sabe de dónde viene el input: teclado,
//  mando y dedos alimentan la MISMA capa.
// =====================================================================

class TouchInputState {
  /** El pad está montado y gobernando el input. */
  active = false;
  /** Eje de movimiento del joystick, ya normalizado (-1..1). */
  x = 0;
  y = 0;
  /** Pulsaciones pendientes de inyectar en el buffer (flanco de bajada del dedo). */
  private pending: Action[] = [];
  /** Botones mantenidos (para HUD/debug y para soltar todo al perder el foco). */
  readonly held = {} as Record<Action, boolean>;

  constructor() { for (const a of ACTIONS) this.held[a] = false; }

  /** Flanco: el dedo acaba de tocar el botón. */
  press(a: Action): void {
    this.held[a] = true;
    // tope de seguridad: si por lo que sea nadie consume, no crece sin límite
    if (this.pending.length < 24) this.pending.push(a);
  }

  /** Flanco: el dedo se levanta, se cancela o se pierde. */
  release(a: Action): void { this.held[a] = false; }

  /** Pulsación "virtual" sin botón físico (p. ej. carrera por doble toque del joystick). */
  tap(a: Action): void {
    if (this.pending.length < 24) this.pending.push(a);
  }

  setAxis(x: number, y: number): void { this.x = x; this.y = y; }

  /** InputManager la llama cada tick de simulación: devuelve y limpia los flancos. */
  drain(out: Action[]): void {
    for (const a of this.pending) out.push(a);
    this.pending.length = 0;
  }

  /**
   * Tras una cinemática: se tiran las pulsaciones acumuladas pero NO el eje.
   * El eje es estado continuo del dedo: si sigue apoyado, el personaje debe
   * seguir andando al recuperar el control (y si no, el pad ya lo pondrá a 0).
   */
  clearPending(): void { this.pending.length = 0; }

  /** Pérdida de foco / pausa / app al fondo: no queda NADA pulsado ni movimiento. */
  clear(): void {
    this.pending.length = 0;
    this.x = this.y = 0;
    for (const a of ACTIONS) this.held[a] = false;
  }
}

export const touchInput = new TouchInputState();
