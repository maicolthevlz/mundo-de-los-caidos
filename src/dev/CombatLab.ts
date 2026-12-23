import Phaser from 'phaser';
import { ENEMY_DEFS, type EnemyId } from '../config/enemyDefs';
import { CHARACTERS, type CharId } from '../config/characters';
import { productionPlayableReady } from '../config/productionAvailability';
import type { WorldScene } from '../scenes/WorldScene';
import { Enemy } from '../entities/Enemy';
import { modoVfx, alternarVfx } from '../vfx/modo';
import {FX} from '../core/FxSequences';
import {bus} from '../ui/debugBus';

// =====================================================================
//  LABORATORIO DE COMBATE  (herramienta de DESARROLLO, no del jugador)
//
//  POR QUE EXISTE
//  Validar una tecnica obligaba a recorrer medio nivel para encontrar al
//  enemigo que la usa, con la suerte de que su IA la eligiera. Revisar el
//  hechizo del Acolito significaba llegar al encuentro D1, a 10.700 px de un
//  nivel de 21.300. Eso no es verificar: es esperar.
//
//  Aqui se pide lo que se quiere ver y se ve al momento, dentro de la escena
//  REAL que este corriendo, con sus luces, su suelo y su camara. No es un
//  visor aparte: lo que se valida aqui es lo mismo que vera el jugador.
//
//  SEPARACION
//  Nada del juego enciende esto. Vive en src/dev/, se abre con F12 y todos
//  sus interruptores arrancan apagados. Con el panel cerrado la escena se
//  comporta exactamente igual que sin el.
// =====================================================================

type Accion = () => void;
interface Opcion { txt: () => string; act: Accion; nota?: () => string }
interface Seccion { titulo: string; ops: Opcion[] }

const COLOR = { fondo: 0x0b0d13, borde: 0x3c465e, titulo: '#ffd98a', activo: '#9fe8ff', normal: '#c3cada', tenue: '#6f7a8b' };

export class CombatLab {
  private cont!: Phaser.GameObjects.Container;
  private txts: Phaser.GameObjects.Text[] = [];
  private cab!: Phaser.GameObjects.Text;
  private pie!: Phaser.GameObjects.Text;
  private abierto = false;
  private sec = 0;
  private fila = 0;
  /** Lo ultimo seleccionado en cada lista, para repetir sin volver a navegar. */
  private enemigoSel: EnemyId = 'demon';
  private cantidad = 1;
  private lado: 1 | -1 = 1;

  constructor(private readonly sc: WorldScene) {
    this.construir();
    this.teclas();
  }

  // ------------------------------------------------------------ contenido
  private get enemigos(): EnemyId[] {
    return (Object.keys(ENEMY_DEFS) as EnemyId[]).filter((id) => !ENEMY_DEFS[id].boss).sort();
  }
  private get jefes(): EnemyId[] {
    return (Object.keys(ENEMY_DEFS) as EnemyId[]).filter((id) => ENEMY_DEFS[id].boss).sort();
  }
  private get personajes(): CharId[] {
    return (Object.keys(CHARACTERS) as CharId[]).filter((c) => c === 'KIBA' || c === 'SOREN' || c === 'BRANN' || productionPlayableReady(c));
  }

  private secciones(): Seccion[] {
    const k = this.sc.labJugador;
    const si = (b: boolean) => (b ? 'SI' : 'no');
    const enemy=this.sc.fighters.find((f):f is Enemy=>f instanceof Enemy&&!f.dead);
    return [
      {
        titulo: 'PERSONAJE',
        ops: this.personajes.map((c) => ({
          txt: () => `${k?.charId === c ? '>' : ' '} ${c}`,
          act: () => { this.sc.labJugador?.setCharacter(c); this.sc.asegurarFx(c); },
        })),
      },
      {
        titulo: 'ENEMIGO',
        ops: [
          { txt: () => `cantidad: ${this.cantidad}`, act: () => { this.cantidad = this.cantidad % 6 + 1; } },
          { txt: () => `lado: ${this.lado > 0 ? 'derecha' : 'izquierda'}`, act: () => { this.lado = this.lado > 0 ? -1 : 1; } },
          { txt: () => 'vaciar arena', act: () => this.sc.labVaciar() },
          {txt:()=> 'Probar caída y levantamiento',act:()=>{const e=this.sc.fighters.find((f):f is Enemy=>f instanceof Enemy&&!f.dead&&(!f.def.boss||f.def.id==='warden'));const p=this.sc.labJugador;if(e&&p)e.onThrown({dir:this.lado,vx:320,vz:400,power:1,knockdown:true,from:p});}},
          ...this.enemigos.map((id) => ({
            txt: () => `${this.enemigoSel === id ? '>' : ' '} ${id}`,
            act: () => { this.enemigoSel = id; this.sc.labCrear(id, this.cantidad, this.lado); },
            nota: () => ENEMY_DEFS[id].name ?? '',
          })),
        ],
      },
      {
        titulo: 'JEFE',
        ops: this.jefes.map((id) => ({
          txt: () => `  ${id}`,
          act: () => { if(id==='hercules'){this.sc.scene.start('Level',{apocalypsePhase:1});return;}this.sc.labVaciar(); this.sc.labCrear(id, 1, this.lado); },
          nota: () => ENEMY_DEFS[id].name ?? '',
        })),
      },
      {
        titulo:'APOCALIPSIS · HÉRCULES',
        ops:[
          ...([1,2,3] as const).map(phase=>({txt:()=>`Hércules · fase ${phase}`,act:()=>this.sc.scene.start('Level',{apocalypsePhase:phase})})),
          {txt:()=> 'Transformación completa',act:()=>this.sc.scene.start('Level',{apocalypsePhase:2,transformation:true})},
            {txt:()=> 'Huida al 10% · camioneta y motos',act:()=>this.sc.scene.start('Level',{pursuit:true})},
          ...(['salto','carro','poste','derrumbe','contraataque','emboscada','critico','final'] as const).map(pursuitCase=>({txt:()=> 'Persecución · '+pursuitCase,act:()=>this.sc.scene.start('Level',{pursuit:true,pursuitCase})})),
          {txt:()=> 'Persecución · cajas y métricas',act:()=>{bus.debug=!bus.debug;}},
          {txt:()=> 'Lanzar objeto del escenario',act:()=>{(this.sc as unknown as {labApocalypseThrow?:()=>void}).labApocalypseThrow?.();}},
          {txt:()=> 'Omitir transformación',act:()=>{(this.sc as unknown as {labApocalypseSkip?:()=>void}).labApocalypseSkip?.();}},
          {txt:()=> 'Estado de fachadas',act:()=>{console.table((this.sc as unknown as {labCityState?:()=>object|null}).labCityState?.());}},
        ]
      },
      {
        titulo:'L1 · ENTORNO',
        ops:[
          ...([['street','Calle'],['alley','Callejón'],['descent','Descenso'],['sewer','Alcantarillado'],['factory','Fábrica activa'],['exit','Salida industrial'],['ruins','Ciudad destruida'],['arena','Arena']] as const).map(([qaSector,label])=>({txt:()=>label,act:()=>this.sc.scene.start('Level',{qaSector})})),
          {txt:()=>{const s=(this.sc as unknown as {labEnvironmentState?:()=>{nativeTextures:number;decodedBytes:number;pending:number}|null}).labEnvironmentState?.();return s?`Arte: ${s.nativeTextures} texturas · ${(s.decodedBytes/1048576).toFixed(1)} MiB · ${s.pending} pendientes`:'Métricas disponibles en Nivel 1';},act:()=>{}},
        ]
      },
      {
        titulo: 'ARENA',
        ops: [
          { txt: () => 'sala de entrenamiento', act: () => this.sc.scene.start('Training') },
          ...['Level', 'Level2', 'Level3', 'Level4', 'Level5', 'Level6'].map((s) => ({
            txt: () => `  ${s === 'Level' ? 'Nivel 1 · Calle de Ceniza' : 'Nivel ' + s.slice(5)}`,
            act: () => this.sc.scene.start(s),
          })),
        ],
      },
      {
        titulo: 'TECNICA',
        ops: [
          ...(k?.labTecnicas ?? []).map((id) => ({
            txt: () => `  ${id}`,
            act: () => { this.sc.labJugador?.labLanzar(id); },
          })),
          { txt: () => 'enemigo: ataque BASICO', act: () => this.forzar('basico') },
          { txt: () => 'enemigo: ataque AVANZADO', act: () => this.forzar('avanzado') },
          { txt: () => 'enemigo: PODER', act: () => this.forzar('poder') },
          ...(enemy?.labTecnicas??[]).map(id=>({txt:()=>`ENEMIGO: ${id}`,act:()=>{enemy?.labLanzar(id);}})),
        ],
      },
      {
        titulo:'EFECTOS',
        ops:Object.keys(FX).sort().map(id=>({txt:()=>id,act:()=>{
          this.sc.cargarFx([id],()=>{
            const p=this.sc.labJugador;if(!p)return;
            this.sc.fx.play(id,p.x+220*p.facing,FX[id].anchor==='ground'?p.y:p.y-170,{facing:p.facing,depth:p.y+20,maxLoops:2});
          });
        }})),
      },
      {
        titulo:'ACTIVOS',
        ops:this.sc.fx.activos().slice(0,20).map(a=>({txt:()=>`${a.family??'vector'} f${a.frame??'-'} ${a.phase??''} ${a.anchor??''} @${Math.round(a.x)},${Math.round(a.y)}`,act:()=>{}})),
      },
      {
        titulo: 'PRUEBAS',
        ops: [
          { txt: () => `invulnerable: ${si(this.sc.labInvulnerable)}`, act: () => { this.sc.labInvulnerable = !this.sc.labInvulnerable; } },
          { txt: () => `energia infinita: ${si(this.sc.labEnergiaInfinita)}`, act: () => { this.sc.labEnergiaInfinita = !this.sc.labEnergiaInfinita; } },
          { txt: () => `sin enfriamientos: ${si(this.sc.labSinEnfriamientos)}`, act: () => { this.sc.labSinEnfriamientos = !this.sc.labSinEnfriamientos; } },
          { txt: () => `velocidad: x${this.sc.labVelocidad}`, act: () => { const v = [1, 0.5, 0.25, 0.1]; this.sc.labVelocidad = v[(v.indexOf(this.sc.labVelocidad) + 1) % v.length]; } },
          { txt: () => `pausa: ${si(this.sc.labPausa)}  (ESPACIO avanza 1 frame)`, act: () => { this.sc.labPausa = !this.sc.labPausa; } },
          { txt: () => 'mirar a la izquierda', act: () => { if (this.sc.labJugador) this.sc.labJugador.facing = -1; } },
          { txt: () => 'mirar a la derecha', act: () => { if (this.sc.labJugador) this.sc.labJugador.facing = 1; } },
          { txt: () => 'profundidad: fondo', act: () => { if (this.sc.labJugador) this.sc.labJugador.y = 830; } },
          { txt: () => 'profundidad: frente', act: () => { if (this.sc.labJugador) this.sc.labJugador.y = 1010; } },
          { txt: () => 'VFX: PNG PRODUCCIÓN',
            act: () => { alternarVfx(); this.sc.fx.limpiar(); } },
          { txt: () => 'reiniciar combate', act: () => { this.sc.labVaciar(); this.sc.labJugador?.reset(this.sc.cam.scrollX + 400, 920); } },
        ],
      },
    ];
  }

  private forzar(tipo: 'basico' | 'avanzado' | 'poder'): void {
    const e = this.sc.fighters.find((f): f is Enemy => f instanceof Enemy && !f.dead);
    if (e) e.labForzar(tipo);
  }

  // ------------------------------------------------------------ pintado
  private construir(): void {
    // El HUD se dibuja en OTRA escena, por encima de esta, asi que el panel
    // no puede competir por profundidad: se coloca por debajo de las barras
    // y por encima de la franja de ayuda, donde no hay nada del juego.
    const W = 560, H = 700;
    const g = this.sc.add.graphics();
    g.fillStyle(COLOR.fondo, 0.95).fillRoundedRect(0, 0, W, H, 10);
    g.lineStyle(2, COLOR.borde, 1).strokeRoundedRect(0, 0, W, H, 10);
    this.cab = this.sc.add.text(14, 10, '', { fontFamily: 'monospace', fontSize: '16px', color: COLOR.titulo, wordWrap: { width: W - 28 } });
    this.pie = this.sc.add.text(14, H - 46, '', { fontFamily: 'monospace', fontSize: '12px', color: COLOR.tenue, wordWrap: { width: W - 28 } });
    this.txts = [];
    for (let i = 0; i < 22; i++) {
      this.txts.push(this.sc.add.text(14, 62 + i * 25, '', { fontFamily: 'monospace', fontSize: '16px', color: COLOR.normal }));
    }
    this.cont = this.sc.add.container(28, 190, [g, this.cab, this.pie, ...this.txts])
      .setScrollFactor(0).setDepth(100000).setVisible(false);
  }

  private pintar(): void {
    const secs = this.secciones();
    const s = secs[this.sec];
    this.fila = Math.max(0, Math.min(s.ops.length - 1, this.fila));
    this.cab.setText(`LABORATORIO · ${this.sec+1}/${secs.length}\n${s.titulo} · TAB para cambiar sección`);
    // Ventana deslizante: listas como la de enemigos no caben enteras.
    const alto = this.txts.length;
    const ini = Math.max(0, Math.min(s.ops.length - alto, this.fila - Math.floor(alto / 2)));
    for (let i = 0; i < alto; i++) {
      const op = s.ops[ini + i];
      const t = this.txts[i];
      if (!op) { t.setText(''); continue; }
      const sel = ini + i === this.fila;
      t.setText(`${sel ? '▶ ' : '  '}${op.txt()}${op.nota ? '   ' + op.nota() : ''}`);
      t.setColor(sel ? COLOR.activo : COLOR.normal);
    }
    this.pie.setText([
      'flechas mover · TAB seccion · ENTER activar · ESPACIO 1 frame',
      'F1 cajas · F11 anclajes · F12 cerrar',
    ].join('\n'));
  }

  // ------------------------------------------------------------ entrada
  private teclas(): void {
    const kb = this.sc.input.keyboard;
    if (!kb) return;
    const stop = (e: KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); };
    kb.on('keydown-F12', (e: KeyboardEvent) => { stop(e); this.alternar(); });
    kb.on('keydown-ESC', () => { if (this.abierto) this.alternar(); });
    // El resto solo responde con el panel ABIERTO, para no robarle teclas al
    // juego mientras se esta jugando de verdad.
    kb.on('keydown-UP', (e: KeyboardEvent) => { if (!this.abierto) return; stop(e); this.fila--; this.pintar(); });
    kb.on('keydown-DOWN', (e: KeyboardEvent) => { if (!this.abierto) return; stop(e); this.fila++; this.pintar(); });
    kb.on('keydown-TAB', (e: KeyboardEvent) => { if (!this.abierto) return; stop(e); this.sec = (this.sec + 1) % this.secciones().length; this.fila = 0; this.pintar(); });
    kb.on('keydown-LEFT', (e: KeyboardEvent) => { if (!this.abierto) return; stop(e); this.sec = (this.sec + this.secciones().length - 1) % this.secciones().length; this.fila = 0; this.pintar(); });
    kb.on('keydown-RIGHT', (e: KeyboardEvent) => { if (!this.abierto) return; stop(e); this.sec = (this.sec + 1) % this.secciones().length; this.fila = 0; this.pintar(); });
    kb.on('keydown-ENTER', (e: KeyboardEvent) => {
      if (!this.abierto) return;
      stop(e);
      const s = this.secciones()[this.sec];
      s.ops[this.fila]?.act();
      this.pintar();
    });
    // ESPACIO avanza un frame; funciona aunque el panel este cerrado, porque
    // mirar un impacto frame a frame exige ver la pantalla sin el panel encima.
    kb.on('keydown-SPACE', (e: KeyboardEvent) => {
      if (!this.sc.labPausa) return;
      stop(e);
      this.sc.labPasos++;
    });
  }

  private alternar(): void {
    this.abierto = !this.abierto;
    this.cont.setVisible(this.abierto);
    if (this.abierto) this.pintar();
  }

  /** La escena lo llama en cada update: refresca los valores que cambian solos. */
  refrescar(): void { if (this.abierto) this.pintar(); }

  destruir(): void { this.cont.destroy(true); }
}
