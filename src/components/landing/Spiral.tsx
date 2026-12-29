"use client";

import { useEffect, useRef } from "react";

/**
 * The landing spiral (storyboard 01): one inward spiral of three turns, 52 upright tiles,
 * one fixed mix of every map type. Tiles drift slowly toward the centre; nothing rotates.
 * Styles are written straight to the DOM each frame, so React doesn't re-render 52 images.
 * Reduced motion: a still frame.
 */
const N = 52;
const TURNS = 3;
const SHAPES: Array<[number, number]> = [
  [1, 1],
  [1, 1.22],
  [1.28, 1],
  [1, 1.1],
  [1.15, 1],
];

function layout(k: number, t: number, heroH: number, scale: number) {
  const u = (k / N + t) % 1;
  const out = 1 - u;
  const th = -Math.PI / 2 + u * TURNS * Math.PI * 2;
  const rr = Math.pow(out, 0.8);
  const x = 50 + 64 * rr * Math.cos(th);
  const cy = heroH * 0.51;
  const y = cy + heroH * 0.71 * rr * Math.sin(th);
  const sh = SHAPES[k % SHAPES.length];
  const base = (54 + 70 * Math.pow(out, 0.9)) * scale;
  const w = Math.round(base * sh[0]);
  const h = Math.round(base * sh[1]);
  let op = Math.min(1, u / 0.05) * (0.16 + 0.84 * Math.min(1, out / 0.55));
  let blur = out < 0.45 ? (0.45 - out) * 6 : 0;
  // fade and soften tiles under the header so the logo and nav stay readable
  const topK = Math.max(0, Math.min(1, (y - 40) / 150));
  if (topK < 1) blur = Math.max(blur, (1 - topK) * 5);
  // keep the headline area calm
  if (Math.abs(x - 50) < 26 && y > heroH * 0.27 && y < heroH * 0.76) op *= 0.22;
  op *= 0.18 + 0.82 * topK;
  return { x, y, w, h, op, blur, z: Math.round(out * 40), shadow: 0.05 + out * 0.11 };
}

export function Spiral({ images }: { images: string[] }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const tiles = Array.from(el.children) as HTMLImageElement[];
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let last = 0;

    // Each tile has a fixed box (its size at the outer edge) and moves with transform + opacity
    // only, which the GPU composites: no layout or repaint per frame. Blur and shadow change in
    // a few steps, so they repaint rarely.
    const base = tiles.map((_, k) => SHAPES[k % SHAPES.length]);
    let sized = 0;
    const blurStep = new Array<number>(N).fill(-1);
    const paint = (t: number) => {
      const heroH = el.clientHeight || 900;
      const W = el.clientWidth || 1440;
      const scale = Math.max(0.5, Math.min(1, W / 1200)); // smaller tiles on phones
      const full = 124 * scale;
      if (sized !== full) {
        sized = full;
        tiles.forEach((img, k) => {
          const s = img.style;
          s.width = `${Math.round(full * base[k][0])}px`;
          s.height = `${Math.round(full * base[k][1])}px`;
          s.borderRadius = `${Math.round(full * Math.min(base[k][0], base[k][1]) * 0.08)}px`;
          s.left = "0";
          s.top = "0";
          s.transformOrigin = "0 0";
        });
      }
      tiles.forEach((img, k) => {
        const p = layout(k, t, heroH, scale);
        const s = img.style;
        const f = p.w / Math.round(full * base[k][0]);
        const x = (p.x / 100) * W - p.w / 2;
        s.transform = `translate3d(${x.toFixed(1)}px, ${(p.y - p.h / 2).toFixed(1)}px, 0) scale(${f.toFixed(4)})`;
        s.opacity = p.op.toFixed(2);
        s.zIndex = String(p.z);
        const step = Math.round(p.blur / f); // blur is drawn before scaling, so undo the scale
        if (step !== blurStep[k]) {
          blurStep[k] = step;
          s.filter = step > 0 ? `blur(${step}px)` : "none";
          s.boxShadow = `0 8px 20px rgba(26,26,24,${(0.05 + (1 - step / 6) * 0.11).toFixed(2)})`;
        }
      });
    };

    const spin = (now: number) => {
      if (now - last > 33) {
        last = now;
        paint(now / 1000 / 120);
      }
      raf = requestAnimationFrame(spin);
    };
    const start = () => {
      cancelAnimationFrame(raf);
      paint(0.37);
      if (!mq.matches) raf = requestAnimationFrame(spin);
    };
    const onVisible = () => (document.hidden ? cancelAnimationFrame(raf) : start());
    start();
    mq.addEventListener("change", start);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("resize", start);
    return () => {
      cancelAnimationFrame(raf);
      mq.removeEventListener("change", start);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("resize", start);
    };
  }, []);

  return (
    <div
      ref={box}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      {Array.from({ length: N }, (_, k) => (
        // eslint-disable-next-line @next/next/no-img-element -- 52 small decorative tiles positioned every frame
        <img
          key={k}
          src={images[k % images.length]}
          alt=""
          decoding="async"
          loading={k < 20 ? "eager" : "lazy"}
          className="absolute object-cover opacity-0 will-change-transform"
        />
      ))}
    </div>
  );
}
