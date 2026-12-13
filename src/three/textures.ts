import * as THREE from "three";
import { mulberry32 } from "../rng";

/**
 * Procedural canvas textures. Every texture is authored here at build time
 * with a seeded RNG so review mode (?review=1) reproduces identical frames.
 */

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  return [c, ctx];
}

function tex(c: HTMLCanvasElement, srgb = false): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Mineral composite: fine speckle + faint cast veins. Near-white so material color tints it. */
export function makeStoneMaps(seed: number): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const rnd = mulberry32(seed);
  const [c, ctx] = canvas(512, 512);
  const [rc, rctx] = canvas(512, 512);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = "#b4b4b4";
  rctx.fillRect(0, 0, 512, 512);
  // cast veins
  ctx.globalAlpha = 0.05;
  for (let i = 0; i < 26; i++) {
    ctx.strokeStyle = rnd() > 0.5 ? "#8f8878" : "#ffffff";
    ctx.lineWidth = 0.6 + rnd() * 1.4;
    ctx.beginPath();
    let x = rnd() * 512;
    let y = rnd() * 512;
    ctx.moveTo(x, y);
    for (let s = 0; s < 7; s++) {
      x += (rnd() - 0.5) * 160;
      y += (rnd() - 0.5) * 160;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // speckle
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const r = 0.3 + rnd() * 1.1;
    const v = rnd();
    ctx.fillStyle = v > 0.62 ? "rgba(255,255,255,0.5)" : v > 0.3 ? "rgba(120,112,98,0.28)" : "rgba(70,64,55,0.22)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    const g = 150 + Math.floor(rnd() * 90);
    rctx.fillStyle = `rgba(${g},${g},${g},0.5)`;
    rctx.beginPath();
    rctx.arc(x, y, r + 0.4, 0, Math.PI * 2);
    rctx.fill();
  }
  return { map: tex(c, true), roughnessMap: tex(rc) };
}

/** Brushed-metal roughness variation: fine horizontal streaks. */
export function makeBrushedRough(seed: number): THREE.CanvasTexture {
  const rnd = mulberry32(seed);
  const [c, ctx] = canvas(512, 512);
  ctx.fillStyle = "#c8c8c8";
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) {
    const y = rnd() * 512;
    const x = rnd() * 512;
    const len = 20 + rnd() * 130;
    const g = 140 + Math.floor(rnd() * 110);
    ctx.strokeStyle = `rgba(${g},${g},${g},0.16)`;
    ctx.lineWidth = 0.5 + rnd() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y + (rnd() - 0.5) * 1.5);
    ctx.stroke();
  }
  return tex(c);
}

/** Knurl bump: fine diagonal ribs for bezel and trim knob. */
export function makeKnurlBump(): THREE.CanvasTexture {
  const [c, ctx] = canvas(128, 128);
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 128, 128);
  ctx.lineWidth = 2;
  for (let i = -128; i < 256; i += 6) {
    ctx.strokeStyle = "#e8e8e8";
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
    ctx.strokeStyle = "#1c1c1c";
    ctx.beginPath();
    ctx.moveTo(i + 3, 0);
    ctx.lineTo(i + 131, 128);
    ctx.stroke();
  }
  const t = tex(c);
  t.repeat.set(6, 1);
  return t;
}

/** Degree scale engraved on the outer gimbal ring (drawn in world-unit UV space). */
export function makeDegreeScale(): THREE.CanvasTexture {
  const [c, ctx] = canvas(1024, 1024);
  // opaque white ground so the cap keeps the metal colour; ticks darken it
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 1024, 1024);
  const cx = 512;
  const cy = 512;
  // ticks between r=0.455 and r=0.492 of the texture (ring band zone)
  for (let deg = 0; deg < 360; deg += 2) {
    const a = (deg * Math.PI) / 180;
    const major = deg % 30 === 0;
    const mid = deg % 10 === 0;
    const r0 = major ? 0.452 : mid ? 0.462 : 0.472;
    const r1 = 0.492;
    ctx.strokeStyle = major ? "rgba(24,20,15,0.95)" : mid ? "rgba(24,20,15,0.72)" : "rgba(24,20,15,0.5)";
    ctx.lineWidth = major ? 4 : mid ? 2.6 : 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0 * 1024, cy + Math.sin(a) * r0 * 1024);
    ctx.lineTo(cx + Math.cos(a) * r1 * 1024, cy + Math.sin(a) * r1 * 1024);
    ctx.stroke();
  }
  // inner hairline circle
  ctx.strokeStyle = "rgba(30,26,20,0.35)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 0.443 * 1024, 0, Math.PI * 2);
  ctx.stroke();
  const t = tex(c, true);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Edition plate engraving for the plinth nameplate. */
export function makeNameplate(): THREE.CanvasTexture {
  const [c, ctx] = canvas(1024, 192);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 1024, 192);
  ctx.fillStyle = "rgba(38,32,24,0.92)";
  ctx.font = "500 64px 'IBM Plex Mono', ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("OBLIQUE · LIGHT ENGINE", 512, 66);
  ctx.font = "400 44px 'IBM Plex Mono', ui-monospace, monospace";
  ctx.fillStyle = "rgba(38,32,24,0.72)";
  ctx.fillText("N° 01 — EDITION OF 120", 512, 140);
  // border rule
  ctx.strokeStyle = "rgba(38,32,24,0.5)";
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 996, 164);
  const t = tex(c, true);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** Radial falloff sprite: halo glow and contact shadow. */
export function makeRadial(inner: string, outer: string, size = 256): THREE.CanvasTexture {
  const [c, ctx] = canvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = tex(c, true);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
