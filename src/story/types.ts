import type { CharId } from '../config/characters';
import type { SfxKind, AmbientKind } from '../core/Sfx';

/** Un caption puede variar por personaje seleccionado. */
export type StoryText = string | Record<CharId, string>;

export type StageKind = 'skyline' | 'street' | 'march' | 'hero' | 'title' | 'stormSky' | 'stormLand' | 'olympusSky' | 'olympusRuins' | 'riftDark' | 'riftFire';

export interface ShotCaption { at: number; dur: number; text: StoryText; speaker?: string }
export interface ShotPortrait { who: 'HERO' | CharId | 'NARRATOR'; side: 'L' | 'R'; at: number; dur: number }
export interface ShotFx { at: number; kind: 'flash' | 'shake' | 'lightning' | 'quake' | 'redpulse' }

/** Plano de una cinemática: escenario + cámara + texto + retrato + FX + sonido (todo por datos). */
export interface ShotTitle { kicker: string; name: string; sub?: string; color?: number; glow?: string }
export interface Shot {
  id: string;
  /** Sólo para stage 'title': rótulo del nivel. */
  title?: ShotTitle;
  dur: number;
  stage: StageKind;
  fadeIn?: number; fadeOut?: number;
  /** Cámara: zoom [de, a] y desplazamiento en px [de, a] a lo largo del plano. */
  cam?: { zoom?: [number, number]; x?: [number, number]; y?: [number, number] };
  caption?: ShotCaption;
  portrait?: ShotPortrait;
  fx?: ShotFx[];
  sfx?: { at: number; kind: SfxKind }[];
  /** Gancho de voz (TODO: audio real). */
  voice?: string;
  music?: string;
}

export interface StoryScript {
  id: string;
  ambient?: AmbientKind;
  music?: string;
  /** Escena a la que se pasa al terminar o saltar. */
  next: { scene: string; data?: object };
  shots: Shot[];
}
