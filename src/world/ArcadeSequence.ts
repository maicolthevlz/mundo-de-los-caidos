/** Single active sequence. Its clock advances with world simulation and resets on retry. */
export class ArcadeSequence {
  state:'ready'|'running'|'failed'|'cleared'='ready';
  age=0;

  start():void {this.age=0;this.state='running';}
  tick():number {return this.state==='running'?++this.age:this.age;}
  fail():void {if(this.state==='running')this.state='failed';}
  clear():void {if(this.state==='running')this.state='cleared';}
}
