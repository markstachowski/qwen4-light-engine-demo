import * as THREE from "three";
import type { MaterialSet } from "./materials";

/**
 * LIGHT ENGINE No. 01 — original procedural assembly.
 *
 * Hierarchy (assembly logic, top-down):
 *   root
 *   ├─ plinthGroup   mineral base, edition plate, basalt signature plate
 *   └─ yokeGroup     column + milled yoke + trunnion bosses + trim knob
 *      └─ ringA      outer gimbal band, pins on X (tilt axis)
 *         └─ ringB   second band, pins on Y (swivel axis)
 *            └─ ringC third band, pins on Z (index axis)
 *               └─ coreGroup  bezel, links, biconvex lens, light seed
 *                  └─ irisGroup  nine-blade diaphragm, housing, beam
 *
 * Exploded view separates every node along +Y on its assembly path.
 */

export interface InstrumentHandles {
  root: THREE.Group;
  anchors: {
    plinth: THREE.Object3D;
    yoke: THREE.Object3D;
    ring: THREE.Object3D;
    core: THREE.Object3D;
    iris: THREE.Object3D;
  };
  occluders: THREE.Mesh[];
  setAperture(a: number): void;
  setExplode(p: number): void;
  updateAmbient(dt: number, motionOn: boolean): void;
  dispose(): void;
}

const BLADE_COUNT = 9;
const PIVOT_R = 0.315;

function roundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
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

function slab(w: number, h: number, d: number, r: number, bevel = 0.012): THREE.BufferGeometry {
  const geo = new THREE.ExtrudeGeometry(roundedRectShape(w, h, r), {
    depth: Math.max(0.001, d - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 20,
    steps: 1,
  });
  geo.center();
  return geo;
}

function annulus(rOut: number, rIn: number, depth: number, bevel = 0.006): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, rOut, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, rIn, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, depth - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 72,
    steps: 1,
  });
  geo.center();
  return geo;
}

function bladeGeometry(): THREE.BufferGeometry {
  // wide scimitar blade; pivot at origin, tip ~0.42 out.
  // Width exceeds the pivot spacing so neighbours overlap into a true diaphragm.
  const s = new THREE.Shape();
  s.moveTo(0.03, 0.08);
  s.quadraticCurveTo(-0.2, 0.13, -0.38, 0.08);
  s.quadraticCurveTo(-0.45, 0.02, -0.38, -0.06);
  s.quadraticCurveTo(-0.18, -0.1, 0.03, -0.05);
  s.quadraticCurveTo(0.065, 0.015, 0.03, 0.08);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false, curveSegments: 24, steps: 1 });
  // keep the shape origin at the pivot — centering would shift the blade off its pin
  geo.translate(0, 0, -0.003);
  return geo;
}

function lensGeometry(): THREE.BufferGeometry {
  const R = 0.26;
  const pts: THREE.Vector2[] = [];
  const prof: [number, number][] = [
    [0.0, 0.062], [0.07, 0.058], [0.13, 0.049], [0.19, 0.033], [0.235, 0.016], [R, 0.008],
    [R, -0.008], [0.235, -0.016], [0.19, -0.033], [0.13, -0.049], [0.07, -0.058], [0.0, -0.062],
  ];
  for (const [r, z] of prof) pts.push(new THREE.Vector2(r, z));
  const geo = new THREE.LatheGeometry(pts, 64);
  geo.rotateX(Math.PI / 2); // lathe axis Y -> optical axis Z
  return geo;
}

export function buildInstrument(mats: MaterialSet): InstrumentHandles {
  const root = new THREE.Group();
  root.name = "light-engine";
  const geos: THREE.BufferGeometry[] = [];
  const track = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const meshes: THREE.Mesh[] = [];
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], cast = true): THREE.Mesh => {
    const me = new THREE.Mesh(g, m);
    me.castShadow = cast;
    me.receiveShadow = false;
    meshes.push(me);
    return me;
  };

  /* ---------------- plinth ---------------- */
  const plinthGroup = new THREE.Group();
  plinthGroup.name = "plinth";
  root.add(plinthGroup);

  const slabLower = mesh(track(slab(2.3, 1.6, 0.16, 0.05, 0.018)), mats.plinth);
  slabLower.rotation.x = -Math.PI / 2;
  slabLower.position.y = 0.08;
  slabLower.receiveShadow = true;
  plinthGroup.add(slabLower);

  const slabUpper = mesh(track(slab(1.9, 1.25, 0.18, 0.045, 0.016)), mats.plinth);
  slabUpper.rotation.x = -Math.PI / 2;
  slabUpper.position.y = 0.25;
  slabUpper.receiveShadow = true;
  plinthGroup.add(slabUpper);

  // edition nameplate on the upper slab's front face
  const plateMesh = mesh(track(slab(0.86, 0.15, 0.02, 0.012, 0.004)), mats.plate, false);
  plateMesh.position.set(0, 0.25, 0.632);
  plinthGroup.add(plateMesh);

  // corner fasteners on the upper slab
  const screwGeo = track(new THREE.CylinderGeometry(0.017, 0.017, 0.014, 6));
  const screws = new THREE.InstancedMesh(screwGeo, mats.pin, 4);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const corners: [number, number][] = [
    [-0.85, -0.52], [0.85, -0.52], [-0.85, 0.52], [0.85, 0.52],
  ];
  corners.forEach(([x, z], i) => {
    m4.compose(new THREE.Vector3(x, 0.345, z), q, one);
    screws.setMatrixAt(i, m4);
  });
  screws.castShadow = true;
  plinthGroup.add(screws);

  // basalt signature plate + authored caustic shader disc
  const plateBase = mesh(track(new THREE.CylinderGeometry(0.215, 0.215, 0.012, 48)), mats.basalt, false);
  plateBase.position.set(0, 0.345, 0.4);
  plinthGroup.add(plateBase);
  const causticDisc = new THREE.Mesh(track(new THREE.CircleGeometry(0.2, 48)), mats.caustics);
  causticDisc.rotation.x = -Math.PI / 2;
  causticDisc.position.set(0, 0.3525, 0.4);
  plinthGroup.add(causticDisc);

  const anchorPlinth = new THREE.Object3D();
  anchorPlinth.position.set(0.66, 0.36, 0.46);
  plinthGroup.add(anchorPlinth);

  /* ---------------- yoke ---------------- */
  const yokeGroup = new THREE.Group();
  yokeGroup.name = "yoke";
  root.add(yokeGroup);

  const column = mesh(track(new THREE.CylinderGeometry(0.145, 0.165, 0.46, 48)), mats.metal);
  column.position.y = 0.57;
  yokeGroup.add(column);
  const groove1 = mesh(track(new THREE.TorusGeometry(0.152, 0.007, 10, 48)), mats.housing, false);
  groove1.rotation.x = Math.PI / 2;
  groove1.position.y = 0.5;
  yokeGroup.add(groove1);
  const groove2 = groove1.clone();
  groove2.position.y = 0.64;
  yokeGroup.add(groove2);
  const cap = mesh(track(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 48)), mats.metal);
  cap.position.y = 0.815;
  yokeGroup.add(cap);

  const yokeBase = mesh(track(slab(0.58, 0.12, 0.32, 0.03, 0.01)), mats.metal);
  yokeBase.position.y = 0.9;
  yokeGroup.add(yokeBase);

  const armGeo = track(slab(0.1, 0.62, 0.18, 0.03, 0.01));
  const armL = mesh(armGeo, mats.metal);
  armL.position.set(-0.77, 1.2, 0);
  yokeGroup.add(armL);
  const armR = mesh(armGeo, mats.metal);
  armR.position.set(0.77, 1.2, 0);
  yokeGroup.add(armR);

  // trunnion bosses stand proud of the arm faces so the pivot reads
  const bossGeo = track(new THREE.CylinderGeometry(0.085, 0.085, 0.1, 32));
  bossGeo.rotateZ(Math.PI / 2);
  const bossL = mesh(bossGeo, mats.metal);
  bossL.position.set(-0.845, 1.45, 0);
  yokeGroup.add(bossL);
  const bossR = mesh(bossGeo, mats.metal);
  bossR.position.set(0.845, 1.45, 0);
  yokeGroup.add(bossR);

  // knurled trim knob on the right arm
  const knobGeo = track(new THREE.CylinderGeometry(0.062, 0.062, 0.05, 32));
  knobGeo.rotateZ(Math.PI / 2);
  const knob = mesh(knobGeo, mats.knob);
  knob.position.set(0.845, 1.12, 0);
  yokeGroup.add(knob);

  // jewelled index light on the yoke base
  const jewel = mesh(track(new THREE.SphereGeometry(0.02, 16, 12)), mats.jewel, false);
  jewel.position.set(0.14, 0.94, 0.163);
  yokeGroup.add(jewel);

  // yoke fasteners
  const yScrews = new THREE.InstancedMesh(screwGeo, mats.pin, 6);
  const yPos: [number, number, number, number, number, number][] = [
    [-0.22, 0.965, -0.11, 0, 0, 0], [0.22, 0.965, -0.11, 0, 0, 0],
    [-0.22, 0.965, 0.11, 0, 0, 0], [0.22, 0.965, 0.11, 0, 0, 0],
    [-0.898, 1.45, 0, 0, 0, Math.PI / 2], [0.898, 1.45, 0, 0, 0, Math.PI / 2],
  ];
  yPos.forEach(([x, y, z, rx, ry, rz], i) => {
    q.setFromEuler(new THREE.Euler(rx, ry, rz));
    m4.compose(new THREE.Vector3(x, y, z), q, one);
    yScrews.setMatrixAt(i, m4);
  });
  q.identity();
  yScrews.castShadow = true;
  yokeGroup.add(yScrews);

  const anchorYoke = new THREE.Object3D();
  anchorYoke.position.set(0.8, 1.56, 0);
  yokeGroup.add(anchorYoke);

  /* ---------------- gimbal rings ---------------- */
  const ringA = new THREE.Group();
  ringA.name = "ringA";
  ringA.position.set(0, 1.45, 0);
  yokeGroup.add(ringA);

  const bandAGeo = track(annulus(0.62, 0.55, 0.075));
  const bandA = mesh(bandAGeo, [mats.ringCap, mats.ringSide]);
  ringA.add(bandA);
  const pinGeoX = track(new THREE.CylinderGeometry(0.028, 0.028, 0.26, 16));
  pinGeoX.rotateZ(Math.PI / 2);
  const pinAX1 = mesh(pinGeoX, mats.pin);
  pinAX1.position.set(0.72, 0, 0);
  ringA.add(pinAX1);
  const pinAX2 = mesh(pinGeoX, mats.pin);
  pinAX2.position.set(-0.72, 0, 0);
  ringA.add(pinAX2);
  // pins carrying ring B, on A's twelve-and-six axis
  const pinGeoY = track(new THREE.CylinderGeometry(0.026, 0.026, 0.18, 16));
  pinGeoY.rotateX(Math.PI / 2);
  const pinAY1 = mesh(pinGeoY, mats.pin);
  pinAY1.position.set(0, 0.56, 0);
  ringA.add(pinAY1);
  const pinAY2 = mesh(pinGeoY, mats.pin);
  pinAY2.position.set(0, -0.56, 0);
  ringA.add(pinAY2);

  const anchorRing = new THREE.Object3D();
  anchorRing.position.set(0, 0.66, 0);
  ringA.add(anchorRing);

  const ringB = new THREE.Group();
  ringB.name = "ringB";
  ringA.add(ringB);
  const bandBGeo = track(annulus(0.5, 0.44, 0.06));
  bandBGeo.rotateY(Math.PI / 2);
  const bandB = mesh(bandBGeo, mats.ringSide);
  ringB.add(bandB);
  // pins carrying ring C, on B's fore-and-aft axis
  const pinGeoZ = track(new THREE.CylinderGeometry(0.024, 0.024, 0.16, 16));
  pinGeoZ.rotateX(Math.PI / 2);
  const pinBZ1 = mesh(pinGeoZ, mats.pin);
  pinBZ1.position.set(0, 0, 0.45);
  ringB.add(pinBZ1);
  const pinBZ2 = mesh(pinGeoZ, mats.pin);
  pinBZ2.position.set(0, 0, -0.45);
  ringB.add(pinBZ2);

  const ringC = new THREE.Group();
  ringC.name = "ringC";
  ringB.add(ringC);
  const bandCGeo = track(annulus(0.4, 0.35, 0.05));
  bandCGeo.rotateX(Math.PI / 2);
  const bandC = mesh(bandCGeo, mats.ringSide);
  ringC.add(bandC);

  /* ---------------- optical core ---------------- */
  const coreGroup = new THREE.Group();
  coreGroup.name = "core";
  ringC.add(coreGroup);

  const linkGeo = track(new THREE.BoxGeometry(0.08, 0.05, 0.045));
  const linkL = mesh(linkGeo, mats.metal);
  linkL.position.set(-0.365, 0, 0);
  coreGroup.add(linkL);
  const linkR = mesh(linkGeo, mats.metal);
  linkR.position.set(0.365, 0, 0);
  coreGroup.add(linkR);

  const bezel = mesh(track(annulus(0.34, 0.27, 0.09)), mats.bezel);
  bezel.position.z = -0.005;
  coreGroup.add(bezel);
  // index notch — reads the bezel's rotation
  const notch = mesh(track(new THREE.BoxGeometry(0.018, 0.03, 0.018)), mats.jewel, false);
  notch.position.set(0, 0.325, 0.05);
  coreGroup.add(notch);

  const lens = mesh(track(lensGeometry()), mats.lens, false);
  coreGroup.add(lens);

  const seedHousing = mesh(track(new THREE.CylinderGeometry(0.075, 0.09, 0.07, 32, 1, true)), mats.housing, false);
  seedHousing.rotation.x = Math.PI / 2;
  seedHousing.position.z = -0.1;
  coreGroup.add(seedHousing);
  const seed = mesh(track(new THREE.SphereGeometry(0.052, 24, 18)), mats.seed, false);
  seed.position.z = -0.1;
  coreGroup.add(seed);
  coreGroup.add(mats.coreLight);
  mats.coreLight.position.set(0, 0, -0.02);

  const halo = new THREE.Sprite(mats.halo);
  halo.scale.setScalar(0.7);
  halo.position.set(0, 0, 0.02);
  coreGroup.add(halo);

  const anchorCore = new THREE.Object3D();
  anchorCore.position.set(0.33, -0.14, 0.08);
  coreGroup.add(anchorCore);

  /* ---------------- iris diaphragm ---------------- */
  const irisGroup = new THREE.Group();
  irisGroup.name = "iris";
  coreGroup.add(irisGroup);

  const housing = mesh(track(annulus(0.36, 0.3, 0.05)), mats.housing);
  housing.position.z = 0.13;
  irisGroup.add(housing);
  const lip = mesh(track(annulus(0.365, 0.335, 0.012, 0.003)), mats.bezel, false);
  lip.position.z = 0.162;
  irisGroup.add(lip);

  const bladeGeo = track(bladeGeometry());
  const blades: THREE.Mesh[] = [];
  for (let i = 0; i < BLADE_COUNT; i++) {
    const phi = (i / BLADE_COUNT) * Math.PI * 2;
    const b = mesh(bladeGeo, mats.blade, false);
    b.position.set(Math.cos(phi) * PIVOT_R, Math.sin(phi) * PIVOT_R, 0.09 + i * 0.0016);
    b.rotation.z = phi;
    blades.push(b);
    irisGroup.add(b);
    // pivot pin on the housing face
    const pp = mesh(track(new THREE.CylinderGeometry(0.008, 0.008, 0.026, 10)), mats.pin, false);
    pp.rotation.x = Math.PI / 2;
    pp.position.set(Math.cos(phi) * (PIVOT_R + 0.018), Math.sin(phi) * (PIVOT_R + 0.018), 0.163);
    irisGroup.add(pp);
  }

  // light shaft leaving the core
  const beamGeo = track(new THREE.CylinderGeometry(0.05, 0.3, 1.9, 32, 1, true));
  beamGeo.rotateX(Math.PI / 2);
  const beam = new THREE.Mesh(beamGeo, mats.beam);
  beam.position.z = 0.16 + 0.95;
  beam.renderOrder = 5;
  coreGroup.add(beam);

  const anchorIris = new THREE.Object3D();
  anchorIris.position.set(0, 0.4, 0.15);
  irisGroup.add(anchorIris);

  /* ---------------- behaviour ---------------- */
  const explodeNodes: [THREE.Object3D, number, number][] = [
    [yokeGroup, 0, 0.45],
    [ringA, 1.45, 0.5],
    [ringB, 0, 0.5],
    [ringC, 0, 0.5],
    [coreGroup, 0, 0.5],
    [irisGroup, 0, 0.5],
  ];

  let aperture = 0.5;
  const setAperture = (a: number): void => {
    aperture = Math.min(1, Math.max(0, a));
    const psi = 0.02 + 1.25 * Math.pow(aperture, 0.85);
    blades.forEach((b, i) => {
      b.rotation.z = (i / BLADE_COUNT) * Math.PI * 2 + psi;
    });
    mats.caustics.uniforms.uAperture.value = aperture;
    mats.beam.uniforms.uAperture.value = aperture;
    mats.beam.uniforms.uIntensity.value = 0.32 + 0.55 * aperture;
    const s = 0.4 + 0.85 * aperture;
    beam.scale.set(s, s, 1);
    mats.halo.opacity = 0.28 + 0.5 * aperture;
    halo.scale.setScalar(0.55 + 0.9 * aperture);
    mats.seed.emissiveIntensity = 1.6 + 3.0 * aperture;
    mats.jewel.emissiveIntensity = 0.6 + 1.8 * aperture;
    mats.coreLight.intensity = 0.5 + 1.5 * aperture;
  };

  const applyExplode = (p: number): void => {
    for (const [node, base, off] of explodeNodes) {
      node.position.y = base + off * p;
    }
  };

  let ambientT = 0;
  const updateAmbient = (dt: number, motionOn: boolean): void => {
    if (motionOn) {
      ambientT += dt;
      const t = ambientT;
      ringA.rotation.x = Math.sin(t * 0.13) * 0.2;
      ringB.rotation.y = Math.sin(t * 0.19 + 1.3) * 0.3;
      ringC.rotation.z = Math.sin(t * 0.11 + 0.6) * 0.22;
      const flicker = 1 + 0.05 * Math.sin(t * 7.3) + 0.035 * Math.sin(t * 13.7);
      mats.seed.emissiveIntensity = (1.6 + 3.0 * aperture) * flicker;
    }
    mats.caustics.uniforms.uTime.value = ambientT;
    mats.beam.uniforms.uTime.value = ambientT;
  };

  setAperture(0.5);
  applyExplode(0);

  return {
    root,
    anchors: {
      plinth: anchorPlinth,
      yoke: anchorYoke,
      ring: anchorRing,
      core: anchorCore,
      iris: anchorIris,
    },
    occluders: [slabLower, slabUpper, column, yokeBase, armL, armR, bandA, bandB, bandC, bezel, housing],
    setAperture,
    setExplode: applyExplode,
    updateAmbient,
    dispose() {
      geos.forEach((g) => g.dispose());
      root.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
      });
    },
  };
}
