import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const ink = '#302637', hair = '#703921', chocolate = '#472338', shine = '#99532e';
const gold = '#ffbc45', ivory = '#fff9ec', skin = '#ffcb9c', warm = '#f39980';
const axis = new THREE.Vector3(0, 1, 0);
const forms = [new THREE.SphereGeometry(1,8,6), new THREE.SphereGeometry(1,14,10), new THREE.SphereGeometry(1,26,18)];

// One batch per articulated part. Only the glass inside the loupe needs a transparent material.
export function createTwin(n = 1) {
  const pink = n === 1;
  const accent = pink ? '#ef4387' : '#2782e1';
  const light = pink ? '#ffbada' : '#9adfff';
  const trim = pink ? '#b02159' : '#194f9a';
  const root = new THREE.Group();
  root.name = pink ? 'pink-detective' : 'blue-detective';
  const vinyl = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.54 });
  const piece = (parent, name, x=0, y=0, z=0) => {
    const node = new THREE.Group();
    node.name = name;
    node.position.set(x,y,z);
    parent.add(node);
    return node;
  };
  const pair = fn => [-1,1].map(fn);
  const parts = [];
  function add(shape, color, x, y, z, angle=0) {
    if (angle) shape.rotateZ(angle);
    shape.translate(x,y,z);
    shape.deleteAttribute('uv');
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(shape.attributes.position.count * 3);
    for(let i=0;i<colors.length;i+=3) rgb.toArray(colors, i);
    shape.setAttribute('color',new THREE.BufferAttribute(colors,3));
    parts.push(shape);
  }
  function ball(c, x,y,z, w,h=w,d=w, angle=0) {
    const r = Math.max(w,h,d);
    add(forms[r < .036 ? 0 : r < .24 ? 1 : 2].clone().scale(w,h,d),c,x,y,z,angle);
  }
  function line(c,r,...pts) {
    const path = new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p)));
    add(new THREE.TubeGeometry(path,pts.length*3,r,7),c,0,0,0);
    for (const p of [pts[0],pts[pts.length-1]]) ball(c,...p,r);
  }
  function rod(c,r,a,b) {
    const dir = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const mid = new THREE.Vector3(...a).addScaledVector(dir,.5);
    const geo = new THREE.CylinderGeometry(r,r,dir.length(),12);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(axis,dir.normalize()));
    add(geo,c,mid.x,mid.y,mid.z);
  }
  function rim(c,r,thick,x,y,z) {
    add(new THREE.TorusGeometry(r,thick,8,28),c,x,y,z);
  }
  function finish(node) {
    const mesh = new THREE.Mesh(mergeGeometries(parts),vinyl);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = node.name + '-shell';
    node.add(mesh);
    parts.length = 0;
  }

  const body = piece(root,'pose');
  const top = piece(body,'coat',0,.345,0);
  // Ivory detective coat, colourful lined hem, lapels, pockets and enamel buttons.
  const profile = [[0,-.061],[.184,-.061],[.234,-.048],[.246,-.029],[.24,.033],
    [.205,.227],[.186,.298],[.142,.343],[.092,.364],[0,.371]];
  add(new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),24).scale(1,1,.85),ivory,0,0,0);
  ball(light,0,-.03,0,.248,.041,.211);
  ball(ivory,0,-.016,0,.248,.041,.21);
  pair(s=>{
    ball(light,s*.077,.25,.147,.049,.105,.025,-s*.54);
    ball(accent,s*.146,.083,.15,.062,.015,.013,s*.21);
    ball(ink,s*.059,.139,.174,.017);
    ball(gold,s*.059,.143,.186,.014);
  });
  // A tiny leather backpack makes the rear view a character pose of its own.
  pair(s=>line('#9a4c26',.021,[s*.157,.277,.062],[s*.14,.319,-.02],[s*.112,.257,-.19]));
  ball('#984829',0,.132,-.166,.177,.165,.106);
  ball('#bd6535',0,.122,-.203,.163,.147,.083);
  ball('#da8447',0,.199,-.241,.164,.073,.052);
  ball(chocolate,0,.141,-.29,.033,.049,.01);
  ball(gold,0,.142,-.297,.021,.022,.009);
  // Scarf wraps the neck; ridges and short fringe match the cap.
  ball(trim,0,.333,0,.207,.079,.185);
  ball(accent,0,.348,.007,.21,.076,.187);
  ball(accent,.111,.23,.192,.054,.141,.04,.39);
  ball(light,.144,.151,.208,.053,.015,.026,.39);
  for (let i=-1;i<=1;i++) rod(trim,.009,[.155+i*.026,.126+i*.012,.20],[.17+i*.026,.089+i*.012,.214]);
  ball(accent,.068,.313,.184,.073,.072,.054);
  finish(top);

  const legs = pair(s=>{
    const leg = piece(body,'leg',s*.115,.355,.006);
    rod('#475275',.067,[0,0,0],[0,-.222,0]);
    ball(trim,0,-.255,.039,.096,.095,.134);
    ball(accent,0,-.259,.053,.096,.081,.136);
    ball(light,0,-.198,.011,.094,.03,.098);
    ball(ink,0,-.318,.049,.1,.037,.145);
    for(const z of [.11,.136]) ball(ivory,0,-.21-(z-.11)*.65,z,.042,.011,.011);
    finish(leg);
    return leg;
  });
  const arms = pair(s=>{
    const arm = piece(top,'arm',s*.194,.263,0);
    ball(ivory,s*.047,-.103,.011,.083,.163,.09,s*.31);
    ball(light,s*.083,-.213,.014,.078,.048,.083,s*.32);
    ball(skin,s*.091,-.264,.035,.072,.085,.076);
    ball(skin,s*.049,-.26,.092,.04);
    if (s>0) {
      // The polished brass ring sits clear of her face and follows the right wrist.
      rod(chocolate,.026,[.093,-.31,.074],[.19,-.144,.088]);
      rod(gold,.029,[.157,-.196,.084],[.19,-.141,.088]);
      ball(gold,.088,-.316,.074,.029);
      rim(chocolate,.125,.024,.22,-.027,.088);
      rim(gold,.126,.017,.22,-.027,.104);
      line(ivory,.009,[.14,-.017,.107],[.158,.02,.107],[.193,.046,.107]);
      const glass = new THREE.Mesh(new THREE.CircleGeometry(.112,24),
        new THREE.MeshBasicMaterial({ color:'#8be6ff', transparent:true, opacity:.4, side:THREE.DoubleSide, depthWrite:false }));
      glass.material.forceSinglePass = true;
      glass.position.set(.22,-.027,.09);
      arm.add(glass);
    }
    finish(arm);
    return arm;
  });

  // The head assembly rotates at the neck. All expression coordinates are local to the face.
  const head = piece(top,'head',0,.773,0);
  ball(hair,0,.032,-.065,.391,.404,.349);
  ball(skin,0,-.016,.052,.365,.36,.33);
  pair(s=>{
    ball(skin,s*.342,-.053,.052,.061,.084,.057);
    ball(warm,s*.366,-.054,.088,.027,.052,.019);
    ball(hair,s*.317,.076,.068,.061,.161,.163,-s*.155);
    ball('#fa8a8c',s*.203,-.128,.301,.051,.028,.017,-s*.085);
  });
  ball(hair,0,.23,.111,.35,.153,.245);
  ball(hair,-.126,.165,.251,.164,.074,.075,.36);
  ball(hair,.136,.164,.25,.152,.073,.081,-.39);
  ball('#ffb38b',0,-.117,.368,.028,.023,.02);
  line(ink,.011,[-.081,-.167,.345],[-.043,-.195,.336],[0,-.202,.332],[.043,-.195,.336],[.081,-.167,.345]);
  // Raised goggles, domed lenses, bright exact-colour bows and a stitched detective cap.
  add(new THREE.TorusGeometry(.37,.022,8,36).rotateX(Math.PI/2).scale(1,1,.948),ink,0,.163,-.065);
  rod(ink,.023,[-.06,.146,.365],[.06,.146,.365]);
  pair(s=>{
    ball(ink,s*.13,.153,.319,.117,.116,.066);
    rim(ink,.094,.018,s*.13,.151,.36);
    ball(light,s*.13,.153,.37,.09,.089,.03);
    ball(ivory,s*.13-.033,.189,.396,.021,.027,.011,-.5);
    ball(ivory,s*.13+.021,.124,.398,.009);
    ball(accent,s*.394,.144,-.027,.054,.11,.056,s*.62);
    ball(accent,s*.396,.14,.015,.102,.049,.041,s*.642);
    ball(light,s*.394,.143,.05,.043);
  });
  add(new THREE.SphereGeometry(1,28,12,0,Math.PI*2,0,Math.PI/2).scale(.415,.256,.402),accent,0,.252,-.015);
  ball(trim,0,.248,-.009,.423,.04,.406);
  ball(light,0,.249,.239,.373,.037,.23);
  ball(accent,0,.264,.217,.371,.038,.236);
  ball(light,0,.508,-.015,.043,.027,.04);
  pair(s=>{
    line(light,.009,[s*.021,.506,.004],[s*.119,.472,.158],[s*.189,.381,.281],[s*.209,.285,.327]);
    line(trim,.008,[s*.021,.506,-.035],[s*.119,.472,-.188],[s*.189,.381,-.31],[s*.209,.27,-.36]);
    ball(trim,s*.34,.345,-.173,.017);
  });
  // Round badge • magnifying glass in miniature.
  ball(trim,0,.352,.342,.067,.067,.037);
  rim(gold,.03,.009,-.007,.364,.38);
  rod(gold,.01,[.014,.343,.383],[.039,.318,.383]);
  finish(head);

  const eyes = piece(head,'eyes',0,-.06,.359);
  pair(s=>{
    ball(ink,s*.13,0,0,.041,.057,.024);
    ball('#fffaff',s*.13-.012,.019,.021,.012);
  });
  finish(eyes);

  const tails = pair(s=>{
    const tail = piece(head,'pigtail',s*.356,.125,-.069);
    line(hair,.074,[0,0,0],[s*.097,-.085,-.04],[s*.135,-.214,-.075],[s*.122,-.357,-.09]);
    ball(hair,s*.091,-.341,-.082,.081,.136,.083,-s*.56);
    ball(hair,s*.065,-.401,-.066,.062,.088,.071,-s*.87);
    line(shine,.011,[s*.054,-.032,.04],[s*.142,-.154,.003],[s*.149,-.256,-.011]);
    finish(tail);
    return tail;
  });

  // The world owns position and heading. Gait, blink and jump act only on descendants.
  function update(timeSeconds, moving = false, happy = false) {
    const t = timeSeconds + (pink ? 0 : 1.327);
    const phase = t * 9.5;
    const stride = moving ? Math.sin(phase) : 0;
    const jump = happy ? Math.max(0, Math.sin(t*7.6)) : 0;
    const sway = Math.sin(t*2.7);
    body.position.y = jump*.21;
    top.position.y = .345 + .008*sway + .027*Math.abs(stride);
    top.rotation.y = stride*.105;
    top.rotation.z = .021*sway + .046*stride;
    head.rotation.z = -.028*sway - .024*stride;
    head.rotation.x = .023*Math.sin(t*2.5) + .038*Math.abs(stride) - .105*jump;
    const blink = Math.abs((t + .42) % 3.45 - 1.725);
    eyes.scale.y = THREE.MathUtils.smoothstep(blink,.024,.104)*.93+.07;
    for (let i=0;i<2;i++) {
      const s = i*2 - 1;
      const lift = moving ? Math.max(0, s*Math.cos(phase)) : 0;
      const leg = legs[i], arm = arms[i], tail = tails[i];
      leg.position.y = .355 + .069*lift + jump*.022;
      leg.position.z = .006 + s*stride*.097;
      leg.rotation.x = -.105*s*stride + lift*.18;
      arm.rotation.x = s*stride*.51 - .17 + .04*sway;
      arm.rotation.z = s*(.06 + jump*1.12 + .04*Math.sin(t*3));
      tail.rotation.x = .1*sway - .28*Math.abs(stride) - .29*jump;
      tail.rotation.z = s*(.03*sway + .12*Math.abs(stride) + .15*jump);
    }
  }
  update(0);
  return { root, update };
}
