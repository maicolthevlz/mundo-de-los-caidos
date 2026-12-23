import type { VividCue } from '../vividity/moves';
import type { HitLevel } from '../config/types';

/**
 * Public effect names and the shared sample mixer. One foreground effect at a
 * time, quiet environmental details, and no synthetic oscillator fallback.
 */
export type SfxKind = VividCue | 'whoosh' | 'whoosh_heavy' | 'thud' | 'chain' | 'morph' | 'zap' | 'pickup' | 'coin' | 'alarm' | 'tell' | 'wall' | 'bowl'
  // --- hooks de la iteración 9 (menús, vida, ambiente, jefe)
  | 'menuMove' | 'menuConfirm' | 'menuBack' | 'enemyHit' | 'lifeLost' | 'gameOver' | 'lightBuzz' | 'steam' | 'machinery' | 'bossIntro' | 'explode' | 'logoHit' | 'tick' | 'distant'
  // --- NIVEL 3 · OLIMPO CAÍDO: ambiente del escenario y voz sonora de Zeus.
  // Procedurales como el resto; son los GANCHOS, sustituir el cuerpo por audio real no toca a nadie más.
  | 'olympusWind' | 'distantThunder' | 'divineHum' | 'templeRumble'
  | 'zeusIntro' | 'zeusAttack' | 'zeusLightning' | 'zeusPhase' | 'zeusDefeat'
  // --- NIVEL 4 · INFIERNO: ambiente (cadenas, fuego lejano, viento de ceniza) y voces de Azael y Susanoo
  | 'hellWind' | 'chainRattle' | 'distantFire' | 'infernalRumble' | 'gateGroan'
  | 'azaelIntro' | 'azaelAttack' | 'azaelSeal' | 'azaelPhase' | 'azaelRetreat'
  | 'susanooIntro' | 'susanooSlash' | 'susanooStorm' | 'susanooPhase' | 'susanooDefeat'
  // --- NIVEL 5 · VACÍO ETERNO: ambiente (silencio con cuerpo) y voz de Buda
  | 'voidTone' | 'voidChime' | 'mirrorStep' | 'voidBreath'
  | 'budaIntro' | 'budaPalm' | 'budaCounter' | 'budaPhase' | 'budaDefeat'
  // --- MINI NIVEL 6 · EL ORIGEN ROTO: la grieta y la forma final de Azael
  | 'riftOpen' | 'riftPulse' | 'realityCrack' | 'fragmentHum'
  | 'originIntro' | 'originRift' | 'originPhase' | 'originDefeat'
  | 'cloth' | 'footstep' | 'victory' | 'block' | 'enemyDeath' | 'jump' | 'footstepWood' | 'footstepAsh' | 'footstepDirt' | 'footstepInferno'
  | 'wolfHowl' | 'wolfGrowl' | 'wolfClaw' | 'wolfCrush' | 'electricCharge' | 'flashKick' | 'flashPunch' | 'thunderKick'
  | 'voltImpact' | 'warp' | 'superClimax' | 'raijinDive' | 'chainCast' | 'chainPull' | 'chainWhirl' | 'chainFinisher' | 'seismicSlam'
  | 'grabCatch' | 'grabEscape' | 'throwBody' | 'weaponEquip' | 'weaponThrow' | 'weaponBreak' | 'projectileCast' | 'projectileBreak' | 'guardBreak'
  | 'glassBreak' | 'woodBreak' | 'metalBreak' | 'landSoft' | 'landHeavy' | 'footstepWet' | 'footstepMetal' | 'footstepStone'
  | 'heal' | 'energyPickup' | 'secretFound' | 'checkpoint' | 'comboMilestone' | 'multiKill' | 'superReady' | 'energyEmpty'
  | 'herculesRoar' | 'herculesSlam' | 'herculesDemon' | 'thorHammer' | 'divineCast' | 'enemyPounce' | 'enemyCast' | 'enemyBlink' | 'enemyHeavy';
/** Camas de ambiente. `olympus` = Nivel 3 (viento de altura + coro divino lejano). */
export type AmbientKind = 'city' | 'sewer' | 'factory' | 'menu' | 'wind' | 'olympus' | 'hell' | 'void' | 'origin';
export type HitFamily = 'plain' | 'blue' | 'claw' | 'metal';

export { Sfx } from './SampleMixer';
