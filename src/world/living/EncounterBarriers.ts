import Phaser from 'phaser';
import {FLOOR,GAME_W} from '../../config/gameConfig';
/** Visible boundary markers sit on the existing physical camera limits. */
export class EncounterBarriers {
 private gates:Phaser.GameObjects.Graphics[]=[];private amount=0;private locked=false;
 constructor(scene:Phaser.Scene,private level:number){for(let i=0;i<2;i++)this.gates.push(scene.add.graphics().setDepth(1040).setVisible(false));}
 setLocked(on:boolean):void {this.locked=on;}
 update(scroll:number,dt:number):void {
  this.amount+=(Number(this.locked)-this.amount)*Math.min(1,dt/120);
  for(const [side,g] of this.gates.entries()){
   g.clear().setVisible(this.amount>0.015).setAlpha(this.amount*0.85).setPosition(scroll+(side?GAME_W-FLOOR.edgePad:FLOOR.edgePad),0);
   const color=this.level===3?0xecc678:this.level===2?0x697583:0x735653;
   if(this.level===3){g.lineStyle(4,color,0.6);for(let y=FLOOR.top;y<=FLOOR.bottom;y+=28)g.strokeEllipse(0,y,24,50);}
   else if(this.level===2){g.fillStyle(0x292e36,1);for(let i=0;i<8;i++){const y=FLOOR.top+i*34;g.fillTriangle(-25,y+25,4,y-12,28,y+25);g.lineStyle(2,color,0.8).lineBetween(-20,y+20,4,y-8);}}
   else {g.lineStyle(5,color,1);for(let y=FLOOR.top;y<FLOOR.bottom;y+=45){g.lineBetween(-20,y,20,y+25);g.lineBetween(20,y,-20,y+25);}g.lineStyle(7,0x25272c,1).lineBetween(-22,FLOOR.top-25,-22,FLOOR.bottom+8).lineBetween(22,FLOOR.top-25,22,FLOOR.bottom+8);}
  }
 }
 destroy():void {for(const g of this.gates)g.destroy();this.gates=[];}
}
