import { Sfx, SfxKind, AmbientKind } from './Sfx';
import { MUSIC_TRACKS } from '../config/audioCatalog';
import {AudioDuckingSystem} from './AudioDuckingSystem';

export const MUSIC_IDS = Object.keys(MUSIC_TRACKS);
const STORAGE_KEY = 'fallen.audio.v1';
export interface AudioSettings { master: number; music: number; effects: number; muted: boolean }
const DEFAULTS: AudioSettings = { master: 0.8, music: 0.65, effects: 0.9, muted: false };
const unit = (v: unknown, fallback: number) => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
function readSettings(): AudioSettings {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') ?? {};
    return { master: unit(v.master, DEFAULTS.master), music: unit(v.music, DEFAULTS.music), effects: unit(v.effects, DEFAULTS.effects), muted: typeof v.muted === 'boolean' ? v.muted : false };
  } catch { return { ...DEFAULTS }; }
}
/** Filtro de la música: frecuencia de corte cerrada (exploración) y abierta (combate), y tiempo de deslizamiento (s). */
const MUSIC_TONE = { closedHz: 1500, openHz: 18000, glide: 0.55 };
interface MusicVoice { element: HTMLAudioElement; file: string; mix: number; gain: number; fade: number; disposed: boolean; waiting: boolean; starting: boolean }

/** Shared mixer for every scene. Installed recordings have local CC0 evidence. */
export class AudioHooks {
  readonly sfx = new Sfx();
  private settings = readSettings();
  private musicId: string | null = null;
  private track: MusicVoice | null = null;
  private voices = new Set<MusicVoice>();
  private hidden = false;
  private paused = false;
  private presentationGain=1;
  private ambientPresentationGain=1;
  private ducking=new AudioDuckingSystem();
  duck(id:string,ms=160,gain=.4):void {this.ducking.request(id,ms,gain);}
  setAmbientPresentationGain(gain:number):void {this.ambientPresentationGain=Math.max(.15,Math.min(1,gain));}
  updateDucking(dt:number):void {this.ducking.update(dt);this.sfx.setDucking(this.ducking.gain*this.ambientPresentationGain,this.ducking.gain);for(const v of this.voices)this.volume(v);}
  clearDucking():void {this.ducking.clear();this.ambientPresentationGain=1;this.sfx.setDucking(1,1);for(const v of this.voices)this.volume(v);}
  setPresentationGain(value:number):void {this.presentationGain=Math.max(.5,Math.min(1,value));for(const v of this.voices)this.volume(v);}
  get debugState(){return {music:this.musicId,audibleTracks:[...this.voices].filter(v=>!v.disposed&&!v.element.paused&&v.mix>0).length,...this.sfx.debugState};}
  private cleanups: (()=>void)[]=[];

  // ------------------------------------------------------------------ TONO DE LA MÚSICA (exploración ↔ combate)
  // Antes, explorar y pelear sonaban igual (solo cambiaba el volumen). Ahora la misma pista
  // se oye apagada y lejana al explorar y se abre a todo el espectro cuando sube el combate.
  // Cada voz nueva pasa por un filtro; SOLO si el contexto ya está en marcha (tras el primer
  // gesto): una pista enrutada a un contexto suspendido quedaría muda.
  private tone?: { ctx: AudioContext; low: BiquadFilterNode; shelf: BiquadFilterNode };
  private toneHz = MUSIC_TONE.openHz; private toneShelf = 0;
  private toneChain(): { ctx: AudioContext; low: BiquadFilterNode; shelf: BiquadFilterNode } | undefined {
    if (this.tone) return this.tone;
    // un solo AudioContext en todo el juego: el del mezclador de efectos
    const ctx = this.sfx.sharedContext?.();
    if (!ctx) return undefined;
    try {
      const low = ctx.createBiquadFilter(), shelf = ctx.createBiquadFilter();
      low.type = 'lowpass'; low.Q.value = 0.7; low.frequency.value = this.toneHz;
      shelf.type = 'highshelf'; shelf.frequency.value = 3500; shelf.gain.value = this.toneShelf;
      low.connect(shelf).connect(ctx.destination);
      this.tone = { ctx, low, shelf };
    } catch { return undefined; }
    return this.tone;
  }
  private routeTone(v: MusicVoice): void {
    const T = this.toneChain();
    if (!T || T.ctx.state !== 'running') return;
    try { T.ctx.createMediaElementSource(v.element).connect(T.low); } catch { /* ya enrutada o sin soporte: suena directa */ }
  }
  /**
   * Cruce de umbral (puerta, escalera, compuerta): la música se oye un instante a través del
   * hueco —apagada— y se abre de nuevo al otro lado. Vuelve sola al tono del estado actual.
   */
  musicPassage(ms = 900): void {
    const T = this.tone;
    if (!T) return;
    const t = T.ctx.currentTime, closed = Math.min(this.toneHz, MUSIC_TONE.closedHz) * 0.55;
    T.low.frequency.cancelScheduledValues(t);
    T.low.frequency.setValueAtTime(T.low.frequency.value, t);
    T.low.frequency.setTargetAtTime(closed, t, 0.12);
    T.low.frequency.setTargetAtTime(this.toneHz, t + ms / 1000, MUSIC_TONE.glide);
  }
  /** Apertura del tono: 0 = exploración (apagada, lejana) · 1 = combate a todo espectro. brillo en dB de agudos. */
  setMusicTone(open: number, bright = 0): void {
    const o = Math.max(0, Math.min(1, open));
    this.toneHz = MUSIC_TONE.closedHz * Math.pow(MUSIC_TONE.openHz / MUSIC_TONE.closedHz, o);
    this.toneShelf = Math.max(0, Math.min(6, bright));
    const T = this.tone;
    if (!T) return;
    const t = T.ctx.currentTime;
    T.low.frequency.setTargetAtTime(this.toneHz, t, MUSIC_TONE.glide);
    T.shelf.gain.setTargetAtTime(this.toneShelf, t, MUSIC_TONE.glide);
  }

  constructor() {
    this.hidden = document.hidden;
    this.sfx.setSuspended(this.hidden);
    this.apply();
    const unlock = () => {
      if (this.tone?.ctx.state === 'suspended') void this.tone.ctx.resume().catch(() => {});
      if (!this.hidden && this.track?.element.paused) this.start(this.track);
    };
    window.addEventListener('pointerdown', unlock);
    const keydown=(event:KeyboardEvent) => {
      if (event.code === 'KeyM' && !event.repeat) this.muted = !this.muted;
      unlock();
    };
    const visibility=()=>this.setHidden(document.hidden),hide=()=>this.setHidden(true),show=()=>this.setHidden(document.hidden);
    window.addEventListener('keydown',keydown);document.addEventListener('visibilitychange',visibility);
    window.addEventListener('pagehide',hide);window.addEventListener('pageshow',show);
    this.cleanups=[()=>window.removeEventListener('pointerdown',unlock),()=>window.removeEventListener('keydown',keydown),()=>document.removeEventListener('visibilitychange',visibility),()=>window.removeEventListener('pagehide',hide),()=>window.removeEventListener('pageshow',show)];
  }
  destroy():void { for(const cleanup of this.cleanups)cleanup();this.cleanups=[];for(const v of [...this.voices])this.dispose(v);this.track=null;this.sfx.destroy(); }
  preload(): Promise<void> { return this.sfx.preload(); }
  play(kind: SfxKind): void { this.sfx.play(kind); }
  ambient(kind: AmbientKind | null): void { this.sfx.ambient(kind); }
  voice(_id: string): void { /* Dialogue remains subtitled; no unlicensed voice recordings. */ }
  get volumes(): Readonly<AudioSettings> { return { ...this.settings }; }
  setVolume(channel: 'master' | 'music' | 'effects', value: number): void {
    this.settings[channel] = unit(value, this.settings[channel]); this.save(); this.apply();
  }
  get muted(): boolean { return this.settings.muted; }
  set muted(value: boolean) { this.settings.muted = value; this.save(); this.apply(); }
  private save(): void { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings)); } catch { /* private storage */ } }
  private apply(): void {
    this.sfx.volume = this.settings.master * this.settings.effects;
    this.sfx.muted = this.settings.muted;
    for (const v of this.voices) this.volume(v);
  }
  private volume(v: MusicVoice): void {
    v.element.muted = this.settings.muted;
    v.element.volume = unit(this.settings.master * this.settings.music * .65 * v.gain * v.mix *this.presentationGain*this.ducking.gain* (this.paused ? 0.22 : 1), 0);
  }
  setPaused(value: boolean): void {
    this.paused = value; this.sfx.setAmbientPaused(value);
    if (value) this.sfx.stopVoices();
    for (const v of this.voices) this.volume(v);
  }
  setHidden(value: boolean): void {
    this.hidden = value; this.sfx.setSuspended(value);
    if (value) for (const v of this.voices) v.element.pause();
    else { if (this.tone?.ctx.state === 'suspended') void this.tone.ctx.resume().catch(() => {}); if (this.track) this.start(this.track); }
  }
  music(id: string | null): void {
    if (id === this.musicId) return;
    this.musicId = id;
    const def = id ? MUSIC_TRACKS[id] : undefined;
    if(def&&this.track?.file===def.file){this.track.gain=def.volume;this.volume(this.track);return;}
    for (const v of this.voices) if (v !== this.track) this.dispose(v);
    const old = this.track; this.track = null;
    if (!def) { if(old)this.fade(old,0,160,()=>this.dispose(old));return; }
    const element = new Audio(`${import.meta.env.BASE_URL}assets/audio/${def.file}`);
    element.loop = true; element.preload = 'auto'; element.volume = 0; element.muted = this.muted;
    const v: MusicVoice = { element, file:def.file, mix: 0, gain: def.volume, fade: 0, disposed: false, waiting:!!old&&!old.element.paused&&old.mix>0, starting:false };
    this.track = v; this.voices.add(v); this.routeTone(v);
    if(v.waiting&&old)this.fade(old,0,160,()=>{this.dispose(old);v.waiting=false;if(!this.hidden)this.start(v);});
    else {if(old)this.dispose(old);if(!this.hidden)this.start(v);}
  }
  private start(v: MusicVoice): void {
    if (v.disposed || v !== this.track || this.hidden || v.waiting || v.starting) return;
    v.starting=true;
    void v.element.play().then(() => {
      if (v.disposed || v !== this.track || this.hidden) { v.element.pause(); return; }
      this.fade(v, 1, 900);
    }).catch(() => { /* Retry only on a gesture or foreground return. */ }).finally(()=>{v.starting=false;});
  }
  private fade(v: MusicVoice, to: number, ms: number, done?: () => void): void {
    cancelAnimationFrame(v.fade);
    const from = v.mix, start = performance.now();
    const step = () => {
      if (v.disposed) return;
      const k = Math.min(1, (performance.now() - start) / ms);
      v.mix = from + (to - from) * k; this.volume(v);
      if (k < 1) v.fade = requestAnimationFrame(step); else { v.fade = 0; done?.(); }
    };
    v.fade = requestAnimationFrame(step);
  }
  private dispose(v: MusicVoice): void {
    v.disposed = true; cancelAnimationFrame(v.fade); v.element.pause();
    v.element.removeAttribute('src'); v.element.load(); this.voices.delete(v);
  }
}
export const audio = new AudioHooks();
if(import.meta.hot)import.meta.hot.dispose(()=>audio.destroy());
