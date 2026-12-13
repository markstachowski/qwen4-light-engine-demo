import type { ChapterId } from "./state";

/**
 * Scroll bookkeeping. Rects are cached and refreshed on resize / font load;
 * the per-frame read is a cheap arithmetic pass, never a layout query.
 */
export class Choreo {
  private sections: Record<ChapterId, HTMLElement>;
  private track: HTMLElement;
  private cache: Record<ChapterId, { top: number; height: number }> = {
    exhibition: { top: 0, height: 0 },
    anatomy: { top: 0, height: 0 },
    instrument: { top: 0, height: 0 },
    edition: { top: 0, height: 0 },
  };
  private trackTop = 0;
  private trackHeight = 0;
  private vh = 1;

  constructor(sections: Record<ChapterId, HTMLElement>, track: HTMLElement) {
    this.sections = sections;
    this.track = track;
    this.refresh();
  }

  refresh(): void {
    const y = window.scrollY;
    (Object.keys(this.sections) as ChapterId[]).forEach((id) => {
      const r = this.sections[id].getBoundingClientRect();
      this.cache[id] = { top: r.top + y, height: r.height };
    });
    const tr = this.track.getBoundingClientRect();
    this.trackTop = tr.top + y;
    this.trackHeight = tr.height;
    this.vh = window.innerHeight;
  }

  chapter(scrollY: number): ChapterId {
    const mid = scrollY + this.vh * 0.5;
    const order: ChapterId[] = ["exhibition", "anatomy", "instrument", "edition"];
    let current: ChapterId = "exhibition";
    for (const id of order) {
      const c = this.cache[id];
      if (mid >= c.top && mid < c.top + c.height) current = id;
    }
    if (mid >= this.cache.edition.top) current = "edition";
    return current;
  }

  anatomyProgress(scrollY: number): number {
    const denom = Math.max(1, this.trackHeight - this.vh);
    return THREEclamp((scrollY - this.trackTop) / denom, 0, 1);
  }

  editionCovered(scrollY: number): boolean {
    const c = this.cache.edition;
    return c.top <= 1 && c.top + c.height >= scrollY + this.vh - 1;
  }
}

function THREEclamp(v: number, a: number, b: number): number {
  return Math.min(b, Math.max(a, v));
}
