import type { SfxKind } from '../core/Sfx';

export type Point = readonly [number, number];
export type Box = readonly [number, number, number, number];
export type ComicTransition = 'fade' | 'slide' | 'diagonal' | 'ink' | 'silhouette' | 'energy' | 'match' | 'page';
export interface ComicLayer {
  asset: string;
  /** Posición local en la viñeta. Los frames comparten escala y anclaje. */
  anchor: Point;
  size: number;
  fit?: 'width' | 'height';
  depth?: number;
  alpha?: number;
  at?: number;
  until?: number;
  drift?: Point;
  parallax?: number;
  /** Duraciones por dibujo, sin interpolación entre poses. */
  frames?: readonly number[];
  loop?: boolean;
  motionAt?: number;
  cut?: boolean;
  overflow?: boolean;
}
export interface ComicText {
  kind: 'caption' | 'dialogue' | 'shout' | 'whisper' | 'thought' | 'supernatural' | 'divine' | 'demonic' | 'sound' | 'title';
  text: string;
  at: number;
  until?: number;
  position: Point;
  width: number;
  /** Punta del globo en coordenadas de página. */
  tail?: Point;
  speaker?: string;
  angle?: number;
}
export interface ComicPanel {
  id: string;
  box: Box;
  at?: number;
  until?: number;
  appear?: 'fade' | 'left' | 'right' | 'diagonal';
  /** Polígono normalizado dentro de la caja. */
  shape?: readonly Point[];
  border?: false;
  resize?: { at: number; duration: number; to: Box; keepScale?: boolean };
  camera?: { pan: Point; zoom?: number };
  backdrop?: number;
  layers: readonly ComicLayer[];
}
export interface ComicPage {
  id: string;
  sources: readonly number[];
  duration: number;
  transition: ComicTransition;
  paper?: number;
  panels: readonly ComicPanel[];
  text?: readonly ComicText[];
  sounds?: readonly { at: number; kind: SfxKind }[];
}
