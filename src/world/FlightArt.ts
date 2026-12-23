import type Phaser from 'phaser';
import sockets from './flightSockets.json';

const FOLDER='assets/arcade/flight/';
export const FLIGHT_TEXTURES=Object.keys(sockets) as (keyof typeof sockets)[];
export type FlightTexture=keyof typeof sockets;
export const flightTexture=(id:FlightTexture)=>'flight_'+id;
export const flightArtReady=(scene:Phaser.Scene)=>FLIGHT_TEXTURES.every(id=>scene.textures.exists(flightTexture(id)));

export function preloadFlightArt(scene:Phaser.Scene):void {
  for(const id of FLIGHT_TEXTURES)if(!scene.textures.exists(flightTexture(id)))
    scene.load.image(flightTexture(id),new URL(import.meta.env.BASE_URL+FOLDER+id+'.png',document.baseURI).href);
}

export function releaseFlightArt(scene:Phaser.Scene):void {
  for(const id of FLIGHT_TEXTURES){const key=flightTexture(id);if(scene.textures.exists(key))scene.textures.remove(key);}
}

export function flightImage(scene:Phaser.Scene,id:FlightTexture):Phaser.GameObjects.Image {
  return scene.add.image(0,0,flightTexture(id));
}

type SpriteSocket={origin:[number,number];mouth?:[number,number];hands?:[number,number]};

export function pose(image:Phaser.GameObjects.Image,id:FlightTexture,scale:number):void {
  const pins=sockets[id] as SpriteSocket;
  image.setTexture(flightTexture(id)).setOrigin(pins.origin[0],pins.origin[1]).setScale(scale);
}

export function mouth(image:Phaser.GameObjects.Image,id:FlightTexture):{x:number;y:number} {
  const pins=sockets[id] as SpriteSocket;
  const tip=pins.mouth??[.92,.45];
  return localPoint(image,pins.origin,tip);
}

export function riderHands(image:Phaser.GameObjects.Image,id:FlightTexture):{x:number;y:number}|undefined {
  const pins=sockets[id] as SpriteSocket;
  if(pins.hands)return localPoint(image,pins.origin,pins.hands);
}

function localPoint(image:Phaser.GameObjects.Image,origin:[number,number],point:[number,number]):{x:number;y:number} {
  return {x:image.x+(point[0]-origin[0])*image.displayWidth,y:image.y+(point[1]-origin[1])*image.displayHeight};
}
