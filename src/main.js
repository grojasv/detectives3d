import './style.css';
import * as T from 'three';
import {say,hush,ding,store,muted,toggleMute,shuffle,pick} from './common.js';
import {locations,make,stories,characters,feature} from './cases.js';
import {stage,dispose} from './stage.js';
import {createSuspect} from './suspects.js';
import {investigation} from './puzzles.js';
import {addresses} from './world.js';

const $=id=>document.getElementById(id);
const on=(id,fn)=>$(id).onclick=fn;
const el=(id,text,cls='')=>'<button id="'+id+'" class="'+cls+'">'+text+'</button>';
const act=(id,text)=>el(id,text,'primary');
const place=id=>locations.find(p=>p.id===id);
const icon=n=>'<img alt="Detective '+n+'" src="/twin'+n+'.svg">';
const intro=$('intro'),dock=$('dock'),dialog=$('modal');
const modes=['Rápido','Clásico','Experto'];
let view,level=2,team=false,game,busy=false,stop=()=>{},timer;
let album=store.get('album',[]),total=Number(store.get('solved',0))||0;
if(!Array.isArray(album))album=[];
const targets={
  bakery:['la tarta','el horno','la carta','el saco de harina','la cesta de pan'],
  train:['la maleta roja','la locomotora','el reloj de la derecha','la maleta morada','la taquilla'],
  forest:['la puerta del árbol','la seta gigante','la flor del estanque','el cofre de madera','el farol izquierdo']
};
const captions={bakery:'Panadería',train:'Estación',forest:'Bosque'};
const menuNames=['El cofre secreto','El farol cifrado','El rastro de pisadas','El diamante perdido','El tesoro azul','La llave misteriosa','Las campanas musicales'];
const which=()=>team?1+(game.starter-1+game.step)%2:game.starter;
const hearts=()=>'<span aria-label="'+game.lives+' vidas">'+'❤️'.repeat(game.lives)+'🤍'.repeat(3-game.lives)+'</span>';
const current=()=>game.route[game.step];
const stats=()=>'<div class="stats">'+icon(which())+hearts()+'<span>🔍 '+game.step+' / '+game.clues.length+'</span></div>';
const screen=()=>document.body.dataset.screen;
function page(name,title,sub=''){
  stop();stop=()=>{};busy=false;
  hush();clearTimeout(timer);$('toast').hidden=true;
  document.body.dataset.screen=name;
  intro.innerHTML=sub+'<h1>'+title+'</h1>';dock.replaceChildren();
  $('brand').textContent=game?'CASO '+String(total+1).padStart(2,'0'):'VILLA LLUVIA';
  $('album').hidden=!!game;
  $('lens').hidden=name==='board';
}
function voice(text,example=''){
  const box=document.createElement('div');box.className='guide';
  box.innerHTML='<button aria-label="Volver a escuchar" id="speak"><img alt="" src="'+view.guide+'"></button><p>'+text+'</p>'+(example?el('help','💡 Ejemplo'):'');
  dock.prepend(box);on('speak',()=>say(text));
  if(example)on('help',()=>{if(!busy)explain(example)});
  if(game)say(text);
}
function modal(markup,words){
  hush();dialog.innerHTML=markup;
  if(!dialog.open)dialog.showModal();
  if(words)say(words);
}
function close(){hush();dialog.close()}
function explain(text){
  modal('<small>Así se hace</small><img class="medallion" src="'+view.guide+'" alt="Búho detective"><p>'+text+'</p><div class="row">'+el('repeat','↻ Repetir')+act('ok','¡Mi turno!')+'</div>',text);
  on('repeat',()=>say(text));on('ok',close);
}
function toast(text,ms=1200){
  clearTimeout(timer);$('toast').textContent=text;$('toast').hidden=false;
  timer=setTimeout(()=>$('toast').hidden=true,ms);
}
function sound(){ $('sound').textContent=muted?'🔇':'🔊';$('sound').setAttribute('aria-pressed',String(!muted)) }
function lobby(){
  game=null;page('lobby','Detectives<em>de Villa Lluvia</em>');
  view.world('town',1,true);
  dock.innerHTML='<div class="setup"><div class="switch">'+modes.map((m,i)=>el('l'+(i+1),m)).join('')+'</div><div class="row">'+el('players','')+act('start','Nuevo caso  →')+'</div></div>';
  function refresh(){
    for(let i=1;i<=3;i++)$('l'+i).setAttribute('aria-pressed',String(level===i));
    $('players').innerHTML=icon(1)+(team?icon(2):'')+(team?'Dúo':'Solo');
    $('players').setAttribute('aria-label',team?'Dos jugadoras. Cambiar a una':'Una jugadora. Cambiar a dos');
    $('players').setAttribute('aria-pressed',String(team));
  }
  refresh();
  for(let i=1;i<=3;i++)on('l'+i,()=>{level=i;refresh();say(modes[i-1]+'. '+(i+2)+' pistas.')});
  on('players',()=>{team=!team;refresh();say(team?'Jugad por turnos.':'Una jugadora.')});
  on('start',start);
  voice('Gira el pueblo con un dedo. ¡Elige un caso!','Elige la duración y toca «Nuevo caso». En modo Dúo, cada gemela investiga una pista. Juntadlas para descubrir quién fue.');
}
function start(){
  close();ding([392,523,659]);
  const c=make(level);
  const rest=shuffle(locations.map(p=>p.id).filter(k=>k!==c.location));
  const route=[c.location,...rest];
  while(route.length<c.clues.length)route.push(pick(locations.map(p=>p.id).filter(p=>p!==route.at(-1))));
  const spots=Object.fromEntries(locations.map(p=>[p.id,shuffle([0,1,2,3,4])]));
  const starter=team?store.get('next',1):1;
  if(team)store.set('next',3-starter);
  game={...c,step:0,lives:3,starter,route,indices:route.map(p=>spots[p].pop()),misses:{},out:new Set(),shown:0,remaining:5000};
  map();
}
function map(){
  const id=current(),p=place(id);
  page('map',game.title,stats());view.world('town',which());
  const [x,z]=addresses[id];
  const go=()=>{if(busy)return;busy=true;ding([494]);view.walk(x*.59,z*.55,location)};
  view.marker(new T.Vector3(x,2.4,z),p.name,p.icon+' '+captions[id],go,'pin map');
  dock.innerHTML=act('travel','Ir '+({train:'a la estación',forest:'al bosque',bakery:'a la panadería'})[id]);
  on('travel',go);
  const article=id==='forest'?'el ':'la ';
  const msg=(game.step?'La siguiente pista está en ':'Empecemos en ')+article+p.name+'.';
  voice(msg,'Arrastra para recorrer el mapa. Toca el cartel dorado para viajar con tu detective.');
  if(!game.step)say(game.title+' '+msg);
}
function location(){
  const id=current(),index=game.indices[game.step],name=targets[id][index];
  page('location',place(id).name,stats());
  const spots=view.world(id,which());
  function visit(){
    if(busy)return;busy=true;ding([480,610]);
    const {x,z}=spots[index];
    view.walk(x*.69,z*.63,investigate);
  }
  const p=spots[index];
  const reveal=()=>{
    view.removeMarkers();
    view.marker(new T.Vector3(p.x,p.y+.28,p.z),'Examinar '+name,'🔍',visit);
  };
  dock.innerHTML='<div class="row">'+el('return','← Pueblo')+act('locate','¿Dónde está?')+'</div>';
  on('return',()=>{if(!busy)map()});
  on('locate',()=>{reveal();$('locate').textContent='Examinar →';on('locate',visit)});
  voice('Busca '+name+' y '+(name.startsWith('el ')?'tócalo':'tócala')+' para investigar.');
  view.find(spots,index,visit,()=>{if(!busy){toast('Busca '+name);ding([310])}});
  const delay=setTimeout(reveal,6500);stop=()=>clearTimeout(delay);
}
function wrong(key,again,show){
  if(busy)return;
  busy=true;
  game.lives--;game.misses[key]=(game.misses[key]||0)+1;
  const statsEl=document.querySelector('.stats');
  if(statsEl)statsEl.querySelector('span').outerHTML=hearts();
  ding([349,261,175]);toast('💔 ¡Oh, oh!',1750);say('¡Oh, oh!');
  setTimeout(()=>{
    busy=false;
    if(!game.lives){
      busy=true;
      modal('<div class="reveal">💔</div><h2>¡Se acabaron los corazones!</h2><p>Vamos a investigar otro misterio.</p>'+act('retry','Nuevo caso'),'¡Se acabaron los corazones! Vamos a investigar otro misterio.');
      on('retry',start);return;
    }
    if(game.misses[key]>=2)show();else again();
  },1800);
}
function investigate(){
  page('inspect','',stats());
  const clue=game.clues[game.step],id=clue.puzzle;
  intro.querySelector('h1').textContent=menuNames[id];
  const actions=document.createElement('div');actions.id='actions';dock.append(actions);
  const task=investigation(id,level,actions,(correct,retry,demo,animate)=>{
    function solved(){
      busy=true;ding();animate();setTimeout(found,840);
    }
    if(correct)solved();
    else wrong('clue'+game.step,retry,()=>{
      busy=true;demo();say(task.answer);toast(task.answer,3300);
      setTimeout(solved,3300);
    });
  },()=>view.reset());
  view.inspect(task);voice(task.prompt,task.example);
}
function found(){
  const c=game.clues[game.step],last=game.step===game.clues.length-1;
  const next=last?'Ver sospechosos':team?'Pasar el móvil':'Seguir el rastro';
  const clue='Recuerda esta pista. '+c.text+'.';
  modal('<small>Pista '+(game.step+1)+' de '+game.clues.length+'</small><div class="reveal">'+c.icon+'</div><h2>'+c.text+'</h2><div class="row">'+el('listen','🔊')+act('next',next+' →')+'</div>',clue);
  on('listen',()=>say(clue));
  on('next',()=>{
    close();game.step++;
    if(last)return board();
    map();
    if(team){
      const msg='Turno de la detective '+(which()===1?'rosa':'azul');
      modal('<img src="/twin'+which()+'.svg" class="medallion" alt=""><h2>'+msg+'</h2>'+act('pass','¡Me toca!'),msg);
      on('pass',close);
    }
  });
}
function portrait(p){
  const mesh=createSuspect(p.id,p.look),src=view.portrait(mesh);dispose(mesh);return src;
}
function board(){
  page('board','¿Quién encaja con todas las pistas?', '<div class="stats">'+hearts()+' <span>Cuaderno común</span></div>');
  view.removeMarkers();
  for(const p of game.people)p.image??=portrait(p);
  dock.innerHTML='<div class="cast '+(game.people.length===4?'four':'')+'">'+game.people.map((p,i)=>
    '<button class="card '+(game.out.has(i)?'out':'')+'" id="who'+i+'" aria-label="'+p.name+', '+[0,1,2,3,4].map(b=>feature(p.look,b).text).join(', ')+'"><img alt="" src="'+p.image+'">'+p.name+'</button>').join('')+'</div><div class="notes"></div>';
  voice('Toca a quien encaja con todas las pistas.','Si buscas botas y paraguas, quien solo lleva botas queda fuera. Cada cinco segundos aparece una pista.');
  game.people.forEach((p,i)=>on('who'+i,()=>{if(!busy)question(i)}));
  const notes=dock.querySelector('.notes'),state=game;
  let previous=performance.now();
  function paint(){
    notes.innerHTML=state.clues.map((c,i)=>i<state.shown?el('note'+i,c.icon+' '+c.text):'<span>'+(i===state.shown?'⏳ <b id="countdown"></b>':'🔒')+'</span>').join('');
    for(let i=0;i<state.shown;i++)on('note'+i,()=>say(state.clues[i].text));
  }
  function tick(){
    const now=performance.now();
    if(!document.hidden&&!dialog.open)state.remaining-=Math.min(250,now-previous);
    previous=now;
    if(state.remaining<=0){state.shown++;state.remaining=5000;paint()}
    if($('countdown'))$('countdown').textContent=Math.ceil(state.remaining/1000);else clearInterval(interval);
  }
  const interval=setInterval(tick,100);paint();tick();stop=()=>clearInterval(interval);
}
function question(i){
  const p=game.people[i];
  page('question',p.name,'<div class="stats">'+hearts()+'</div>');
  const figure=createSuspect(p.id,p.look);figure.scale.setScalar(1.95);figure.position.y=-1.52;
  view.inspect({root:figure,tilt:1.55});
  dock.innerHTML='<div class="row">'+el('back','← Volver')+el('exclude',game.out.has(i)?'Recuperar':'Descartar')+act('choose','¡Eres tú!')+'</div>';
  voice('«'+p.line+'»');
  on('back',()=>{if(!busy)board()});
  on('exclude',()=>{if(busy)return;game.out.has(i)?game.out.delete(i):game.out.add(i);board()});
  on('choose',()=>{
    if(busy)return;
    if(i===game.answer)return finish();
    wrong('accuse',board,()=>{
      busy=true;
      const correct=game.people[game.answer];
      const text='Era '+correct.name+'. '+game.clues.map(c=>c.text).join('. ')+'.';
      modal('<img class="medallion" src="'+correct.image+'" alt=""><h2>'+text+'</h2>'+act('explain','Ver el final'),text);
      on('explain',()=>{close();finish()});
    });
  });
}
function finish(){
  const p=game.people[game.answer];
  const stars=game.lives;
  total++;store.set('solved',total);
  album=[{id:game.id,who:p.id,look:p.look,stars},...album].slice(0,40);store.set('album',album);
  page('finish','¡Caso resuelto!','<div class="stars">'+'★'.repeat(stars)+'☆'.repeat(3-stars)+'</div>');
  view.world('town',game.starter,true);view.happy();ding([392,523,659,784,1047]);
  dock.innerHTML='<div class="row">'+el('base','Inicio')+act('again','Otro caso →')+'</div>';
  voice(p.name+' · «'+game.ending+'»');
  on('again',start);on('base',lobby);
}
function archive(){
  const rows=album.map((e,i)=>{
    const story=Object.values(stories).flat().find(s=>s.id===e.id);
    return '<button id="entry'+i+'">'+story.item+' '+characters[e.who].name+'<br>'+'⭐'.repeat(e.stars)+'</button>';
  }).join('');
  modal('<small>'+total+' casos resueltos</small><h2>Mi cuaderno</h2>'+(rows?'<div class="archive">'+rows+'</div>':'<p>Resuelve un caso para guardar tu primera historia.</p>')+el('ok','Cerrar','close'));
  on('ok',close);
  album.forEach((e,i)=>on('entry'+i,()=>{
    const s=Object.values(stories).flat().find(s=>s.id===e.id);
    modal('<h2>'+s.title+'</h2><img class="medallion" src="'+portrait({id:e.who,look:e.look})+'" alt=""><strong>'+characters[e.who].name+'</strong><p>'+s.ending+'</p>'+el('returnAlbum','← Cuaderno'),s.ending);
    on('returnAlbum',archive);
  }));
}
function init(){
  view=stage($('stage'));
  on('home',()=>{
    if(busy)return;
    if(!game||screen()==='finish')return lobby();
    modal('<h2>¿Dejamos este caso?</h2><div class="row">'+act('stay','Seguir')+el('quit','Salir')+'</div>');
    on('stay',close);on('quit',()=>{close();lobby()});
  });
  on('sound',()=>{toggleMute();sound();ding()});sound();
  on('album',archive);on('reset',view.reset);on('plus',()=>view.zoomBy(1.22));on('minus',()=>view.zoomBy(.82));
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
  dialog.addEventListener('close',()=>{if(!dialog.open&&!game)hush()});
  lobby();
  if(import.meta.env.PROD&&'serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
}
try{init()}catch(e){
  console.error(e);dock.innerHTML='<p>Necesitas un navegador con WebGL 2 para jugar. Prueba a actualizarlo.</p>';
}
