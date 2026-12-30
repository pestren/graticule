"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";

type Toast = { id: number; text: string };
const Ctx = createContext<((text: string) => void) | null>(null);

const SHOW_MS = 4500;

/**
 * Short notes like "Saved to Profile". They sit in the bottom-right corner (bottom of the screen
 * on phones), close on their own after a few seconds, and can be closed with ✕ or swiped away.
 * Only the outermost provider shows them, so nested ones don't stack two piles.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const outer = useContext(Ctx);
  const [items, setItems] = useState<Toast[]>([]);
  const close = useCallback((id: number) => setItems((xs) => xs.filter((t) => t.id !== id)), []);
  const push = useCallback(
    (text: string) => {
      const id = Date.now() + Math.random();
      setItems((xs) => [...xs.slice(-2), { id, text }]);
      setTimeout(() => close(id), SHOW_MS);
    },
    [close],
  );
  if (outer) return <>{children}</>;
  return (
    <Ctx.Provider value={push}>
      {children}
      <ol
        aria-live="polite"
        aria-label="Notifications"
        className="pointer-events-none fixed inset-x-3 bottom-3 z-50 flex flex-col items-stretch gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[360px]"
      >
        {items.map((t) => (
          <ToastCard key={t.id} text={t.text} onClose={() => close(t.id)} />
        ))}
      </ol>
    </Ctx.Provider>
  );
}

function ToastCard({ text, onClose }: { text: string; onClose: () => void }) {
  const [dx, setDx] = useState(0);
  const start = useRef<number | null>(null);
  const down = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    start.current = e.clientX;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (start.current !== null) setDx(e.clientX - start.current);
  };
  const up = () => {
    if (start.current === null) return;
    start.current = null;
    if (Math.abs(dx) > 80) onClose();
    else setDx(0);
  };
  return (
    <li
      role="status"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      style={{
        transform: dx ? `translateX(${dx}px)` : undefined,
        opacity: dx ? Math.max(0.2, 1 - Math.abs(dx) / 200) : undefined,
      }}
      className={
        "pointer-events-auto flex touch-pan-y items-start gap-3 rounded-2xl border border-line bg-white py-3.5 pr-2.5 pl-4 text-[15px] text-ink shadow-menu select-none " +
        (dx ? "" : "animate-[toastin_.25s_ease-out] transition-[transform,opacity] duration-200")
      }
    >
      <span aria-hidden="true" className="mt-[7px] size-2 shrink-0 rounded-full bg-crimson" />
      <p className="min-w-0 flex-1 leading-snug">{text}</p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="-my-1 grid size-8 shrink-0 place-items-center rounded-full text-faint hover:bg-paper hover:text-ink"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <path
            d="M3 3l8 8M11 3l-8 8"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </li>
  );
}

export const useToast = () => useContext(Ctx) ?? (() => {});
