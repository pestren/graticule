import Link from "next/link";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { marked } from "marked";
import { notFound } from "next/navigation";
import { PublicHeader } from "@/components/site/Header";

/** Public legal pages, rendered from docs/legal (our own files, so their HTML is trusted). */
const DOCS = {
  privacy: { file: "PRIVACY.md", title: "Privacy Policy" },
  terms: { file: "TERMS.md", title: "Terms of Service" },
  guidelines: { file: "COMMUNITY_GUIDELINES.md", title: "Community Guidelines" },
  copyright: { file: "COPYRIGHT.md", title: "Copyright Policy" },
} as const;
type Doc = keyof typeof DOCS;

export function generateStaticParams() {
  return Object.keys(DOCS).map((doc) => ({ doc }));
}

export async function generateMetadata({ params }: PageProps<"/legal/[doc]">) {
  const { doc } = await params;
  return { title: DOCS[doc as Doc]?.title ?? "Legal" };
}

async function load(doc: Doc) {
  "use cache"; // the files only change with a deploy
  const raw = await readFile(path.join(process.cwd(), "docs/legal", DOCS[doc].file), "utf8");
  const body = raw
    .replace(/^# .*\n/, "") // the page renders its own title
    .replace(/^(>.*\n)+/m, ""); // internal planning notes for us, not for readers
  return marked.parse(body, { async: false });
}

export default async function LegalPage({ params }: PageProps<"/legal/[doc]">) {
  const { doc } = await params;
  if (!(doc in DOCS)) notFound();
  const html = await load(doc as Doc);
  return (
    <>
      <PublicHeader />
      <main className="mx-auto w-full max-w-[720px] px-6 pt-8 pb-20">
        <h1 className="text-[34px] font-bold tracking-[-0.02em]">{DOCS[doc as Doc].title}</h1>
        <p className="mt-3 rounded-[12px] bg-paper-2 px-4 py-3 text-sm text-muted">
          Draft, being reviewed before launch. Questions:{" "}
          <a href="mailto:core@pestren.com" className="font-semibold text-ink">
            core@pestren.com
          </a>
        </p>
        <nav aria-label="Legal" className="mt-5 flex flex-wrap gap-4 text-sm">
          {(Object.keys(DOCS) as Doc[]).map((d) => (
            <Link
              key={d}
              href={`/legal/${d}`}
              aria-current={d === doc ? "page" : undefined}
              className={d === doc ? "font-semibold text-ink" : "text-muted hover:text-ink"}
            >
              {DOCS[d].title}
            </Link>
          ))}
        </nav>
        <article className="legal mt-8" dangerouslySetInnerHTML={{ __html: html }} />
      </main>
    </>
  );
}
