export interface NativePlacement {id:string;x:number;y:number;width:number;depth?:number;motion?:'spin'|'belt'|'sway'|'vibrate'|'blink';axis?:'center'|'top';}
/** Curated additions outside the walking lanes. Existing blockers and encounter positions stay authoritative. */
// Composición 2026-12-10: en el callejón queda como mucho un vehículo por pantalla. Se retiraron motorcycle_black (6470),
// car_green (7000, tapado por el contenedor empujable) y el barril decorativo de 6700, pegado a los barriles destructibles.
// Detalle en docs/ENVIRONMENT-COMPOSITION-AUDIT.md.
export const NATIVE_LAYOUT:NativePlacement[]=[
 {id:'car_white',x:5150,y:758,width:760},
 {id:'traffic_light',x:4420,y:767,width:155},
 {id:'trashcan',x:3870,y:765,width:100},{id:'transformer',x:5200,y:751,width:180},
 {id:'motorcycle_red',x:5710,y:766,width:360},
 {id:'car_gray',x:7780,y:756,width:760},
 {id:'pallet',x:6030,y:750,width:250},
 {id:'tyres',x:7950,y:760,width:190},{id:'junction_box',x:8620,y:360,width:110},
 {id:'sewer_arch',x:10120,y:744,width:820,depth:-73},
 {id:'sewer_arch',x:12400,y:744,width:850,depth:-73},
 {id:'sewer_wall',x:10800,y:742,width:920,depth:-76},
 {id:'sewer_wall',x:12000,y:742,width:920,depth:-76},
 {id:'pump',x:11320,y:751,width:280,motion:'vibrate'},
 {id:'pipe_tee',x:10600,y:229,width:120,depth:-74.4},{id:'pipe_tee',x:12000,y:229,width:120,depth:-74.4},{id:'pipe_tee',x:12680,y:229,width:120,depth:-74.4},
 {id:'pipe_tee',x:11300,y:229,width:120,depth:-74.4},{id:'pipe_tee',x:15130,y:124,width:126,depth:-74.4},
 {id:'pipe_tee',x:13440,y:124,width:126,depth:-74.4},{id:'pipe_tee',x:14110,y:134,width:150,depth:-74.4},{id:'pipe_tee',x:14980,y:124,width:126,depth:-74.4},{id:'pipe_tee',x:15760,y:134,width:150,depth:-74.4},
 {id:'junction_box',x:10700,y:410,width:110,depth:-72},
 {id:'grate',x:11800,y:450,width:180,depth:-72},
 {id:'control_panel',x:12810,y:751,width:160,motion:'blink'},
 {id:'conveyor',x:14250,y:752,width:640,motion:'belt'},
 {id:'gear',x:14380,y:620,width:135,axis:'center',motion:'spin'},
 {id:'press_frame',x:14710,y:955,width:800,depth:774},
 {id:'rail',x:15400,y:470,width:570,depth:-72},
 {id:'beacon',x:14710,y:300,width:62,axis:'center',motion:'blink'},
 {id:'glass',x:16000,y:760,width:180},{id:'barricade',x:16480,y:764,width:260},
 {id:'fence',x:18000,y:748,width:520},{id:'tyres',x:21150,y:757,width:180},
 {id:'glass',x:20750,y:758,width:180},
 {id:'road_sign',x:8300,y:749,width:110,depth:749},
];
