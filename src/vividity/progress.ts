import { loadout } from '../progression/loadout';
import { skillById, type Skill, type Slot, type Style } from './tree';

export interface VividitySave {
  unlocked: string[];
  normal: Partial<Record<Slot, string>>;
  divine: Partial<Record<Slot, string>>;
  style: Exclude<Style, 'divine'>;
  ascensionEquipped: boolean;
}

export const emptyVividity = (): VividitySave => ({
  unlocked: [], normal: {}, divine: {}, style: 'original', ascensionEquipped: false,
});

function saved(): VividitySave {
  return loadout.data.vividity ??= emptyVividity();
}

export const vividity = {
  has(id: string): boolean {
    return saved().unlocked.includes(id);
  },
  get count(): number {
    return saved().unlocked.length;
  },
  get style(): Exclude<Style, 'divine'> {
    const style = saved().style;
    return this.has(style) ? style : 'original';
  },
  get ascension(): boolean {
    return saved().ascensionEquipped && this.has('god');
  },
  move(slot: Slot, divine = false): string | undefined {
    const id = saved()[divine ? 'divine' : 'normal'][slot];
    if (id && this.has(id)) return id;
  },
  missing(skill: Skill): readonly string[] {
    return skill.requires.filter(id => !this.has(id));
  },
  unlock(id: string): boolean {
    const skill = skillById(id);
    if (!skill || this.has(id) || this.missing(skill).length || loadout.shards < skill.price) return false;
    saved().unlocked.push(id);
    loadout.spendShards(skill.price);
    return true;
  },
  equipped(skill: Skill): boolean {
    const perk = skill.perk;
    if (perk.kind === 'move') return this.move(perk.slot, perk.divine) === skill.id;
    if (perk.kind === 'style') return this.style === perk.style;
    if (perk.kind === 'form') return this.ascension;
    return this.has(skill.id);
  },
  toggle(skill: Skill): void {
    if (!this.has(skill.id)) return;
    const data = saved();
    const perk = skill.perk;
    if (perk.kind === 'move') {
      const slots = data[perk.divine ? 'divine' : 'normal'];
      if (slots[perk.slot] === skill.id) delete slots[perk.slot];
      else slots[perk.slot] = skill.id;
    }
    if (perk.kind === 'style' && perk.style !== 'divine') {
      data.style = this.equipped(skill) ? 'original' : perk.style;
    }
    if (perk.kind === 'form') data.ascensionEquipped = !this.ascension;
    loadout.save();
  },
};
