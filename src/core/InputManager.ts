import Phaser from 'phaser';
import { ACTIONS, Action, CONTROLS, DOUBLE_TAP_MS } from '../config/controls';
import { touchInput } from '../mobile/TouchInput';
import { markKeyboardUsed } from '../mobile/device';

export type { Action };

const NONE = 999;

/**
 * Entrada con buffer. Las pulsaciones se capturan por evento (no se pierde ninguna entre
 * ticks de la sim) y quedan "en buffer" N ticks. La edad solo avanza en ticks sin hitstop,
 * para que un golpe con hitstop largo no se "coma" el siguiente input.
 * Las teclas/botones vienen de config/controls.ts.
 */
export class InputManager {
  private left: Phaser.Input.Keyboard.Key[] = [];
  private right: Phaser.Input.Keyboard.Key[] = [];
  private up: Phaser.Input.Keyboard.Key[] = [];
  private down: Phaser.Input.Keyboard.Key[] = [];
  private age = {} as Record<Action, number>;
  private pending: Action[] = [];
  private padPrev = {} as Record<Action, boolean>;
  private codeMap = new Map<string, Action>();
  private actionKeys={} as Record<Action,Phaser.Input.Keyboard.Key[]>;

  constructor(private scene: Phaser.Scene) {
    const kb = scene.input.keyboard!;
    const M = CONTROLS.move;
    this.left = M.left.map((k) => kb.addKey(k));
    this.right = M.right.map((k) => kb.addKey(k));
    this.up = M.up.map((k) => kb.addKey(k));
    this.down = M.down.map((k) => kb.addKey(k));
    kb.addCapture('SPACE,UP,DOWN,LEFT,RIGHT');
    for (const a of ACTIONS) {
      this.actionKeys[a]=CONTROLS.keys[a].map(code=>kb.addKey(code.replace(/^Key/,'').replace(/^Digit/,'').replace(/Left$|Right$/,'').toUpperCase()));
      this.age[a] = NONE;
      this.padPrev[a] = false;
      for (const code of CONTROLS.keys[a]) this.codeMap.set(code, a);
    }
    const dirOf: Record<string, number> = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
    let lastDir = 0, lastAt = -1e9;
    kb.on('keydown', (e: KeyboardEvent) => {
      if (e.repeat) return;
      markKeyboardUsed();
      const a = this.codeMap.get(e.code);
      if (a) this.pending.push(a);
      const d = dirOf[e.code];
      if (d) { // doble pulsación horizontal = carrera
        const now = performance.now();
        if (d === lastDir && now - lastAt <= DOUBLE_TAP_MS) { this.pending.push('dash'); lastAt = -1e9; lastDir = 0; }
        else { lastDir = d; lastAt = now; }
      }
    });
  }

  /** Recoge pulsaciones nuevas (llamar al inicio de cada tick de sim). */
  poll(): void {
    // Táctil: los flancos del pad entran por el MISMO buffer que el teclado,
    // así combos, ventanas de cancelación e hitstop funcionan igual con dedos.
    if (touchInput.active) touchInput.drain(this.pending);
    for (const a of this.pending) this.age[a] = 0;
    this.pending.length = 0;
    const pad = this.scene.input.gamepad?.getPad(0);
    if (pad) {
      for (const a of ACTIONS) {
        const down = CONTROLS.pad[a].some((b) => !!pad.buttons[b]?.pressed);
        if (down && !this.padPrev[a]) this.age[a] = 0;
        this.padPrev[a] = down;
      }
    }
  }

  /** Envejece el buffer (llamar al final de cada tick SIN hitstop). */
  tickAges(): void {
    for (const a of ACTIONS) if (this.age[a] < NONE) this.age[a]++;
  }

  /** QA: fuerza el eje de movimiento (bots de prueba). */
  qaAxis: { x: number; y: number } | null = null;
  /** QA: simula una pulsación. */
  press(a: Action): void { this.age[a] = 0; }

  /** Eje de movimiento normalizado (diagonal sin ventaja de velocidad). */
  axis(): { x: number; y: number } {
    if (this.qaAxis) return { ...this.qaAxis };
    let x = 0, y = 0;
    if (this.left.some((k) => k.isDown)) x -= 1;
    if (this.right.some((k) => k.isDown)) x += 1;
    if (this.up.some((k) => k.isDown)) y -= 1;
    if (this.down.some((k) => k.isDown)) y += 1;
    const pad = this.scene.input.gamepad?.getPad(0);
    if (pad) {
      const ax = pad.leftStick.x, ay = pad.leftStick.y;
      if (Math.abs(ax) > 0.25) x = Math.sign(ax) * Math.max(Math.abs(x), Math.abs(ax) > 0.6 ? 1 : 0.6);
      if (Math.abs(ay) > 0.25) y = Math.sign(ay) * Math.max(Math.abs(y), Math.abs(ay) > 0.6 ? 1 : 0.6);
      if (pad.left) x = -1; if (pad.right) x = 1; if (pad.up) y = -1; if (pad.down) y = 1;
    }

    // Táctil: el joystick ya entrega un vector circular (|v| ≤ 1), no se renormaliza.
    // Se queda el mayor por eje: así teclado/mando/dedos conviven sin pelearse.
    if (touchInput.active) {
      if (Math.abs(touchInput.x) > Math.abs(x)) x = touchInput.x;
      if (Math.abs(touchInput.y) > Math.abs(y)) y = touchInput.y;
    }
    const length = Math.hypot(x, y);
    return length > 1 ? { x: x / length, y: y / length } : { x, y };
  }

  /** ¿Hay un input de `a` registrado dentro de `window` ticks? (no lo consume) */
  has(a: Action, window: number): boolean {
    return this.age[a] <= window;
  }
  /** Continuous buttons for vehicle weapons; ordinary combat keeps its existing buffered inputs. */
  held(a:Action):boolean {
    return this.actionKeys[a].some(k=>k.isDown)||!!(touchInput.active&&touchInput.held[a])||CONTROLS.pad[a].some(i=>!!this.scene.input.gamepad?.getPad(0)?.buttons[i]?.pressed);
  }

  /** Consume el input si está dentro de la ventana. */
  consume(a: Action, window: number): boolean {
    if (this.age[a] <= window) {
      this.age[a] = NONE;
      return true;
    }
    return false;
  }

  /** Descarta TODO input acumulado (tras una cinemática: nada de pulsaciones fantasma). */
  flush(): void {
    this.pending.length = 0;
    touchInput.clearPending();
    this.clear();
    const pad = this.scene.input.gamepad?.getPad(0);
    if (pad) for (const a of ACTIONS) this.padPrev[a] = CONTROLS.pad[a].some((b) => !!pad.buttons[b]?.pressed);
  }

  clear(a?: Action): void {
    if (a) this.age[a] = NONE;
    else for (const x of ACTIONS) this.age[x] = NONE;
  }

  /** Para el debug overlay. */
  snapshot(): Record<Action, number> {
    return { ...this.age };
  }
}
