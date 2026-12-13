import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const url=process.argv[2]||'https://detectives3d.rvlabs.app/';
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const errors=[];
try {
  for(const [width,height] of [[390,844],[360,640]]){
    const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,locale:'es-ES'});
    const p=await ctx.newPage();p.setDefaultTimeout(25000);
    p.on("requestfailed",r=>console.log("failed",r.url().slice(0,120),r.failure()));p.on("console",c=>{if(c.type()==="error") console.log(c.text().slice(0,100))});
    p.on('pageerror',e=>errors.push(e.message));
    p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),r.url()])});
    await p.goto(url);await p.locator('#start').waitFor();
    assert.equal(await p.locator('html').getAttribute('lang'),'es');
    await p.waitForFunction(()=>navigator.serviceWorker.controller);
    const cache=await p.evaluate(async()=>{const keys=await caches.keys();return keys.find(k=>k.startsWith('villa-lluvia-'))});
    assert.ok(cache);
    await ctx.setOffline(true);await p.reload();await p.locator('#start').waitFor();
    await p.locator('#sound').tap();await p.locator('#players').tap();
    await p.locator('#start').tap();
    const canvas=await p.locator('canvas').boundingBox();
    const session=await ctx.newCDPSession(p);
    for(const [type,points] of [['touchStart',[{x:100,y:canvas.y+125}]],['touchMove',[{x:180,y:canvas.y+125}]],['touchEnd',[]]]){
      await session.send('Input.dispatchTouchEvent',{type,touchPoints:points});
    }
    await p.locator('#plus').tap();await p.locator('#reset').tap();
    await p.locator('.pin.map').tap();await p.locator('#locate').tap();
    const place=await p.locator('h1').innerText();
    await p.locator('.pin').tap();await p.locator('#actions').waitFor();
    await p.locator('#help').tap();await p.locator('#ok').tap();
    console.log(width,height,'offline, drag, zoom, marker, help',place,await p.locator('h1').innerText(),cache);
    await ctx.close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
