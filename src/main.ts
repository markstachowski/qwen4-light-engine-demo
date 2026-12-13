import "./styles.css";
import * as THREE from "three";
import { Choreo } from "./choreo";
import { LabelLayer } from "./labels";
import { CameraRig } from "./rig";
import { buildInstrument, type InstrumentHandles } from "./three/instrument";
import { FINISHES, MaterialSet } from "./three/materials";
import { createStage, type Stage } from "./three/stage";
import { defaults, Store, type ChapterId } from "./state";
import { UI } from "./ui";

/** Fixed seed: every procedural texture is reproducible (review mode relies on it). */
const SEED = 1337;

const params = new URLSearchParams(location.search);
const review = params.get("review") === "1";
const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");

const store = new Store(defaults(mqReduced.matches, review));

/* ---------------- renderer / scene ---------------- */
const canvas = document.querySelector<HTMLCanvasElement>("#stage")!;
let stage: Stage | null = null;
let mats: MaterialSet | null = null;
let instrument: InstrumentHandles | null = null;

// ?nogl=1 exercises the documented fallback path for review/testing
const forceNoGL = params.get("nogl") === "1";
if (!forceNoGL) {
  try {
    stage = createStage(canvas);
    mats = new MaterialSet(SEED);
    instrument = buildInstrument(mats);
    stage.scene.add(instrument.root);
    mats.applyFinish(store.get().finish);
    stage.keyLight.color.set(FINISHES[store.get().finish].keyLight);
  } catch (err) {
    console.warn("[oblique] live view unavailable:", err);
    stage = null;
    mats = null;
    instrument = null;
  }
}
store.set({ webgl: stage !== null });

if (!stage) {
  document.body.classList.add("no-webgl", "loaded");
  const fb = document.querySelector<HTMLElement>("#fallback");
  const hero = document.querySelector<HTMLElement>("#exhibition");
  if (fb && hero) {
    hero.after(fb);
    fb.hidden = false;
  }
}

/* ---------------- choreography / rig / labels ---------------- */
const sections = {
  exhibition: document.querySelector<HTMLElement>("#exhibition")!,
  anatomy: document.querySelector<HTMLElement>("#anatomy")!,
  instrument: document.querySelector<HTMLElement>("#instrument")!,
  edition: document.querySelector<HTMLElement>("#edition")!,
};
const track = document.querySelector<HTMLElement>(".anatomy-track")!;
const choreo = new Choreo(sections as Record<ChapterId, HTMLElement>, track);
const rig = new CameraRig();
const labelLayer = document.querySelector<HTMLElement>("#label-layer")!;
const labelSvg = document.querySelector<SVGSVGElement>("#label-lines")!;
const labels = new LabelLayer(labelLayer, labelSvg);
if (instrument) {
  labels.setItems([
    { id: "plinth", no: "01", name: "Mineral plinth", anchor: instrument.anchors.plinth },
    { id: "yoke", no: "02", name: "Gimbal yoke", anchor: instrument.anchors.yoke },
    { id: "ring", no: "03", name: "Outer gimbal ring", anchor: instrument.anchors.ring },
    { id: "core", no: "04", name: "Optical core", anchor: instrument.anchors.core },
    { id: "iris", no: "05", name: "Iris diaphragm", anchor: instrument.anchors.iris },
  ]);
}

/* ---------------- tweens (interrupt-safe, reversible) ---------------- */
const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number): number => 1 - Math.pow(1 - t, 3);

let explodeP = 0;
let explodeTarget = 0;
let explodeAnim: { from: number; to: number; t: number } | null = null;

let apertureCur = store.get().aperture;
let apertureTarget = apertureCur;
let apertureAnim: { from: number; to: number; t: number } | null = null;

function retargetExplode(to: number): void {
  if (to === explodeTarget) return;
  explodeTarget = to;
  explodeAnim = { from: explodeP, to, t: 0 };
}
function retargetAperture(to: number): void {
  if (Math.abs(to - apertureTarget) < 1e-4) return;
  apertureTarget = to;
  apertureAnim = { from: apertureCur, to, t: 0 };
}

/* ---------------- UI ---------------- */
const ui = new UI(store, {
  onAperture: (a) => {
    store.set({ aperture: a });
    retargetAperture(a);
  },
  onExplode: (v) => {
    store.set({ exploded: v });
    retargetExplode(v ? 1 : 0);
  },
  onMotion: (paused) => store.set({ motionPaused: paused }),
  onFinish: (id) => store.set({ finish: id }),
  onPreset: (id) => {
    rig.clearUser();
    store.set({ preset: id, manual: true });
  },
  onZoom: (dist) => {
    rig.setUserDist(dist);
    store.set({ preset: null, manual: true });
  },
  onReset: () => {
    const d = defaults(store.get().reducedMotion, review);
    rig.clearUser();
    store.set({
      finish: d.finish,
      aperture: d.aperture,
      exploded: d.exploded,
      motionPaused: d.motionPaused,
      preset: d.preset,
      manual: false,
    });
    retargetExplode(0);
    retargetAperture(d.aperture);
  },
});

store.subscribe((s) => {
  if (mats && s.webgl) {
    mats.applyFinish(s.finish);
    stage?.keyLight.color.set(FINISHES[s.finish].keyLight);
  }
  retargetAperture(s.aperture);
  retargetExplode(s.exploded ? 1 : 0);
});

/* ---------------- pointer inspection ---------------- */
const pointers = new Map<number, { x: number; y: number }>();
let pinchPrev = 0;

canvas.addEventListener("pointerdown", (e) => {
  if (!stage || store.get().chapter !== "instrument") return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  document.body.classList.add("dragging");
  if (!store.get().manual) store.set({ manual: true });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchPrev = Math.hypot(a.x - b.x, a.y - b.y);
  }
});
canvas.addEventListener("pointermove", (e) => {
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x;
  const dy = e.clientY - p.y;
  p.x = e.clientX;
  p.y = e.clientY;
  if (pointers.size === 1) {
    rig.drag(dx, dy);
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchPrev > 0 && d > 0) {
      const cur = rig.userDistValue ?? rig.displayDist();
      rig.setUserDist(cur * (pinchPrev / d));
      store.set({ preset: null });
    }
    pinchPrev = d;
  }
});
const endPointer = (e: PointerEvent): void => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinchPrev = 0;
  if (pointers.size === 0) document.body.classList.remove("dragging");
};
canvas.addEventListener("pointerup", endPointer);
canvas.addEventListener("pointercancel", endPointer);

/* hero parallax */
window.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse") return;
  const s = store.get();
  if (s.chapter !== "exhibition" || s.reducedMotion) return;
  rig.setParallax((e.clientX / window.innerWidth - 0.5) * 2, (e.clientY / window.innerHeight - 0.5) * 2);
});

/* ---------------- resize / visibility / context ---------------- */
let vw = window.innerWidth;
let vh = window.innerHeight;
function onResize(): void {
  vw = window.innerWidth;
  vh = window.innerHeight;
  stage?.resize(vw, vh);
  choreo.refresh();
  document.body.classList.toggle("compact-anno", vw < 720);
}
window.addEventListener("resize", onResize);
onResize();

if (stage) {
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    document.body.classList.add("no-webgl", "canvas-hidden");
    const fb = document.querySelector<HTMLElement>("#fallback");
    const hero = document.querySelector<HTMLElement>("#exhibition");
    if (fb && hero && fb.parentElement !== hero.parentElement) hero.after(fb);
    if (fb) fb.hidden = false;
    store.set({ webgl: false });
  });
}

mqReduced.addEventListener("change", (e) => {
  store.set({ reducedMotion: e.matches, motionPaused: e.matches ? true : store.get().motionPaused });
});

/* ---------------- main loop ---------------- */
let last = performance.now();
let loadedOnce = false;
let lastChapter: ChapterId | null = null;

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const s = store.get();

  const scrollY = window.scrollY;
  const chapter = choreo.chapter(scrollY);
  if (chapter !== lastChapter) {
    lastChapter = chapter;
    store.set({ chapter });
    if (chapter !== "instrument" && s.manual) {
      store.set({ manual: false });
      rig.clearUser();
    }
  }
  const progress = choreo.anatomyProgress(scrollY);
  const covered = choreo.editionCovered(scrollY);
  document.body.classList.toggle("canvas-hidden", covered || !s.webgl);

  // tweens
  if (explodeAnim) {
    explodeAnim.t = Math.min(1, explodeAnim.t + dt / 1.05);
    explodeP = explodeAnim.from + (explodeAnim.to - explodeAnim.from) * easeInOut(explodeAnim.t);
    if (explodeAnim.t >= 1) {
      explodeP = explodeAnim.to;
      explodeAnim = null;
    }
  }
  if (apertureAnim) {
    apertureAnim.t = Math.min(1, apertureAnim.t + dt / 0.28);
    apertureCur = apertureAnim.from + (apertureAnim.to - apertureAnim.from) * easeOut(apertureAnim.t);
    if (apertureAnim.t >= 1) {
      apertureCur = apertureAnim.to;
      apertureAnim = null;
    }
  }

  if (instrument && s.webgl) {
    instrument.setExplode(explodeP);
    instrument.setAperture(apertureCur);
    instrument.updateAmbient(dt, !s.motionPaused);
  }

  if (stage) {
    rig.update(
      dt,
      {
        chapter: s.chapter,
        anatomyProgress: progress,
        explodeP,
        mobile: vw < 820,
        reduced: s.reducedMotion,
        manual: s.manual,
        preset: s.preset,
      },
      stage.camera
    );
    labels.update(stage.camera, {
      visible: s.webgl && !covered && s.chapter !== "edition" && (s.chapter === "anatomy" || explodeP > 0.12),
      compact: vw < 720,
      occluders: instrument?.occluders,
      width: vw,
      height: vh,
    });
    if (!covered && !document.hidden) stage.render();
  }

  ui.syncZoom(rig.displayDist());

  if (!loadedOnce) {
    loadedOnce = true;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => document.body.classList.add("loaded"));
    });
  }
}

if (stage) {
  stage.renderer.setAnimationLoop(frame);
} else {
  // still drive chapter/nav state without a renderer
  window.addEventListener("scroll", () => {
    const chapter = choreo.chapter(window.scrollY);
    if (chapter !== lastChapter) {
      lastChapter = chapter;
      store.set({ chapter });
    }
  }, { passive: true });
}

/* automation / review hook (not part of the visitor interface) */
(window as unknown as Record<string, unknown>).__oblique = {
  store,
  rig,
  choreo,
  get explodeP() {
    return explodeP;
  },
  get apertureCur() {
    return apertureCur;
  },
  version: "1.0.0",
};
