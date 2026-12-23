import type {FxSeqDef} from './FxSequences';
/** Native-pixel masters/individual frames: assets_src/vfx_production.
 * Asset inspection is recorded separately from gameplay visual acceptance.
 */
export const PRODUCTION_FX: Record<string,FxSeqDef> = {
  prod_kiba_combo:{key:'prod_kiba_combo',fps:60,anchor:'hand',blend:'add',altoDeseado:90,origin:[200/512,300/512]},
  prod_kiba_ground_wave:{key:'prod_kiba_ground_wave',fps:32,anchor:'ground',blend:'add',anchoDeseado:300,origin:[.5,420/512]},
  prod_luna_firebolt:{key:'prod_luna_firebolt',fps:32,anchor:'center',blend:'normal',altoDeseado:95,origin:[.5,.5],phases:{spawn:[0,5],loop:[6,13],impact:[14,19],fade:[20,23]}},
  prod_soren_void_arc:{key:'prod_soren_void_arc',fps:48,anchor:'weapon',blend:'normal',altoDeseado:150,origin:[.5,.5]},
  prod_azael_fracture:{key:'prod_azael_fracture',fps:34,anchor:'center',blend:'normal',altoDeseado:190,origin:[.5,.5],holds:{3:.5}},
  prod_hercules_slam:{key:'prod_hercules_slam',fps:30,anchor:'ground',blend:'normal',anchoDeseado:520,origin:[.5,420/512],holds:{1:.5}},
  prod_kiba_launcher:{key:'prod_kiba_launcher',fps:48,anchor:'hand',blend:'add',altoDeseado:180,origin:[.5,420/512]},
  prod_kiba_crack:{key:'prod_kiba_crack',fps:24,anchor:'ground',blend:'normal',anchoDeseado:280,origin:[.5,420/512]},
  prod_kiba_aura:{key:'prod_kiba_aura',fps:36,anchor:'ground',blend:'add',altoDeseado:380,origin:[.5,460/512],phases:{spawn:[0,5],loop:[6,17],fade:[18,23]}},
  prod_kiba_dive:{key:'prod_kiba_dive',fps:48,anchor:'foot',blend:'add',altoDeseado:170,origin:[.5,.5]},
  prod_grab_contact:{key:'prod_grab_contact',fps:40,anchor:'center',blend:'normal',altoDeseado:60,origin:[.5,.5]},
  prod_throw_release:{key:'prod_throw_release',fps:40,anchor:'center',blend:'normal',altoDeseado:110,origin:[.5,.5]},
  prod_electric_residue:{key:'prod_electric_residue',fps:18,anchor:'ground',blend:'add',anchoDeseado:245,origin:[.5,420/512]},
  prod_fire_embers:{key:'prod_fire_embers',fps:18,anchor:'center',blend:'normal',altoDeseado:100,origin:[.5,460/512]},
  prod_void_portal:{key:'prod_void_portal',fps:28,anchor:'center',blend:'normal',altoDeseado:240,origin:[.5,.5],phases:{spawn:[0,5],loop:[6,17],fade:[18,23]}},
  prod_physical_rush:{key:'prod_physical_rush',fps:48,anchor:'ground',blend:'normal',anchoDeseado:180,origin:[.5,420/512]},
  prod_kiba_kick_cel:{key:'prod_kiba_kick_cel',fps:60,anchor:'foot',blend:'normal',altoDeseado:170,origin:[200/512,380/512],phases:{spawn:[0,9],fade:[10,15]}},
  prod_kiba_charge:{key:'prod_kiba_charge',fps:40,anchor:'hand',blend:'normal',altoDeseado:105,origin:[.5,.5],phases:{spawn:[0,3],loop:[4,11],fade:[12,15]}},
  prod_electric_contact:{key:'prod_electric_contact',fps:60,anchor:'center',blend:'normal',altoDeseado:170,origin:[.5,.5],phases:{spawn:[0,11],fade:[12,19]}},
  prod_luna_flame_arc:{key:'prod_luna_flame_arc',fps:60,anchor:'hand',blend:'normal',altoDeseado:145,origin:[200/512,300/512],phases:{spawn:[0,9],fade:[10,15]}},
  prod_luna_chrono_field:{key:'prod_luna_chrono_field',fps:40,anchor:'ground',blend:'normal',anchoDeseado:660,origin:[.5,420/512],phases:{spawn:[0,5],loop:[6,15],impact:[16,19],fade:[20,23]}},
  prod_luna_inferno:{key:'prod_luna_inferno',fps:40,anchor:'ground',blend:'normal',anchoDeseado:840,origin:[.5,420/512],phases:{spawn:[0,5],loop:[6,13],impact:[14,19],fade:[20,23]}},
  prod_soren_vortex:{key:'prod_soren_vortex',fps:40,anchor:'ground',blend:'normal',anchoDeseado:580,origin:[.5,420/512],phases:{spawn:[0,5],loop:[6,15],impact:[16,19],fade:[20,23]}},
  prod_soren_mark:{key:'prod_soren_mark',fps:32,anchor:'chest',blend:'normal',altoDeseado:80,origin:[.5,.5],phases:{spawn:[0,3],loop:[4,11],fade:[12,15]}},
  prod_soren_contact:{key:'prod_soren_contact',fps:60,anchor:'center',blend:'normal',altoDeseado:160,origin:[.5,.5],phases:{spawn:[0,9],fade:[10,15]}},
  prod_azael_radiant_arc:{key:'prod_azael_radiant_arc',fps:60,anchor:'weapon',blend:'normal',altoDeseado:160,origin:[200/512,300/512],phases:{spawn:[0,9],fade:[10,15]}},
  prod_azael_lance:{key:'prod_azael_lance',fps:40,anchor:'center',blend:'normal',altoDeseado:105,origin:[.5,.5],phases:{spawn:[0,5],loop:[6,13],impact:[14,19],fade:[20,23]}},
  prod_azael_seal:{key:'prod_azael_seal',fps:40,anchor:'ground',blend:'normal',anchoDeseado:600,origin:[.5,420/512],phases:{spawn:[0,5],loop:[6,15],impact:[16,19],fade:[20,23]}},
  prod_azael_judgment:{key:'prod_azael_judgment',fps:40,anchor:'ground',blend:'normal',anchoDeseado:880,origin:[.5,420/512],phases:{spawn:[0,5],loop:[6,13],impact:[14,19],fade:[20,23]}},
  prod_physical_claw:{key:'prod_physical_claw',fps:60,anchor:'hand',blend:'normal',altoDeseado:160,origin:[180/512,300/512],phases:{spawn:[0,9],fade:[10,15]}},
  prod_physical_contact:{key:'prod_physical_contact',fps:60,anchor:'center',blend:'normal',altoDeseado:135,origin:[.5,.5],phases:{spawn:[0,9],fade:[10,15]}},
};
// A cancelled stroke releases its actual drawn fragments, rather than an
// opacity tween on a fully formed image. Ranges refer to individual drawings.
for(const [id,split,last] of [
  ['prod_kiba_combo',8,11],['prod_kiba_ground_wave',12,15],['prod_soren_void_arc',10,15],
  ['prod_azael_fracture',12,15],['prod_hercules_slam',16,19],['prod_kiba_launcher',8,11],
  ['prod_kiba_crack',9,11],['prod_kiba_dive',9,11],['prod_grab_contact',5,7],
  ['prod_throw_release',5,7],['prod_electric_residue',8,11],['prod_fire_embers',8,11],['prod_physical_rush',8,11],
] as const)PRODUCTION_FX[id].phases={spawn:[0,split-1],fade:[split,last]};
PRODUCTION_FX.prod_azael_fracture.phases={spawn:[0,2],impact:[3,11],fade:[12,15]};
for(const name of ['prod_luna_firebolt','prod_azael_lance'])PRODUCTION_FX[name].phaseSizes={spawn:{reference:'loop',height:95},loop:{reference:'loop',height:95},impact:{reference:'impact',height:160},fade:{reference:'impact',height:160}};

export const PRODUCTION_BY_CHAR:Record<string,string[]> = {
  KIBA:['prod_kiba_combo','prod_kiba_ground_wave','prod_kiba_launcher','prod_kiba_crack','prod_kiba_aura','prod_kiba_dive','prod_kiba_kick_cel'],
  SOREN:['prod_soren_void_arc','prod_soren_vortex','prod_soren_mark','prod_soren_contact'],
  LUNA:['prod_luna_firebolt','prod_luna_flame_arc','prod_luna_chrono_field','prod_luna_inferno'],
  AZAEL:['prod_azael_fracture','prod_azael_radiant_arc','prod_azael_lance','prod_azael_seal','prod_azael_judgment'],
  BRANN:['prod_physical_claw','prod_physical_contact','prod_hercules_slam'],
};
PRODUCTION_BY_CHAR.KIBA.push('prod_kiba_charge','prod_electric_contact','prod_kiba_storm','prod_physical_claw','prod_hercules_slam');
PRODUCTION_FX.prod_kiba_storm={key:'prod_kiba_storm',fps:40,anchor:'ground',blend:'normal',anchoDeseado:640,origin:[.5,420/512],phases:{spawn:[0,5],loop:[6,13],impact:[14,19],fade:[20,23]}};
PRODUCTION_FX.prod_kiba_bolt={key:'prod_kiba_bolt',fps:48,anchor:'ground',blend:'normal',altoDeseado:440,origin:[.5,460/640],phases:{spawn:[0,3],impact:[4,9],fade:[10,15]}};
PRODUCTION_BY_CHAR.KIBA.push('prod_kiba_bolt');
