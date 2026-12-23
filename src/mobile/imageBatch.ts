import type Phaser from 'phaser';

type Entry = [key: string, url: string];
type BatchIndex = Record<string, [offset: number, length: number]>;

/** Decode packed mobile sprites locally instead of opening one WebView request per cel. */
export function queueImageBatch(loader: Phaser.Loader.LoaderPlugin, name: string, entries: Entry[]): void {
  if (!entries.length) return;
  const batch = `mobile_${name}`;
  const base = new URL(import.meta.env.BASE_URL+'assets/mobile/',document.baseURI);
  const url = new URL(name+'.bin',base).href;
  const queue = (buffer?: ArrayBuffer) => {
    let dataOffset = 0;
    let index: BatchIndex = {};
    if (buffer) {
      try {
        const length = new DataView(buffer).getUint32(0,true);
        dataOffset = 4+length;
        index = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,length)));
      } catch { buffer=undefined; }
    }
    const path = loader.path;
    loader.setPath('');
    for (const [key, source] of entries) {
      const filename = new URL(source,document.baseURI).pathname.split('/').pop() ?? '';
      const item = index[filename];
      if (!buffer || !item || item[0] < 0 || item[1] <= 0 || dataOffset+item[0]+item[1]>buffer.byteLength) {
        loader.image(key,source);
        continue;
      }
      const blob = new Blob([new Uint8Array(buffer,dataOffset+item[0],item[1])],{type:'image/avif'});
      const local = URL.createObjectURL(blob);
      loader.once(`filecomplete-image-${key}`,()=>URL.revokeObjectURL(local));
      loader.image(key,local);
    }
    loader.setPath(path);
  };
  const error=(file: Phaser.Loader.File) => {
    if (file.key!==batch || file.type!=='binary') return;
    loader.off('loaderror',error);
    queue();
  };
  loader.on('loaderror',error);
  loader.once(`filecomplete-binary-${batch}`,(_key: string,_type: string,buffer: ArrayBuffer) => {
    loader.off('loaderror',error);
    loader.cacheManager.binary.remove(batch);
    queue(buffer);
  });
  loader.binary(batch,url);
}
