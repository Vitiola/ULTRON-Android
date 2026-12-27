import * as THREE from 'three';
import type { UltronTextures } from './textures';

export interface UltronRig {
  root: THREE.Group;
  neckGroup: THREE.Group;
  headPivot: THREE.Group;
  jawPivot: THREE.Group;
  browLeft: THREE.Group;
  browRight: THREE.Group;
  eyeLeftGroup: THREE.Group;
  eyeRightGroup: THREE.Group;
  upperLidLeft: THREE.Mesh;
  upperLidRight: THREE.Mesh;
  lowerLidLeft: THREE.Mesh;
  lowerLidRight: THREE.Mesh;
  vocalBars: THREE.Mesh[];
  vocalCoreLight: THREE.PointLight;
  eyePointLight: THREE.PointLight;
  eyeMat: THREE.MeshStandardMaterial;
  irisCoreMat: THREE.MeshBasicMaterial;
  eyeGlowMat: THREE.SpriteMaterial;
  accentStripMat: THREE.MeshStandardMaterial;
  haloMat: THREE.MeshBasicMaterial;
  haloGroup: THREE.Group;
  scanBeamMesh: THREE.Mesh;
  scanBeamMat: THREE.MeshBasicMaterial;
  vocalBarMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function makeExtruded(
  points: [number, number][],
  depth: number,
  bevelSize = 0.025,
  bevelThickness = 0.025,
  bevelSegments = 3
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize,
    bevelThickness,
    bevelSegments,
    curveSegments: 16,
  });
  geo.computeVertexNormals();
  return geo;
}

function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const x = -w / 2;
  const y = -h / 2;
  const s = new THREE.Shape();
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function buildUltronHead(textures: UltronTextures): UltronRig {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // === PBR Material Library ===
  // 1. Primary polished black chrome
  const blackChrome = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x181c24,
      metalness: 0.96,
      roughness: 0.14,
      roughnessMap: textures.brushedRoughness,
      bumpMap: textures.brushedBump,
      bumpScale: 0.008,
      clearcoat: 1.0,
      clearcoatRoughness: 0.07,
      envMapIntensity: 1.65,
    })
  );

  // 2. Highlight machined titanium/chrome bevel trim (subtle contrast delta)
  const chromeTrim = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x3b4250,
      metalness: 1.0,
      roughness: 0.09,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 2.0,
    })
  );

  // 3. Matte dark graphite / carbon inner chassis (roughness delta >= 0.35 vs chrome)
  const darkGraphite = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x090b10,
      metalness: 0.42,
      roughness: 0.58,
      bumpMap: textures.carbonWeaveBump,
      bumpScale: 0.015,
      envMapIntensity: 0.65,
    })
  );

  // 4. Satin gunmetal pistons & hydraulic housings
  const gunmetal = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x222731,
      metalness: 0.86,
      roughness: 0.34,
      envMapIntensity: 1.25,
    })
  );

  // 5. Dynamic luminous materials controlled by expression engine
  const eyeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff2244,
      emissive: new THREE.Color(0xff1a36),
      emissiveIntensity: 2.8,
      roughness: 0.15,
      metalness: 0.1,
    })
  );

  const irisCoreMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffb8c4,
    })
  );

  const eyeGlowMat = trackMat(
    new THREE.SpriteMaterial({
      map: textures.eyeGlow,
      color: new THREE.Color(0xff1a36),
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const accentStripMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: new THREE.Color(0xff1a36),
      emissiveIntensity: 1.3,
      roughness: 0.2,
      metalness: 0.4,
    })
  );

  const vocalBarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x301018,
      emissive: new THREE.Color(0xff2240),
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.1,
    })
  );

  const haloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0xff1a36),
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  const scanBeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.scanBeam,
      color: new THREE.Color(0x22d3ee),
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );

  // === Root Hierarchy ===
  const root = new THREE.Group();
  const neckGroup = new THREE.Group();
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.26, 0);
  root.add(neckGroup);
  root.add(headPivot);

  // === Subtle Intelligence Halo behind the head ===
  const haloGroup = new THREE.Group();
  haloGroup.position.set(0, 0.34, -0.58);
  const haloOuterGeo = trackGeo(new THREE.RingGeometry(1.36, 1.385, 96));
  const haloOuter = new THREE.Mesh(haloOuterGeo, haloMat);
  haloGroup.add(haloOuter);

  const haloArcLeftGeo = trackGeo(new THREE.RingGeometry(1.48, 1.50, 48, 1, Math.PI * 0.72, Math.PI * 0.56));
  const haloArcRightGeo = trackGeo(new THREE.RingGeometry(1.48, 1.50, 48, 1, -Math.PI * 0.28, Math.PI * 0.56));
  haloGroup.add(new THREE.Mesh(haloArcLeftGeo, haloMat));
  haloGroup.add(new THREE.Mesh(haloArcRightGeo, haloMat));
  root.add(haloGroup);

  // === Neck & Armored Collar Base (grounds the bust) ===
  const spineGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.36, 0.92, 24));
  const spine = new THREE.Mesh(spineGeo, darkGraphite);
  spine.position.set(0, -0.55, -0.14);
  neckGroup.add(spine);

  for (let i = 0; i < 3; i++) {
    const ringGeo = trackGeo(new THREE.TorusGeometry(0.305 + i * 0.022, 0.028, 12, 32));
    const ring = new THREE.Mesh(ringGeo, gunmetal);
    ring.rotation.x = Math.PI / 2 + 0.12;
    ring.position.set(0, -0.34 - i * 0.16, -0.12);
    neckGroup.add(ring);
  }

  // Hydraulic neck tendons / pistons (symmetrical)
  [-1, 1].forEach((side) => {
    const pistonGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.075, 0.86, 16));
    const piston = new THREE.Mesh(pistonGeo, gunmetal);
    piston.position.set(side * 0.38, -0.56, -0.02);
    piston.rotation.z = side * -0.24;
    piston.rotation.x = 0.22;
    neckGroup.add(piston);

    const rodGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.88, 12));
    const rod = new THREE.Mesh(rodGeo, chromeTrim);
    rod.position.set(side * 0.36, -0.50, 0.07);
    rod.rotation.z = side * -0.20;
    rod.rotation.x = 0.26;
    neckGroup.add(rod);

    // Armored clavicle / shoulder cowl plates
    const collarGeo = trackGeo(
      makeExtruded(
        [
          [0, 0],
          [0.95, -0.12],
          [1.22, -0.44],
          [0.24, -0.52],
          [-0.08, -0.28],
        ],
        0.26,
        0.04,
        0.04,
        3
      )
    );
    const collar = new THREE.Mesh(collarGeo, blackChrome);
    collar.scale.x = side;
    collar.position.set(side * 0.16, -0.76, -0.18);
    collar.rotation.x = -0.34;
    collar.rotation.y = side * -0.26;
    neckGroup.add(collar);

    // Thin illuminated collarbone accent groove
    const cStripGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.014, 0.02));
    const cStrip = new THREE.Mesh(cStripGeo, accentStripMat);
    cStrip.position.set(side * 0.62, -0.94, 0.16);
    cStrip.rotation.z = side * -0.18;
    cStrip.rotation.y = side * -0.25;
    neckGroup.add(cStrip);
  });

  // Central sternum crest plate
  const sternumGeo = trackGeo(
    makeExtruded(
      [
        [-0.24, 0.18],
        [0.24, 0.18],
        [0.14, -0.34],
        [0, -0.46],
        [-0.14, -0.34],
      ],
      0.20,
      0.03,
      0.03,
      3
    )
  );
  const sternum = new THREE.Mesh(sternumGeo, blackChrome);
  sternum.position.set(0, -1.04, 0.10);
  sternum.rotation.x = -0.22;
  neckGroup.add(sternum);

  // Subtle sternum core light notch
  const chestCoreGeo = trackGeo(new THREE.BoxGeometry(0.10, 0.24, 0.02));
  const chestCore = new THREE.Mesh(chestCoreGeo, accentStripMat);
  chestCore.position.set(0, -1.06, 0.32);
  chestCore.rotation.x = -0.22;
  neckGroup.add(chestCore);

  // === Primary Cranium Dome ===
  const craniumGeo = trackGeo(new THREE.SphereGeometry(0.84, 48, 36));
  const cranium = new THREE.Mesh(craniumGeo, blackChrome);
  cranium.scale.set(0.88, 1.06, 0.96);
  cranium.position.set(0, 0.38, -0.09);
  headPivot.add(cranium);

  // Subtle sculpted inner graphite under-skull shell around face sides
  const innerFaceGeo = trackGeo(new THREE.SphereGeometry(0.76, 36, 28));
  const innerFace = new THREE.Mesh(innerFaceGeo, darkGraphite);
  innerFace.scale.set(0.84, 1.02, 0.92);
  innerFace.position.set(0, 0.16, 0.01);
  headPivot.add(innerFace);

  // === Sagittal Crown Crest Fin (commanding sculptural silhouette) ===
  const crestGeo = trackGeo(
    makeExtruded(
      [
        [-0.06, -0.02],
        [0.06, -0.02],
        [0.038, 0.92],
        [-0.038, 0.92],
      ],
      0.78,
      0.025,
      0.03,
      3
    )
  );
  const crest = new THREE.Mesh(crestGeo, chromeTrim);
  crest.position.set(0, 0.45, -0.22);
  crest.rotation.x = -0.35;
  headPivot.add(crest);

  // Central forehead armor shield plate
  const foreheadGeo = trackGeo(
    makeExtruded(
      [
        [-0.56, 0.06],
        [-0.36, 0.42],
        [0, 0.50],
        [0.36, 0.42],
        [0.56, 0.06],
        [0.38, -0.08],
        [0, -0.02],
        [-0.38, -0.08],
      ],
      0.26,
      0.038,
      0.04,
      4
    )
  );
  const forehead = new THREE.Mesh(foreheadGeo, blackChrome);
  forehead.position.set(0, 0.49, 0.42);
  forehead.rotation.x = -0.26;
  headPivot.add(forehead);

  // Central thin forehead intelligence seam line
  const foreheadLineGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.30, 0.018));
  const foreheadLine = new THREE.Mesh(foreheadLineGeo, accentStripMat);
  foreheadLine.position.set(0, 0.65, 0.695);
  foreheadLine.rotation.x = -0.26;
  headPivot.add(foreheadLine);

  // Swept temple side wing plates
  [-1, 1].forEach((side) => {
    const wingGeo = trackGeo(
      makeExtruded(
        [
          [0, 0.42],
          [0.24, 0.28],
          [0.28, -0.36],
          [0.08, -0.44],
          [-0.02, 0.06],
        ],
        0.58,
        0.024,
        0.024,
        3
      )
    );
    const wing = new THREE.Mesh(wingGeo, blackChrome);
    wing.scale.x = side;
    wing.position.set(side * 0.56, 0.38, -0.18);
    wing.rotation.y = side * -0.18;
    wing.rotation.z = side * -0.08;
    headPivot.add(wing);

    // Chrome edge trim along temple wing
    const trimGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.62, 0.04));
    const trim = new THREE.Mesh(trimGeo, chromeTrim);
    trim.position.set(side * 0.69, 0.38, 0.42);
    trim.rotation.z = side * 0.20;
    trim.rotation.y = side * 0.34;
    headPivot.add(trim);
  });

  // === Recessed Dark Orbital Visor Plate ===
  const visorBackGeo = trackGeo(new THREE.BoxGeometry(1.16, 0.34, 0.14));
  const visorBack = new THREE.Mesh(visorBackGeo, darkGraphite);
  visorBack.position.set(0, 0.22, 0.53);
  headPivot.add(visorBack);

  // === Articulated Armored Brow Ridges (drive expression tilts!) ===
  const makeBrow = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.08, 0.38, 0.72);
    const browGeo = trackGeo(
      makeExtruded(
        [
          [0, -0.02],
          [0.44, 0.09],
          [0.54, -0.02],
          [0.48, -0.11],
          [0.10, -0.13],
          [-0.02, -0.08],
        ],
        0.16,
        0.024,
        0.024,
        3
      )
    );
    const mesh = new THREE.Mesh(browGeo, chromeTrim);
    mesh.scale.x = side;
    mesh.position.set(0, 0, -0.09);
    mesh.rotation.y = side * -0.22;
    pivot.add(mesh);

    // Slight dark upper shadow crease behind brow
    const subGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.045, 0.08));
    const sub = new THREE.Mesh(subGeo, darkGraphite);
    sub.position.set(side * 0.25, -0.08, -0.04);
    sub.rotation.z = side * 0.12;
    sub.rotation.y = side * -0.20;
    pivot.add(sub);

    return pivot;
  };
  const browLeft = makeBrow(-1);
  const browRight = makeBrow(1);
  headPivot.add(browLeft);
  headPivot.add(browRight);

  // === Expressive Luminous Eyes + Articulated Metallic Eyelids ===
  const makeEyeUnit = (side: -1 | 1) => {
    const group = new THREE.Group();
    group.position.set(side * 0.285, 0.21, 0.625);
    group.rotation.y = side * -0.16;

    // Deep metallic socket bevel ring
    const frameShape = makeRoundedRectShape(0.30, 0.115, 0.032);
    const hole = new THREE.Path();
    const hw = 0.24 / 2;
    const hh = 0.072 / 2;
    hole.moveTo(-hw, -hh);
    hole.lineTo(hw, -hh);
    hole.lineTo(hw, hh);
    hole.lineTo(-hw, hh);
    hole.closePath();
    frameShape.holes.push(hole);
    const frameGeo = trackGeo(
      new THREE.ExtrudeGeometry(frameShape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelSize: 0.01,
        bevelThickness: 0.01,
        bevelSegments: 2,
      })
    );
    const frame = new THREE.Mesh(frameGeo, gunmetal);
    frame.position.z = -0.01;
    group.add(frame);

    // Sculpted luminous horizontal optic lens (angular intelligent shape)
    const lensGeo = trackGeo(
      makeExtruded(
        [
          [-0.125, -0.022],
          [0.0, -0.034],
          [0.125, -0.020],
          [0.115, 0.026],
          [0.0, 0.038],
          [-0.115, 0.024],
        ],
        0.028,
        0.008,
        0.008,
        2
      )
    );
    const lens = new THREE.Mesh(lensGeo, eyeMat);
    lens.position.z = 0.012;
    group.add(lens);

    // Inner bright focused iris core
    const irisGeo = trackGeo(new THREE.CircleGeometry(0.028, 24));
    const iris = new THREE.Mesh(irisGeo, irisCoreMat);
    iris.position.set(0, 0, 0.052);
    group.add(iris);

    // Soft additive bloom halo sprite (fast, cinematic)
    const glow = new THREE.Sprite(eyeGlowMat);
    glow.position.set(0, 0, 0.075);
    glow.scale.set(0.46, 0.28, 1);
    group.add(glow);

    // Articulated Upper Eyelid (slides cleanly over the eye on Y/scale)
    const upperLidGeo = trackGeo(new THREE.BoxGeometry(0.30, 0.095, 0.04));
    upperLidGeo.translate(0, -0.0475, 0);
    const upperLid = new THREE.Mesh(upperLidGeo, blackChrome);
    upperLid.position.set(0, 0.068, 0.062);
    upperLid.scale.y = 0.04;
    group.add(upperLid);

    // Articulated Lower Eyelid
    const lowerLidGeo = trackGeo(new THREE.BoxGeometry(0.30, 0.085, 0.04));
    lowerLidGeo.translate(0, 0.0425, 0);
    const lowerLid = new THREE.Mesh(lowerLidGeo, blackChrome);
    lowerLid.position.set(0, -0.068, 0.062);
    lowerLid.scale.y = 0.04;
    group.add(lowerLid);

    return { group, upperLid, lowerLid };
  };

  const leftEye = makeEyeUnit(-1);
  const rightEye = makeEyeUnit(1);
  headPivot.add(leftEye.group);
  headPivot.add(rightEye.group);

  // Subtle eye illumination bouncing off cheek & brow armor
  const eyePointLight = new THREE.PointLight(0xff1a36, 1.35, 2.8, 2);
  eyePointLight.position.set(0, 0.20, 1.05);
  headPivot.add(eyePointLight);

  // Visor scanning light beam (only visible during THINKING)
  const scanBeamGeo = trackGeo(new THREE.PlaneGeometry(1.06, 0.16));
  const scanBeamMesh = new THREE.Mesh(scanBeamGeo, scanBeamMat);
  scanBeamMesh.position.set(0, 0.21, 0.78);
  headPivot.add(scanBeamMesh);

  // === Sculpted Nose Bridge Crest ===
  const noseGeo = trackGeo(
    makeExtruded(
      [
        [-0.085, 0.28],
        [0.085, 0.28],
        [0.105, -0.08],
        [0.055, -0.17],
        [0, -0.20],
        [-0.055, -0.17],
        [-0.105, -0.08],
      ],
      0.19,
      0.024,
      0.026,
      3
    )
  );
  const nose = new THREE.Mesh(noseGeo, blackChrome);
  nose.position.set(0, 0.12, 0.65);
  nose.rotation.x = 0.14;
  headPivot.add(nose);

  const noseRidgeGeo = trackGeo(new THREE.BoxGeometry(0.028, 0.42, 0.032));
  const noseRidge = new THREE.Mesh(noseRidgeGeo, chromeTrim);
  noseRidge.position.set(0, 0.16, 0.87);
  noseRidge.rotation.x = 0.14;
  headPivot.add(noseRidge);

  // === Sculpted Swept Cheekbone Armor Plates ===
  [-1, 1].forEach((side) => {
    const cheekGeo = trackGeo(
      makeExtruded(
        [
          [0.08, 0.11],
          [0.54, 0.16],
          [0.64, -0.04],
          [0.50, -0.26],
          [0.16, -0.18],
          [0.06, -0.04],
        ],
        0.24,
        0.03,
        0.03,
        3
      )
    );
    const cheek = new THREE.Mesh(cheekGeo, blackChrome);
    cheek.scale.x = side;
    cheek.position.set(side * 0.05, 0.01, 0.50);
    cheek.rotation.y = side * -0.34;
    cheek.rotation.x = 0.06;
    headPivot.add(cheek);

    // Thin razor-sharp cheek vent glow strip
    const ventGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.012, 0.018));
    const vent = new THREE.Mesh(ventGeo, accentStripMat);
    vent.position.set(side * 0.40, -0.11, 0.66);
    vent.rotation.y = side * -0.44;
    vent.rotation.z = side * 0.16;
    headPivot.add(vent);

    // Ear / temple audio transducer pod
    const podGeo = trackGeo(new THREE.CylinderGeometry(0.20, 0.22, 0.16, 28));
    const pod = new THREE.Mesh(podGeo, gunmetal);
    pod.rotation.z = Math.PI / 2;
    pod.position.set(side * 0.72, 0.14, 0.04);
    headPivot.add(pod);

    const podRingGeo = trackGeo(new THREE.TorusGeometry(0.185, 0.022, 12, 32));
    const podRing = new THREE.Mesh(podRingGeo, chromeTrim);
    podRing.rotation.y = Math.PI / 2;
    podRing.position.set(side * 0.80, 0.14, 0.04);
    headPivot.add(podRing);

    const podCoreGeo = trackGeo(new THREE.TorusGeometry(0.105, 0.012, 8, 28));
    const podCore = new THREE.Mesh(podCoreGeo, accentStripMat);
    podCore.rotation.y = Math.PI / 2;
    podCore.position.set(side * 0.806, 0.14, 0.04);
    headPivot.add(podCore);
  });

  // Upper lip / maxilla metallic arch
  const maxillaGeo = trackGeo(
    makeExtruded(
      [
        [-0.36, 0.03],
        [0, 0.08],
        [0.36, 0.03],
        [0.28, -0.09],
        [0, -0.06],
        [-0.28, -0.09],
      ],
      0.16,
      0.02,
      0.02,
      3
    )
  );
  const maxilla = new THREE.Mesh(maxillaGeo, chromeTrim);
  maxilla.position.set(0, -0.15, 0.62);
  headPivot.add(maxilla);

  // Inner dark vocal chamber backdrop (so jaw opens cleanly into dark mechanical depth)
  const mouthChamberGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.24, 0.22));
  const mouthChamber = new THREE.Mesh(mouthChamberGeo, darkGraphite);
  mouthChamber.position.set(0, -0.28, 0.50);
  headPivot.add(mouthChamber);

  // === Harmonic Vocal Equalizer Bars (react live to speech / voice) ===
  const vocalBars: THREE.Mesh[] = [];
  const barCount = 7;
  for (let i = 0; i < barCount; i++) {
    const offset = i - (barCount - 1) / 2;
    const barGeo = trackGeo(new THREE.BoxGeometry(0.034, 0.11, 0.024));
    const bar = new THREE.Mesh(barGeo, vocalBarMat);
    bar.position.set(offset * 0.062, -0.295, 0.635 - Math.abs(offset) * 0.012);
    bar.scale.y = 0.18;
    headPivot.add(bar);
    vocalBars.push(bar);
  }

  const vocalCoreLight = new THREE.PointLight(0xff1a36, 0.5, 1.8, 2);
  vocalCoreLight.position.set(0, -0.32, 0.88);
  headPivot.add(vocalCoreLight);

  // === Articulated Lower Jaw & Mandible Assembly ===
  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, -0.04, 0.08);
  headPivot.add(jawPivot);

  // Left & Right sweeping mandible cheek hinges
  [-1, 1].forEach((side) => {
    const armGeo = trackGeo(
      makeExtruded(
        [
          [0, 0.04],
          [0.14, 0.04],
          [0.12, -0.44],
          [-0.08, -0.56],
          [-0.18, -0.42],
        ],
        0.54,
        0.025,
        0.025,
        3
      )
    );
    const arm = new THREE.Mesh(armGeo, blackChrome);
    arm.scale.x = side;
    arm.position.set(side * 0.50, -0.02, -0.02);
    arm.rotation.y = side * -0.42;
    arm.rotation.z = side * -0.14;
    jawPivot.add(arm);
  });

  // Sculpted beveled chin plate
  const chinGeo = trackGeo(
    makeExtruded(
      [
        [-0.30, 0.16],
        [0, 0.19],
        [0.30, 0.16],
        [0.24, -0.08],
        [0.11, -0.20],
        [-0.11, -0.20],
        [-0.24, -0.08],
      ],
      0.24,
      0.032,
      0.034,
      3
    )
  );
  const chin = new THREE.Mesh(chinGeo, blackChrome);
  chin.position.set(0, -0.46, 0.44);
  chin.rotation.x = 0.08;
  jawPivot.add(chin);

  // Chin center metallic highlight bevel strip
  const chinCrestGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.16, 0.04));
  const chinCrest = new THREE.Mesh(chinCrestGeo, chromeTrim);
  chinCrest.position.set(0, -0.50, 0.69);
  chinCrest.rotation.x = 0.08;
  jawPivot.add(chinCrest);

  // Lower jaw edge lip rim
  const lowerLipGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.036, 0.08));
  const lowerLip = new THREE.Mesh(lowerLipGeo, chromeTrim);
  lowerLip.position.set(0, -0.32, 0.64);
  jawPivot.add(lowerLip);

  return {
    root,
    neckGroup,
    headPivot,
    jawPivot,
    browLeft,
    browRight,
    eyeLeftGroup: leftEye.group,
    eyeRightGroup: rightEye.group,
    upperLidLeft: leftEye.upperLid,
    upperLidRight: rightEye.upperLid,
    lowerLidLeft: leftEye.lowerLid,
    lowerLidRight: rightEye.lowerLid,
    vocalBars,
    vocalCoreLight,
    eyePointLight,
    eyeMat,
    irisCoreMat,
    eyeGlowMat,
    accentStripMat,
    haloMat,
    haloGroup,
    scanBeamMesh,
    scanBeamMat,
    vocalBarMat,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
