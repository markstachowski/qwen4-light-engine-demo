import * as THREE from "three";

export interface AnnoItem {
  id: string;
  no: string;
  name: string;
  anchor: THREE.Object3D;
}

/**
 * DOM annotations that follow 3D anchors. Desktop: labels park in side
 * columns with dotted leader lines. Compact viewports: small chips at the
 * anchor. Offscreen or occluded labels fade out instead of lying.
 */
export class LabelLayer {
  private layer: HTMLElement;
  private svg: SVGSVGElement;
  private items: AnnoItem[] = [];
  private els: Map<string, { box: HTMLDivElement; line: SVGLineElement }> = new Map();
  private world = new THREE.Vector3();
  private proj = new THREE.Vector3();
  private ray = new THREE.Raycaster();
  private frame = 0;
  private occluded = new Map<string, boolean>();
  private widths = new Map<string, number>();

  constructor(layer: HTMLElement, svg: SVGSVGElement) {
    this.layer = layer;
    this.svg = svg;
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => this.widths.clear()).catch(() => undefined);
    }
  }

  private labelWidth(id: string, box: HTMLDivElement): number {
    let w = this.widths.get(id);
    if (w === undefined) {
      w = box.offsetWidth || 150;
      this.widths.set(id, w);
    }
    return w;
  }

  setItems(items: AnnoItem[]): void {
    this.items = items;
    this.svg.innerHTML = "";
    this.els.clear();
    for (const it of items) {
      const box = document.createElement("div");
      box.className = "anno";
      box.innerHTML = `<span class="anno-no">${it.no}</span><span class="anno-name">${it.name}</span>`;
      this.layer.appendChild(box);
      const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
      this.svg.appendChild(line);
      this.els.set(it.id, { box, line });
    }
  }

  update(
    camera: THREE.PerspectiveCamera,
    opts: { visible: boolean; compact: boolean; occluders?: THREE.Mesh[]; width: number; height: number }
  ): void {
    this.frame++;
    const { visible, compact, width, height } = opts;
    if (!visible) {
      this.els.forEach(({ box, line }) => {
        box.classList.remove("is-visible", "is-occluded");
        line.setAttribute("opacity", "0");
      });
      return;
    }

    // occlusion refresh, staggered
    if (opts.occluders && this.frame % 6 === 0) {
      this.occluded.clear();
      for (const it of this.items) {
        it.anchor.getWorldPosition(this.world);
        const dir = this.world.clone().sub(camera.position);
        const dist = dir.length();
        this.ray.set(camera.position, dir.normalize());
        this.ray.far = dist - 0.06;
        const hits = this.ray.intersectObjects(opts.occluders, false);
        this.occluded.set(it.id, hits.length > 0);
      }
    }

    const placed: { x: number; y: number; side: number; id: string }[] = [];
    const results: { it: AnnoItem; x: number; y: number; onscreen: boolean }[] = [];
    for (const it of this.items) {
      it.anchor.getWorldPosition(this.world);
      this.proj.copy(this.world).project(camera);
      const onscreen =
        this.proj.z < 1 && this.proj.x > -1.12 && this.proj.x < 1.12 && this.proj.y > -1.12 && this.proj.y < 1.12;
      results.push({
        it,
        x: (this.proj.x * 0.5 + 0.5) * width,
        y: (-this.proj.y * 0.5 + 0.5) * height,
        onscreen,
      });
    }

    // column packing per side
    const leftCol = Math.round(width * 0.055);
    const rightCol = Math.round(width * 0.945);
    for (const r of results) {
      const { box, line } = this.els.get(r.it.id)!;
      if (!r.onscreen) {
        box.classList.remove("is-visible");
        line.setAttribute("opacity", "0");
        continue;
      }
      const occ = this.occluded.get(r.it.id) === true;
      box.classList.toggle("is-occluded", occ && !compact);
      if (compact) {
        const x = THREE.MathUtils.clamp(r.x + 16, 8, width - 120);
        const y = THREE.MathUtils.clamp(r.y - 34, 70, height - 40);
        box.style.transform = `translate3d(${x}px, ${y}px, 0)`;
        box.classList.add("is-visible");
        line.setAttribute("x1", String(r.x));
        line.setAttribute("y1", String(r.y));
        line.setAttribute("x2", String(x + 6));
        line.setAttribute("y2", String(y + 12));
        line.setAttribute("opacity", occ ? "0.15" : "0.8");
        continue;
      }
      // editorial columns live on the left; park labels right unless the anchor is far left
      const side = r.x < width * 0.32 ? -1 : 1;
      const colX = side < 0 ? leftCol : rightCol;
      placed.push({ x: colX, y: r.y, side, id: r.it.id });
    }
    // resolve vertical overlap per side
    for (const side of [-1, 1]) {
      const group = placed.filter((p) => p.side === side).sort((a, b) => a.y - b.y);
      let last = -1e9;
      for (const p of group) {
        p.y = Math.max(p.y, last + 46);
        last = p.y;
      }
      const overflow = group.length ? group[group.length - 1].y - (height - 90) : 0;
      if (overflow > 0) for (const p of group) p.y -= overflow;
      for (const p of group) {
        const { box, line } = this.els.get(p.id)!;
        const res = results.find((r) => r.it.id === p.id)!;
        box.style.transform = `translate3d(${p.x}px, ${p.y}px, 0) translate(${side < 0 ? "0" : "-100%"}, -50%)`;
        box.classList.add("is-visible");
        const bw = this.labelWidth(p.id, box);
        const anchorX = side < 0 ? p.x + bw + 6 : p.x - bw - 6;
        line.setAttribute("x1", String(anchorX));
        line.setAttribute("y1", String(p.y));
        line.setAttribute("x2", String(res.x));
        line.setAttribute("y2", String(res.y));
        const occ = this.occluded.get(p.id) === true;
        line.setAttribute("opacity", occ ? "0.15" : "0.8");
      }
    }
    // hide ids not placed this frame (they were offscreen)
    for (const r of results) {
      if (!r.onscreen) continue;
      const placedHere = placed.some((p) => p.id === r.it.id) || compact;
      if (!placedHere) {
        const { box, line } = this.els.get(r.it.id)!;
        box.classList.remove("is-visible");
        line.setAttribute("opacity", "0");
      }
    }
  }

  dispose(): void {
    this.els.forEach(({ box }) => box.remove());
    this.els.clear();
    this.svg.innerHTML = "";
  }
}
