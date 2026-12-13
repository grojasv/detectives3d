import {chromium} from 'playwright-core';
import {createServer} from 'vite';
import assert from 'node:assert/strict';
// Inject a deterministic itinerary into the test server only. Puzzle logic and scoring stay real.
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
  name:'test-itinerary',enforce:'pre',transform(code,id){
    if(id.endsWith('/src/main.js'))return code.replace('const c=make(level);',`const c=make(level,'bakery'); window.caseData=c; c.clues.forEach((v,i)=>v.puzzle=window.order[i]);`)
    if(id.endsWith('/src/puzzles.js'))return code.replace('const task={root','window.root=root;const task={root').replace('task.tilt=tilt;','window.answer=task.answer;task.tilt=tilt;')
  }
}]});
await server.listen();
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader']});
const errors=[];
async function play(width,height,order,team,fail=false){
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,locale:'es-ES',reducedMotion:'reduce'});
  page.setDefaultTimeout(22000);
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.addInitScript(ids=>{window.order=ids;localStorage.setItem('d3.muted','true')},order);
  await page.goto(server.resolvedUrls.local[0]);
  const loc=s=>page.locator(s);
  async function tap(s){
    const target=loc(s).first();await target.waitFor();
    const box=await target.boundingBox();
    assert.ok(box.y>=-1&&box.y+box.height<=height+1&&box.x>=-1&&box.x+box.width<=width+1,s+' cut off '+JSON.stringify(box));
    await target.tap();
  }
  async function snap(name){
    if(!process.env.SNAPS)return;
    await page.waitForTimeout(360);await page.screenshot({path:'/tmp/villa-'+name+'.png'});
  }
  await loc('#start').waitFor();
  await snap('lobby-'+width);
  if(team)await tap('#players');
  await tap('#l'+(order.length-2));await tap('#start');
  for(const [k,id] of order.entries()){
    if(team)assert.match(await loc('.stats img').getAttribute('src'),new RegExp('twin'+(k%2+1)));
    await tap('#travel');await loc('#locate').waitFor();await snap('place-'+width+'-'+k);
    await tap('#locate');await tap('#locate');await loc('#actions').waitFor();
    await snap('puzzle-'+id);
    console.log(width,k,await loc('h1').innerText());
    if(k===0){await tap('#help');await tap('#repeat');await tap('#ok')}
    const answer=await page.evaluate(()=>window.answer);
    const digits=answer.match(/\d+/g).map(Number);
    const key=i=>tap('#actions .choices:last-child button:nth-child('+i+')');
    if(fail){
      const other=digits[0]===1?2:1;
      await key(other);await page.waitForTimeout(2100);await key(other);
      await loc('#next').waitFor();await tap('#next');await tap('#travel');await tap('#locate');await tap('#locate');
      await loc('#actions').waitFor();const val=await page.evaluate(()=>Number(window.answer.match(/\d+/)[0]));
      await key(val===1?2:1);await tap('#retry');
      assert.equal(await loc('.stats span').first().innerText(),'❤️❤️❤️');
      await page.close();return;
    }
    if(id===0){
      for(let j=1;j<=digits.length;j++){
        for(let i=0;i<3;i++)await tap('#actions .choices button:nth-child('+j+')');
      }
      await tap('#actions .primary');
    }else if(id===1){
      for(const d of digits)await tap('#actions .choices button:nth-child('+d+')');
      await tap('#actions .primary');
    }else if(id===4)await page.getByRole('button',{name:String(digits[0]),exact:true}).tap();
    else if(id===6){
      await tap('#actions .choices:first-child button');
      await page.waitForFunction(()=>document.querySelector('#actions button').textContent.includes('Repetir'));
      for(const d of digits)await key(d);
    }else await key(digits[0]);
    await loc('#next').waitFor();await tap('#next');
    if(team&&k<order.length-1)await tap('#pass');
  }
  await loc('.cast').waitFor();await snap('board-'+width);
  assert.equal(await loc('.notes button').count(),0);
  await loc('#note0').waitFor();
  assert.equal(await loc('.notes button').count(),1);
  const correct=await page.evaluate(()=>window.caseData.answer);
  await tap('#who'+correct);await snap('suspect-'+width);await tap('#choose');await loc('#again').waitFor();await snap('finish-'+width);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('d3.solved'))),1);
  await tap('#base');await tap('#album');await tap('#entry0');await tap('#returnAlbum');await tap('#ok');
  await page.close();
}
try{
  await play(360,640,[0,1,2,3],true);
  await play(640,360,[4,5,6],false);
  await play(390,844,[2,3,5],false,true);
  assert.deepEqual(errors,[]);
  console.log('Passed portrait, landscape, all 7 puzzles, duo, notebook, album, 2-miss reveal and 3-heart restart.');
}finally{console.log(errors);await browser.close();await server.close()}
