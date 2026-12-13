import * as THREE from 'three';

/**
 * Procedural 3D Detective Owl inspired by the familiar agency mascot (owl(0)).
 *
 * Coordinate conventions:
 * - Feet rest cleanly on Y = 0
 * - Faces +Z
 * - Overall resting height = 1.45 world units
 * - `root` transform is never mutated by `update()`
 */

const TARGET_HEIGHT = 1.45;

function enableShadows(object, cast = true, receive = true) {
  object.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = cast;
      child.receiveShadow = receive;
    }
  });
  return object;
}

/**
 * Sculpted rounded owl beak (plump diamond-teardrop from front, soft hook from side).
 */
function createUpperBeakGeometry() {
  const geo = new THREE.SphereGeometry(0.068, 14, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const zNorm = THREE.MathUtils.clamp((z + 0.068) / 0.136, 0, 1);
    const tipTaper = 1 - Math.pow(zNorm, 1.55) * 0.78;
    x *= 1.18 * tipTaper;

    if (y > 0) {
      y *= 1.05 - zNorm * 0.35;
    } else {
      y *= 0.85;
    }
    y -= Math.pow(zNorm, 1.8) * 0.056;
    z *= 1.28;

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted curved owl wing body that hugs the trenchcoat contour.
 */
function createWingGeometry(side) {
  const geo = new THREE.SphereGeometry(1, 14, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const yNorm = THREE.MathUtils.clamp((1 - y) * 0.5, 0, 1);
    const widthScale = 0.068 * (1 - yNorm * 0.42);
    const depthScale = 0.145 * (0.72 + Math.sin(yNorm * Math.PI) * 0.45);
    const heightScale = 0.215;

    x *= widthScale;
    y *= heightScale;
    z *= depthScale;

    const curveIn = -side * Math.pow(yNorm, 1.4) * 0.055;
    const sweepBack = -Math.pow(yNorm, 1.6) * 0.035;

    pos.setXYZ(i, x + curveIn, y - 0.165, z + sweepBack);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curved crescent visor for the front and rear of the deerstalker cap.
 */
function createVisorGeometry(length = 0.16, width = 0.24) {
  const shape = new THREE.Shape();
  shape.moveTo(-width, 0);
  shape.quadraticCurveTo(-width * 0.65, length * 1.18, 0, length * 1.15);
  shape.quadraticCurveTo(width * 0.65, length * 1.18, width, 0);
  shape.quadraticCurveTo(0, length * 0.22, -width, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 1,
    curveSegments: 10,
  });

  geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    let y = pos.getY(i);
    const z = pos.getZ(i);

    const zNorm = THREE.MathUtils.clamp(z / (length * 1.2), 0, 1);
    const xNorm = x / width;
    y -= zNorm * zNorm * 0.042;
    y -= xNorm * xNorm * 0.022;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Tailored notched lapel shape hugging the front chest of the golden trenchcoat.
 */
function createLapelGeometry(side) {
  const shape = new THREE.Shape();
  shape.moveTo(0.015 * side, -0.145);
  shape.lineTo(0.055 * side, 0.115);
  shape.lineTo(0.145 * side, 0.075);
  shape.lineTo(0.105 * side, 0.005);
  shape.lineTo(0.155 * side, -0.025);
  shape.quadraticCurveTo(0.095 * side, -0.105, 0.015 * side, -0.145);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
    curveSegments: 6,
  });

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    z -= x * x * 1.42;
    z -= Math.max(0, y) * 0.18;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Softly curved feather teardrop for ear tufts, wing tips, and tail feathers.
 */
function createFeatherGeometry(radius = 0.05, length = 0.16) {
  const pts = [
    new THREE.Vector2(0.001, 0),
    new THREE.Vector2(radius * 0.85, length * 0.16),
    new THREE.Vector2(radius, length * 0.42),
    new THREE.Vector2(radius * 0.72, length * 0.76),
    new THREE.Vector2(radius * 0.24, length * 0.95),
    new THREE.Vector2(0.001, length),
  ];
  const geo = new THREE.LatheGeometry(pts, 8);
  geo.scale(1, 1, 0.52);
  geo.computeVertexNormals();
  return geo;
}

export function createOwl() {
  const root = new THREE.Group();
  root.name = 'DetectiveOwl';

  // Inner rig group holds all procedural motion so `root` transform stays untouched.
  const rig = new THREE.Group();
  rig.name = 'OwlRig';
  root.add(rig);

  // Shared PBR material palette matching owl(0) from art.js
  const mat = {
    featherMain: new THREE.MeshStandardMaterial({
      color: 0xa46346,
      roughness: 0.78,
      metalness: 0.02,
    }),
    featherDark: new THREE.MeshStandardMaterial({
      color: 0x7e4630,
      roughness: 0.82,
      metalness: 0.02,
    }),
    featherSoft: new THREE.MeshStandardMaterial({
      color: 0xc6855f,
      roughness: 0.76,
      metalness: 0.02,
    }),
    creamPatch: new THREE.MeshStandardMaterial({
      color: 0xffedc8,
      roughness: 0.74,
      metalness: 0.0,
    }),
    cheekBlush: new THREE.MeshStandardMaterial({
      color: 0xf59a81,
      roughness: 0.72,
      metalness: 0.0,
    }),
    eyeGloss: new THREE.MeshStandardMaterial({
      color: 0x241826,
      roughness: 0.06,
      metalness: 0.18,
    }),
    glintWhite: new THREE.MeshStandardMaterial({
      color: 0xfffdf5,
      emissive: 0xfffdf5,
      emissiveIntensity: 0.55,
      roughness: 0.1,
      metalness: 0.0,
    }),
    beakGold: new THREE.MeshStandardMaterial({
      color: 0xffcb57,
      roughness: 0.36,
      metalness: 0.08,
    }),
    beakShade: new THREE.MeshStandardMaterial({
      color: 0xe3a432,
      roughness: 0.42,
      metalness: 0.08,
    }),
    footOrange: new THREE.MeshStandardMaterial({
      color: 0xf7a339,
      roughness: 0.5,
      metalness: 0.04,
    }),
    coatMain: new THREE.MeshStandardMaterial({
      color: 0xd89349,
      roughness: 0.68,
      metalness: 0.03,
    }),
    coatShade: new THREE.MeshStandardMaterial({
      color: 0xc17c36,
      roughness: 0.72,
      metalness: 0.03,
    }),
    coatTrim: new THREE.MeshStandardMaterial({
      color: 0xffe2a1,
      roughness: 0.66,
      metalness: 0.02,
    }),
    beltLeather: new THREE.MeshStandardMaterial({
      color: 0x97532c,
      roughness: 0.58,
      metalness: 0.06,
    }),
    capCrown: new THREE.MeshStandardMaterial({
      color: 0xd69348,
      roughness: 0.72,
      metalness: 0.02,
    }),
    capPlaid: new THREE.MeshStandardMaterial({
      color: 0x99542f,
      roughness: 0.74,
      metalness: 0.02,
    }),
    capVisor: new THREE.MeshStandardMaterial({
      color: 0xae6434,
      roughness: 0.68,
      metalness: 0.03,
    }),
    woodHandle: new THREE.MeshStandardMaterial({
      color: 0x8d4c30,
      roughness: 0.46,
      metalness: 0.05,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xf3bd4c,
      roughness: 0.24,
      metalness: 0.78,
    }),
    lensGlass: new THREE.MeshStandardMaterial({
      color: 0x78def1,
      roughness: 0.06,
      metalness: 0.12,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    }),
  };

  // =========================================================================
  // 1. FEET (bottom rests cleanly on Y = 0)
  // =========================================================================
  const footBaseY = 0.09;
  const footBaseZ = 0.03;
  const footOffsetX = 0.175;

  const toeGeo = new THREE.SphereGeometry(0.036, 10, 8);
  const rearToeGeo = new THREE.SphereGeometry(0.028, 8, 6);
  const footPadGeo = new THREE.SphereGeometry(0.056, 10, 8);
  const ankleGeo = new THREE.CylinderGeometry(0.033, 0.04, 0.105, 10);

  function buildFoot(side) {
    const footGroup = new THREE.Group();
    footGroup.name = side > 0 ? 'LeftFoot' : 'RightFoot';
    footGroup.position.set(side * footOffsetX, footBaseY, footBaseZ);

    const ankle = new THREE.Mesh(ankleGeo, mat.footOrange);
    ankle.position.set(0, -0.005, -0.015);
    footGroup.add(ankle);

    const pad = new THREE.Mesh(footPadGeo, mat.footOrange);
    pad.scale.set(1.12, 0.54, 1.15);
    pad.position.set(0, -footBaseY + 0.056 * 0.54, 0.005);
    footGroup.add(pad);

    const toeSpecs = [
      { angle: -0.44, zLen: 1.5, xOff: -0.042, zOff: 0.058 },
      { angle: 0.0, zLen: 1.72, xOff: 0.0, zOff: 0.072 },
      { angle: 0.44, zLen: 1.5, xOff: 0.042, zOff: 0.058 },
    ];
    for (const spec of toeSpecs) {
      const toe = new THREE.Mesh(toeGeo, mat.footOrange);
      toe.scale.set(0.84, 0.65, spec.zLen);
      toe.position.set(spec.xOff, -footBaseY + 0.036 * 0.65, spec.zOff);
      toe.rotation.y = spec.angle;
      footGroup.add(toe);
    }

    const backToe = new THREE.Mesh(rearToeGeo, mat.footOrange);
    backToe.scale.set(0.85, 0.64, 1.35);
    backToe.position.set(0, -footBaseY + 0.028 * 0.64, -0.068);
    footGroup.add(backToe);

    enableShadows(footGroup, true, true);
    return footGroup;
  }

  const leftFootGroup = buildFoot(1);
  const rightFootGroup = buildFoot(-1);
  rig.add(leftFootGroup, rightFootGroup);

  // =========================================================================
  // 2. GOLDEN TRENCHCOAT BODY (360-degree tailored detective coat + tail)
  // =========================================================================
  const bodyBaseY = 0.12;
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'OwlBody';
  bodyGroup.position.set(0, bodyBaseY, 0);
  rig.add(bodyGroup);

  // Plump pear-shaped trenchcoat silhouette via LatheGeometry
  const coatProfile = [
    new THREE.Vector2(0.0, 0.005),
    new THREE.Vector2(0.28, -0.005),
    new THREE.Vector2(0.35, -0.015),
    new THREE.Vector2(0.375, 0.015),
    new THREE.Vector2(0.39, 0.1),
    new THREE.Vector2(0.398, 0.21),
    new THREE.Vector2(0.376, 0.31),
    new THREE.Vector2(0.352, 0.41),
    new THREE.Vector2(0.305, 0.49),
    new THREE.Vector2(0.245, 0.54),
    new THREE.Vector2(0.0, 0.545),
  ];
  const coatGeo = new THREE.LatheGeometry(coatProfile, 22);
  coatGeo.scale(1.0, 1.0, 0.9);
  const coatMesh = new THREE.Mesh(coatGeo, mat.coatMain);
  bodyGroup.add(coatMesh);

  // Plush feathered chest peeking inside the front V-opening
  const chestGeo = new THREE.SphereGeometry(0.15, 12, 10);
  const chestMesh = new THREE.Mesh(chestGeo, mat.featherSoft);
  chestMesh.scale.set(0.88, 0.96, 0.42);
  chestMesh.position.set(0, 0.38, 0.282);
  bodyGroup.add(chestMesh);

  const chestFluffGeo = new THREE.SphereGeometry(0.052, 8, 6);
  for (let i = -1; i <= 1; i++) {
    const fluff = new THREE.Mesh(chestFluffGeo, mat.creamPatch);
    fluff.scale.set(1.0, 0.82, 0.44);
    fluff.position.set(i * 0.048, 0.415 - Math.abs(i) * 0.024, 0.335 - Math.abs(i) * 0.01);
    bodyGroup.add(fluff);
  }

  // Iconic cream-gold notched lapels (#ffe2a1)
  const leftLapel = new THREE.Mesh(createLapelGeometry(1), mat.coatTrim);
  leftLapel.position.set(0, 0.39, 0.328);
  const rightLapel = new THREE.Mesh(createLapelGeometry(-1), mat.coatTrim);
  rightLapel.position.set(0, 0.39, 0.328);
  bodyGroup.add(leftLapel, rightLapel);

  // Front placket overlap strip
  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.275, 0.022), mat.coatShade);
  placket.position.set(0, 0.128, 0.348);
  placket.rotation.x = 0.06;
  bodyGroup.add(placket);

  // Golden brass buttons down the front (#ffcb57)
  const buttonGeo = new THREE.CylinderGeometry(0.028, 0.031, 0.014, 12);
  buttonGeo.rotateX(Math.PI / 2);
  const buttonPositions = [
    [0, 0.215, 0.362, -0.04],
    [0, 0.105, 0.358, 0.08],
  ];
  for (const [bx, by, bz, rotX] of buttonPositions) {
    const btn = new THREE.Mesh(buttonGeo, mat.brass);
    btn.position.set(bx, by, bz);
    btn.rotation.x = rotX;
    bodyGroup.add(btn);
  }

  // Turned-up detective collar wrapping smoothly around sides & back (-Z)
  const collarProfile = [
    new THREE.Vector2(0.245, 0.48),
    new THREE.Vector2(0.292, 0.505),
    new THREE.Vector2(0.305, 0.565),
    new THREE.Vector2(0.288, 0.578),
    new THREE.Vector2(0.268, 0.562),
    new THREE.Vector2(0.245, 0.495),
  ];
  const collarGeo = new THREE.LatheGeometry(collarProfile, 18, Math.PI * 0.22, Math.PI * 1.56);
  collarGeo.scale(1.0, 1.0, 0.92);
  const collarMesh = new THREE.Mesh(collarGeo, mat.coatShade);
  bodyGroup.add(collarMesh);

  // Matching cream-gold top lip lining aligned cleanly along the back & sides of the collar
  const collarTrimProfile = [
    new THREE.Vector2(0.272, 0.562),
    new THREE.Vector2(0.292, 0.582),
    new THREE.Vector2(0.304, 0.571),
    new THREE.Vector2(0.285, 0.556),
  ];
  const collarTrimGeo = new THREE.LatheGeometry(
    collarTrimProfile,
    18,
    Math.PI * 0.24,
    Math.PI * 1.52,
  );
  collarTrimGeo.scale(1.0, 1.0, 0.92);
  const collarTrim = new THREE.Mesh(collarTrimGeo, mat.coatTrim);
  bodyGroup.add(collarTrim);

  // Classic Sherlock trenchcoat shoulder capelet / storm flap across upper back (-Z)
  const capeletProfile = [
    new THREE.Vector2(0.26, 0.525),
    new THREE.Vector2(0.325, 0.485),
    new THREE.Vector2(0.388, 0.365),
    new THREE.Vector2(0.382, 0.352),
    new THREE.Vector2(0.362, 0.362),
    new THREE.Vector2(0.312, 0.47),
    new THREE.Vector2(0.255, 0.515),
  ];
  const capeletGeo = new THREE.LatheGeometry(capeletProfile, 16, Math.PI * 0.38, Math.PI * 1.24);
  capeletGeo.scale(1.02, 1.0, 0.93);
  const capeletMesh = new THREE.Mesh(capeletGeo, mat.coatShade);
  bodyGroup.add(capeletMesh);

  // Waist trenchcoat belt wrapping 360° + brass buckle + side & rear belt loops
  const beltGeo = new THREE.TorusGeometry(0.384, 0.022, 8, 24);
  beltGeo.rotateX(Math.PI / 2);
  beltGeo.scale(1.0, 1.35, 0.905);
  const beltMesh = new THREE.Mesh(beltGeo, mat.beltLeather);
  beltMesh.position.y = 0.285;
  bodyGroup.add(beltMesh);

  const buckleGroup = new THREE.Group();
  buckleGroup.position.set(-0.088, 0.285, 0.348);
  buckleGroup.rotation.y = -0.24;
  const buckleRimH = new THREE.BoxGeometry(0.068, 0.012, 0.014);
  const buckleRimV = new THREE.BoxGeometry(0.012, 0.064, 0.014);
  const bTop = new THREE.Mesh(buckleRimH, mat.brass);
  bTop.position.y = 0.026;
  const bBot = new THREE.Mesh(buckleRimH, mat.brass);
  bBot.position.y = -0.026;
  const bLeft = new THREE.Mesh(buckleRimV, mat.brass);
  bLeft.position.x = -0.028;
  const bRight = new THREE.Mesh(buckleRimV, mat.brass);
  bRight.position.x = 0.028;
  const bPin = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.016), mat.brass);
  bPin.position.x = -0.008;
  buckleGroup.add(bTop, bBot, bLeft, bRight, bPin);
  bodyGroup.add(buckleGroup);

  const beltLoopGeo = new THREE.BoxGeometry(0.02, 0.072, 0.024);
  const loopAngles = [-Math.PI * 0.42, Math.PI * 0.42, Math.PI * 0.85, -Math.PI * 0.85];
  for (const ang of loopAngles) {
    const loop = new THREE.Mesh(beltLoopGeo, mat.coatShade);
    loop.position.set(Math.sin(ang) * 0.39, 0.285, Math.cos(ang) * 0.354);
    loop.rotation.y = ang;
    bodyGroup.add(loop);
  }

  // Cute angled side trenchcoat pocket flaps with small brass snap buttons
  const pocketGeo = new THREE.BoxGeometry(0.125, 0.042, 0.018);
  const pocketBtnGeo = new THREE.CylinderGeometry(0.012, 0.013, 0.01, 8);
  pocketBtnGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const pocketGroup = new THREE.Group();
    pocketGroup.position.set(side * 0.325, 0.165, 0.175);
    pocketGroup.rotation.y = side * 1.02;
    pocketGroup.rotation.z = side * -0.14;
    const flap = new THREE.Mesh(pocketGeo, mat.coatShade);
    const snap = new THREE.Mesh(pocketBtnGeo, mat.brass);
    snap.position.set(0, -0.006, 0.01);
    pocketGroup.add(flap, snap);
    bodyGroup.add(pocketGroup);
  }

  // Rear coat hem vent detail (-Z)
  const ventFlap = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.22, 0.022), mat.coatShade);
  ventFlap.position.set(0.012, 0.115, -0.342);
  ventFlap.rotation.x = -0.08;
  bodyGroup.add(ventFlap);

  // Adorable fanned warm-brown owl tail feathers peeking out behind the coat (-Z)
  const tailGroup = new THREE.Group();
  tailGroup.name = 'OwlTail';
  tailGroup.position.set(0, 0.082, -0.305);
  bodyGroup.add(tailGroup);

  const tailFeatherGeo = createFeatherGeometry(0.048, 0.195);
  const tailSpecs = [
    { fanAngle: -0.46, scale: 0.84, mat: mat.featherDark, yOff: -0.008 },
    { fanAngle: -0.23, scale: 0.95, mat: mat.featherMain, yOff: 0.0 },
    { fanAngle: 0.0, scale: 1.04, mat: mat.featherMain, yOff: 0.006 },
    { fanAngle: 0.23, scale: 0.95, mat: mat.featherMain, yOff: 0.0 },
    { fanAngle: 0.46, scale: 0.84, mat: mat.featherDark, yOff: -0.008 },
  ];
  for (const ts of tailSpecs) {
    const f = new THREE.Mesh(tailFeatherGeo, ts.mat);
    f.rotation.order = 'YXZ';
    f.rotation.y = -ts.fanAngle;
    f.rotation.x = -Math.PI * 0.58; // sweep back (-Z) and slightly downward
    f.scale.setScalar(ts.scale);
    f.position.set(Math.sin(ts.fanAngle) * 0.055, ts.yOff, -Math.cos(ts.fanAngle) * 0.015);
    tailGroup.add(f);
  }

  enableShadows(bodyGroup, true, true);

  // =========================================================================
  // 3. WINGS + BRASS MAGNIFIER
  // =========================================================================
  const wingFeatherGeo = createFeatherGeometry(0.038, 0.13);
  const shoulderTuftGeo = new THREE.SphereGeometry(0.072, 10, 8);

  function buildWing(side) {
    const wingGroup = new THREE.Group();
    wingGroup.name = side > 0 ? 'LeftWing' : 'RightWing';
    wingGroup.position.set(side * 0.355, 0.435, 0.01);

    const wingMain = new THREE.Mesh(createWingGeometry(side), mat.featherMain);
    wingGroup.add(wingMain);

    const shoulderCovert = new THREE.Mesh(shoulderTuftGeo, mat.featherSoft);
    shoulderCovert.scale.set(0.75, 0.85, 1.12);
    shoulderCovert.position.set(side * 0.012, -0.02, 0.005);
    wingGroup.add(shoulderCovert);

    for (let i = 0; i < 3; i++) {
      const tip = new THREE.Mesh(wingFeatherGeo, i === 1 ? mat.featherMain : mat.featherDark);
      tip.position.set(
        -side * (0.032 + i * 0.006),
        -0.275 + i * 0.025,
        -0.065 - i * 0.035,
      );
      tip.rotation.x = Math.PI - 0.32 - i * 0.14;
      tip.rotation.z = side * (0.14 + i * 0.05);
      wingGroup.add(tip);
    }

    enableShadows(wingGroup, true, true);
    return wingGroup;
  }

  const rightWingGroup = buildWing(-1); // viewer's left side
  const leftWingGroup = buildWing(1); // viewer's right side (holds magnifier like owl(0))
  bodyGroup.add(rightWingGroup, leftWingGroup);

  // Iconic Brass Magnifier held proudly by the +X wing (matching owl(0) silhouette)
  const magnifierGroup = new THREE.Group();
  magnifierGroup.name = 'BrassMagnifier';
  // Positioned cleanly in front-right of the wing with full clearance from cheek & coat
  magnifierGroup.position.set(0.185, -0.09, 0.34);
  const magRestRotX = 0.24;
  const magRestRotY = -0.22;
  const magRestRotZ = 0.04;
  magnifierGroup.rotation.set(magRestRotX, magRestRotY, magRestRotZ);
  leftWingGroup.add(magnifierGroup);

  // Turned wooden handle extending downward along local -Y
  const handleProfile = [
    new THREE.Vector2(0.001, -0.245),
    new THREE.Vector2(0.022, -0.238),
    new THREE.Vector2(0.031, -0.205),
    new THREE.Vector2(0.026, -0.115),
    new THREE.Vector2(0.022, -0.025),
    new THREE.Vector2(0.001, -0.025),
  ];
  const handleMesh = new THREE.Mesh(new THREE.LatheGeometry(handleProfile, 12), mat.woodHandle);
  handleMesh.castShadow = true;
  handleMesh.receiveShadow = true;
  magnifierGroup.add(handleMesh);

  // Brass pommel cap at bottom of handle
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), mat.brass);
  pommel.position.y = -0.238;
  pommel.scale.set(1.0, 0.85, 1.0);
  pommel.castShadow = true;
  magnifierGroup.add(pommel);

  // Brass ferrule collar + stem joining handle to lens rim
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.025, 0.042, 12), mat.brass);
  ferrule.position.y = -0.015;
  ferrule.castShadow = true;
  magnifierGroup.add(ferrule);

  const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.029, 0.0065, 6, 14), mat.brass);
  collarRing.rotation.x = Math.PI / 2;
  collarRing.position.y = 0.004;
  magnifierGroup.add(collarRing);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.021, 0.045, 8), mat.brass);
  stem.position.y = 0.025;
  stem.castShadow = true;
  magnifierGroup.add(stem);

  // Gleaming brass lens rim
  const lensCenterY = 0.19;
  const rimRadius = 0.15;
  const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(rimRadius, 0.021, 10, 22), mat.brass);
  rimMesh.position.y = lensCenterY;
  rimMesh.castShadow = true;
  rimMesh.receiveShadow = true;
  magnifierGroup.add(rimMesh);

  // Subtle decorative inner bezel ring
  const innerBezel = new THREE.Mesh(
    new THREE.TorusGeometry(rimRadius - 0.016, 0.0065, 6, 20),
    mat.beakShade,
  );
  innerBezel.position.y = lensCenterY;
  magnifierGroup.add(innerBezel);

  // Translucent aqua-cyan biconvex glass lens
  const lensMesh = new THREE.Mesh(new THREE.SphereGeometry(rimRadius - 0.012, 16, 10), mat.lensGlass);
  lensMesh.scale.set(1.0, 1.0, 0.14);
  lensMesh.position.y = lensCenterY;
  lensMesh.castShadow = false;
  lensMesh.receiveShadow = false;
  magnifierGroup.add(lensMesh);

  // Crisp curved white glass specular arc (readable from front and back)
  const glintArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.098, 0.007, 6, 12, Math.PI * 0.42),
    mat.glintWhite,
  );
  glintArc.position.set(0, lensCenterY, 0);
  glintArc.rotation.z = Math.PI * 0.56;
  glintArc.castShadow = false;
  magnifierGroup.add(glintArc);

  // =========================================================================
  // 4. HEAD, CREAM EYE PATCHES, SHINY BLINKING EYES, BEAK, EAR TUFTS
  // =========================================================================
  const headBaseY = 0.53;
  const headGroup = new THREE.Group();
  headGroup.name = 'OwlHead';
  headGroup.position.set(0, headBaseY, 0.008);
  bodyGroup.add(headGroup);

  const headCenterY = 0.26;
  const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.36, 22, 16), mat.featherMain);
  headSphere.scale.set(1.08, 0.87, 0.96);
  headSphere.position.set(0, headCenterY, 0);
  headGroup.add(headSphere);

  // Soft layered feather plumage tufts on the back of the head (-Z) for 360° charm
  const backPlumeGeo = new THREE.SphereGeometry(0.085, 8, 6);
  const backPlumeSpecs = [
    [0, 0.19, -0.31, 1.3, 0.95, 0.42, mat.featherSoft],
    [-0.125, 0.21, -0.285, 1.05, 0.9, 0.4, mat.featherDark],
    [0.125, 0.21, -0.285, 1.05, 0.9, 0.4, mat.featherDark],
    [-0.07, 0.11, -0.295, 0.95, 0.78, 0.38, mat.featherMain],
    [0.07, 0.11, -0.295, 0.95, 0.78, 0.38, mat.featherMain],
    [0, 0.31, -0.305, 1.15, 0.82, 0.38, mat.featherDark],
  ];
  for (const [px, py, pz, sx, sy, sz, m] of backPlumeSpecs) {
    const plume = new THREE.Mesh(backPlumeGeo, m);
    plume.position.set(px, py, pz);
    plume.scale.set(sx, sy, sz);
    headGroup.add(plume);
  }

  // Adorable fluffy ear tufts (plumicorns) peeking out from below the detective cap
  const earTuftLargeGeo = createFeatherGeometry(0.068, 0.22);
  const earTuftSmallGeo = createFeatherGeometry(0.048, 0.155);
  const earTuftGroups = [];
  for (const side of [-1, 1]) {
    const tuftGroup = new THREE.Group();
    tuftGroup.position.set(side * 0.315, 0.395, -0.015);
    tuftGroup.rotation.z = -side * 0.86;
    tuftGroup.rotation.y = -side * 0.18;

    const mainTuft = new THREE.Mesh(earTuftLargeGeo, mat.featherMain);
    const tipAccent = new THREE.Mesh(earTuftSmallGeo, mat.featherDark);
    tipAccent.position.set(side * 0.012, 0.055, -0.022);
    tipAccent.rotation.z = -side * 0.18;
    const lowerTuft = new THREE.Mesh(earTuftSmallGeo, mat.featherSoft);
    lowerTuft.position.set(-side * 0.02, -0.015, 0.02);
    lowerTuft.rotation.z = -side * 0.26;

    tuftGroup.add(mainTuft, tipAccent, lowerTuft);
    headGroup.add(tuftGroup);
    earTuftGroups.push({ group: tuftGroup, side, baseRotZ: -side * 0.86 });
  }

  // Big touching cream facial disc eye patches (#ffedc8) + rosy cheeks (#f59a81)
  const patchGeo = new THREE.SphereGeometry(0.188, 18, 12);
  const cheekGeo = new THREE.SphereGeometry(0.056, 10, 8);
  const browRimGeo = new THREE.TorusGeometry(0.172, 0.016, 6, 14, Math.PI * 0.72);

  for (const side of [-1, 1]) {
    const patch = new THREE.Mesh(patchGeo, mat.creamPatch);
    patch.scale.set(1.0, 1.03, 0.32);
    patch.position.set(side * 0.148, headCenterY + 0.002, 0.276);
    patch.rotation.y = side * 0.31;
    headGroup.add(patch);

    const brow = new THREE.Mesh(browRimGeo, mat.featherDark);
    brow.position.set(side * 0.155, headCenterY + 0.016, 0.292);
    brow.rotation.y = side * 0.31;
    brow.rotation.z = side > 0 ? 0.16 : Math.PI - 0.16 - Math.PI * 0.72;
    headGroup.add(brow);

    const cheek = new THREE.Mesh(cheekGeo, mat.cheekBlush);
    cheek.scale.set(1.18, 0.68, 0.35);
    cheek.position.set(side * 0.242, headCenterY - 0.105, 0.252);
    cheek.rotation.y = side * 0.62;
    cheek.rotation.x = 0.22;
    headGroup.add(cheek);
  }

  // Round shiny glossy eyes with sculpted dual white catchlights + clean blinking eyelids
  const eyeRadius = 0.095;
  const eyeballGeo = new THREE.SphereGeometry(eyeRadius, 16, 12);
  const bigGlintGeo = new THREE.SphereGeometry(0.027, 8, 6);
  const smallGlintGeo = new THREE.SphereGeometry(0.012, 6, 6);
  const upperLidGeo = new THREE.SphereGeometry(
    eyeRadius + 0.006,
    14,
    10,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.52,
  );
  const lowerLidGeo = new THREE.SphereGeometry(
    eyeRadius + 0.0055,
    14,
    10,
    0,
    Math.PI * 2,
    Math.PI * 0.5,
    Math.PI * 0.5,
  );
  const lashRimGeo = new THREE.TorusGeometry(eyeRadius + 0.0065, 0.006, 6, 14, Math.PI);

  const eyeControllers = [];
  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.name = side > 0 ? 'LeftEye' : 'RightEye';
    eyeGroup.position.set(side * 0.146, headCenterY + 0.018, 0.285);
    eyeGroup.rotation.y = side * 0.25;
    eyeGroup.rotation.x = -0.04;
    headGroup.add(eyeGroup);

    const eyeball = new THREE.Mesh(eyeballGeo, mat.eyeGloss);
    eyeGroup.add(eyeball);

    // Big upper-left & tiny lower-right catchlights (shared warm studio light direction)
    const bigGlint = new THREE.Mesh(bigGlintGeo, mat.glintWhite);
    bigGlint.scale.set(1.0, 1.0, 0.42);
    bigGlint.position.set(-0.028, 0.032, 0.083);
    bigGlint.rotation.set(-0.34, -0.32, 0);
    bigGlint.castShadow = false;
    eyeGroup.add(bigGlint);

    const smallGlint = new THREE.Mesh(smallGlintGeo, mat.glintWhite);
    smallGlint.scale.set(1.0, 1.0, 0.45);
    smallGlint.position.set(0.032, -0.024, 0.085);
    smallGlint.rotation.set(0.26, 0.34, 0);
    smallGlint.castShadow = false;
    eyeGroup.add(smallGlint);

    // Smooth blinking upper eyelid + warm brown lash rim (tucked fully clear when open)
    const upperLidPivot = new THREE.Group();
    const upperLid = new THREE.Mesh(upperLidGeo, mat.creamPatch);
    const upperLash = new THREE.Mesh(lashRimGeo, mat.featherDark);
    upperLash.rotation.x = Math.PI / 2;
    upperLidPivot.add(upperLid, upperLash);
    upperLidPivot.rotation.x = -1.28;
    eyeGroup.add(upperLidPivot);

    // Smooth lower eyelid (tucked clear at rest, lifts during blink & joyful celebration!)
    const lowerLidPivot = new THREE.Group();
    const lowerLid = new THREE.Mesh(lowerLidGeo, mat.creamPatch);
    lowerLidPivot.add(lowerLid);
    lowerLidPivot.rotation.x = 1.32;
    eyeGroup.add(lowerLidPivot);

    eyeControllers.push({ upperLidPivot, lowerLidPivot });
  }

  // Plump golden curved beak (#ffcb57)
  const beakGroup = new THREE.Group();
  beakGroup.name = 'OwlBeak';
  beakGroup.position.set(0, headCenterY - 0.072, 0.326);
  headGroup.add(beakGroup);

  const upperBeak = new THREE.Mesh(createUpperBeakGeometry(), mat.beakGold);
  beakGroup.add(upperBeak);

  const lowerBeak = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), mat.beakShade);
  lowerBeak.scale.set(0.82, 0.52, 1.02);
  lowerBeak.position.set(0, -0.032, 0.016);
  beakGroup.add(lowerBeak);

  enableShadows(headGroup, true, true);

  // =========================================================================
  // 5. DETECTIVE DEERSTALKER CAP (crown, plaid ribs, button, front+rear visors, earflaps)
  // =========================================================================
  const hatBaseY = 0.43;
  const hatGroup = new THREE.Group();
  hatGroup.name = 'DetectiveCap';
  hatGroup.position.set(0, hatBaseY, 0.0);
  headGroup.add(hatGroup);

  const crownProfile = [
    new THREE.Vector2(0.328, -0.01),
    new THREE.Vector2(0.346, 0.018),
    new THREE.Vector2(0.342, 0.085),
    new THREE.Vector2(0.312, 0.165),
    new THREE.Vector2(0.248, 0.245),
    new THREE.Vector2(0.148, 0.306),
    new THREE.Vector2(0.055, 0.331),
    new THREE.Vector2(0.0, 0.336),
  ];
  const crownGeo = new THREE.LatheGeometry(crownProfile, 22);
  crownGeo.scale(1.0, 1.0, 0.96);
  const crownMesh = new THREE.Mesh(crownGeo, mat.capCrown);
  hatGroup.add(crownMesh);

  // Snug chestnut hatband at the base of the crown
  const hatbandGeo = new THREE.TorusGeometry(0.342, 0.019, 8, 22);
  hatbandGeo.rotateX(Math.PI / 2);
  hatbandGeo.scale(1.0, 1.22, 0.96);
  const hatbandMesh = new THREE.Mesh(hatbandGeo, mat.capPlaid);
  hatbandMesh.position.y = 0.018;
  hatGroup.add(hatbandMesh);

  // Horizontal plaid stripe wrapping mid-crown
  const midStripeGeo = new THREE.TorusGeometry(0.318, 0.0085, 6, 22);
  midStripeGeo.rotateX(Math.PI / 2);
  midStripeGeo.scale(1.0, 1.0, 0.96);
  const midStripe = new THREE.Mesh(midStripeGeo, mat.capPlaid);
  midStripe.position.y = 0.155;
  hatGroup.add(midStripe);

  // 6 crisp meridional plaid panel ribs curving over the crown dome
  const ribCurvePts = [];
  for (let i = 1; i < crownProfile.length; i++) {
    ribCurvePts.push(new THREE.Vector3(crownProfile[i].x + 0.004, crownProfile[i].y + 0.003, 0));
  }
  const ribHalfGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ribCurvePts), 10, 0.0075, 5, false);

  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 + Math.PI / 6;
    const ribHolder = new THREE.Group();
    ribHolder.scale.set(1.0, 1.0, 0.96);
    const rib = new THREE.Mesh(ribHalfGeo, mat.capPlaid);
    rib.rotation.y = angle;
    ribHolder.add(rib);
    hatGroup.add(ribHolder);
  }

  // Cute rounded top crown button (#a46036)
  const capButton = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 8), mat.capVisor);
  capButton.scale.set(1.0, 0.56, 1.0);
  capButton.position.y = 0.345;
  hatGroup.add(capButton);

  // Front visor (+Z) and matching Rear visor (-Z) — signature Sherlock deerstalker!
  const frontVisor = new THREE.Mesh(createVisorGeometry(0.165, 0.255), mat.capVisor);
  frontVisor.position.set(0, 0.025, 0.292);
  frontVisor.rotation.x = 0.16;
  hatGroup.add(frontVisor);

  const rearVisor = new THREE.Mesh(createVisorGeometry(0.145, 0.24), mat.capVisor);
  rearVisor.position.set(0, 0.025, -0.292);
  rearVisor.rotation.y = Math.PI;
  rearVisor.rotation.x = 0.16;
  hatGroup.add(rearVisor);

  // Folded-up side deerstalker earflaps + ribbon tie cords
  const earFlapShape = new THREE.Shape();
  earFlapShape.moveTo(-0.095, 0);
  earFlapShape.quadraticCurveTo(-0.09, 0.165, 0, 0.205);
  earFlapShape.quadraticCurveTo(0.09, 0.165, 0.095, 0);
  earFlapShape.closePath();

  const earFlapGeo = new THREE.ExtrudeGeometry(earFlapShape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 1,
    curveSegments: 8,
  });
  earFlapGeo.center();
  {
    const pos = earFlapGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      let z = pos.getZ(i);
      z -= x * x * 1.15 + Math.max(0, y) * 0.22;
      pos.setXYZ(i, x, y, z);
    }
    earFlapGeo.computeVertexNormals();
  }

  const cordBowGeo = new THREE.TorusGeometry(0.022, 0.0065, 5, 10);
  for (const side of [-1, 1]) {
    const flapGroup = new THREE.Group();
    flapGroup.position.set(side * 0.326, 0.132, 0);
    flapGroup.rotation.y = side * (Math.PI / 2);
    flapGroup.rotation.x = -0.28;
    flapGroup.add(new THREE.Mesh(earFlapGeo, mat.capVisor));
    hatGroup.add(flapGroup);

    const bowLoop = new THREE.Mesh(cordBowGeo, mat.capPlaid);
    bowLoop.position.set(side * 0.055, 0.335, 0);
    bowLoop.rotation.set(0.3, 0, side * -0.35);
    bowLoop.scale.set(1.2, 0.72, 0.75);
    hatGroup.add(bowLoop);
  }

  enableShadows(hatGroup, true, true);

  // =========================================================================
  // 6. ANIMATION STATE & EXACT HEIGHT CALIBRATION (1.45 UNITS, FEET AT Y = 0)
  // =========================================================================
  const leftWingRestRotZ = 0.26;
  const rightWingRestRotZ = -0.14;
  const leftWingRestRotX = -0.28;
  const rightWingRestRotX = 0.0;

  let heightScale = 1;
  let rigBaseY = 0;
  let lastTime = null;
  let moveBlend = 0;
  let happyBlend = 0;

  function computeBlinkAmount(t) {
    const period = 3.6;
    const cycle = Math.floor(t / period);
    const localT = ((t % period) + period) % period;

    let blink = 0;
    if (localT >= 3.08 && localT <= 3.26) {
      const u = (localT - 3.08) / 0.18;
      blink = Math.sin(u * Math.PI);
    }
    if (Math.abs(cycle) % 3 === 1 && localT >= 3.32 && localT <= 3.47) {
      const u = (localT - 3.32) / 0.15;
      blink = Math.max(blink, Math.sin(u * Math.PI));
    }
    return blink * blink;
  }

  /**
   * Animate blink, idle curiosity, plump waddling/flapping, and joyful celebration.
   * Never modifies `root` transform.
   */
  function update(timeSeconds = 0, movingBoolean = false, happyBoolean = false) {
    const t = Number.isFinite(timeSeconds) ? timeSeconds : 0;
    const targetMove = movingBoolean ? 1 : 0;
    const targetHappy = happyBoolean ? 1 : 0;

    if (lastTime === null || t < lastTime || t - lastTime > 0.25) {
      moveBlend = targetMove;
      happyBlend = targetHappy;
    } else {
      const dt = t - lastTime;
      const alpha = 1 - Math.exp(-dt * 10);
      moveBlend += (targetMove - moveBlend) * alpha;
      happyBlend += (targetHappy - happyBlend) * alpha;
    }
    lastTime = t;

    const idleWeight = Math.max(0, 1 - Math.max(moveBlend, happyBlend));

    // --- Blink & joyful happy squint ---
    const blink = computeBlinkAmount(t);
    const happySquint = happyBlend * 0.42;
    const upperOpen = -1.28;
    const upperClosed = 0.08;
    const lowerOpen = 1.32;
    const lowerClosed = -0.08;

    for (const eye of eyeControllers) {
      eye.upperLidPivot.rotation.x = THREE.MathUtils.lerp(upperOpen, upperClosed, blink);
      const lowerCloseAmount = Math.max(blink, happySquint);
      eye.lowerLidPivot.rotation.x = THREE.MathUtils.lerp(lowerOpen, lowerClosed, lowerCloseAmount);
    }

    // --- Idle breathing & detective curiosity (centered cleanly at t = 0) ---
    const breath = Math.sin(t * 2.2);
    const idleHeadYaw = (Math.sin(t * 0.85) * 0.11 + Math.sin(t * 0.37) * 0.05) * idleWeight;
    const idleHeadRoll = Math.sin(t * 0.62) * 0.065 * idleWeight;
    const idleHeadPitch = Math.sin(t * 1.15) * 0.028 * idleWeight;

    // --- Waddling & foot stride (feet never sink below Y = 0) ---
    const walkPhase = t * 9.5;
    const leftStep = Math.sin(walkPhase);
    const rightStep = Math.sin(walkPhase + Math.PI);
    const leftLift = Math.max(0, leftStep);
    const rightLift = Math.max(0, rightStep);
    const leftForward = Math.cos(walkPhase);
    const rightForward = Math.cos(walkPhase + Math.PI);

    leftFootGroup.position.y = footBaseY + leftLift * 0.062 * moveBlend;
    leftFootGroup.position.z = footBaseZ + leftForward * 0.072 * moveBlend;
    leftFootGroup.rotation.x = -leftLift * 0.26 * moveBlend;

    rightFootGroup.position.y = footBaseY + rightLift * 0.062 * moveBlend;
    rightFootGroup.position.z = footBaseZ + rightForward * 0.072 * moveBlend;
    rightFootGroup.rotation.x = -rightLift * 0.26 * moveBlend;

    // --- Celebration hop & joyful bounce ---
    const hopWave = Math.abs(Math.sin(t * 7.6));
    const hopCurve = Math.pow(hopWave, 0.82);
    const hopHeight = hopCurve * 0.175 * happyBlend;

    rig.position.y = rigBaseY + hopHeight * heightScale;

    if (happyBlend > 0.001) {
      const airTilt = hopCurve * 0.28 * happyBlend;
      leftFootGroup.rotation.x += airTilt;
      rightFootGroup.rotation.x += airTilt;
    }

    // --- Body waddle bob, roll, lean & squash-and-stretch ---
    const waddleBob = Math.abs(Math.sin(walkPhase)) * 0.038 * moveBlend;
    const waddleRoll = Math.sin(walkPhase) * 0.11 * moveBlend;
    const waddleYaw = Math.cos(walkPhase) * 0.085 * moveBlend;
    const waddlePitch = 0.07 * moveBlend;

    const happyBodyRoll = Math.sin(t * 7.6) * 0.075 * happyBlend;
    const happyStretch = (hopCurve - 0.35) * 0.075 * happyBlend;
    const idleScaleDelta = breath * 0.011 * idleWeight;

    bodyGroup.position.y = bodyBaseY + breath * 0.005 * idleWeight + waddleBob;
    bodyGroup.rotation.z = waddleRoll + happyBodyRoll;
    bodyGroup.rotation.y = waddleYaw;
    bodyGroup.rotation.x = waddlePitch - hopCurve * 0.05 * happyBlend;
    bodyGroup.scale.set(
      1 + idleScaleDelta - happyStretch * 0.5,
      1 - idleScaleDelta + happyStretch,
      1 + idleScaleDelta - happyStretch * 0.5,
    );

    // --- Head expression (counter-stabilized waddle + cheerful celebration wiggle) ---
    const happyHeadRoll = Math.sin(t * 10.5) * 0.12 * happyBlend;
    const happyHeadYaw = Math.sin(t * 5.25) * 0.14 * happyBlend;
    const happyHeadPitch = (-0.09 + Math.sin(t * 15.2) * 0.045) * happyBlend;

    headGroup.position.y = headBaseY + Math.abs(Math.sin(walkPhase)) * 0.01 * moveBlend;
    headGroup.rotation.y = idleHeadYaw - waddleYaw * 0.45 + happyHeadYaw;
    headGroup.rotation.z = idleHeadRoll - waddleRoll * 0.42 + happyHeadRoll;
    headGroup.rotation.x = idleHeadPitch - waddlePitch * 0.45 + happyHeadPitch;

    // Playful tiny detective cap spring bounce on hop & brisk waddle
    hatGroup.position.y =
      hatBaseY + hopCurve * 0.022 * happyBlend + Math.abs(Math.sin(walkPhase)) * 0.006 * moveBlend;
    hatGroup.rotation.z = -happyHeadRoll * 0.25;

    // Ear tufts perk excitedly during celebration and bob lightly on waddle
    for (const tuft of earTuftGroups) {
      const perk = tuft.side * (0.12 * happyBlend + Math.sin(t * 15.2) * 0.06 * happyBlend);
      const walkBounce = tuft.side * Math.sin(walkPhase * 2) * 0.03 * moveBlend;
      tuft.group.rotation.z = tuft.baseRotZ + perk + walkBounce;
    }

    // --- Wing flapping, waddle swing & magnifier animation ---
    const idleWingBreath = Math.sin(t * 2.2) * 0.035 * idleWeight;
    const walkFlap = Math.abs(Math.sin(walkPhase)) * 0.18 * moveBlend;
    const walkSwing = Math.cos(walkPhase) * 0.18 * moveBlend;
    const happyFlap = (0.48 + Math.sin(t * 17.5) * 0.34) * happyBlend;

    rightWingGroup.rotation.z = rightWingRestRotZ - idleWingBreath - walkFlap - happyFlap;
    rightWingGroup.rotation.x = rightWingRestRotX - walkSwing - 0.12 * happyBlend;

    leftWingGroup.rotation.z = leftWingRestRotZ + idleWingBreath + walkFlap * 0.85 + happyFlap * 0.78;
    leftWingGroup.rotation.x = leftWingRestRotX + walkSwing * 0.75 - 0.24 * happyBlend;

    // Magnifier detective inspection tilt in idle & triumphant wave in celebration
    const idleInspect = Math.sin(t * 1.05) * 0.08 * idleWeight;
    const happyWave = Math.sin(t * 17.5 - 0.4) * 0.16 * happyBlend;
    magnifierGroup.rotation.x = magRestRotX + idleInspect * 0.6 - 0.14 * happyBlend;
    magnifierGroup.rotation.y = magRestRotY + idleInspect * 0.5;
    magnifierGroup.rotation.z = magRestRotZ + idleInspect + happyWave;

    // --- Tail feather wag ---
    const tailWag =
      Math.sin(t * 2.4) * 0.04 * idleWeight +
      Math.cos(walkPhase) * 0.16 * moveBlend +
      Math.sin(t * 18.0) * 0.24 * happyBlend;
    tailGroup.rotation.y = tailWag;
    tailGroup.rotation.x = Math.abs(Math.sin(walkPhase)) * 0.08 * moveBlend + hopCurve * 0.12 * happyBlend;
  }

  // Apply neutral rest pose first, then calibrate exact 1.45 height with feet at Y = 0
  update(0, false, false);
  root.updateMatrixWorld(true);
  const restBox = new THREE.Box3().setFromObject(root);
  const rawHeight = restBox.max.y - restBox.min.y;
  heightScale = rawHeight > 0 ? TARGET_HEIGHT / rawHeight : 1;
  rigBaseY = -restBox.min.y * heightScale;
  rig.scale.setScalar(heightScale);
  rig.position.y = rigBaseY;

  return { root, update };
}
