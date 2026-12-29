"use client";

import { useEffect, useState } from "react";

export type HeadlineSet = { word: string; q: string; alt: string; pair: [string, string] };

/**
 * "Find your next ___": the word types letter by letter (no cursor); only when the last letter lands
 * do its two maps pop in, then the search box types its example. Then the word blurs away and the
 * next one starts. Reduced motion: the first word, maps and example, still.
 */
export function Headline({ sets }: { sets: HeadlineSet[] }) {
  const [i, setI] = useState(0);
  const [w, setW] = useState(0);
  const [typed, setTyped] = useState(0);
  const [pop, setPop] = useState(false);
  const [out, setOut] = useState(false);
  const [still, setStill] = useState(false);
  const S = sets[i];

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms));
    let alive = true;

    const run = (idx: number) => {
      if (!alive) return;
      const set = sets[idx];
      setI(idx);
      setOut(false);
      setPop(false);
      setW(0);
      setTyped(0);
      let n = 0;
      const typeWord = () => {
        n += 1;
        setW(n);
        if (n < set.word.length) return later(typeWord, 75);
        setPop(true);
        let q = 0;
        const typeQ = () => {
          q += 1;
          setTyped(q);
          if (q < set.q.length) later(typeQ, 45);
        };
        typeQ();
        later(() => {
          setOut(true);
          later(() => run((idx + 1) % sets.length), 340);
        }, 2600);
      };
      later(typeWord, idx === 0 ? 400 : 60);
    };

    if (mq.matches) {
      later(() => {
        setStill(true);
        setW(sets[0].word.length);
        setTyped(sets[0].q.length);
        setPop(true);
      }, 0);
    } else run(0);
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
    };
  }, [sets]);

  const word = still ? S.word : S.word.slice(0, w);
  return (
    <>
      <h1 className="m-0 min-h-[3.2em] text-[44px] sm:min-h-0 leading-[1.04] font-extrabold tracking-[-0.045em] sm:text-[64px] lg:text-[84px]">
        Find your next
        <br />
        <span
          className="inline-flex min-h-[56px] items-center gap-4 sm:min-h-[88px] transition-[opacity,filter] duration-300 motion-reduce:transition-none sm:gap-[22px]"
          style={{ opacity: out ? 0 : 1, filter: out ? "blur(10px)" : "none" }}
        >
          <span className="sr-only">{S.word}</span>
          <span aria-hidden="true">{word}</span>
          <span
            className="inline-flex origin-left transition-[transform,opacity] duration-[420ms] ease-[cubic-bezier(.34,1.7,.64,1)] motion-reduce:transition-none"
            style={{ transform: pop ? "scale(1)" : "scale(0.2)", opacity: pop ? 1 : 0 }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- small decorative pair */}
            <img
              src={S.pair[0]}
              alt={S.alt}
              className="h-14 w-14 rotate-[-7deg] rounded-[16px] object-cover shadow-[0_6px_16px_rgba(26,26,24,.16)] sm:h-[88px] sm:w-[88px] sm:rounded-[20px]"
            />
            {/* eslint-disable-next-line @next/next/no-img-element -- small decorative pair */}
            <img
              src={S.pair[1]}
              alt=""
              className="relative -ml-5 h-14 w-14 translate-y-0.5 rotate-[6deg] rounded-[16px] border-[3px] border-white object-cover shadow-[-4px_8px_18px_rgba(26,26,24,.22)] sm:-ml-[26px] sm:h-[88px] sm:w-[88px] sm:rounded-[20px]"
            />
          </span>
        </span>
      </h1>
      <form
        action="/search"
        className="box-border flex w-full max-w-[720px] gap-2.5 rounded-full border border-[#e6e3dd] bg-[rgba(240,238,234,.92)] p-2.5"
      >
        <label htmlFor="landing-q" className="sr-only">
          Search maps
        </label>
        <div className="flex h-[60px] flex-1 items-center gap-3 rounded-full bg-white px-[22px]">
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <g fill="none" stroke="#6B6A66" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-4-4" />
            </g>
          </svg>
          <input
            id="landing-q"
            name="q"
            placeholder={`Search for ${still ? S.q : S.q.slice(0, typed)}`}
            className="min-w-0 flex-1 border-0 bg-transparent text-[19px] text-ink outline-none placeholder:text-faint"
          />
        </div>
      </form>
    </>
  );
}
