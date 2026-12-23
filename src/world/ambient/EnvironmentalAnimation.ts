import Phaser from 'phaser';

export type EnvAnimKind = 'sway' | 'spin' | 'shake' | 'bob' | 'pulse' | 'blink' | 'door' | 'flap';
type Obj = Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle | Phaser.GameObjects.TileSprite | Phaser.GameObjects.Container;

const hash = (n: number) => { const s = Math.sin(n * 91.7 + 17.3) * 43758.5453; return s - Math.floor(s); };

/**
 * EnvironmentalAnimation — REUTILIZABLE. Anima un objeto de fondo vivo: ventilador (spin), cable/cartel colgante (sway),
 * puerta que tiembla (door), reja de vapor (shake), monitor (blink), tubería que vibra (shake), flotación (bob), latido (pulse).
 * Siempre relativo al estado base del objeto; `amp` y `speed` son por instancia.
 */
export class EnvironmentalAnimation {
  private bx: number; private by: number; private ba: number; private bsx: number; private bsy: number;
  /** Si es false la animación se pausa (p. ej. máquina de fábrica apagada hasta que empieza la oleada). */
  active = true;
  /** 0–1: intensidad actual (rampa suave para encender/apagar máquinas). */
  power = 1;
  timeScale=1;windBias=0;private localTime=0;
  private kick=0;
  impulse(power=1):void {this.kick=Math.min(4,Math.max(this.kick,power));}
  constructor(public obj: Obj, private kind: EnvAnimKind, private amp = 1, private speed = 1, private phase = Math.random() * 100) {
    this.bx = obj.x; this.by = obj.y; this.ba = obj.angle; this.bsx = obj.scaleX; this.bsy = obj.scaleY;
  }
  update(tMs: number, dtMs: number): void {
    dtMs*=this.timeScale;this.localTime+=dtMs;tMs=this.localTime;
    const target = this.active ? 1 : 0;
    this.power += (target - this.power) * Math.min(1, dtMs * 0.0016);
    const p = this.power;
    if (p < 0.01 && !this.active) return;
    const t = tMs * 0.001 * this.speed + this.phase, o = this.obj;
    switch (this.kind) {
      case 'sway': o.setAngle(this.ba + Math.sin(t * 1.3) * this.amp * p + Math.sin(t * 0.37) * this.amp * 0.4 * p); break;
      case 'spin': o.setAngle(o.angle + this.amp * this.speed * p * dtMs * 0.36); break;
      case 'shake': o.setPosition(this.bx + (hash(Math.floor(t * 30)) - 0.5) * this.amp * p, this.by + (hash(Math.floor(t * 30) + 9) - 0.5) * this.amp * 0.6 * p); break;
      case 'bob': o.setY(this.by + Math.sin(t * 1.6) * this.amp * p); break;
      case 'pulse': { const k = 1 + Math.sin(t * 2.2) * 0.04 * this.amp * p; o.setScale(this.bsx * k, this.bsy * k); break; }
      case 'blink': (o as Phaser.GameObjects.Image).setAlpha((t % 2.4) < 0.3 ? 0.25 : 1); break;
      case 'door': { // golpes sordos esporádicos desde el otro lado
        const c = t % 7, hit = c < 0.35 ? Math.sin(c * 40) * (1 - c / 0.35) : 0;
        o.setPosition(this.bx + hit * this.amp * p, this.by); break;
      }
      case 'flap': o.setScale(this.bsx * (1 + Math.sin(t * 5) * 0.05 * this.amp * p), this.bsy); o.setAngle(this.ba + Math.sin(t * 2.4) * this.amp * 0.8 * p); break;
    }
    if(this.kick>0.02){o.setAngle(o.angle+Math.sin(tMs/43)*this.kick);this.kick*=Math.exp(-dtMs/180);}
    if(this.kind==='sway'||this.kind==='flap')o.setAngle(o.angle+this.windBias);
  }
}
