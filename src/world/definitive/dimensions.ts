/** Locked environmental reference: Kiba's canonical opaque height is about 333 world px. */
export const ENVIRONMENT_UNITS={heroHeight:333,heroMeters:1.8,pixelsPerMeter:185};
export const ENVIRONMENT_DIMENSIONS={
 car:{width:760,height:260,meters:[4.1,1.4],perspective:'street-three-quarter',contactDepth:34,shadowWidth:660},
 van:{width:900,height:380,meters:[4.86,2.05],perspective:'street-three-quarter',contactDepth:38,shadowWidth:770},
 pickup:{width:900,height:310,meters:[4.86,1.68],perspective:'street-three-quarter',contactDepth:38,shadowWidth:770},
 motorcycle:{width:360,height:220,meters:[1.95,1.2],perspective:'street-three-quarter',contactDepth:26,shadowWidth:280},
 barrel:{width:112,height:172,meters:[.61,.93],perspective:'floor-upright',contactDepth:20,shadowWidth:150},
 crate_wood:{width:130,height:128,meters:[.7,.69],perspective:'floor-three-quarter',contactDepth:20,shadowWidth:150},
 crate_ind:{width:170,height:150,meters:[.92,.81],perspective:'floor-three-quarter',contactDepth:24,shadowWidth:200},
 dumpster:{width:320,height:255,meters:[1.73,1.38],perspective:'floor-three-quarter',contactDepth:30,shadowWidth:260},
 door:{width:340,height:480,meters:[1.84,2.59],perspective:'wall-front',contactDepth:0,shadowWidth:0},
 floor_grate:{width:210,height:60,meters:[1.14,.32],perspective:'floor-oblique',contactDepth:0,shadowWidth:0},
} as const;
