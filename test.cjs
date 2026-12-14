const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {join}=require('node:path');
const {execFileSync}=require('node:child_process');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
try{
const p=await browser.newPage({viewport:{width:1366,height:900}});
p.setDefaultTimeout(55000);
p.on('pageerror',e=>console.error(e));
p.on('console',m=>console.log(m.text()));
await p.goto(pathToFileURL(join(__dirname,'index.html')).href);
const place='43.8445855375814, -102.33543580403013';
await p.fill('#place',place);
await p.selectOption('#area','500');
await p.selectOption('#source','usgs');
const waitMap=async()=>{
 await p.waitForFunction(()=>!document.querySelector('#info').innerText.includes('Loading'));
 console.log(await p.textContent('#info'));
 assert.match(await p.textContent('#info'),/USGS 3DEP/);
};
await p.click('#frame');await waitMap();
const box=await p.locator('#map').boundingBox();
await p.mouse.move(box.x+120,box.y+120);await p.mouse.down();await p.mouse.move(box.x+170,box.y+160);await p.mouse.up();
assert.notEqual(await p.inputValue('#place'),place);await waitMap();
await p.click('#reset');assert.equal(await p.inputValue('#place'),place);
await p.click('#in');assert.equal(await p.inputValue('#area'),'250');await waitMap();
async function load(source){
 await p.click('#load');await p.waitForSelector('#load:enabled');
 const status=await p.textContent('#status');console.log(status);assert.match(status,source);
 assert(await p.isEnabled('#save'));
}
for(const [km,n] of [[250,64],[1000,128],[5000,256]]){
 await p.selectOption('#area',String(km));await p.selectOption('#mesh',String(n));
 assert(await p.isDisabled('#save'));
 await load(/USGS 3DEP/);
 const dl=p.waitForEvent('download');await p.click('#save');const file=await (await dl).path();
 const out=execFileSync('python3',[join(__dirname,'check_stl.py'),file],{encoding:'utf8'});
 console.log(out);assert.equal(parseInt(out),2*n*n+12*n);
 if(process.env.PREVIEW_DIR&&n===256){
 await waitMap();await p.screenshot({path:join(process.env.PREVIEW_DIR,'newterrain.png'),fullPage:true});
 await require('node:fs/promises').copyFile(file,join(process.env.PREVIEW_DIR,'fine.stl'));
 }
}
await p.route('https://elevation.nationalmap.gov/**',r=>r.abort());
await p.fill('#place',place+' ');
await p.selectOption('#area','100000');await p.selectOption('#source','auto');
await load(/Mapzen \(USGS unavailable\)/);
await p.setViewportSize({width:375,height:800});
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
await p.selectOption('#source','usgs');await p.click('#load');await p.waitForSelector('#load:enabled');
assert(await p.isDisabled('#save'));
console.log('Passed');
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
