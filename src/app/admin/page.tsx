import { auth } from "@clerk/nextjs/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/db";
import { MemberHeader } from "@/components/site/MemberHeader";
import { Notice, ToastProvider } from "@/components/ui";
import { isModerator, queue } from "@/lib/moderation-queue";
import { requireMember } from "@/lib/viewer";
import { ModButtons } from "./ModButtons";
import { needsSecondFactor } from "./two-factor";

export const metadata = { title: "Moderation" };

function Thumb({ src, alt }: { src: string; alt: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img src={src} alt={alt} className="size-24 shrink-0 rounded-[6px] bg-paper object-cover" />
  );
}

async function Body() {
  const me = await requireMember();
  if (!isModerator(me)) notFound();
  if (needsSecondFactor(await auth()))
    return (
      <Notice>
        Sign out and back in with your authenticator app to open the moderation queue.
      </Notice>
    );
  const q = await queue(getDb());
  return (
    <ToastProvider>
      <MemberHeader me={me} />
      <main className="mx-auto w-full w-full max-w-[960px] px-6 pb-20">
        <h1 className="mb-8 text-[30px] font-bold tracking-[-0.02em]">Moderation</h1>
        <section className="mb-12" aria-labelledby="held-h">
          <h2 id="held-h" className="mb-4 text-xl font-bold">
            Held for review · {q.held.length}
          </h2>
          {q.held.length === 0 && <p className="text-muted">Nothing waiting.</p>}
          <ul className="flex flex-col gap-4">
            {q.held.map((m) => (
              <li key={m.id} className="flex gap-4 rounded-[18px] border border-line p-4">
                <Thumb src={m.image} alt={m.title} />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Link href={`/m/${m.slug}`} className="font-semibold">
                    {m.title}
                  </Link>
                  <span className="text-sm text-muted">
                    @{m.handle} · held because {m.reason ?? "a check was unsure"}
                  </span>
                  <ModButtons kind="held" id={m.id} />
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section className="mb-12" aria-labelledby="rep-h">
          <h2 id="rep-h" className="mb-4 text-xl font-bold">
            Open reports · {q.reports.length}
          </h2>
          {q.reports.length === 0 && <p className="text-muted">No open reports.</p>}
          <ul className="flex flex-col gap-4">
            {q.reports.map((r) => (
              <li
                key={`${r.targetType}:${r.targetId}`}
                className="flex gap-4 rounded-[18px] border border-line p-4"
              >
                {r.map && <Thumb src={r.map.image} alt={r.map.title} />}
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  {r.map ? (
                    <Link href={`/m/${r.map.slug}`} className="font-semibold">
                      {r.map.title}
                    </Link>
                  ) : (
                    <b>
                      {r.targetType} {r.targetId.slice(0, 8)}
                    </b>
                  )}
                  <span className="text-sm text-muted">
                    {r.n} report{r.n === 1 ? "" : "s"} · {r.reasons.join(", ")}
                    {r.map ? ` · by @${r.map.handle}` : ""}
                  </span>
                  {r.notes.length > 0 && <p className="text-sm">“{r.notes[0]}”</p>}
                  {r.targetType === "map" && <ModButtons kind="report" id={r.targetId} />}
                </div>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="td-h">
          <h2 id="td-h" className="mb-4 text-xl font-bold">
            Copyright notices · {q.takedowns.length}
          </h2>
          {q.takedowns.length === 0 && <p className="text-muted">None open.</p>}
          <ul className="flex flex-col gap-4">
            {q.takedowns.map((t) => (
              <li key={t.id} className="rounded-[18px] border border-line p-4 text-[15px]">
                <b>{t.claimantName}</b> · {t.claimantEmail}
                <p className="mt-1 break-words text-muted">{t.workUrl}</p>
                <p className="mt-2 whitespace-pre-line">{t.statement}</p>
                <div className="mt-3">
                  <ModButtons kind="takedown" id={t.id} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </ToastProvider>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Body />
    </Suspense>
  );
}
