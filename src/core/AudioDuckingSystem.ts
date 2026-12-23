/** Presentation-only envelopes. Strongest request wins, rather than multiplying into silence. */
export class AudioDuckingSystem {
 private holds=new Map<string,{left:number;gain:number}>();gain=1;
 request(id:string,ms:number,gain:number):void {this.holds.set(id,{left:Math.min(5000,Math.max(0,ms)),gain:Math.max(.15,Math.min(1,gain))});}
 update(dt:number):number {for(const [id,h] of this.holds){h.left-=dt;if(h.left<=0)this.holds.delete(id);}const target=Math.min(1,...[...this.holds.values()].map(h=>h.gain));this.gain+=(target-this.gain)*(1-Math.exp(-dt/(target<this.gain?12:140)));if(Math.abs(this.gain-1)<.001)this.gain=1;return this.gain;}
 clear():void {this.holds.clear();this.gain=1;}
}
