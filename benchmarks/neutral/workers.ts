import { createServer } from 'node:http';
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { chromium,webkit,devices } from 'playwright';
import { build } from 'vite';
import { quantile } from '../statistics';
import fixtures from './fixtures.json';
import { newGame } from '../../src/engine/types';

const bundle=await build({configFile:false,logLevel:'error',build:{write:false,lib:{
  entry:fileURLToPath(new URL('./probe.worker.ts',import.meta.url)),formats:['es']}}});
const output=Array.isArray(bundle)?bundle[0].output[0]:null;
if(output?.type!=='chunk') throw new Error('Expected a single module worker');
const script=output.code;
const server=createServer((req,res)=>{
  if(req.url==='/probe.js') res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'max-age=600'}).end(script);
  else res.writeHead(200,{'Content-Type':'text/html'}).end('<!doctype html><title>Local worker probe</title>');
});
await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
const address=server.address();
if(!address || typeof address==='string') throw new Error('Server missing');
const results=[];
try {
  for(const engine of [chromium,webkit]) {
    const browser=await engine.launch();
    try {
      const page=await browser.newPage({...devices['iPhone 13']});
      // tsx preserves function names with a helper that Playwright cannot serialize.
      // Only the page-side measurement harness needs it. The module worker is built by Vite.
      await page.addInitScript({content:'globalThis.__name = fn => fn'});
      await page.goto('http://127.0.0.1:'+address.port+'/');
      const scenarios={opening:newGame(),...fixtures};
      const measurements=await page.evaluate(async states=>{
        let sequence=0,stale=0,partial=0,discarded=0;
        const issue=(state:typeof states.opening,method:string,kill=false,expire=false)=>
          new Promise<{ms:number,inside:number,extra:number,reason:string,work:number,cell:number|null,first:number}>((resolve,reject)=>{
          const start=performance.now(),id=++sequence,key=JSON.stringify([state,method]);
          const worker=new Worker('/probe.js',{type:'module'});
          let first=0,baseline='';
          const timeout=setTimeout(()=>{worker.terminate();reject(Error('Worker timeout'));},6000);
          function close(){clearTimeout(timeout);worker.terminate();}
          worker.onerror=()=>{close();reject(Error('Worker failure'));};
          const valid=(d:{id?:number,key?:string}|null)=>d&&d.id===sequence&&d.id===id&&d.key===key;
          for(const bad of [null,{id:id-1,key},{id,key:'stale'},{}]){
            if(valid(bad))reject(Error('stale accepted'));else discarded++;
          }
          worker.onmessage=({data})=>{
            if(!valid(data)){stale++;return;}
            const ms=performance.now()-start;
            if(data.partial){first=ms;baseline=JSON.stringify(data.baseline);partial++;return;}
            close();
            const b=data.baseline,a=data.decision;
            if(method==='guard'&&JSON.stringify(b)!==baseline)return reject(Error('changed baseline'));
            if(!b||!a||!['ready','complete'].includes(b.status)||
               (b.status==='ready'&&(a.cell===null||b.certification==='none'))||
               (a.cell!==b.recommendation&&!(a.reason==='sample'&&a.estimate>0))||
               (b.method==='Exact'&&a.work!==0)||(expire&&a.reason!=='time'))
              return reject(Error('invalid response '+JSON.stringify(a)));
            resolve({ms,inside:data.inside,extra:data.extra,reason:a.reason,cell:a.cell,work:a.work,first:first||ms});
          };
          worker.postMessage({id,key,state,method,expire});
          if(kill)setTimeout(()=>{sequence++;close();resolve({ms:performance.now()-start,inside:0,extra:0,reason:'terminated',cell:null,work:0,first});},2);
        });
        const cold=await issue(states.after20,'guard');
        const rows=[];
        const methods=['standard','guard'];
        for(const [name,s] of Object.entries(states)) {
          for(let i=0;i<33;i++)for(let j=0;j<2;j++){
            const method=methods[(j+i)%2];
            const sample=await issue(s,method);
            if(i>=3) rows.push({name,method,...sample});
          }
        }
        const canceled=[];
        for(let i=0;i<25;i++)canceled.push(await issue(states.manual,'guard',true));
        const final=await issue(states.after40,'guard');
        const expired=await issue(states.opening,'guard',false,true);
        return {cold,rows,canceled,final,stale,discarded,partial,expired};
      },scenarios);
      const stats=(xs:number[])=>[.5,.95,.99,1].map(p=>Number(quantile(xs,p).toFixed(3)));
      const aggregated=Object.entries(scenarios).flatMap(([name,s])=>['standard','guard'].map(method=>{
        const b=solve(s,{maxMs:Infinity});
        const expected=refine(s,b,method==='guard'?'guard':'standard',Infinity);
        const subset=measurements.rows.filter(x=>x.name===name&&x.method===method);
        for(const r of subset){
          if(r.cell!==(r.reason==='time'?b.recommendation:expected.cell)||r.reason!=='time'&&r.reason!==expected.reason)
            throw Error('unexpected result '+name+' '+JSON.stringify(r));
        }
        return {name,method,n:subset.length,roundTrip:stats(subset.map(x=>x.ms)),inside:stats(subset.map(x=>x.inside)),
          baselineReady:stats(subset.map(x=>x.first)),extra:stats(subset.map(x=>x.extra)),maxWork:Math.max(...subset.map(x=>x.work)),
          reasons:[...new Set(subset.map(x=>x.reason))],timeouts:subset.filter(x=>x.reason==='time').length};
      }));
      const result={browser:engine.name(),version:browser.version(),cold:measurements.cold,stale:measurements.stale,
        discarded:measurements.discarded,partial:measurements.partial,expired:measurements.expired,
        killed:measurements.canceled.filter(x=>x.reason==='terminated').length,final:measurements.final,
        cancelMs:stats(measurements.canceled.map(x=>x.ms)),aggregated};
      results.push(result);
      console.log(result.browser,result.killed,result.stale,Math.max(...aggregated.filter(x=>x.method==='guard').map(x=>x.roundTrip[1])));
    } finally {await browser.close();}
  }
} finally {server.close();}
const out=process.argv[2]??'workers-local';
if(!/^[a-z0-9-]+$/.test(out)) throw new Error('Bad file name');
writeFileSync(new URL('../results/neutral-sampling/'+out+'.json',import.meta.url),
  JSON.stringify({cpu:cpus()[0].model,scriptBytes:Buffer.byteLength(script),percentiles:['median','p95','p99','max'],results},null,2)+'\n',{flag:'wx'});
import { solve } from '../../src/engine/solver';
import { refine } from './policy';
