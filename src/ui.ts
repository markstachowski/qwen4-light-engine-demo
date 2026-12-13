import { FINISHES } from "./three/materials";
import { editionRefString, formatF, type FinishId, type ObliqueState, type PresetId, type Store } from "./state";

export interface UIHooks {
  onAperture(a: number): void;
  onExplode(v: boolean): void;
  onMotion(paused: boolean): void;
  onFinish(id: FinishId): void;
  onPreset(id: PresetId): void;
  onZoom(dist: number): void;
  onReset(): void;
}

function $<T extends HTMLElement = HTMLElement>(sel: string): T | null {
  return document.querySelector<T>(sel);
}

export const ZOOM_MIN = 2.1;
export const ZOOM_MAX = 6.8;

export class UI {
  private store: Store;
  private hooks: UIHooks;
  private zoomSlider = $<HTMLInputElement>('#zoom');
  private zoomActive = false;
  private apertureSlider = $<HTMLInputElement>('#aperture');
  private apertureActive = false;
  private menu: HTMLElement | null = null;
  private menuBtn: HTMLElement | null = null;
  private dialog: HTMLDialogElement | null = null;
  private lastFocus: HTMLElement | null = null;

  constructor(store: Store, hooks: UIHooks) {
    this.store = store;
    this.hooks = hooks;
    this.bindNav();
    this.bindPanel();
    this.bindDialog();
    store.subscribe(() => this.sync());
    this.sync();
  }

  /* ---------------- navigation ---------------- */
  private bindNav(): void {
    this.menu = $("#mobile-menu");
    this.menuBtn = $("#menu-toggle");
    document.querySelectorAll<HTMLElement>("a[data-nav]").forEach((a) => {
      a.addEventListener("click", (e) => {
        const href = a.getAttribute("href");
        if (!href || !href.startsWith("#")) return;
        const target = document.querySelector(href);
        if (!target) return;
        e.preventDefault();
        this.closeMenu();
        const reduce = this.store.get().reducedMotion;
        target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
        history.replaceState(null, "", href);
      });
    });
    this.menuBtn?.addEventListener("click", () => {
      const open = this.menu?.hidden === true;
      if (this.menu) this.menu.hidden = !open;
      this.menuBtn?.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") this.closeMenu();
    });
  }

  private closeMenu(): void {
    if (this.menu) this.menu.hidden = true;
    this.menuBtn?.setAttribute("aria-expanded", "false");
  }

  /* ---------------- instrument panel ---------------- */
  private bindPanel(): void {
    $("#motion-toggle")?.addEventListener("click", () => {
      this.hooks.onMotion(!this.store.get().motionPaused);
    });
    $("#motion-toggle-2")?.addEventListener("click", () => {
      this.hooks.onMotion(!this.store.get().motionPaused);
    });
    for (const id of ["#explode-toggle", "#explode-toggle-2"]) {
      $(id)?.addEventListener("click", () => {
        this.hooks.onExplode(!this.store.get().exploded);
      });
    }
    document.querySelectorAll<HTMLElement>(".seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        this.hooks.onPreset(b.dataset.preset as PresetId);
      });
    });
    document.querySelectorAll<HTMLElement>(".swatch").forEach((b) => {
      b.addEventListener("click", () => {
        this.hooks.onFinish(b.dataset.finish as FinishId);
      });
    });
    const ap = this.apertureSlider;
    if (ap) {
      ap.addEventListener("pointerdown", () => (this.apertureActive = true));
      window.addEventListener("pointerup", () => (this.apertureActive = false));
      ap.addEventListener("input", () => {
        this.hooks.onAperture(Number(ap.value) / 100);
      });
    }
    const zm = this.zoomSlider;
    if (zm) {
      zm.addEventListener("pointerdown", () => (this.zoomActive = true));
      window.addEventListener("pointerup", () => (this.zoomActive = false));
      zm.addEventListener("input", () => {
        const v = Number(zm.value) / 100;
        this.hooks.onZoom(ZOOM_MAX + (ZOOM_MIN - ZOOM_MAX) * v);
      });
    }
    $("#reset")?.addEventListener("click", () => this.hooks.onReset());
  }

  /* ---------------- edition dialog ---------------- */
  private bindDialog(): void {
    this.dialog = $<HTMLDialogElement>("#edition-dialog");
    $("#view-edition")?.addEventListener("click", () => this.openDialog());
    $("#dialog-close")?.addEventListener("click", () => this.dialog?.close());
    $("#copy-json")?.addEventListener("click", () => void this.copyConfig());
    $("#download-json")?.addEventListener("click", () => this.downloadConfig());
    this.dialog?.addEventListener("click", (e) => {
      if (e.target === this.dialog) this.dialog?.close();
    });
  }

  configJSON(): string {
    const s = this.store.get();
    const { ref, piece } = editionRefString(s);
    const f = FINISHES[s.finish];
    return JSON.stringify(
      {
        object: "OBLIQUE — Light Engine No. 01",
        finish: { id: f.id, name: f.label, metal: f.sub },
        aperture: { open: `${Math.round(s.aperture * 100)}%`, fstop: formatF(s.aperture) },
        assembly: s.exploded ? "exploded" : "assembled",
        ambientMotion: s.motionPaused ? "paused" : "running",
        reference: `OBL–LE01–${ref}`,
        piece: `${String(piece).padStart(3, "0")} / 120`,
      },
      null,
      2
    );
  }

  private openDialog(): void {
    const s = this.store.get();
    const f = FINISHES[s.finish];
    const { ref, piece } = editionRefString(s);
    $("#dialog-ref")!.textContent = `OBL–LE01–${ref} · PIECE ${String(piece).padStart(3, "0")}/120`;
    const rows: [string, string][] = [
      ["Finish", `${f.label} — ${f.sub}`],
      ["Aperture", `${formatF(s.aperture)} · ${Math.round(s.aperture * 100)}% open`],
      ["Assembly", s.exploded ? "Exploded — components separated" : "Assembled — components seated"],
      ["Ambient motion", s.motionPaused ? "Paused" : "Running"],
      ["Optics", "9-blade iris · 2200 K seed · 52 mm biconvex"],
    ];
    $("#dialog-summary")!.innerHTML = rows
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
      .join("");
    $("#dialog-status")!.textContent = "";
    this.lastFocus = document.activeElement as HTMLElement | null;
    this.dialog?.showModal();
  }

  private async copyConfig(): Promise<void> {
    const status = $("#dialog-status")!;
    const text = this.configJSON();
    try {
      await navigator.clipboard.writeText(text);
      status.textContent = "Copied to clipboard.";
      return;
    } catch {
      // fallback for restricted clipboard contexts
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        status.textContent = ok ? "Copied to clipboard." : "Copy failed — download the file instead.";
      } catch {
        status.textContent = "Copy failed — download the file instead.";
      }
    }
  }

  private downloadConfig(): void {
    const status = $("#dialog-status")!;
    try {
      const blob = new Blob([this.configJSON()], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "oblique-light-engine-edition.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      status.textContent = "Download started.";
    } catch {
      status.textContent = "Download failed in this browser.";
    }
  }

  /* ---------------- state sync ---------------- */
  syncZoom(dist: number): void {
    if (!this.zoomSlider || this.zoomActive) return;
    const v = ((ZOOM_MAX - dist) / (ZOOM_MAX - ZOOM_MIN)) * 100;
    const clamped = Math.round(Math.min(100, Math.max(0, v)));
    if (this.zoomSlider.value !== String(clamped)) {
      this.zoomSlider.value = String(clamped);
    }
    this.zoomSlider.style.setProperty("--fill", `${clamped}%`);
  }

  private sync(): void {
    const s = this.store.get();
    const b = document.body;
    b.classList.remove("chapter-exhibition", "chapter-anatomy", "chapter-instrument", "chapter-edition");
    b.classList.add(`chapter-${s.chapter}`);

    document.querySelectorAll<HTMLElement>("#nav-links a").forEach((a) => {
      a.classList.toggle("is-active", a.dataset.chapter === s.chapter);
      if (a.dataset.chapter === s.chapter) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });

    const paused = s.motionPaused;
    const navMotion = $("#motion-toggle");
    if (navMotion) {
      // nav button speaks in actions: pressed = paused
      navMotion.setAttribute("aria-pressed", String(paused));
      const label = paused ? "Resume ambient motion" : "Pause ambient motion";
      navMotion.setAttribute("aria-label", label);
      navMotion.setAttribute("title", label);
    }
    const panelMotion = $("#motion-toggle-2");
    if (panelMotion) {
      // panel toggle speaks in features: pressed = motion running
      panelMotion.setAttribute("aria-pressed", String(!paused));
      panelMotion.setAttribute("aria-label", "Ambient motion");
    }
    for (const id of ["#explode-toggle", "#explode-toggle-2"]) {
      const btn = $(id);
      if (!btn) continue;
      btn.setAttribute("aria-pressed", String(s.exploded));
    }
    const note = $("#explode-note");
    if (note) {
      note.textContent = s.exploded
        ? "Exploded — components on their assembly paths"
        : "Assembled — components seated";
    }

    document.querySelectorAll<HTMLElement>(".seg-btn").forEach((btn) => {
      const active = s.preset === btn.dataset.preset;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll<HTMLElement>(".swatch").forEach((btn) => {
      const active = s.finish === btn.dataset.finish;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    if (this.apertureSlider && !this.apertureActive) {
      const v = Math.round(s.aperture * 100);
      this.apertureSlider.value = String(v);
      this.apertureSlider.style.setProperty("--fill", `${v}%`);
    }
    const read = $("#aperture-read");
    if (read) read.textContent = formatF(s.aperture);

    const meta = $("#hero-meta");
    if (meta) {
      const f = FINISHES[s.finish];
      meta.textContent = `N° 01 — ${f.label.toUpperCase()} / ${f.sub.toUpperCase()} — ${formatF(s.aperture)}`;
    }

    if (!s.webgl) {
      document
        .querySelectorAll<HTMLElement>("#panel button, #panel input, #motion-toggle, #explode-toggle, #explode-toggle-2")
        .forEach((el) => {
          if (el.id !== "reset") (el as HTMLButtonElement).disabled = true;
        });
      const hint = $("#drag-hint");
      if (hint) hint.textContent = "Live view unavailable — the elevation is below the edition";
    }
  }
}
