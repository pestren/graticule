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

    const paint = (t: number) => {
      const heroH = el.clientHeight || 900;
      const scale = Math.max(0.5, Math.min(1, (el.clientWidth || 1440) / 1200)); // smaller tiles on phones
      tiles.forEach((img, k) => {
        const p = layout(k, t, heroH, scale);
        const s = img.style;
        s.left = `calc(${p.x.toFixed(2)}% - ${p.w / 2}px)`;
        s.top = `${Math.round(p.y - p.h / 2)}px`;
        s.width = `${p.w}px`;
        s.height = `${p.h}px`;
        s.borderRadius = `${Math.round(Math.min(p.w, p.h) * 0.08)}px`;
        s.opacity = p.op.toFixed(2);
        s.filter = p.blur > 0.05 ? `blur(${p.blur.toFixed(1)}px)` : "none";
        s.zIndex = String(p.z);
        s.boxShadow = `0 8px 20px rgba(26,26,24,${p.shadow.toFixed(2)})`;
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
          className="absolute object-cover opacity-0"
        />
      ))}
    </div>
  );
}
