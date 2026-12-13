import * as THREE from "three";
import type { FinishId } from "../state";
import {
  makeStoneMaps,
  makeBrushedRough,
  makeKnurlBump,
  makeDegreeScale,
  makeNameplate,
  makeRadial,
} from "./textures";
import { makeCausticsMaterial, makeBeamMaterial } from "./shaders";

export interface FinishDef {
  id: FinishId;
  label: string;
  sub: string;
  plinth: { color: string; roughness: number };
  metal: { color: string; roughness: number };
  ring: { color: string; roughness: number };
  blade: { color: string; roughness: number };
  lens: { color: string; attenuation: string; iridescence: number };
  glow: string;
  halo: string;
  beam: string;
  caustic: string;
  jewel: string;
  keyLight: string;
}

export const FINISHES: Record<FinishId, FinishDef> = {
  chalk: {
    id: "chalk",
    label: "Chalk",
    sub: "Champagne metal",
    plinth: { color: "#e3dbcb", roughness: 0.52 },
    metal: { color: "#d8b98e", roughness: 0.3 },
    ring: { color: "#dfc19a", roughness: 0.24 },
    blade: { color: "#2c2a26", roughness: 0.34 },
    lens: { color: "#fff8ec", attenuation: "#e8c79a", iridescence: 0.32 },
    glow: "#ffb454",
    halo: "#ffbe6a",
    beam: "#ffc07a",
    caustic: "#ffb45e",
    jewel: "#ff9a3c",
    keyLight: "#fff1dc",
  },
  graphite: {
    id: "graphite",
    label: "Graphite",
    sub: "Blackened steel",
    plinth: { color: "#282624", roughness: 0.4 },
    metal: { color: "#4b4a47", roughness: 0.32 },
    ring: { color: "#5c5955", roughness: 0.2 },
    blade: { color: "#181715", roughness: 0.3 },
    lens: { color: "#f2f0ea", attenuation: "#b9b4a8", iridescence: 0.45 },
    glow: "#ffd9a4",
    halo: "#ffe0b0",
    beam: "#ffdcae",
    caustic: "#ffd9a4",
    jewel: "#ffc06a",
    keyLight: "#f4f2ee",
  },
  oxide: {
    id: "oxide",
    label: "Oxide",
    sub: "Copper metal",
    plinth: { color: "#6f3a29", roughness: 0.58 },
    metal: { color: "#b87352", roughness: 0.3 },
    ring: { color: "#c98d63", roughness: 0.26 },
    blade: { color: "#241a15", roughness: 0.36 },
    lens: { color: "#ffefe2", attenuation: "#d99a72", iridescence: 0.38 },
    glow: "#ff8f4d",
    halo: "#ff9a5a",
    beam: "#ffa470",
    caustic: "#ff8f4d",
    jewel: "#ff7a3c",
    keyLight: "#ffe8d2",
  },
};

export class MaterialSet {
  plinth: THREE.MeshPhysicalMaterial;
  metal: THREE.MeshPhysicalMaterial;
  ringCap: THREE.MeshPhysicalMaterial;
  ringSide: THREE.MeshPhysicalMaterial;
  bezel: THREE.MeshPhysicalMaterial;
  blade: THREE.MeshPhysicalMaterial;
  housing: THREE.MeshPhysicalMaterial;
  pin: THREE.MeshPhysicalMaterial;
  lens: THREE.MeshPhysicalMaterial;
  seed: THREE.MeshStandardMaterial;
  jewel: THREE.MeshStandardMaterial;
  plate: THREE.MeshPhysicalMaterial;
  basalt: THREE.MeshPhysicalMaterial;
  knob: THREE.MeshPhysicalMaterial;
  caustics: THREE.ShaderMaterial;
  beam: THREE.ShaderMaterial;
  halo: THREE.SpriteMaterial;
  coreLight: THREE.PointLight;

  private textures: THREE.Texture[] = [];
  private glowColor = new THREE.Color("#ffb454");

  constructor(seed: number) {
    const stone = makeStoneMaps(seed);
    const brushed = makeBrushedRough(seed + 7);
    const knurl = makeKnurlBump();
    const degrees = makeDegreeScale();
    const nameplate = makeNameplate();
    this.textures.push(stone.map, stone.roughnessMap, brushed, knurl, degrees, nameplate);

    // degree scale maps in the ring's world-unit cap UVs
    degrees.repeat.set(1 / 1.24, 1 / 1.24);
    degrees.offset.set(0.5, 0.5);
    // nameplate text maps across the plate cap UVs (0.86 x 0.15 world units)
    nameplate.repeat.set(1 / 0.86, 1 / 0.15);
    nameplate.offset.set(0.5, 0.5);

    this.plinth = new THREE.MeshPhysicalMaterial({
      color: "#e3dbcb",
      map: stone.map,
      roughnessMap: stone.roughnessMap,
      roughness: 0.52,
      metalness: 0,
      clearcoat: 0.12,
      clearcoatRoughness: 0.6,
    });
    // nameplate shares plinth UV space? no — its own material on the plate mesh
    this.metal = new THREE.MeshPhysicalMaterial({
      color: "#d8b98e",
      roughnessMap: brushed,
      roughness: 0.3,
      metalness: 1,
    });
    this.ringCap = new THREE.MeshPhysicalMaterial({
      color: "#dfc19a",
      map: degrees,
      roughnessMap: brushed,
      roughness: 0.24,
      metalness: 1,
    });
    this.ringSide = new THREE.MeshPhysicalMaterial({
      color: "#dfc19a",
      roughnessMap: brushed,
      roughness: 0.34,
      metalness: 1,
    });
    this.bezel = new THREE.MeshPhysicalMaterial({
      color: "#d8b98e",
      bumpMap: knurl,
      bumpScale: 0.6,
      roughnessMap: brushed,
      roughness: 0.32,
      metalness: 1,
    });
    this.knob = new THREE.MeshPhysicalMaterial({
      color: "#d8b98e",
      bumpMap: knurl,
      bumpScale: 0.9,
      roughness: 0.38,
      metalness: 1,
    });
    this.blade = new THREE.MeshPhysicalMaterial({
      color: "#2c2a26",
      roughness: 0.34,
      metalness: 0.92,
      clearcoat: 0.25,
      clearcoatRoughness: 0.4,
    });
    this.housing = new THREE.MeshPhysicalMaterial({
      color: "#3a3733",
      roughnessMap: brushed,
      roughness: 0.4,
      metalness: 1,
    });
    this.pin = new THREE.MeshPhysicalMaterial({
      color: "#8f8878",
      roughness: 0.28,
      metalness: 1,
    });
    this.lens = new THREE.MeshPhysicalMaterial({
      color: "#fff8ec",
      transmission: 1,
      thickness: 0.16,
      ior: 1.52,
      roughness: 0.06,
      metalness: 0,
      attenuationColor: new THREE.Color("#e8c79a"),
      attenuationDistance: 0.7,
      iridescence: 0.32,
      iridescenceIOR: 1.32,
      clearcoat: 0.6,
      clearcoatRoughness: 0.12,
      transparent: true,
    });
    this.seed = new THREE.MeshStandardMaterial({
      color: "#201409",
      emissive: new THREE.Color("#ffb454"),
      emissiveIntensity: 2.2,
      roughness: 0.4,
    });
    this.jewel = new THREE.MeshStandardMaterial({
      color: "#2a1608",
      emissive: new THREE.Color("#ff9a3c"),
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });
    this.plate = new THREE.MeshPhysicalMaterial({
      map: nameplate,
      color: "#cfa878",
      roughness: 0.34,
      metalness: 0.9,
    });
    // dark polished basalt: the signature plate the caustic shader pools on
    this.basalt = new THREE.MeshPhysicalMaterial({
      color: "#161310",
      roughness: 0.14,
      metalness: 0.15,
      clearcoat: 0.8,
      clearcoatRoughness: 0.2,
    });
    this.caustics = makeCausticsMaterial();
    this.beam = makeBeamMaterial();
    this.halo = new THREE.SpriteMaterial({
      map: makeRadial("rgba(255,255,255,0.9)", "rgba(255,255,255,0)"),
      color: new THREE.Color("#ffbe6a"),
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity: 0.5,
    });
    this.textures.push(this.halo.map!);
    this.coreLight = new THREE.PointLight(new THREE.Color("#ffb454"), 1.0, 3.2, 2);
  }

  applyFinish(id: FinishId): void {
    const f = FINISHES[id];
    this.plinth.color.set(f.plinth.color);
    this.plinth.roughness = f.plinth.roughness;
    this.metal.color.set(f.metal.color);
    this.metal.roughness = f.metal.roughness;
    this.ringCap.color.set(f.ring.color);
    this.ringCap.roughness = f.ring.roughness;
    this.ringSide.color.set(f.ring.color);
    this.ringSide.roughness = Math.min(0.6, f.ring.roughness + 0.1);
    this.bezel.color.set(f.metal.color);
    this.knob.color.set(f.metal.color);
    this.blade.color.set(f.blade.color);
    this.blade.roughness = f.blade.roughness;
    this.lens.color.set(f.lens.color);
    this.lens.attenuationColor.set(f.lens.attenuation);
    this.lens.iridescence = f.lens.iridescence;
    this.seed.emissive.set(f.glow);
    this.jewel.emissive.set(f.jewel);
    this.plate.color.set(f.metal.color).multiplyScalar(0.96);
    this.halo.color.set(f.halo);
    (this.caustics.uniforms.uColor.value as THREE.Color).set(f.caustic);
    (this.beam.uniforms.uColor.value as THREE.Color).set(f.beam);
    this.coreLight.color.set(f.glow);
    this.glowColor.set(f.glow);
  }

  get glow(): THREE.Color {
    return this.glowColor;
  }

  dispose(): void {
    this.textures.forEach((t) => t.dispose());
    [
      this.plinth, this.metal, this.ringCap, this.ringSide, this.bezel, this.knob,
      this.blade, this.housing, this.pin, this.lens, this.seed, this.jewel,
      this.plate, this.basalt, this.caustics, this.beam, this.halo,
    ].forEach((m) => m.dispose());
  }
}
