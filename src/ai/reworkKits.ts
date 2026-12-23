import type {TacticalKit} from './tacticalKits';
export const REWORK_KITS:Record<'glacialRaider'|'crimsonWarlock'|'voidHerald',TacticalKit[]>={
 glacialRaider:[
  {role:'rusher',kind:'rush',animation:'attack2',fx:'glacialslash',range:[250,460],windup:34,active:14,recovery:42,cooldown:380,damage:10,statuses:['frozen'],reach:220},
  {role:'rusher',kind:'leap',animation:'special',fx:'glacialslash',range:[190,410],windup:38,active:18,recovery:42,cooldown:420,damage:8,statuses:['slowed'],reach:230},
 ],
 crimsonWarlock:[
  {role:'support',kind:'buff',animation:'special',fx:'bloodward',range:[340,850],windup:44,active:1,recovery:36,cooldown:480,damage:0,statuses:[]},
  {role:'caster',kind:'hex',animation:'attack2',fx:'cursedfire',range:[360,850],windup:44,active:1,recovery:36,cooldown:400,damage:4,statuses:['burning','cursed']},
 ],
 voidHerald:[
  {role:'summoner',kind:'summon',animation:'special',fx:'portal',range:[360,850],windup:56,active:1,recovery:44,cooldown:480,damage:0,statuses:[]},
  {role:'summoner',kind:'hex',animation:'attack2',fx:'voidseal',range:[360,850],windup:48,active:1,recovery:40,cooldown:420,damage:4,statuses:['bound','timeMarked']},
 ],
};
