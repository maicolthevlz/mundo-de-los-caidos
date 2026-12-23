import Phaser from 'phaser';
import { pushBackHandler, popBackHandler } from './androidShell';

/**
 * Asocia el botón BACK de Android a una escena: se registra al entrar y se
 * quita al salir, así manda siempre la escena de arriba. Si ninguna escena
 * lo gestiona, MainActivity manda la app al fondo (no cierra el juego).
 */
export function registerSceneBack(scene: Phaser.Scene, fn: () => boolean): void {
  const h = () => {
    // una escena dormida/parada no debe responder al Back
    if (!scene.scene.isActive(scene.scene.key) && !scene.scene.isPaused(scene.scene.key)) return false;
    return fn();
  };
  pushBackHandler(h);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => popBackHandler(h));
  scene.events.once(Phaser.Scenes.Events.DESTROY, () => popBackHandler(h));
}
