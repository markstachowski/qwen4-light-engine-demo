import * as THREE from "three";
import type { PresetId } from "./state";

export interface Pose {
  az: number; // azimuth around Y, radians, 0 = front (+Z)
  pol: number; // polar from +Y
  dist: number;
  ty: number; // target height
  sx: number; // lateral truck (positive => object shifts left on screen)
  sy: number; // vertical truck (positive => object shifts down)
}

export const PRESETS: Record<PresetId, Pose> = {
  "three-quarter": { az: -0.52, pol: 1.22, dist: 4.5, ty: 1.15, sx: 0.72, sy: 0.04 },
  macro: { az: -0.35, pol: 1.35, dist: 2.6, ty: 1.5, sx: 0.5, sy: 0.08 },
  profile: { az: -1.45, pol: 1.3, dist: 4.3, ty: 1.2, sx: 0.62, sy: 0.04 },
};

const HERO_DESKTOP: Pose = { az: -0.46, pol: 1.24, dist: 5.1, ty: 1.18, sx: -0.72, sy: -0.08 };
const HERO_MOBILE: Pose = { az: -0.46, pol: 1.1, dist: 7.3, ty: 1.5, sx: 0, sy: -0.95 };
const ANATOMY: [Pose, Pose, Pose] = [
  { az: -0.85, pol: 1.16, dist: 4.9, ty: 1.25, sx: -0.55, sy: 0.0 },
  { az: 0.08, pol: 1.3, dist: 4.0, ty: 1.45, sx: -0.5, sy: 0.0 },
  { az: 0.95, pol: 1.24, dist: 3.7, ty: 1.5, sx: -0.45, sy: 0.0 },
];
const INSTRUMENT_DESKTOP: Pose = { ...PRESETS["three-quarter"] };
const INSTRUMENT_MOBILE: Pose = { az: -0.5, pol: 1.15, dist: 7.6, ty: 1.05, sx: 0, sy: -1.1 };

function lerpPose(a: Pose, b: Pose, t: number): Pose {
  const l = (x: number, y: number) => x + (y - x) * t;
  return {
    az: l(a.az, b.az),
    pol: l(a.pol, b.pol),
    dist: l(a.dist, b.dist),
    ty: l(a.ty, b.ty),
    sx: l(a.sx, b.sx),
    sy: l(a.sy, b.sy),
  };
}

export interface RigInput {
  chapter: "exhibition" | "anatomy" | "instrument" | "edition";
  anatomyProgress: number;
  explodeP: number;
  mobile: boolean;
  reduced: boolean;
  manual: boolean;
  preset: PresetId | null;
}

/**
 * Single owner of the camera. Scroll choreography proposes a pose;
 * inspection takes ownership only while `manual` is true (instrument
 * chapter, after the visitor drags / presets / zooms).
 */
export class CameraRig {
  private cur: Pose = { ...HERO_DESKTOP };
  private dAz = 0;
  private dPol = 0;
  private userDist: number | null = null;
  private parallax = { x: 0, y: 0 };

  setParallax(x: number, y: number): void {
    this.parallax.x = x;
    this.parallax.y = y;
  }

  drag(dx: number, dy: number): void {
    this.dAz = THREE.MathUtils.clamp(this.dAz - dx * 0.0052, -1.5, 1.5);
    this.dPol = THREE.MathUtils.clamp(this.dPol - dy * 0.0035, -0.42, 0.34);
  }

  setUserDist(d: number | null): void {
    this.userDist = d === null ? null : THREE.MathUtils.clamp(d, 2.1, 6.8);
  }

  clearUser(): void {
    this.dAz = 0;
    this.dPol = 0;
    this.userDist = null;
  }

  get userAz(): number {
    return this.dAz;
  }
  get userDistValue(): number | null {
    return this.userDist;
  }

  /** Smoothed distance currently in effect (for slider sync). */
  displayDist(): number {
    return this.cur.dist;
  }

  private goal(inp: RigInput): Pose {
    let base: Pose;
    if (inp.chapter === "exhibition") {
      base = inp.mobile ? HERO_MOBILE : HERO_DESKTOP;
    } else if (inp.chapter === "anatomy") {
      const p = THREE.MathUtils.clamp(inp.anatomyProgress, 0, 1);
      const t1 = THREE.MathUtils.smoothstep(p, 0, 0.5);
      const t2 = THREE.MathUtils.smoothstep(p, 0.5, 1);
      const a = lerpPose(ANATOMY[0], ANATOMY[1], t1);
      base = lerpPose(a, lerpPose(ANATOMY[1], ANATOMY[2], t2), t2);
      if (inp.mobile) {
        base = { ...base, sx: 0, sy: -0.5, dist: base.dist + 0.7, ty: base.ty + 0.25 };
      }
    } else if (inp.chapter === "instrument") {
      base = inp.mobile ? INSTRUMENT_MOBILE : INSTRUMENT_DESKTOP;
      if (inp.preset) {
        base = inp.mobile
          ? { az: base.az, pol: base.pol, dist: base.dist + 0.8, ty: base.ty, sx: 0, sy: base.sy }
          : { ...PRESETS[inp.preset] };
      }
    } else {
      base = { ...this.cur };
    }

    const pose: Pose = { ...base };
    if (inp.manual) {
      pose.az += this.dAz;
      pose.pol += this.dPol;
      if (this.userDist !== null) pose.dist = this.userDist;
    }
    if (inp.chapter === "exhibition" && !inp.reduced) {
      pose.az += this.parallax.x * 0.06;
      pose.pol += this.parallax.y * 0.03;
    }
    // exploded framing: lift and pull back so the whole stack stays in frame
    const p = inp.explodeP;
    pose.ty += 1.55 * p;
    pose.dist *= 1 + 0.62 * p;
    pose.pol = THREE.MathUtils.clamp(pose.pol, 0.62, 1.53);
    return pose;
  }

  update(dt: number, inp: RigInput, camera: THREE.PerspectiveCamera): void {
    const g = this.goal(inp);
    const lambda = inp.reduced ? 14 : 3.4;
    const k = 1 - Math.exp(-lambda * dt);
    const c = this.cur;
    c.az += (g.az - c.az) * k;
    c.pol += (g.pol - c.pol) * k;
    c.dist += (g.dist - c.dist) * k;
    c.ty += (g.ty - c.ty) * k;
    c.sx += (g.sx - c.sx) * k;
    c.sy += (g.sy - c.sy) * k;

    const sinPol = Math.sin(c.pol);
    const target = new THREE.Vector3(0, c.ty, 0);
    const pos = new THREE.Vector3(
      c.dist * sinPol * Math.sin(c.az),
      c.ty + c.dist * Math.cos(c.pol),
      c.dist * sinPol * Math.cos(c.az)
    );
    // pure truck: shift eye and aim together so orientation is unchanged
    const right = new THREE.Vector3(Math.cos(c.az), 0, -Math.sin(c.az));
    const shift = right.multiplyScalar(c.sx).add(new THREE.Vector3(0, c.sy, 0));
    pos.add(shift);
    camera.position.copy(pos);
    camera.lookAt(target.clone().add(shift));
  }
}
