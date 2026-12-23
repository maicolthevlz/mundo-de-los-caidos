import { LEVEL1_CAMPAIGN } from './data/level1';
import { LEVEL2_CAMPAIGN } from './data/level2';
import { LEVEL3_CAMPAIGN } from './data/level3';
import { LEVEL4_CAMPAIGN } from './data/level4';
import { LEVEL5_CAMPAIGN } from './data/level5';
import { LEVEL6_CAMPAIGN } from './data/level6';
import type { CampaignSection } from './types';

/** Registro de secciones de campaña por nivel (1–6). */
const BY_LEVEL: Record<number, CampaignSection[]> = { 1: LEVEL1_CAMPAIGN, 2: LEVEL2_CAMPAIGN, 3: LEVEL3_CAMPAIGN, 4: LEVEL4_CAMPAIGN, 5: LEVEL5_CAMPAIGN, 6: LEVEL6_CAMPAIGN };

export function campaignSections(level: number): CampaignSection[] { return BY_LEVEL[level] ?? []; }
export const ALL_CAMPAIGN_SECTIONS = (): CampaignSection[] => Object.values(BY_LEVEL).flat();
