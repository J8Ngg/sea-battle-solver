import {readdir,writeFile,mkdir} from 'node:fs/promises';
import {cpus} from 'node:os';
import {chromium,webkit,devices} from 'playwright';

const url=process.argv[2]||'http://127.0.0.1:4173/sea-battle-solver/';
const workerFile=(await readdir(new URL('../dist/assets/',import.meta.url))).find(name=>name.startsWith('solver.worker-'));
if(!workerFile) throw new Error('Build the production bundle first.');
const rules={size:10,fleet:[4,3,3,2,2,2,1,1,1,1],noTouch:true,hitContinues:true};
const empty={rules,misses:[],hits:[],sunk:[],unavailable:[]};
const states={opening:empty,targeting:{...empty,misses:[0,8,22,33,58],hits:[32],sunk:[[73,74,75,76],[14]]},exact:{...empty,rules:{...rules,size:4,fleet:[2,1]},misses:[5]}};
const percentile=(values,p)=>{const sorted=[...values].sort((a,b)=>a-b);const i=(sorted.length-1)*p;return sorted[Math.floor(i)]+(sorted[Math.ceil(i)]-sorted[Math.floor(i)])*(i%1);};
const rows=[];
for(const [browserName,engine] of Object.entries({chromium,webkit})) {
  const browser=await engine.launch();
  try {
    const context=await browser.newContext({...devices['iPhone 13']});
    const page=await context.newPage();
    await page.goto(url);
    await page.waitForFunction(()=>/^[A-J](10|[1-9])$/.test(document.querySelector('.next-coordinate')?.textContent??''));
    for(const [stateName,state] of Object.entries(states)) for(const maxNodes of [8000,80000]) {
      const samples=await page.evaluate(async({state,maxNodes,workerURL})=>{
        const samples=[];
        // Five warm-up workers followed by 50 measured fresh workers. Asset/OS
        // caches are warm; each worker still starts a new JS engine and solver.
        for(let i=0;i<55;i++) {
          const start=performance.now();
          let ticks=0;
          const heartbeat=setInterval(()=>ticks++,1);
          const worker=new Worker(workerURL,{type:'module'});
          try {
            const result=await new Promise((resolve,reject)=>{
              const timeout=setTimeout(()=>reject(new Error('Worker measurement timed out')),10000);
              worker.onmessage=({data})=>{clearTimeout(timeout);if(data.error)reject(new Error(data.error));else resolve(data.result);};
              worker.onerror=()=>{clearTimeout(timeout);reject(new Error('Worker failed'));};
              worker.postMessage({id:i,state,options:{strategy:'information',maxNodes,maxMs:maxNodes===8000?700:2500}});
            });
            if(result.status!=='ready') throw new Error(`Unexpected status: ${result.status}`);
            if(i>=5) samples.push({solverMs:result.elapsedMs,roundTripMs:performance.now()-start,ticks,method:result.method});
          } finally {clearInterval(heartbeat);worker.terminate();}
        }
        return samples;
      },{state,maxNodes,workerURL:new URL(`assets/${workerFile}`,url).href});
      const row={browser:browserName,version:browser.version(),state:stateName,maxNodes,samples,
        solverP50:percentile(samples.map(s=>s.solverMs),.5),solverP95:percentile(samples.map(s=>s.solverMs),.95),
        roundTripP50:percentile(samples.map(s=>s.roundTripMs),.5),roundTripP95:percentile(samples.map(s=>s.roundTripMs),.95),
        samplesWithHeartbeat:samples.filter(s=>s.ticks>0).length};
      rows.push(row);
      console.log(`${browserName} ${stateName} ${maxNodes}: solver p50/p95 ${row.solverP50.toFixed(2)}/${row.solverP95.toFixed(2)} ms; round trip ${row.roundTripP50.toFixed(2)}/${row.roundTripP95.toFixed(2)} ms`);
    }
    await context.close();
  } finally {await browser.close();}
}
const report={createdAt:new Date().toISOString(),environment:{node:process.version,cpu:cpus()[0]?.model,platform:process.platform,viewport:390,deviceEmulation:'iPhone 13',physicalMobile:false,cpuThrottling:false},workerFile,rows};
const text=`# Browser worker measurements\n\nMeasured ${report.createdAt} on ${report.environment.cpu}, ${process.platform}, Node ${process.version}. Real Chromium/WebKit on desktop hardware with a 390 px iPhone viewport; **not physical iPhone performance**. No CPU throttling. Production module worker; 5 warm-ups then 50 new workers per row. Asset caches warm. Strategy: information gain. Budgets match the UI, including 700/2500 ms cooperative caps. Solver timing excludes worker startup; round trip includes startup, messaging, and result delivery, but not React paint.\n\n| Browser | Position | Branch budget | Solver p50 / p95 ms | Round trip p50 / p95 ms | Main-thread heartbeat observed |\n|---|---|---:|---:|---:|---:|\n${rows.map(r=>`| ${r.browser} ${r.version} | ${r.state} | ${r.maxNodes} | ${r.solverP50.toFixed(2)} / ${r.solverP95.toFixed(2)} | ${r.roundTripP50.toFixed(2)} / ${r.roundTripP95.toFixed(2)} | ${r.samplesWithHeartbeat}/50 |`).join('\n')}\n\nA main-thread timer ran during each sampled worker; this checks thread separation, not frame rate or touch latency. Rapid input and cancellation are separately covered by browser/regression tests. These three deterministic positions are not a worst-case performance bound. Reproduce with a production preview running: \`npm run measure:workers -- ${url}\`. WebKit needs supported system dependencies; see verification notes. [Raw timings](performance.json).\n`;
await mkdir(new URL('../docs/',import.meta.url),{recursive:true});
await writeFile(new URL('../docs/performance.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
await writeFile(new URL('../docs/performance.md',import.meta.url),text);
