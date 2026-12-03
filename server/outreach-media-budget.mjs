import {statfs} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {setTimeout as delay} from 'node:timers/promises';

export const MiB=1024*1024;
export function mediaBudget(contentLength, duration){
  const maximumVideoBytes=100*MiB;
  const videoBytes=Number.isSafeInteger(contentLength)&&contentLength>0&&contentLength<=maximumVideoBytes
    ? Math.min(maximumVideoBytes,contentLength+MiB):maximumVideoBytes;
  const maximumDuration=Math.max(3600,Number.isFinite(duration)&&duration>0?Math.ceil(duration*1.1+10):0);
  const maximumAudioBytes=Math.ceil(maximumDuration*160000/8*1.1)+2*MiB;
  // Original + remuxed video, separate audio, AAC output, JPEG/container
  // overhead, and (when needed) the additional compressed video.
  const workingBytes=2*videoBytes+25*MiB+maximumAudioBytes+2*MiB+(videoBytes>50*MiB?50*MiB:0);
  return {videoBytes,maximumDuration,maximumAudioBytes,workingBytes};
}
export async function planMedia(metadata,{fetcher=fetch}={}){
  let length;
  try{
    const r=await fetcher(metadata.videoUrl,{method:'HEAD',signal:AbortSignal.timeout(10000)});
    if(r.ok&&r.headers.get('content-type')?.startsWith('video/'))length=Number(r.headers.get('content-length'));
    await r.body?.cancel();
  }catch{/* Missing HEAD metadata uses the original maximum download bound. */}
  return mediaBudget(length,metadata.duration);
}
export class DiskBudget{
  constructor({readFree=async()=>{const d=await statfs(tmpdir());return d.bavail*d.bsize;},keepFree=256*MiB,sleep=delay}={}){
    this.readFree=readFree;this.keepFree=keepFree;this.sleep=sleep;
    this.reserved=0;this.active=0;this.maximumActive=0;this.maximumReserved=0;
  }
  async acquire(bytes,check=()=>{}){
    if(!Number.isSafeInteger(bytes)||bytes<=0)throw new Error('Invalid disk reservation');
    for(;;){
      check();const free=await this.readFree();check();
      if(free>=this.keepFree+this.reserved+bytes){
        this.reserved+=bytes;this.active++;
        this.maximumActive=Math.max(this.maximumActive,this.active);
        this.maximumReserved=Math.max(this.maximumReserved,this.reserved);
        let released=false;
        return()=>{if(!released){released=true;this.reserved-=bytes;this.active--;}};
      }
      if(!this.active)throw new Error('Disk safeguard: insufficient room for the next bounded transfer');
      await this.sleep(200);
    }
  }
}
