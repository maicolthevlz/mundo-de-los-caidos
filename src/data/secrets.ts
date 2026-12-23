// SECRETOS (V1): objetos escondidos en la zona alta del suelo (detrás de decorado) por nivel. Aparecen al acercarse la cámara.
// kind: 'food' (vida oculta) o 'rare' (gema de score). Se guardan en UnlockSystem y abren la galería.
import type { PickupId } from '../arcade/loot';
export interface SecretSpawn { id: string; x: number; y: number; item: PickupId; hint: string }
export const SECRETS: Record<number, SecretSpawn[]> = {
  1: [
    { id: 's1_alley', x: 1750, y: 784, item: 'pts_rare', hint: 'Callejón tras la farola' },
    { id: 's1_food', x: 6100, y: 786, item: 'hp_large', hint: 'Botiquín tras los bidones' },
  ],
  2: [
    { id: 's2_stone', x: 5200, y: 786, item: 'pts_rare', hint: 'Piedra rúnica escondida' },
    { id: 's2_food', x: 9400, y: 784, item: 'hp_large', hint: 'Ofrenda tras el árbol' },
  ],
  3: [
    { id: 's3_pillar', x: 4300, y: 786, item: 'pts_rare', hint: 'Detrás de la columna rota' },
    { id: 's3_food', x: 8800, y: 784, item: 'hp_large', hint: 'Néctar del Olimpo' },
  ],
};
