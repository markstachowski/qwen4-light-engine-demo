# OBLIQUE — Light Engine No. 01

> **▶ Live demo — try it here:** <https://markstachowski.github.io/qwen4-light-engine-demo/>
>
> Open it in any modern browser — nothing to install, no backend, no keys.
> Share the link with anyone, anywhere. Add `?review=1` for the fixed,
> reproducible review state (see [Review mode](#review-mode)).

> **About this repository — a one-shot test**
>
> This is a capability demo built end-to-end to test **Qwen4** open-weight models
> on in-house hardware: a complete, production-shaped 3D product experience —
> design, implementation, build, and deployment — produced to evaluate the model's
> engineering range in one realistic project.
>
> **It was prompted once.** A single prompt produced this entire project, and no
> human bugfixes, patches, refactors, or manual edits were applied afterwards.
> What is published here is exactly what the model produced, shipped as-is, as
> evidence of that one-shot test. No hardware, infrastructure, or evaluation
> specifics are included here, intentionally.

A single-page, real-time 3D product experience for a fictional collectible kinetic
optical instrument. Four chapters — Exhibition, Anatomy, Instrument, Edition — share
one configuration state and one procedurally built instrument.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production bundle in dist/
npm run preview    # serve the production bundle
npm run check      # tsc --noEmit && vite build
```

No backend, no API keys, no paid services. Fonts load from Google Fonts with
system fallbacks; if fonts fail, the layout survives on the fallback stacks.

## Review mode

`?review=1` starts from a fixed, reproducible state: three-quarter camera, Chalk
finish, aperture 50% (ƒ/5.6), assembled geometry, ambient motion paused, and a fixed
seed (1337) for every procedural texture. Interactions stay fully functional.

Additional review/test parameters:

- `?nogl=1` — forces the documented no-WebGL fallback path (elevation drawing,
  disabled 3D controls, working edition summary).

`window.__oblique` exposes the store, rig and tween values for automated checks
(test hook only; nothing visitor-facing).

## The instrument

Entirely procedural geometry (`src/three/instrument.ts`), no downloaded models:

- mineral plinth (two chamfered slabs, edition nameplate, corner fasteners, basalt
  signature plate),
- milled yoke with trunnion bosses, knurled trim knob and jewelled index light,
- three pin-jointed gimbal bands (tilt / swivel / index axes) with an engraved
  degree scale on the outer band,
- optical core: knurled bezel, biconvex transmissive lens, warm light seed,
- nine-blade iris diaphragm with pivot pins and a click-indexed housing.

Exploded view separates every node along +Y on its assembly path and returns
precisely; the tween is interrupt-safe and reversible midway.

### Authored shader work

1. **Aperture-responsive caustic plate** (`src/three/shaders.ts`,
   `makeCausticsMaterial`): custom GLSL on the basalt plate — interference rings
   whose frequency, core size and brightness follow the iris position, with a
   slow angular shimmer.
2. **Light shaft** (`makeBeamMaterial`): additive view-dependent shell shader
   (edge glow via normal·view, length fade, aperture-scaled radius).

The lens adds physical transmission with iridescence for angle-dependent colour.

## Structure

```
src/
  main.ts          bootstrap, loop, tweens, pointer inspection, fallback
  state.ts         observable store, f-stop mapping, edition reference
  choreo.ts        cached scroll metrics → chapter / anatomy progress
  rig.ts           single camera owner: scroll poses, presets, manual offsets
  labels.ts        projected annotations with leader lines + occlusion fade
  ui.ts            nav, panel controls, edition dialog, copy/download
  three/
    stage.ts       renderer, lights, studio environment, shadow catcher
    instrument.ts  procedural assembly + behaviour
    materials.ts   finish definitions, material set
    shaders.ts     authored GLSL (caustics, beam)
    textures.ts    seeded procedural canvas textures
```

Camera ownership: scroll choreography proposes poses; manual inspection owns the
camera only inside the Instrument chapter and releases it on exit (offsets ease
back to presentation framing).

## Accessibility & resilience notes

- Semantic sections, landmarks, real buttons/sliders; visible focus rings;
  `aria-pressed` on toggles and swatches; `aria-live` copy feedback.
- Native `<dialog>` for the edition summary (focus containment, Escape, restore).
- Reduced motion: no continuous rotation, parallax or camera travel; immediate
  state changes; reset honours the preference.
- WebGL failure (or `?nogl=1`) swaps in a drawn elevation and disables 3D
  controls while keeping copy, component index and edition summary available.
- Rendering pauses when the Edition chapter covers the viewport or the tab is
  hidden; pixel ratio capped at 2; one 1024px shadow map; no post-processing.

## Dependencies

- three 0.187 (runtime, incl. RoomEnvironment for studio reflections)
- vite 8 / typescript 7 (build), @types/three
- playwright-core (dev-only screenshot harness, `shots.mjs`)
- Google Fonts: Fraunces, Archivo, IBM Plex Mono (with local fallbacks)

## Verification

Executed in this session (see conversation handoff for the full log):

- `npx tsc --noEmit` — clean.
- `npx vite build` — clean (single JS chunk, ~160 kB gzip; three.js dominates).
- `node shots.mjs` (headless Edge + CDP, software WebGL): zero console/page errors;
  explode reversal/toggle cycle settles consistently; reset restores defined defaults;
  clipboard copy reports success; Escape closes the dialog and restores focus;
  arrow keys drive the aperture slider; `?nogl=1` shows the fallback; reduced-motion
  emulation pauses ambient motion; no horizontal overflow at 390 px.
- Screenshot evidence: `shots/01…19-*.png` plus iris probes `shots/p-*.png` (`node probe.mjs`).

Performance was **not** measured on real GPU hardware; every frame above was
rendered by SwiftShader software WebGL, so frame-rate claims would be meaningless.
All screenshots were captured through headless Edge for the same reason (Chrome
on this host blocks DevTools remote debugging).
