import type Phaser from 'phaser';
import type {PrologueManifest} from './types';
import type {PrologueAssetPort} from './PrologueAssetCache';
type Request={controller:AbortController;image?:HTMLImageElement;url?:string;timer?:ReturnType<typeof setTimeout>;reject:(reason:unknown)=>void;};
/** Owns only prologue downloads; never resets a scene/shared FX loader. */
export function prologueTexturePort(scene:Phaser.Scene,manifest:PrologueManifest):PrologueAssetPort {
 const frames=new Map(Object.values(manifest.assets).flatMap(a=>a.frames.map(f=>[f.key,f] as const)));
 const requests=new Map<string,Request>(),owned=new Set<string>();
 const cleanup=(r:Request)=>{if(r.timer)clearTimeout(r.timer);if(r.image){r.image.onload=null;r.image.onerror=null;}if(r.url)URL.revokeObjectURL(r.url);};
 return {
  has:key=>scene.textures.exists(key),
  load:key=>{
   if(scene.textures.exists(key))return Promise.resolve();
   const frame=frames.get(key);if(!frame)return Promise.reject(Error('Unknown prologue frame '+key));
   return new Promise<void>((resolve,reject)=>{
    const r:Request={controller:new AbortController(),reject};requests.set(key,r);
    r.timer=setTimeout(()=>{if(requests.get(key)!==r)return;requests.delete(key);r.controller.abort();cleanup(r);if(r.image)r.image.src='';reject(Error('Prologue download timed out'));},15000);
    fetch(new URL(import.meta.env.BASE_URL+'assets/prologue/'+frame.file,document.baseURI).href,{signal:r.controller.signal}).then(response=>{
     if(!response.ok)throw Error('Prologue image HTTP '+response.status);return response.blob();
    }).then(blob=>{
     if(requests.get(key)!==r)return;
     r.url=URL.createObjectURL(blob);const img=r.image=new Image();img.decoding='async';
     img.onload=()=>{
      if(requests.get(key)!==r){cleanup(r);return;}
      if(!scene.textures.exists(key)){scene.textures.addImage(key,img);owned.add(key);}
      cleanup(r);requests.delete(key);resolve();
     };
     img.onerror=()=>{cleanup(r);requests.delete(key);reject(Error('Cannot decode prologue PNG'));};img.src=r.url;
    }).catch(error=>{if(requests.get(key)===r){cleanup(r);requests.delete(key);reject(error);}});
   });
  },
  cancel:key=>{const r=requests.get(key);if(!r)return;requests.delete(key);r.controller.abort();cleanup(r);if(r.image)r.image.src='';r.reject(new DOMException('Canceled','AbortError'));},
  remove:key=>{if(owned.delete(key)&&scene.textures.exists(key))scene.textures.remove(key);},
 };
}
