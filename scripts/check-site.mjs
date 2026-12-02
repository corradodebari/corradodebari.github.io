// Local browser smoke checks. Uses an isolated Chrome profile and blocks GA
// requests so validation does not add visits to the production property.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const preview=path.join(root,'.site-preview');
fs.mkdirSync(preview,{recursive:true});
const profile=fs.mkdtempSync(path.join(preview,'chrome-'));
const chromePath=process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const data=JSON.parse(fs.readFileSync(path.join(root,'data/content.json'),'utf8'));
const papers=data.posts.filter(post=>post.section==='papers').sort((a,b)=>a.order-b.order);
const originalPaperIds=papers.map(post=>post.id);
const chronologicalIds=direction=>[
  ...papers.filter(post=>post.published).sort((a,b)=>direction*a.published.localeCompare(b.published)),
  ...papers.filter(post=>!post.published)
].map(post=>post.id);
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml'};
const server=http.createServer((request,response)=>{
  const url=new URL(request.url,'http://localhost');
  const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
  if(!file.startsWith(root+path.sep)){response.writeHead(403);response.end();return;}
  try {const body=fs.readFileSync(file);response.writeHead(200,{'Content-Type':types[path.extname(file)]||'text/plain'});response.end(body);}
  catch {response.writeHead(404);response.end('Not found');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const chrome=spawn(chromePath,['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','about:blank'],{stdio:'ignore'});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let socket;
let sequence=0;
const pending=new Map();
const errors=[];
try {
  let port;
  for(let i=0;i<100;i++){
    const portFile=path.join(profile,'DevToolsActivePort');
    if(fs.existsSync(portFile)){port=fs.readFileSync(portFile,'utf8').split('\n')[0];break;}
    await delay(100);
  }
  assert.ok(port,'Chrome did not start');
  const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  socket=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  socket.onmessage=event=>{
    const message=JSON.parse(event.data);
    if(message.id && pending.has(message.id)){
      const {resolve,reject,timer}=pending.get(message.id);clearTimeout(timer);pending.delete(message.id);
      if(message.error)reject(new Error(JSON.stringify(message.error)));else resolve(message.result);
    }
    if(message.method==='Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
  };
  function cdp(method,params={}){
    return new Promise((resolve,reject)=>{
      const id=++sequence;
      const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},10000);
      pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));
    });
  }
  async function evaluate(expression){
    const result=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  }
  async function navigate(file){
    await cdp('Page.navigate',{url:base+'/'+file});
    for(let i=0;i<100;i++){
      if(await evaluate('location.href === '+JSON.stringify(base+'/'+file)+' && document.readyState === "complete"'))return;
      await delay(50);
    }
    throw Error('Navigation timeout: '+file);
  }
  async function postIds(){
    return evaluate('Array.from(document.querySelectorAll(".post"),post=>post.dataset.id)');
  }
  async function screenshot(name){
    await evaluate('Promise.all(Array.from(document.images).filter(img => img.getBoundingClientRect().top < innerHeight && img.getBoundingClientRect().bottom > 0).map(img => img.decode()))');
    const capture=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});
    fs.writeFileSync(path.join(preview,name+'.png'),Buffer.from(capture.data,'base64'));
  }
  await cdp('Page.enable');await cdp('Runtime.enable');await cdp('Network.enable');
  await cdp('Emulation.setFocusEmulationEnabled',{enabled:true});
  await cdp('Network.setBlockedURLs',{urls:['*googletagmanager.com*','*google-analytics.com*','*analytics.google.com*']});
  await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:1100,deviceScaleFactor:1,mobile:false});
  await navigate('index.html');
  assert.equal(await evaluate('document.querySelector("h1").textContent'),'Posts');
  assert.equal(await evaluate('document.querySelectorAll(".header-social .icon-btn").length'),4);
  assert.equal(await evaluate('document.querySelector(".brand-portrait").getBoundingClientRect().width'),76);
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".brand-mark")).transform'),'matrix(2.1, 0, 0, 2.1, 0, 0)');
  assert.equal(await evaluate('document.querySelector("#section")'),null);
  assert.equal(await evaluate('document.querySelectorAll(".post").length'),31);
  assert.equal(await evaluate('document.querySelectorAll(".post:not([hidden])").length'),12);
  assert.equal(await evaluate('document.getElementById("sort").value'),'original');
  assert.deepEqual(await postIds(),originalPaperIds);
  assert.equal(await evaluate('document.querySelectorAll(".post time").length'),papers.length);
  assert.ok(await evaluate('Array.from(document.querySelectorAll(".post time")).every(time=>time.textContent.startsWith("Published "))'));
  assert.equal(await evaluate('document.querySelectorAll(".post:not([data-section=papers]) img").length'),0);
  assert.equal(await evaluate('Array.from(window.dataLayer).filter(x=>x[0]==="config"&&x[1]==="G-FKZH5GRJXL").length'),1);
  for(const post of papers){
    const actual=await evaluate('document.querySelector('+JSON.stringify('[data-id="'+post.id+'"] h2 a')+').getAttribute("href")');
    assert.equal(actual,post.url.replace('https://corradodebari.github.io/',''));
    const displayedDate=await evaluate('document.querySelector('+JSON.stringify('[data-id="'+post.id+'"] time')+')?.getAttribute("datetime") ?? null');
    assert.equal(displayedDate,post.published);
    if(post.sourceFile)assert.ok(fs.existsSync(path.join(root,post.sourceFile)));
    if(post.thumbnail)assert.ok(fs.existsSync(path.join(root,post.thumbnail)));
  }
  await screenshot('feed-desktop');
  const socialPosition=await evaluate('(() => {const r=document.querySelector(".header-social .icon-btn").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
  await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',...socialPosition});
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".header-social .social-tooltip")).visibility'),'visible');
  await screenshot('header-tooltip');
  await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:0,y:0});
  await evaluate('document.addEventListener("click",event=>event.preventDefault(),{once:true});document.querySelector(".post h2 a").click()');
  assert.equal(await evaluate('Array.from(window.dataLayer).at(-1)[1]'),'select_content');
  await evaluate('document.getElementById("load-more").click()');
  assert.equal(await evaluate('document.querySelectorAll(".post:not([hidden])").length'),24);
  await navigate('index.html?sort=newest');
  assert.deepEqual(await postIds(),chronologicalIds(-1));
  await evaluate('document.getElementById("sort").value="oldest";document.getElementById("sort").dispatchEvent(new Event("change"))');
  assert.equal(await evaluate('new URLSearchParams(location.search).get("sort")'),'oldest');
  assert.deepEqual(await postIds(),chronologicalIds(1));
  await evaluate('history.back()');await delay(200);
  assert.equal(await evaluate('document.getElementById("sort").value'),'newest');
  assert.deepEqual(await postIds(),chronologicalIds(-1));
  await evaluate('document.getElementById("clear-filters").click()');
  assert.equal(await evaluate('location.search'),'');
  assert.equal(await evaluate('document.getElementById("sort").value'),'original');
  assert.deepEqual(await postIds(),originalPaperIds);
  await navigate('papers.html?sort=title');
  assert.deepEqual(await postIds(),[...papers].sort((a,b)=>a.title.localeCompare(b.title,'en')).map(post=>post.id));
  await evaluate('document.getElementById("clear-filters").click()');
  assert.deepEqual(await postIds(),originalPaperIds);
  await navigate('index.html?topic=rag&topic=workflows');
  const expected=data.posts.filter(p=>p.section==='papers'&&(p.topics.includes('rag')||p.topics.includes('workflows'))).length;
  assert.ok((await evaluate('document.getElementById("result-count").textContent')).includes('of '+expected+' posts'));
  await evaluate('document.getElementById("clear-filters").click()');
  assert.equal(await evaluate('location.search'),'');
  await navigate('index.html?q=zzzznonexistent');
  assert.equal(await evaluate('document.getElementById("empty-state").hidden'),false);
  await evaluate('document.getElementById("reset-empty").click()');
  assert.equal(await evaluate('document.querySelectorAll(".post:not([hidden])").length'),12);
  await navigate('index.html?section=projects');
  assert.equal(await evaluate('document.querySelectorAll(".post").length'),31);
  assert.equal(await evaluate('document.querySelectorAll(".post:not([data-section=papers])").length'),0);
  await navigate('projects.html');
  assert.equal(await evaluate('document.querySelectorAll(".post:not([hidden])").length'),data.posts.filter(post=>post.section==='projects').length);
  assert.equal(await evaluate('document.querySelectorAll(".post:not([hidden]) img").length'),0);
  await navigate('index.html');
  await evaluate('document.querySelector("input[value=rag]").click()');
  assert.equal(await evaluate('new URLSearchParams(location.search).get("topic")'),'rag');
  assert.equal(await evaluate('Array.from(window.dataLayer).at(-1)[1]'),'filter_posts');
  await evaluate('history.back()');await delay(200);
  assert.equal(await evaluate('document.querySelectorAll(".post:not([hidden])").length'),12);
  await navigate('topics.html');
  assert.equal(await evaluate('document.querySelectorAll(".topic-card").length'),15);
  await screenshot('topics-desktop');
  await evaluate('document.getElementById("topic-search").value="Graph";document.getElementById("topic-search").dispatchEvent(new Event("input"))');
  assert.equal(await evaluate('document.querySelectorAll(".topic-card:not([hidden])").length'),1);
  for(const section of data.sections){
    await navigate(section.id+'.html');
    assert.equal(await evaluate('document.querySelector("h1").textContent'),section.title);
    assert.equal(await evaluate('document.querySelectorAll(".post").length'),data.posts.filter(p=>p.section===section.id).length);
    assert.equal(await evaluate('Array.from(window.dataLayer).filter(x=>x[0]==="config"&&x[1]==="G-FKZH5GRJXL").length'),1);
    assert.equal(await evaluate('Array.from(document.links).filter(a => ["channels.html","platforms.html"].includes(a.getAttribute("href"))).length'),0);
    if(section.id==='papers')assert.deepEqual(await postIds(),originalPaperIds);
  }
  await navigate('about.html');
  assert.equal(await evaluate('document.querySelector(".nav-caption").textContent'),'EXPLORE MY ACTIVITIES');
  assert.equal(await evaluate('document.querySelectorAll(".about-contact .social-tooltip").length'),4);
  assert.ok(await evaluate('Array.from(document.querySelectorAll(".about-contact .icon-btn")).every(a=>document.getElementById(a.getAttribute("aria-describedby"))?.textContent.length>20)'));
  await evaluate('document.querySelector(".about-contact .icon-btn").focus()');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".about-contact .social-tooltip")).visibility'),'visible');
  await evaluate('document.activeElement.blur();window.scrollTo(0,0)');
  assert.ok((await evaluate('document.querySelector(".about").textContent')).includes('25 years'));
  await screenshot('about-desktop');
  await navigate('index.html');
  await evaluate('document.querySelector(".theme-toggle").click()');
  assert.equal(await evaluate('document.documentElement.dataset.theme'),'dark');
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".post h2 a")).color'),'rgb(236, 238, 232)');
  await screenshot('feed-dark');
  await navigate('topics.html');
  assert.equal(await evaluate('document.documentElement.dataset.theme'),'dark');
  await evaluate('document.querySelector(".theme-toggle").click()');
  for(const width of [375,320]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:true});
    for(const file of ['index.html','topics.html','papers.html','projects.html','about.html','initiatives.html']){
      await navigate(file);
      assert.equal(await evaluate('document.documentElement.scrollWidth <= window.innerWidth'),true,'Horizontal overflow: '+file+' at '+width);
    }
    await navigate('index.html');
    assert.equal(await evaluate('document.querySelectorAll(".header-social .icon-btn").length'),4);
    if(width===375)await screenshot('feed-mobile');
    await evaluate('document.querySelector(".topic-filter summary").click()');
    assert.equal(await evaluate('document.querySelector(".topic-filter fieldset").getBoundingClientRect().right <= innerWidth'),true);
    if(width===375)await screenshot('filters-mobile');
  }
  await cdp('Emulation.setScriptExecutionDisabled',{value:true});
  await navigate('index.html');
  assert.equal(await evaluate('document.querySelectorAll(".post:not([hidden])").length'),31);
  assert.deepEqual(await postIds(),originalPaperIds);
  await navigate('papers.html');
  assert.deepEqual(await postIds(),originalPaperIds);
  assert.equal(errors.length,0,'Browser errors: '+errors.join('; '));
  console.log('PASS: 7 pages, '+data.posts.length+' links, original paper order, '+papers.length+' publication dates, chronological/title sorts and reset, Papers-only Feed, social tooltips, Projects, no Channels, face crop, topic OR filters, URL/back, empty/reset, sections, pagination, Analytics queue, dark theme, mobile overflow and no-JavaScript content.');
  console.log('Screenshots saved to .site-preview/. Analytics network requests were blocked during checks.');
} finally {
  if(socket)socket.close();
  chrome.kill('SIGTERM');server.close();
}
