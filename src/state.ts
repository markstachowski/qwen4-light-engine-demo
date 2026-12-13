export type FinishId = "chalk" | "graphite" | "oxide";
export type ChapterId = "exhibition" | "anatomy" | "instrument" | "edition";
export type PresetId = "three-quarter" | "macro" | "profile";

export interface ObliqueState {
  finish: FinishId;
  aperture: number; // 0 = stopped down (f/16) … 1 = wide open (f/2)
  exploded: boolean;
  motionPaused: boolean;
  reducedMotion: boolean;
  review: boolean;
  chapter: ChapterId;
  preset: PresetId | null;
  manual: boolean; // visitor has taken the camera (inspection)
  webgl: boolean;
}

export const F_STOPS = [2.0, 2.8, 4.0, 5.6, 8.0, 11.0, 16.0] as const;

export function fStopFor(aperture: number): number {
  const i = Math.round((1 - Math.min(1, Math.max(0, aperture))) * (F_STOPS.length - 1));
  return F_STOPS[i];
}

export function formatF(aperture: number): string {
  return `ƒ/${fStopFor(aperture).toFixed(1)}`;
}

export function defaults(reducedMotion: boolean, review: boolean): ObliqueState {
  return {
    finish: "chalk",
    aperture: 0.5,
    exploded: false,
    motionPaused: review || reducedMotion,
    reducedMotion,
    review,
    chapter: "exhibition",
    preset: "three-quarter",
    manual: false,
    webgl: true,
  };
}

type Listener = (s: ObliqueState) => void;

/** Tiny observable store — the single configuration source for every chapter. */
export class Store {
  private state: ObliqueState;
  private listeners = new Set<Listener>();

  constructor(initial: ObliqueState) {
    this.state = initial;
  }

  get(): ObliqueState {
    return this.state;
  }

  set(patch: Partial<ObliqueState>): void {
    let changed = false;
    for (const k of Object.keys(patch) as (keyof ObliqueState)[]) {
      if (this.state[k] !== patch[k]) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn(this.state));
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

/** Deterministic edition reference from the configuration. */
export function editionRefString(s: ObliqueState): { ref: string; piece: number } {
  const str = `${s.finish}|${Math.round(s.aperture * 100)}|${s.exploded ? 1 : 0}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const ref = ((h >>> 0) % 0x10000).toString(16).toUpperCase().padStart(4, "0");
  const piece = ((h >>> 0) % 120) + 1;
  return { ref, piece };
}
