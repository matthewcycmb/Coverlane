import {mkdtempSync,readFileSync,writeFileSync,copyFileSync,rmSync} from 'node:fs';import {tmpdir} from 'node:os';import {join} from 'node:path';import {execFileSync,spawn} from 'node:child_process';import {createServer} from 'node:http';import {createRequire} from 'node:module';
const work=mkdtempSync(join(tmpdir(),'coverlane-network-'));const require=createRequire(import.meta.url);let server;
try{
 const {patchPlaylist}=require('../plugins/withResponsiveAudioQueue.js');writeFileSync(join(work,'AudioPlaylist.swift'),patchPlaylist(readFileSync('node_modules/expo-audio/ios/AudioPlaylist.swift','utf8')).replace('import ExpoModulesCore\n','').replaceAll('preferredForwardBufferDuration = 10', 'preferredForwardBufferDuration = '+(process.env.QA_BUFFER || '10')));
 copyFileSync('tests/native/AudioQueueStubs.swift',join(work,'Stubs.swift'));copyFileSync('tests/native/AudioNetworkCore.swift',join(work,'main.swift'));
 writeFileSync(join(work,'AudioSource.swift'),readFileSync('node_modules/expo-audio/ios/AudioSource.swift','utf8').replace('import ExpoModulesCore','import Foundation'));
 // Noise produces a realistic AAC bitrate. The tested native player is muted
 // twice (isMuted and volume=0); no audio is emitted on the laptop.
 execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','anoisesrc=color=pink:sample_rate=44100','-t','12','-c:a','aac','-b:a','128k','-movflags','+faststart',join(work,'test.m4a')]);
 execFileSync('swiftc',['-O',join(work,'Stubs.swift'),join(work,'AudioSource.swift'),join(work,'AudioPlaylist.swift'),join(work,'main.swift'),'-o',join(work,'test')],{stdio:'inherit'});
 let fault=true;
 const bytes=readFileSync(join(work,'test.m4a'));
 server=createServer((req,res)=>{if(req.url==='/recover'){fault=false;res.writeHead(200);res.end();return}if(req.url==='/fault.m4a' && fault){res.writeHead(403,{'Cache-Control':'no-store'});res.end();return}const match=/bytes=(\d+)-(\d*)/.exec(req.headers.range||'');const from=match?Number(match[1]):0;const end=match&&match[2]?Math.min(Number(match[2]),bytes.length-1):bytes.length-1;
  let timer;const sendHeaders=()=>{if(res.destroyed)return;res.writeHead(match?206:200,{'Content-Type':'audio/mp4','Content-Length':end-from+1,'Accept-Ranges':'bytes',...(match?{'Content-Range':`bytes ${from}-${end}/${bytes.length}`}:{})});if(req.method==='HEAD'){res.end();return}let cursor=from,stalled=false;const chunk=()=>{if(res.destroyed)return;if(cursor>end){res.end();return}if(!stalled&&cursor>=65536&&req.url==='/slow.m4a'){stalled=true;timer=setTimeout(chunk,2000);return}const next=Math.min(cursor+2048,end+1);res.write(bytes.subarray(cursor,next));cursor=next;timer=setTimeout(chunk,60)};chunk()};timer=setTimeout(sendHeaders,req.url==='/pause.m4a'?2000:500);res.on('close',()=>clearTimeout(timer));
 });await new Promise(r=>server.listen(0,'127.0.0.1',r));
 await new Promise((resolve,reject)=>{const child=spawn(join(work,'test'),[`http://127.0.0.1:${server.address().port}`],{stdio:'inherit'});const timer=setTimeout(()=>child.kill('SIGTERM'),40000);child.on('exit',code=>{clearTimeout(timer);code===0?resolve():reject(new Error(`Native network check failed (${code})`))})});
}finally{if(server){server.closeAllConnections();await new Promise(r=>server.close(r))}rmSync(work,{recursive:true,force:true})}
