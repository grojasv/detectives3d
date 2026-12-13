import * as T from 'three';
import {box,orb,cyl,part,group,soft,gold,ink,pine,red,butter} from './world.js';
import {shuffle,pick,ding} from './common.js';

const purple=0x9c6ebc, green=0x47bdaa, cream=0xffeed2, wood=0xb5643f;
const range=n=>Array.from({length:n},(_,i)=>i);
function mark(g,label,x,y,z,size=.55,bg='#ffedb9'){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=192;
  const ctx=canvas.getContext('2d');ctx.fillStyle=bg;ctx.beginPath();ctx.arc(96,96,94,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#192542';ctx.font='bold 124px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,96,104);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const m=new T.Mesh(new T.PlaneGeometry(size,size),new T.MeshBasicMaterial({map:texture,alphaTest:.3}));
  m.position.set(x,y,z);g.add(m);return m;
}
function chest(g){
  soft(g,wood,0,-.39,0,3.54,1.44,1.86,.13);
  const lid=group(g,0,.32,-.87);
  soft(lid,red,0,.28,.87,3.6,.6,1.94,.13);
  for(const s of [-1,1]){
    soft(g,gold,s*1.41,-.38,0,.22,1.46,1.9);
    soft(lid,gold,s*1.41,.29,.87,.23,.63,1.97);
    for(const y of [-.87,.05,.6])orb(y<.3?g:lid,butter,s*1.41,y<.3?y:y-.32,y<.3?.97:1.88,.056);
  }
  box(g,ink,0,.344,0,2.95,.016,1.43);
  soft(g,butter,0,.38,0,1.4,.05,.87);
  orb(g,red,0,.43,0,.21,.05,.21);
  return lid;
}
function matches(m){
  for(let p=m;p;p=p.parent)if(p.userData.act)return p.userData.act;
}
function paw(g,x,y,z,scale,c){
  const a=group(g,x,y,z,scale);
  orb(a,c,0,0,.11,.26,.04,.22);
  for(let i=-1;i<=1;i++)orb(a,c,i*.215,0,-.17+Math.abs(i)*.08,.087,.045,.122);
  return a;
}
function gem(g,x,y,z,s=.26,c=0x45efe1){
  const m=part(g,new T.OctahedronGeometry(s),c,x,y,z);m.scale.y=1.27;return m;
}
function lantern(g){
  cyl(g,ink,0,-1.23,0,.97,.22);cyl(g,gold,0,-1.07,0,.86,.12);
  cyl(g,0xff9838,0,-.11,0,.8,1.88);
  for(let i=0;i<6;i++)cyl(g,pine,.81*Math.sin(i*Math.PI/3+.524),-.1,.81*Math.cos(i*Math.PI/3+.524),.06,2.01);
  cyl(g,pine,0,.91,0,.97,.18);part(g,new T.ConeGeometry(.96,.64,10),ink,0,1.28,0);
  orb(g,gold,0,1.59,0,.16);
  part(g,new T.TorusGeometry(.23,.05,8,24),gold,0,1.85,0);
}
export function investigation(id,level,actions,check,reset){
  const root=new T.Group();
  let active=true,update=()=>{},tilt=3,demonstrate=()=>{},celebrate=()=>{};
  const task={root,update:(...args)=>update(...args),tap:m=>{if(active)matches(m)?.()}};
  const action=(parent,text,fn,cls='')=>{
    const b=document.createElement('button');b.textContent=text;b.className=cls;
    b.onclick=()=>{if(active)fn()};parent.append(b);return b;
  };
  function challenge(prompt,example,answer){Object.assign(task,{prompt,example,answer})}
  function submit(correct){
    if(!active)return;
    active=false;
    check(correct,()=>{active=true},()=>{reset();demonstrate()},celebrate);
  }
  function choices(values,answer,draw=String){
    const row=document.createElement('div');row.className='choices';actions.append(row);
    values.forEach(v=>{
      const b=action(row,draw(v),()=>submit(v===answer));
      if(v===answer)demonstrate=()=>b.classList.add('right');
    });
  }
  const numbers=(answer,n)=>range(n).map(i=>i+Math.max(1,answer-pickOffset));
  const pickOffset=pick(range(level+2));
  function dialChest(){
    const lid=chest(root),n=level+1;
    const goal=range(n).map(()=>pick([1,2,3,4])),digits=goal.map(d=>d%4+1);
    const row=document.createElement('div');row.className='choices';actions.append(row);
    const buttons=[],wheels=[];
    const paint=i=>{buttons[i].textContent='↻ '+digits[i];wheels[i].rotation.x=-(digits[i]-1)*Math.PI/2};
    for(let i=0;i<n;i++){
      const x=(i-(n-1)/2)*.61;
      mark(lid,goal[i],x,.29,1.855,.51);
      const wheel=group(root,x,-.39,1);
      soft(wheel,pine,0,0,0,.56,.63,.63);
      for(let j=0;j<4;j++){
        const side=group(wheel);side.rotation.x=j*Math.PI/2;
        mark(side,j+1,0,0,.324,.45,'#a4eddc');
      }
      wheel.userData.act=()=>{digits[i]=digits[i]%4+1;paint(i);ding([360+digits[i]*65])};
      buttons.push(action(row,'',wheel.userData.act));wheels.push(wheel);paint(i);
    }
    const open=()=>submit(goal.every((v,i)=>digits[i]===v));
    action(actions,'Abrir el cofre',open,'primary');
    lid.userData.act=open;
    demonstrate=()=>goal.forEach((v,i)=>{digits[i]=v;paint(i)});
    celebrate=()=>{update=(t,dt)=>lid.rotation.x=Math.max(-1.6,lid.rotation.x-dt*4)};
    challenge('Gira las ruedas hasta copiar los números de la tapa.','Si arriba pone 3 y abajo pone 1, toca la rueda dos veces.','El código es '+goal.join(' · '));
  }
  function lampCode(){
    lantern(root);
    const n=level+1,code=range(n).map(()=>pick([1,2,3,4]));
    const panel=group(root,0,-.15,-.82);panel.rotation.y=Math.PI;
    soft(panel,pine,0,0,0,n*.5+.14,.71,.12);
    code.forEach((d,i)=>mark(panel,d,(i-(n-1)/2)*.5,0,.07,.45));
    mark(root,'?',0,-.1,.82,.71);
    const slots=document.createElement('strong');actions.append(slots);
    const row=document.createElement('div');row.className='choices';actions.append(row);
    const entered=[];
    const paint=()=>slots.textContent=code.map((_,i)=>entered[i]||'＿').join('  ');
    function add(d){if(entered.length<n)entered.push(d);paint();ding([350+d*95])}
    for(let i=1;i<=4;i++)action(row,i,()=>add(i));
    action(row,'⌫',()=>{entered.pop();paint()});
    action(actions,'Comprobar',()=>{if(entered.length===n)submit(entered.join()===code.join());else slots.textContent='Faltan números'},'primary');
    paint();
    demonstrate=()=>{root.rotation.y=Math.PI;slots.textContent=code.join(' · ')};
    challenge('Gira el farol y copia el código de detrás.','Desliza un dedo para girar. Si ves 6 y 5, toca primero 6 y después 5.','El código es '+code.join(' · '));
  }
  function tracks(){
    tilt=31;
    const ends=shuffle([1,2,3]),answer=pick(ends),n=level+2;
    soft(root,wood,0,-.35,0,4.46,.38,3.7);
    soft(root,0xf5c993,0,-.135,0,4.27,.1,3.52);
    ends.forEach((num,i)=>{
      const x=(i-1)*1.39;
      const label=mark(root,num,x,.04,-1.34,.57);
      label.rotation.x=-Math.PI/2;label.userData.act=()=>submit(num===answer);
      const count=num===answer?n:n-1-i%2;
      for(let j=0;j<count;j++){
        const p=paw(root,x+(j%2?.17:-.17),-.04,1.35-j*2.02/(count-1||1),.55,0x743c3a);
        p.rotation.y=(j%2-.5)*.49;
      }
    });
    choices([1,2,3],answer);
    challenge('Sigue el camino que tiene '+n+' huellas. Toca su número.','Cuenta cada pata entera, sin contar los dedos por separado.','El camino '+answer+' tiene '+n+' huellas.');
  }
  function hiding(){
    const n=level+2,answer=pick(range(n)),lids=[],raised=range(n).map(()=>false);
    const row=document.createElement('div');row.className='choices';actions.append(row);
    soft(root,wood,0,-.7,0,4.65,.24,1.55);
    range(n).forEach(i=>{
      const x=(i-(n-1)/2)*4.37/n;
      const a=group(root,x,-.54,0,Math.min(1,4.45/n));
      const lid=group(a);lids.push(lid);
      part(lid,new T.CylinderGeometry(.31,.44,1.08,20),pine,0,.58,0);
      cyl(lid,gold,0,.1,0,.46,.12);orb(lid,gold,0,1.16,0,.14);
      mark(lid,i+1,0,.54,.42,.49);
      if(i===answer)gem(a,0,.27,0,.205);else orb(a,red,0,.19,0,.19);
      const b=action(row,String(i+1),()=>submit(i===answer));
      lid.userData.act=()=>{raised[i]=!raised[i];ding([560]);b.classList.toggle('seen',raised[i])};
    });
    update=(t,dt)=>lids.forEach((lid,i)=>{lid.position.y+=((raised[i]?1.12:0)-lid.position.y)*Math.min(1,dt*11)});
    demonstrate=()=>{raised.fill(true);row.children[answer].classList.add('right')};
    challenge('Levanta los cubiletes tocándolos. ¿Dónde está el diamante?','Toca un cubilete para mirar debajo. Cuando veas el diamante azul, elige el número de ese cubilete.','El diamante está bajo el '+(answer+1)+'.');
  }
  function countGems(){
    const n=pick(range(3))+level+2;
    const cells=shuffle(range(8));
    cyl(root,ink,0,-1,0,1.64,.2);cyl(root,gold,0,-.88,0,1.52,.08);
    cyl(root,pine,0,-.06,0,.72,1.6);cyl(root,butter,0,.77,0,.91,.14);
    orb(root,gold,0,1,0,.31);
    const jewels=[];
    cells.forEach((j,i)=>{
      const a=group(root);a.rotation.y=j*Math.PI/4;
      if(i<n)jewels.push(gem(a,0,0,1.17,.29));else orb(a,red,0,0,1.17,.24);
      cyl(a,gold,0,-.59,1.17,.055,.52);
    });
    tilt=6;
    choices(numbers(n,level+2),n);
    const reveal=demonstrate;
    demonstrate=()=>{reveal();jewels.forEach((m,i)=>{m.position.y=1.2;mark(m.parent,i+1,0,1.25,1.5,.4)})};
    challenge('Gira la peana. ¿Cuántos diamantes azules hay en total?','Mira desde arriba para ver la parte de atrás. Cuenta solo los diamantes, no las bolas rojas.','Hay '+n+' diamantes azules.');
  }
  function locks(){
    const lid=chest(root),n=level+2,options=shuffle(range(2**n-2).map(i=>i+1)).slice(0,3);
    const answer=pick(options);
    function key(g,bits,c){
      part(g,new T.TorusGeometry(.2,.07,8,24),c,-.57,0,0);
      box(g,c,.18,0,0,1.16,.11,.12);
      for(let j=0;j<n;j++){
        const h=bits&(1<<j)?.37:.16;
        box(g,c,-.19+j*.87/(n-1),-h/2,0,.125,h,.11);
      }
    }
    root.scale.setScalar(.91);root.position.y=.48;
    const hole=group(root,0,-.2,1.04,1.33);key(hole,answer,ink);
    options.forEach((bits,i)=>{
      const a=group(root,(i-1)*1.78,-1.74,1.28,.94);
      key(a,bits,gold);mark(a,i+1,0,-.72,0,.43);
      a.userData.act=()=>submit(bits===answer);
    });
    choices(options,answer,v=>String(options.indexOf(v)+1));
    celebrate=()=>{update=(t,dt)=>lid.rotation.x=Math.max(-1.65,lid.rotation.x-dt*4)};
    challenge('Toca la llave que encaja en el cofre.','Si el primer diente de la silueta es largo, busca una llave que también empiece con un diente largo.','Encaja la llave '+(options.indexOf(answer)+1)+'.');
    tilt=1.3;
  }
  function bells(){
    const colors=[red,green,purple],order=range(level+2).map(()=>pick([0,1,2]));
    const bells=[],entered=[];
    const row=document.createElement('div');row.className='choices';actions.append(row);
    const play=action(row,'▶ Escuchar',()=>{if(!playing){playing=true;elapsed=0;last=-1;entered.length=0;paint()}});
    const slots=document.createElement('strong');row.append(slots);
    const paint=()=>slots.textContent=order.map((_,i)=>entered[i]==null?'＿':entered[i]+1).join(' ');
    paint();
    let elapsed=0,playing=false,last=-1,ready=false;
    const keys=document.createElement('div');keys.className='choices';actions.append(keys);
    colors.forEach((c,i)=>{
      const bell=group(root,(i-1)*1.49,0,0);
      bells.push(bell);part(bell,new T.CylinderGeometry(.31,.56,.89,20),c,0,.18,0);
      cyl(bell,gold,0,-.3,0,.62,.15);orb(bell,gold,0,-.47,0,.2);
      part(bell,new T.TorusGeometry(.22,.06,8,18),gold,0,.76,0);
      mark(bell,i+1,0,.1,.51,.51);
      bell.userData.act=()=>{
        if(playing||!ready)return;
        entered.push(i);ding([440+i*120]);paint();
        if(entered.length===order.length){const ok=entered.join()===order.join();entered.length=0;submit(ok);if(!ok)ready=false}
      };
      action(keys,i+1,bell.userData.act);
    });
    update=(t,dt)=>{
      if(!playing)return;
      elapsed+=dt;
      const idx=Math.floor(elapsed/.77);
      if(idx>=order.length){playing=false;ready=true;play.textContent='▶ Repetir';bells.forEach(b=>b.position.y=0);return}
      if(last!==idx){ding([440+order[idx]*120]);last=idx}
      bells.forEach((b,i)=>b.position.y=i===order[idx]?.72*Math.sin(Math.PI*(elapsed%.77)/.77):0);
    };
    demonstrate=()=>slots.textContent=order.map(i=>i+1).join(' ');
    challenge('Pulsa Escuchar y toca las campanas en el mismo orden.','Si salta la campana de la derecha y luego la del centro, toca tres y dos.','El orden es '+order.map(i=>i+1).join(' · '));
  }
  [dialChest,lampCode,tracks,hiding,countGems,locks,bells][id]();
  task.tilt=tilt;return task;
}
