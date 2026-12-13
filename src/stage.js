import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {createTwin} from './twins.js';
import {createOwl} from './owl.js';
import {town,station,grove,shadow} from './world.js';
import {createBakery} from './bakery.js';

const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp=T.MathUtils.clamp;
function lights(scene){
  scene.add(new T.HemisphereLight(0xfff0ee,0xacb1ff,1.58));
  const sun=new T.DirectionalLight(0xffdeb0,2.1);
  sun.position.set(3,8,5);scene.add(sun);
  const moon=new T.DirectionalLight(0x9ddfff,2.25);
  moon.position.set(-4,4,-5);scene.add(moon);
}
export function dispose(root) {
  root.traverse(o=>{if(o.isMesh||o.isSprite){
    o.geometry?.dispose();
    if(o.material.map)o.material.map.dispose();
    o.material.dispose();
  }});
}
export function stage(view){
  const canvas=view.querySelector('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'low-power'});
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-6,6,6,-6,.05,110);
  lights(scene);
  const controls=new OrbitControls(camera,canvas);
  controls.enablePan=false;controls.enableDamping=true;controls.dampingFactor=.15;
  controls.minZoom=.84;controls.maxZoom=2.35;controls.rotateSpeed=.55;
  const twins=[createTwin(1),createTwin(2)],owl=createOwl();
  const levels={town,train:station,forest:grove,bakery:createBakery},cache={};
  const chars=new T.Group();scene.add(chars);
  const contact=shadow(chars,0,0,.52,.33,.041);
  const ray=new T.Raycaster(),floor=new T.Plane(new T.Vector3(0,1,0),0);
  const haze=new T.Group();scene.add(haze);
  const texture=document.createElement('canvas');texture.width=texture.height=128;
  const ctx=texture.getContext('2d'),glow=ctx.createRadialGradient(64,64,0,64,64,64);
  glow.addColorStop(0,'rgba(255,235,120,.95)');glow.addColorStop(.26,'rgba(255,168,43,.4)');glow.addColorStop(1,'rgba(255,105,24,0)');
  ctx.fillStyle=glow;ctx.fillRect(0,0,128,128);
  const halo=new T.SpriteMaterial({map:new T.CanvasTexture(texture),blending:T.AdditiveBlending,depthWrite:false,transparent:true});
  function lightsAt(points=[]){
    haze.clear();
    for(const [x,y,z,size] of points){
      const sprite=new T.Sprite(halo);sprite.position.set(x,y,z+.23);sprite.scale.setScalar(size);
      haze.add(sprite);
    }
  }
  const warm=new T.PointLight(0xffad48,6,8);warm.position.set(-1.6,3.8,1.6);scene.add(warm);
  let search,current,hero,kind,config,move,zoom=1,markers=[],busy=false,down=null,last=0;
  let lastDialogFrame=0,mode='world',happyUntil=0;
  const beacon=document.querySelector('#beacon');
  const pinPos=new T.Vector3();
  const pos=new T.Vector3();
  const rain=new Float32Array(400*6);
  for(let i=0;i<rain.length;i+=6){
    rain[i]=Math.random()*18-9;rain[i+1]=Math.random()*11;rain[i+2]=Math.random()*16-8;
    rain[i+3]=rain[i]+.044;rain[i+4]=rain[i+1]+.28;rain[i+5]=rain[i+2];
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(rain,3));
  const drops=new T.LineSegments(geo,new T.LineBasicMaterial({color:0xb0deff,transparent:true,opacity:.27,depthWrite:false}));
  drops.frustumCulled=false;scene.add(drops);
  function resize(){
    const w=Math.max(1,view.clientWidth),h=Math.max(1,view.clientHeight),aspect=w/h;
    renderer.setPixelRatio(Math.min(1.65,devicePixelRatio));renderer.setSize(w,h,false);
    const height=mode==='world'?Math.max(9.4,12.65/aspect):Math.max(4.2,5.25/aspect);
    camera.top=height/2;camera.bottom=-height/2;camera.right=height*aspect/2;camera.left=-camera.right;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(view);
  function reset(){
    controls.reset();controls.enableDamping=false;
    const inside=kind==='bakery',inspect=mode==='inspect';
    controls.minAzimuthAngle=inside&&!inspect?.03:-Infinity;
    controls.maxAzimuthAngle=inside&&!inspect?1.44:Infinity;
    controls.minPolarAngle=inspect?.16:.52;
    controls.maxPolarAngle=inspect?Math.PI-.16:1.28;
    camera.zoom=zoom;
    controls.target.set(0,inspect?0:1.14,0);
    camera.position.set(inspect?0:inside?9:1,inspect?(config?.tilt??4):11,inspect?14:16);
    controls.update();controls.enableDamping=true;
    resize();
  }
  function removeMarkers(){markers.forEach(m=>m.el.remove());markers=[];beacon.hidden=true}
  function marker(p,label,html,action,name='pin'){
    const el=document.createElement('button');el.className=name;el.innerHTML=html;el.setAttribute('aria-label',label);
    el.addEventListener('click',()=>{if(!busy)action()});
    view.append(el);markers.push({el,p});
  }
  function arrange(){
    const w=view.clientWidth,h=view.clientHeight;
    for(const {el,p} of markers) {
      pinPos.copy(p).project(camera);
      const x=clamp((1+pinPos.x)*w/2,el.offsetWidth/2+4,w-el.offsetWidth/2-4);
      const y=clamp((1-pinPos.y)*h/2,el.offsetHeight/2+6,h-el.offsetHeight/2-6);
      el.style.left=x+'px';el.style.top=y+'px';
    }
  }
  function clear(){
    search=null;removeMarkers();move=null;busy=false;
    if(current)scene.remove(current);
    if(mode==='inspect'&&current)dispose(current);
    config=null;
  }
  function world(id,who,showBoth=false){
    clear();mode='world';kind=id;
    current=cache[id]??=levels[id]();scene.add(current);
    lightsAt(current.userData.lanterns);
    warm.intensity=id==='bakery'?17:6;
    chars.visible=true;chars.clear();chars.add(contact);hero=twins[who-1];
    chars.add(hero.root);hero.root.position.set(showBoth?-.91:0,.08,id==='town'?2.63:1.23);
    hero.root.rotation.y=id==='bakery'?.5:.13;
    if(showBoth){
      const other=twins[2-who];chars.add(other.root);other.root.position.set(.91,.08,2.63);other.root.rotation.y=-.16;
    }
    chars.add(owl.root);owl.root.position.set(showBoth?0:-1.32,showBoth?.73:.16,showBoth?3.77:1.01);
    owl.root.rotation.y=showBoth?0:.45;owl.root.scale.setScalar(showBoth?1:.78);
    drops.visible=!calm&&id!=='bakery';
    zoom=id==='town'?1.025:1.04;reset();
    return current.userData.spots;
  }
  function inspect(puzzle){
    clear();lightsAt();mode='inspect';config=puzzle;kind='lab';chars.visible=false;drops.visible=false;
    current=config.root;scene.add(current);warm.intensity=3;zoom=1;reset();
  }
  function walk(x,z,done){
    if(busy||!hero)return;
    const target=new T.Vector3(x,.08,z);
    if(kind==='town'){
      target.x=clamp(x,-1.62,1.62);target.z=clamp(z,-1.29,4.35);
    }else{
      target.x=clamp(x,-2.36,2.36);target.z=clamp(z,kind==='train'?-1.03:-2.2,2.34);
    }
    const distance=target.distanceTo(hero.root.position);
    move={start:performance.now(),from:hero.root.position.clone(),target,duration:calm?1:clamp(distance*247,270,1150),done};
    hero.root.rotation.y=Math.atan2(target.x-move.from.x,target.z-move.from.z);
    busy=!!done;
  }
  function pointer(e){
    const r=canvas.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
  }
  canvas.addEventListener('pointerdown',e=>{down=e.isPrimary?[e.clientX,e.clientY]:null});
  canvas.addEventListener('pointercancel',()=>down=null);
  canvas.addEventListener('pointerup',e=>{
    if(!down||busy||Math.hypot(e.clientX-down[0],e.clientY-down[1])>9)return;
    down=null;pointer(e);
    if(mode==='inspect'){
      const hit=ray.intersectObject(current,true).find(h=>h.object.visible);
      if(hit)config.tap?.(hit.object,hit.point);
      return;
    }
    if(search){
      // Project each prop to the screen, keeping touch targets usable at every zoom.
      const rect=canvas.getBoundingClientRect();
      let index=-1,best=Infinity;
      search.spots.forEach(({x,y,z},i)=>{
        const projected=new T.Vector3(x,y,z).project(camera);
        const d=Math.hypot(rect.left+(1+projected.x)*rect.width/2-e.clientX,rect.top+(1-projected.y)*rect.height/2-e.clientY);
        if(d<best){best=d;index=i}
      });
      if(best<Math.max(33,rect.width/(camera.right-camera.left)*camera.zoom*.98)){
        if(index===search.index)search.visit();else search.other();
        return;
      }
    }
    if(ray.ray.intersectPlane(floor,pos)&&pos.length()<6.7){
      const nearest=markers.find(({p})=>Math.hypot(p.x-pos.x,p.z-pos.z)<1.07);
      if(nearest)nearest.el.click();else walk(pos.x,pos.z);
    }
  });
  const drag=new T.Vector3();
  function frame(ms){
    if(document.hidden||view.clientHeight===0||ms-last<1000/45)return;
    const dt=Math.min(.06,(ms-last)/1000);last=ms;
    const t=ms/1000;
    controls.update();camera.updateMatrixWorld();
    if(mode==='world'){
      if(move){
        const p=clamp((ms-move.start)/move.duration,0,1);
        hero.root.position.lerpVectors(move.from,move.target,p*p*(3-2*p));
        if(p>=1){
          const done=move.done;
          move=null;busy=false;hero.root.rotation.y=controls.getAzimuthalAngle();done?.();
        }
      }
      if(mode==='world'&&hero){
        contact.position.set(hero.root.position.x,.095,hero.root.position.z);
        for(const actor of twins)if(actor.root.parent)actor.update(calm?0:t,actor===hero&&!!move,ms<happyUntil);
        owl.update(calm?0:t,false,ms<happyUntil);
        if(drops.visible){
          for(let i=0;i<rain.length;i+=6){
            rain[i+1]-=dt*7;rain[i]-=dt*1.1;
            if(rain[i+1]<0){rain[i+1]+=11;rain[i]=Math.random()*18-9}
            rain[i+3]=rain[i]+.044;rain[i+4]=rain[i+1]+.28;
          }
          geo.attributes.position.needsUpdate=true;
        }
      }
    }else config?.update?.(t,dt,camera.getWorldDirection(drag).negate());
    halo.opacity=.92+Math.cos(t*2.7)*.07;
    if(document.querySelector('dialog[open]')&&ms-lastDialogFrame<500)return;
    lastDialogFrame=ms;
    arrange();renderer.render(scene,camera);
  }
  // Reuse the game's context for offscreen notebook portraits.
  function portrait(obj,height=1.78){
    const studio=new T.Scene();lights(studio);
    const cam=new T.OrthographicCamera(-height/2,height/2,height/2,-height/2,.01,20);
    cam.position.set(.12,height*.66,5);cam.lookAt(0,height*.46,0);
    const parent=obj.parent;studio.add(obj);
    renderer.setPixelRatio(1);renderer.setSize(300,300,false);renderer.render(studio,cam);
    const data=canvas.toDataURL();studio.remove(obj);if(parent)parent.add(obj);
    resize();return data;
  }
  const guide=portrait(owl.root,1.63);
  renderer.setAnimationLoop(frame);
  return {world,inspect,find(spots,index,visit,other){search={spots,index,visit,other}},reset,walk,marker,portrait,guide,removeMarkers,
    happy:()=>happyUntil=performance.now()+1650,
    zoomBy(amount){camera.zoom=clamp(camera.zoom*amount,.84,2.35);camera.updateProjectionMatrix()}
  };
}
