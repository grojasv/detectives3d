import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Same order as the casebook. The face is always towards +Z, the soles rest on Y=0.
const cast = [
  ['fox', '#f27c37'], ['cat', '#ffca84'], ['rabbit', '#fffbef'], ['bear', '#bf794f'],
  ['panda', '#fffaf0'], ['tiger', '#ffa72e'], ['mouse', '#ad9bc0'], ['puppy', '#ffcc8f'],
  ['koala', '#a3b8c5'], ['frog', '#8cd754'], ['pig', '#ffa7ac'], ['monkey', '#a9623d'],
  ['wolf', '#8597b2'], ['deer', '#de8750'], ['raccoon', '#979ba6'], ['cow', '#fffaf5'],
  ['seal', '#dee8f1'], ['otter', '#a35b36'], ['lion', '#ffbf52'], ['hedgehog', '#f4c38a'],
];
const ink = '#271b30', cocoa = '#713a32', milk = '#fff1d2', blush = '#ff918b';
const midnight = '#243249', ivory = '#fffdf8', blue = '#1984ff';
const unit = new THREE.SphereGeometry(1, 14, 10);
const small = new THREE.SphereGeometry(1, 10, 7);
const bead = new THREE.SphereGeometry(1, 7, 5);
const round = new THREE.SphereGeometry(1, 22, 16);
const axis = new THREE.Vector3(0, 1, 0);

// Assemble in local space. The finished toy uses one vertex-coloured draw call
// including its clothes and all the tiny face details. No texture atlas required.
export function createSuspect(id, look = 0) {
  const [animal, fur] = cast[id] || cast[0];
  const pieces = [];
  const green = look & 16;
  const fabric = green ? '#21be76' : '#9855df';
  const trim = green ? '#0c8355' : '#6339a2';
  const pair = fn => { fn(-1); fn(1); };

  function put(g, color, x, y, z, rotation = 0) {
    if (rotation) g.rotateZ(rotation);
    g.translate(x, y, z);
    if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    g.deleteAttribute('uv');
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    pieces.push(g);
  }
  function oval(color, x, y, z, w, h = w, d = w, tilt = 0) {
    const radius = Math.max(w, h, d);
    const base = radius > .26 ? round : radius > .073 ? unit : radius > .026 ? small : bead;
    put(base.clone().scale(w, h, d), color, x, y, z, tilt);
  }
  function thread(color, r, ...points) {
    const path = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    put(new THREE.TubeGeometry(path, points.length * 2, r, 6), color, 0, 0, 0);
    for (const p of [points[0], points[points.length - 1]]) oval(color, ...p, r);
  }
  function point(color, start, end, r, d = r) {
    const delta = new THREE.Vector3(...end).sub(new THREE.Vector3(...start));
    const mid = new THREE.Vector3(...start).addScaledVector(delta, .5);
    const shape = new THREE.ConeGeometry(1, delta.length(), 14).scale(r, 1, d);
    shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(axis, delta.normalize()));
    put(shape, color, mid.x, mid.y, mid.z);
  }
  function disk(color, x, y, z, radius, depth) {
    put(new THREE.CylinderGeometry(radius, radius, depth, 10).rotateX(Math.PI / 2), color, x, y, z);
  }

  // A pear-shaped coat, turned-back sleeves, booties, paws and tiny buttons.
  oval(fabric, 0, .404, 0, .333, .328, .276);
  oval(trim, 0, .219, 0, .3, .089, .25);
  oval(fabric, 0, .325, 0, .339, .191, .282);
  pair(s => {
    oval(fur, s * .158, .093, .074, .131, .093, .168);
    oval(fabric, s * .303, .426, .005, .103, .196, .12, s * .32);
    oval(trim, s * .346, .317, .056, .103, .048, .122, s * .32);
    oval(fur, s * .36, .265, .08, .088, .102, .103, s * .27);
    oval(milk, s * .083, .625, .216, .114, .064, .052, s * .38);
  });
  for (const y of [.29, .385, .48]) disk(trim, 0, y, .28, .021, .021);

  // Tails and the mane give the back of each figure a distinctive silhouette.
  if (['fox', 'wolf', 'raccoon', 'deer', 'otter'].includes(animal)) {
    oval(fur, -.25, .389, -.27, .145, .315, .126, .78);
    oval(animal === 'raccoon' ? ink : milk, -.407, .547, -.27, .119, .137, .111, .78);
  } else if (['cat', 'lion', 'tiger', 'monkey', 'mouse', 'cow'].includes(animal)) {
    thread(animal === 'mouse' ? blush : fur, .041, [0,.24,-.2],[-.35,.27,-.28],[-.483,.485,-.22],[-.436,.568,-.185]);
    if (animal === 'lion' || animal === 'cow') oval(cocoa, -.434, .567, -.185, .069, .089, .07, -.5);
  } else if (animal !== 'frog' && animal !== 'seal') oval(fur, 0, .263, -.282, .091);
  if (animal === 'lion' || animal === 'hedgehog') {
    const lion = animal === 'lion', mane = lion ? '#b9471c' : '#81422f';
    oval(mane, 0, 1.058, -.082, .487, .423, .354);
    for (let i = 0; i < 13; i++) {
      const t = i * Math.PI * 2 / 13, x = Math.sin(t), y = Math.cos(t);
      if (lion) oval(i % 2 ? '#ce501d' : '#db5b20', x * .428, 1.066 + y * .361, -.018, .117, .143, .142, -t);
      else point(i % 2 ? '#72372a' : '#935238', [x*.4,1.05+y*.346,-.02], [x*.585,1.05+y*.51,-.066], .122,.14);
    }
  }

  // Ears, horns and antlers, placed outside the footprint of the optional cap.
  pair(s => {
    function buttonEar(x, y, size, outer, inner) {
      oval(outer, s*x, y, -.022, size, size, size*.64);
      if (inner) oval(inner, s*x, y, size*.46, size*.65, size*.65, size*.25);
    }
    switch (animal) {
      case 'fox': case 'wolf': case 'cat': case 'raccoon': {
        const outer = animal === 'fox' ? '#b64929' : fur;
        const inset = animal === 'fox' ? milk : animal === 'raccoon' ? ink : '#feaf9e';
        point(outer, [s*.265,1.26,-.003], [s*.404,1.543,-.055], .17,.111);
        point(inset, [s*.29,1.28,.071], [s*.39,1.491,-.002], .103,.061);
        break;
      }
      case 'rabbit':
        oval(fur, s*.24,1.406,-.069,.106,.284,.092,-s*.344);
        oval('#ff9ca1',s*.249,1.425,-.011,.061,.209,.043,-s*.344);
        break;
      case 'mouse': buttonEar(.35,1.344,.208,fur,'#ffb0ac'); break;
      case 'bear': buttonEar(.304,1.347,.161,fur,'#753c32'); break;
      case 'panda': buttonEar(.303,1.354,.158,ink); break;
      case 'monkey': buttonEar(.418,1.043,.145,fur,'#ffbd87'); break;
      case 'koala': buttonEar(.394,1.25,.182,'#91a7bc','#f9e4dd'); break;
      case 'otter': buttonEar(.356,1.265,.088,cocoa,'#f39c6c'); break;
      case 'lion': case 'tiger': buttonEar(.313,1.314,.126,animal==='lion'?fur:ink,milk); break;
      case 'puppy':
        oval(cocoa,s*.423,1.116,.046,.128,.26,.131,s*.2);
        break;
      case 'cow': case 'deer': case 'pig': {
        const y = animal==='pig' ? 1.322 : 1.263;
        oval(animal==='cow'?ink:fur, s*.397,y,0,.169,.086,.084,s*.48);
        oval(animal==='deer'?milk:'#f27d8b', s*.41,y,.058,.103,.049,.043,s*.48);
        if (animal === 'cow') point('#ffcf7e',[s*.233,1.304,-.04],[s*.316,1.513,-.067],.09);
        if (animal === 'deer') {
          thread('#8f5133',.035,[s*.29,1.25,-.084],[s*.407,1.468,-.106],[s*.363,1.608,-.077]);
          thread('#8f5133',.029,[s*.399,1.446,-.1],[s*.49,1.504,-.102],[s*.51,1.56,-.105]);
        }
        break;
      }
    }
  });

  // Soft vinyl heads and species-specific markings.
  oval(fur, 0, 1.035, 0, .438,.368,.348);
  if (['fox','wolf','raccoon'].includes(animal)) {
    pair(s => {
      oval(milk,s*.185,.922,.229,.211,.125,.095,s*.346);
      point(fur,[s*.367,1.015,.026],[s*.505,.938,.023],.101,.103);
    });
  }
  if (animal === 'tiger' || animal === 'cat') {
    const stripe = animal === 'cat' ? '#cb6d3b' : '#4c2b26';
    for (const n of [-1,0,1]) {
      oval(stripe,n*.088,1.297,.231-Math.abs(n)*.014,.026,.089,.045,n*.21);
    }
    pair(s => {
      for (const y of [1.01,1.085]) oval(stripe,s*.361,y,.185,.056,.02,.055,s*.167);
    });
  }
  if (animal === 'deer' || animal === 'seal') {
    for (const n of [-2,-1,0,1,2]) {
      oval(animal==='seal'?'#899fb6':milk, n*.072,1.262-Math.abs(n)*.018,.277, .021);
    }
  }
  if (animal === 'wolf') point('#566b8d',[0,1.318,.214],[0,1.15,.34],.092,.038);
  if (animal === 'otter') oval('#ffd495',0,.929,.231,.331,.174,.107);
  if (animal === 'cow') oval(ink,.211,1.284,.175,.13,.079,.062,-.48);

  const frog = animal === 'frog';
  const yEye = frog ? 1.174 : 1.073;
  pair(s => {
    if (frog) {
      oval(fur,s*.176,1.179,.161,.192,.197,.16);
      oval('#ebfac7',s*.176,1.175,.296,.136,.138,.047);
    }
    if (animal === 'monkey') oval('#ffce93',s*.153,1.066,.259,.198,.176,.087);
    const mask = animal==='raccoon' || animal==='panda' || (s<0 && (animal==='puppy'||animal==='cow'));
    if (mask) oval(animal==='puppy'?'#ad6034':'#43374b',s*.174,1.078,.264,.14,.163,.088,s*.51);
    // Keep eyes readable against masks and ensure that only true glasses have rims.
    if (mask) oval('#ffe9ca',s*.165,yEye,.35,.066,.079,.018);
    oval(ink,s*.165,yEye,.351,.058,.074,.047);
    oval('#ffffff',s*.165-.019,yEye+.029,.392,.018);
    oval('#eacde8',s*.165+.019,yEye-.027,.393,.008);
    oval(blush,s*.263,yEye-.09,.278,.049,.024,.021);
  });

  const smile = (w,y,z) => thread(ink,.009,[-w,y,z-.007],[0,y-.033,z],[w,y,z-.007]);
  if (frog || animal==='monkey') {
    const greenFace = frog ? '#cce969' : '#ffcc92';
    oval(greenFace,0,.937,.265,.252,.129,.097);
    pair(s => oval(frog?'#315e2f':cocoa,s*.038,1,.352,.012));
    smile(frog ? .151 : .105,.921,.361);
  } else if (animal === 'cow' || animal === 'pig') {
    const cow = animal==='cow';
    oval(cow?'#ffb4a9':'#fb737c',0,.918,.307,cow ? .204 : .153,.114,.101);
    pair(s => oval('#883c4a',s*.061,.931,.401,.022,.032,.011));
    smile(.048,.878,.401);
  } else {
    const pink = ['cat','mouse','rabbit'].includes(animal);
    const muzzle = animal==='bear'?'#ffcc8e':milk;
    pair(s => oval(muzzle,s*.062,.903,.311,.105,.093,.079));
    if (animal==='rabbit') {
      pair(s => oval(ivory,s*.018,.813,.346,.019,.036,.018));
    }
    if (animal==='puppy') oval('#f95975',0,.824,.351,.052,.045,.02);
    pair(s => thread(ink,.008,[0,.907,.391],[s*.049,.872,.387],[s*.093,.895,.388]));
    if (['cat','mouse','tiger','seal'].includes(animal)) {
      pair(s => {
        for (const h of [-1,1]) thread(cocoa,.005,[s*.135,.893+h*.018,.365],[s*.236,.889+h*.034,.338],[s*.344,.883+h*.054,.275]);
      });
    }
    if (animal==='koala') oval(ink,0,.956,.387,.073,.095,.049);
    else oval(pink?'#d24565':ink,0,.942,.395,animal === 'mouse' ? .041 : .059,.041,.039);
  }

  if (look & 1) {
    pair(s => {
      const hoop = (color, r, z) => put(new THREE.TorusGeometry(.124, r, 6, 24),color,s*.165,yEye,z);
      hoop('#ffe1ac', .026, .404);
      hoop(midnight, .021, .422);
      thread(midnight,.02,[s*.29,yEye,.422],[s*.398,yEye,.242],[s*.425,yEye-.026,.01]);
      thread('#c6eeff',.009,[s*.057,yEye+.044,.442],[s*.082,yEye+.084,.442],[s*.109,yEye+.109,.442]);
    });
    thread(midnight,.018,[-.048,yEye+.009,.422],[0,yEye+.028,.433],[.048,yEye+.009,.422]);
  }
  if (look & 2) {
    // Separate crown, stitched panel ridges, visor and button of a baseball cap.
    const y = frog ? 1.35 : 1.277;
    put(new THREE.SphereGeometry(1,22,9,0,Math.PI*2,0,Math.PI/2).scale(.356,.232,.338),blue,0,y,.031);
    oval('#0758cd',0,y,.093,.37,.036,.377);
    oval('#1674ef',0,y+.004,.27,.325,.034,.249);
    oval('#0758cd',0,y+.23,.031,.047,.03,.046);
    pair(s => thread('#0e61cb',.008,[s*.041,y+.23,.049],[s*.141,y+.177,.198],[s*.176,y+.091,.302],[s*.18,y+.012,.323]));
  }
  if (look & 4) {
    pair(s => {
      oval('#fa2037',s*.111,.598,.317,.109,.089,.048,-s*.14);
      oval('#b51432',s*.085,.598,.358,.046,.012,.008);
    });
    oval('#ff4352',0,.598,.355,.061,.063,.047);
  }
  if (look & 8) {
    const star = new THREE.Shape();
    for (let i=0;i<10;i++) {
      const a=i*Math.PI/5, r=i % 2 ? .066 : .136;
      const x=Math.sin(a)*r, y=Math.cos(a)*r;
      if (!i) star.moveTo(x,y); else star.lineTo(x,y);
    }
    star.closePath();
    const pin = new THREE.ExtrudeGeometry(star,{ depth:.022,bevelSegments:2,bevelSize:.007,bevelThickness:.006 });
    put(pin, '#ffcb13', .175,.35,.285);
    oval('#fff698',.164,.366,.314,.02,.015,.006,-.4);
  }

  const model = new THREE.Group();
  model.name = animal;
  const geometry = mergeGeometries(pieces);
  const toy = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.58, metalness:0 }));
  toy.name = animal;
  toy.castShadow = true;
  toy.receiveShadow = true;
  model.add(toy);
  return model;
}
