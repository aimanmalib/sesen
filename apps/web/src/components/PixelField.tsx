import { useEffect, useRef } from "react";
import run from "../content/hero-run.json";
import { prefersReducedMotion } from "../lib/motion";

const F = run.field;
type Cell = { state: 0 | 1 | 2; since: number };

function cssColor(el: Element, name: string): string {
  return getComputedStyle(el).getPropertyValue(name).trim() || "currentColor";
}

/**
 * The world behind the product: a field of one-sen cells. A cell turns outlined when pay is locked
 * and filled when it settles, then fades back. Drawn on canvas with opacity only; pauses off screen and in hidden tabs.
 */
export function PixelField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduced = prefersReducedMotion();
    let cells: Cell[] = [];
    let cols = 0;
    let rows = 0;
    let timer = 0;
    let visible = true;
    const step = F.cellPx + F.gapPx;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const { width, height } = canvas.getBoundingClientRect();
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.max(1, Math.floor(width / step));
      rows = Math.max(1, Math.floor(height / step));
      cells = Array.from({ length: cols * rows }, (_, i): Cell => ({ state: reduced && i % 7 === 0 ? 2 : 0, since: -F.paidFadeMs / 2 }));
    };

    const draw = (now: number) => {
      const rule = cssColor(canvas, "--rule");
      const accent = cssColor(canvas, "--accent");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        if (!c) continue;
        const x = (i % cols) * step;
        const y = Math.floor(i / cols) * step;
        const age = now - c.since;
        if (c.state === 2) {
          ctx.globalAlpha = Math.max(0.12, 1 - age / F.paidFadeMs);
          ctx.fillStyle = accent;
          ctx.fillRect(x, y, F.cellPx, F.cellPx);
        } else if (c.state === 1) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x + 0.75, y + 0.75, F.cellPx - 1.5, F.cellPx - 1.5);
        } else {
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = rule;
          ctx.fillRect(x + F.cellPx / 2 - 1.5, y + F.cellPx / 2 - 1.5, 3, 3);
        }
      }
      ctx.globalAlpha = 1;
    };

    const tick = () => {
      const now = performance.now();
      for (const c of cells) {
        if (c.state === 1 && now - c.since > F.lockedForMs) Object.assign(c, { state: 2, since: now });
        else if (c.state === 2 && now - c.since > F.paidFadeMs) Object.assign(c, { state: 0, since: now });
      }
      for (let n = 0; n < F.newLocksPerFrame; n++) {
        const c = cells[Math.floor(Math.random() * cells.length)];
        if (c && c.state === 0) Object.assign(c, { state: 1, since: now });
      }
      draw(now);
    };

    const start = () => {
      if (reduced || timer || !visible || document.hidden) return;
      timer = window.setInterval(tick, F.frameMs);
    };
    const stop = () => {
      window.clearInterval(timer);
      timer = 0;
    };

    resize();
    draw(performance.now());
    start();
    const ro = new ResizeObserver(() => {
      resize();
      draw(performance.now());
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      if (visible) start();
      else stop();
    });
    io.observe(canvas);
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);
    const theme = new MutationObserver(() => draw(performance.now()));
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      theme.disconnect();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  return <canvas ref={ref} className="pixel-field" aria-hidden="true" />;
}
