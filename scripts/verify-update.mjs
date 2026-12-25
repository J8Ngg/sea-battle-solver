import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium,webkit,devices} from 'playwright';

// Exercise the production service worker's actual lifecycle with two fixture
// revisions. Only the shell marker and cache identity vary, not application code.
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const base=process.env.VITE_BASE_PATH||'/sea-battle-solver/';
let revision=1;
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=createServer(async(req,res)=>{
  try {
    const pathname=new URL(req.url,'http://localhost').pathname;
    if(!pathname.startsWith(base)||pathname.includes('..')) {res.writeHead(404).end();return;}
    const name=pathname.slice(base.length)||'index.html';
    let contents=await readFile(`${root}${name}`);
    if(name==='sw.js') contents=Buffer.from(contents.toString().replace(/const CACHE = PREFIX \+ [^;]+;/,`const CACHE = PREFIX + 'update-fixture-${revision}';`));
    // Simulate an edge still serving revision 1 on both ordinary HTML URLs.
    const fresh=new URL(req.url,'http://localhost').searchParams.get('build')==='update-fixture-'+revision;
    if(name==='index.html') contents=Buffer.from(contents.toString().replace('<head>',`<head><meta name="qa-build" content="${fresh?revision:1}">`));
    const extension=name.slice(name.lastIndexOf('.'));
    // Pages serves cacheable HTML. A new worker must fetch the new shell even
    // when the previous HTML is still fresh in the browser's HTTP cache.
    const cacheControl = name === 'sw.js' ? 'no-store' : 'public, max-age=600';
    res.writeHead(200,{'Content-Type':types[extension]||'application/octet-stream','Cache-Control':cacheControl}).end(contents);
  } catch {res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const url=`http://127.0.0.1:${server.address().port}${base}`;
const savedValues=page=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage).map(([key,value])=>[key,JSON.parse(value)])));
try {
  for(const [name,engine] of Object.entries({chromium,webkit})) {
    revision=1;
    const browser=await engine.launch();
    try {
      const context=await browser.newContext({...devices['iPhone 13']});
      const page=await context.newPage();
      await page.goto(url);
      await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
      await page.reload();
      await page.waitForFunction(()=>Boolean(navigator.serviceWorker.controller));
      await page.getByRole('button',{name:/^A1 unknown/}).click();
      await page.getByRole('button',{name:'Miss',exact:true}).click();
      await page.getByLabel('Heatmap',{exact:true}).check();
      await page.locator('#about > summary').tap();
      await page.waitForFunction(()=>localStorage.getItem('sea-battle-solver:about-open')==='true');
      const before=await savedValues(page);
      revision=2;
      await page.evaluate(async()=>{const registration=await navigator.serviceWorker.ready;await registration.update();});
      await page.waitForFunction(async()=>Boolean((await navigator.serviceWorker.ready).waiting));
      // The old tab must remain on revision 1, even through reload while it owns
      // a controller. Its observations and settings are not tied to asset caches.
      assert.equal(await page.locator('meta[name="qa-build"]').getAttribute('content'),'1');
      await page.reload();
      assert.equal(await page.locator('meta[name="qa-build"]').getAttribute('content'),'1');
      assert.deepEqual(await savedValues(page),before);
      await page.close();
      const next=await context.newPage();
      // Poll the lifecycle state from an uncontrolled same-origin page. The app
      // itself never skips waiting or takes over an existing controlled client.
      await next.goto(new URL('icon.svg',url).href);
      await next.waitForFunction(async()=>{
        const registration=await navigator.serviceWorker.getRegistration();
        return registration?.active?.state==='activated'&&!registration.waiting;
      });
      await next.goto(url);
      assert.equal(await next.locator('meta[name="qa-build"]').getAttribute('content'),'2');
      await next.getByRole('button',{name:'A1 miss',exact:true}).waitFor();
      assert.equal(await next.getByLabel('Heatmap',{exact:true}).isChecked(),true);
      assert.equal(await next.locator('#about').evaluate(el=>el.open),true);
      await context.setOffline(true);
      await next.reload();
      await next.waitForFunction(()=>/^[A-J](10|[1-9])$/.test(document.querySelector('.next-coordinate')?.textContent??''));
      assert.deepEqual(await savedValues(next),before);
      assert.equal(await next.locator('#about').evaluate(el=>el.open),true);
      const caches=await next.evaluate(()=>window.caches.keys());
      assert.equal(caches.some(key=>key.endsWith('update-fixture-1')),false);
      assert.equal(caches.some(key=>key.endsWith('update-fixture-2')),true);
      console.log(`${name}: waiting update, old-tab preservation, next-launch activation, cache cleanup, offline fresh worker, game/preferences PASS`);
      await context.close();
    } finally {await browser.close();}
  }
} finally {await new Promise(resolve=>server.close(resolve));}
