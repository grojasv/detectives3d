import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const ink=0x20243d, pine=0x155360, gold=0xffb347, butter=0xffdf96, red=0xc44441;
const trim=0x673744, wood=0xac6340, mint=0x47ac9c, night=0x253859;
const cube=new T.BoxGeometry(), ball=new T.SphereGeometry(1,12,8), barrel=new T.CylinderGeometry(1,1,1,20),cone=new T.ConeGeometry(1,1,12);
const materials=new Map();
export function part(parent,geo,color,x,y,z,w=1,h=1,d=1){
  if(!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,roughness:.72}));
  const m=new T.Mesh(geo,materials.get(color));
  m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m;
}
export const box=(g,c,x,y,z,w,h,d)=>part(g,cube,c,x,y,z,w,h,d);
export const orb=(g,c,x,y,z,w,h=w,d=w)=>part(g,ball,c,x,y,z,w,h,d);
export const cyl=(g,c,x,y,z,r,h)=>part(g,barrel,c,x,y,z,r,h,r);
export const soft=(g,c,x,y,z,w,h,d,r=.07)=>part(g,new RoundedBoxGeometry(w,h,d,1,r),c,x,y,z);
export function group(g,x=0,y=0,z=0,s=1){
  const child=new T.Group();child.position.set(x,y,z);child.scale.setScalar(s);g.add(child);return child;
}
// Bake the many small painted pieces into two static draws (solid + luminous).
export function bake(root){
  root.updateMatrixWorld(true);
  const inverse=root.matrixWorld.clone().invert(),sets=[[],[]];
  root.traverse(m=>{
    if(!m.isMesh)return;
    const geo=m.geometry.index?m.geometry.toNonIndexed():m.geometry.clone();
    geo.deleteAttribute('uv');geo.clearGroups();
    geo.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,m.matrixWorld));
    const a=new Float32Array(geo.attributes.position.count*3);
    for(let i=0;i<a.length;i+=3)m.material.color.toArray(a,i);
    geo.setAttribute('color',new T.BufferAttribute(a,3));
    sets[m.userData.lit?1:0].push(geo);
  });
  root.clear();
  sets.forEach((list,k)=>{
    if(!list.length)return;
    const mesh=new T.Mesh(mergeGeometries(list), k?new T.MeshBasicMaterial({vertexColors:true}):new T.MeshStandardMaterial({vertexColors:true,roughness:.77}));
    root.add(mesh);list.forEach(g=>g.dispose());
  });
  return root;
}
function lit(m){m.userData.lit=true;return m}
export function shadow(g,x,z,r,d=r,y=.02){return orb(g,0x263345,x,y,z,r,.016,d)}
function glow(g,x,y,z,size=1.8){
  (g.userData.lanterns??=[]).push([x,y,z,size]);
}
function lamp(g,x,z,s=1){
  glow(g,x,2.04*s,z,1.9*s);
  const p=group(g,x,0,z,s);
  cyl(p,ink,0,.91,0,.062,1.82);cyl(p,ink,0,.16,0,.16,.32);
  for(const y of [.29,1.55,1.7,2.24])cyl(p,gold,0,y,0,.107,.075);
  cyl(p,ink,0,1.79,0,.24,.1);
  lit(cyl(p,0xffdb76,0,2.04,0,.185,.44));
  for(let i=0;i<4;i++)cyl(p,trim,.18*Math.cos(i*1.57),2.02,.18*Math.sin(i*1.57),.019,.48);
  part(p,cone,ink,0,2.38,0,.33,.31,.33);orb(p,gold,0,2.57,0,.063);
  shadow(g,x,z,.33);
}
function fir(g,x,z,s=1){
  const p=group(g,x,0,z,s);
  shadow(p,0,0,.6);cyl(p,wood,0,.56,0,.15,1.1);
  for(let j=0;j<3;j++)part(p,cone,[0x155264,0x167069,0x339487][j],0,1+j*.53,0,.87-j*.15,1.25,.87-j*.15);
}
function fungi(g,x,z,s){
  const p=group(g,x,0,z,s);
  cyl(p,butter,0,.27,0,.13,.54);orb(p,red,0,.57,0,.41,.26,.41);
  for(let i=0;i<6;i++)orb(p,0xffebce,.25*Math.sin(i*1.047),.76,.25*Math.cos(i*1.047),.066,.028,.066);
  orb(p,butter,0,.83,0,.082,.026,.082);
}
function flowers(g,x,z,s=1){
  const p=group(g,x,0,z,s);
  for(let i=-1;i<2;i++){
    orb(p,0x39a378,i*.18,.18,0,.1,.24,.11).rotation.z=-i*.6;
    orb(p,[0xfe7a9a,0xffdf79,0xb7adff][i+1],i*.25,.36-i*i*.08,.05,.101);
  }
}
function cottage(g,x,z,s,rail=false){
  const p=group(g,x,0,z,s);
  glow(g,x,1.23*s,z+1.4*s,2.9*s);
  shadow(p,0,0,2.12,1.39);
  soft(p,rail?0x227e8b:0xe9a46c,0,1.07,0,3.35,2.16,2.05);
  box(p,trim,0,.19,0,3.56,.36,2.17);
  for(const side of [-1,1]){
    for(const z of [-1,1])box(p,trim,side*1.61,1.14,z,.14,2.1,.15);
    box(p,trim,side*1.07,1.08,1.04,.87,1.05,.14);
    lit(box(p,butter,side*1.07,1.08,1.12,.73,.85,.05));
    box(p,wood,side*1.07,1.08,1.17,.055,.9,.07);
    box(p,wood,side*1.07,1.18,1.17,.77,.055,.07);
    box(p,trim,side*1.07,.61,1.2,1.05,.09,.3);
    for(let k=0;k<2;k++)lit(box(p,0xffbe56,side*1.68,1.2,k-.5,.04,.72,.56));
    const roof=box(p,rail?night:red,0,2.52,side*.64,3.95,.22,1.68);
    roof.rotation.x=side*.65;
    for(let i=0;i<14;i++){
      const rib=box(p,rail?pine:0xef7050,i*.28-1.82,2.63,side*.68,.066,.06,1.72);
      rib.rotation.x=side*.65;
    }
  }
  soft(p,rail?0xce5749:pine,0,.79,1.09,.79,1.58,.22);
  lit(orb(p,butter,0,1.14,1.211,.2,.2,.03));orb(p,gold,.24,.68,1.23,.06);
  box(p,trim,0,3.06,0,4,.18,.23);
  box(p,trim,-1.16,2.98,-.38,.38,.99,.37);box(p,wood,-1.16,3.49,-.38,.49,.15,.46);
  for(let i=0;i<13;i++){
    const c=rail?pine:i%2?0xffefcf:0xec5345;
    box(p,c,(i-6)*.27,1.89,1.35,.27,.11,.73).rotation.x=.23;
    orb(p,c,(i-6)*.27,1.76,1.69,.139,.14,.065);
  }
  if(rail)clock(p,0,2.76,.98,.46);
  else{
    cyl(p,0xb75634,0,3.36,0,.51,.51);
    orb(p,0xffbfcb,0,3.64,0,.64,.31,.64);
    orb(p,0xffecdf,0,3.85,0,.41,.24,.41);
    orb(p,red,0,4.11,0,.18);
  }
  return p;
}
function clock(p,x,y,z,r){
  const a=group(p,x,y,z,r);
  for(const [color,d,rad] of [[gold,0,1],[ink,.095,.9],[0xffecb5,.13,.81]])
    cyl(a,color,0,0,d,rad,.13).rotation.x=Math.PI/2;
  for(let i=0;i<12;i++)orb(a,trim,.69*Math.sin(i*.524),.69*Math.cos(i*.524),.23,.044);
  box(a,ink,0,.31,.23,.06,.64,.05);box(a,ink,.19,.12,.23,.48,.08,.05).rotation.z=.51;
  orb(a,red,0,0,.26,.09);
}
function engine(g,x,z,s){
  const p=group(g,x,0,z,s);
  box(p,ink,0,.5,0,4.1,.36,1.55);box(p,red,0,.72,0,4.37,.16,1.68);
  soft(p,red,-1.26,1.43,0,1.38,1.55,1.55);
  soft(p,ink,-1.26,2.27,0,1.76,.19,1.9);
  for(const side of [-1,1]){
    lit(box(p,butter,-1.26,1.66,side*.78,.89,.77,.07));
    box(p,trim,-1.26,1.66,side*.83,.06,.77,.05);
    for(let j=0;j<3;j++){
      const xx=j*1.33-1.32;
      for(const [c,r,d] of [[ink,.49,.76],[red,.37,.87],[gold,.14,.95]])
        cyl(p,c,xx,.51,side*d,r,.12).rotation.x=Math.PI/2;
    }
    soft(p,butter,0,.47,side*1.02,2.77,.1,.052);
  }
  cyl(p,pine,.68,1.29,0,.63,2.53).rotation.z=1.57;
  for(const xx of [-.42,.27,1.12,1.89])cyl(p,gold,xx,1.29,0,.65,.081).rotation.z=1.57;
  cyl(p,ink,1.41,2.04,0,.23,.79);cyl(p,ink,1.41,2.48,0,.35,.19);
  cyl(p,gold,.1,1.97,0,.23,.36);orb(p,gold,.1,2.15,0,.23,.12,.23);
  lit(orb(p,butter,2,1.34,0,.13,.28,.28));
  return p;
}
function treehouse(g,x,z,s){
  const p=group(g,x,0,z,s);
  shadow(p,0,0,1.8);
  glow(g,x,2.16*s,z+1.52*s,2.66*s);
  cyl(p,wood,0,1.5,0,1.06,3);
  for(let i=0;i<11;i++){
    const angle=i*.571;
    orb(p,i%2?0x854039:0x995130,.98*Math.sin(angle),.65,.98*Math.cos(angle),.22,.84,.21);
    orb(p,i%2?0x237464:0x21736f,1.18*Math.sin(angle),3.12+Math.sin(i*5)*.24,1.18*Math.cos(angle),.94,1.04,.92);
  }
  orb(p,0x329178,0,3.83,0,1.56,1.03,1.5);
  for(const [c,r,d] of [[trim,.91,1.09],[gold,.8,1.19],[pine,.73,1.27]])
    cyl(p,c,0,.9,d,r,.16).rotation.x=Math.PI/2;
  orb(p,gold,.41,.88,1.39,.093);
  lit(orb(p,butter,0,1.22,1.36,.19,.19,.05));
  for(let i=-3;i<=3;i++){
    const xx=i*.48,y=2.02+i*i*.053;
    cyl(p,ink,xx,y+.28,1.34,.023,.55);
    lit(orb(p,i%2?0xffce56:0xff9148,xx,y,1.34,.125,.18,.125));
  }
}
function base(radius,color){
  const g=new T.Group();
  cyl(g,0x142840,0,-.55,0,radius-.27,.82);
  cyl(g,0xb67952,0,-.345,0,radius,.091);
  cyl(g,color,0,-.157,0,radius+.025,.315);
  for(let i=0;i<36;i++){
    const a=Math.PI*2*i/36;
    const x=(radius-.29)*Math.sin(a),z=(radius-.29)*Math.cos(a);
    if(i%3===0)flowers(g,x,z,.96);
    else orb(g,[0x347486,0x338271,0x477495][i%3],x,.08,z,.25,.19,.3);
  }
  return g;
}
export const addresses={bakery:[-2.95,.85],train:[2.95,.85],forest:[0,-2.16]};
export function town(){
  const g=base(5.85,0x317875);
  cyl(g,0x547282,0,.011,.25,2.28,.032);
  for(let j=0;j<3;j++)for(let i=0;i<16;i++){
    const a=i*Math.PI/8+j*.14;
    const tile=box(g,[0x769293,0x668294,0x577887][(i+j)%3],Math.sin(a)*(.85+j*.5),.041,.25+Math.cos(a)*(.85+j*.5),.28+j*.2,.04,.4);
    tile.rotation.y=a;
  }
  cottage(g,-3.05,.28,.85).rotation.y=.52;
  cottage(g,3,-.13,.77,true).rotation.y=-.55;
  engine(g,2.9,1.77,.57).rotation.y=.22;
  treehouse(g,0,-3.32,1);
  for(const [x,z,s] of [[-2.8,-3.35,1.14],[-4.3,-1.53,.85],[3.4,-3.23,1.1],[4.3,-1.98,.8],[-4,3,.6],[4,3,.66]])fir(g,x,z,s);
  for(const [x,z] of [[-1.91,-1.53],[1.84,-1.41],[-2.15,3],[2.15,3]])lamp(g,x,z,.86);
  for(let j=0;j<5;j++)box(g,wood,0,.065,3.2+j*.64,1.9,.13,.6);
  for(let i=0;i<7;i++)fungi(g,-3.5+i*.38,2.34+.42*Math.cos(i),.43+i%3*.17);
  return bake(g);
}
function caseBox(g,x,z,c){
  const b=group(g,x,0,z);
  soft(b,c,0,.48,0,1.28,.87,.7,.1);
  for(const s of [-1,1])box(b,butter,s*.41,.48,0,.085,.89,.72);
  soft(b,ink,0,.96,0,.43,.19,.12);box(b,gold,0,.6,.36,.19,.19,.045);
  return b;
}
export function station(){
  const g=base(5.85,0x5d748b);
  for(let i=0;i<12;i++)box(g,trim,i*.77-4.23,.058,-2.64,.32,.11,2.39);
  for(const z of [-3.37,-1.92])box(g,0xa9bbc7,0,.14,z,8.5,.1,.13);
  engine(g,.95,-2.67,1.42).position.y=.19;
  cottage(g,-3.25,-1.05,.78,true).rotation.y=.74;
  caseBox(g,-3.47,1.41,red).rotation.y=.53;
  caseBox(g,-2.65,2.52,0x327778).rotation.y=.33;
  caseBox(g,2.93,1.9,0x905291).rotation.y=-.55;
  lamp(g,-1.85,3.69);lamp(g,3.78,-.51);lamp(g,-1.74,-1.35,.73);
  for(let i=-5;i<=5;i++){
    box(g,0x82919c,i*.83,.016,-.92,.76,.035,.16);
    box(g,0xce995f,i*.83,.016,-1.23,.76,.035,.073);
  }
  for(const [x,z,r] of [[-2.9,1.4,.8],[2.99,1.95,.8],[.9,-2.61,2.93],[2.96,3.37,1.22],[-2.65,2.52,.88]])shadow(g,x,z,r,.52);
  for(let i=0;i<4;i++)box(g,wood,2.92,.56,3.15+i*.17,1.97,.115,.145);
  for(const x of [2.28,3.58])box(g,ink,x,.3,3.4,.15,.57,.53);
  cyl(g,ink,3.33,1.45,.29,.095,2.9);clock(g,3.33,2.84,.29,.65);
  g.userData.spots=[[-3.4,1,1.41],[.75,2,-2.67],[3.33,2.84,.29],[2.93,.98,1.9],[-3.3,2,-.77]].map(([x,y,z])=>({x,y,z}));
  return bake(g);
}
export function grove(){
  const g=base(5.85,0x287067);
  treehouse(g,0,-3.03,1.24);
  for(const [x,z,s] of [[-3,-3,1.2],[-4,0,1.47],[3.6,-2.42,1.32],[4.69,.5,.75],[3.31,2.97,.69],[-3.11,3.35,.65]])fir(g,x,z,s);
  for(let i=0;i<14;i++){
    const a=i*1.39;
    fungi(g,3.26*Math.sin(a),3.26*Math.cos(a),.62+i%4*.19);
    flowers(g,4.33*Math.sin(a),4.33*Math.cos(a),1.24);
  }
  for(const x of [-2.26,2.26])lamp(g,x,-.97);
  fungi(g,-2.95,1.64,1.95);
  orb(g,0x3399aa,1.36,.035,3.46,1.55,.055,1.03);
  for(let i=0;i<4;i++)cyl(g,0x70ad65,.82+i*.41,.106,3.6+.38*Math.cos(i*2),.22,.03);
  orb(g,0xff9aba,1.65,.2,3.34,.17);
  caseBox(g,3.1,.06,wood);
  g.userData.spots=[[0,1.26,-1.44],[-2.95,1.4,1.64],[1.65,.42,3.34],[3.1,1,.06],[-2.26,2.05,-.97]].map(([x,y,z])=>({x,y,z}));
  return bake(g);
}
