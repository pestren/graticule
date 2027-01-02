import type { Metadata } from "next";
import Link from "next/link";
import { shelves, SITE, SITE_DESCRIPTION } from "@/lib/seo";

export const metadata: Metadata = {
  title: "What is Graticule?",
  description: SITE_DESCRIPTION,
  alternates: { canonical: `${SITE}/about` },
};

const FAQ = [
  {
    q: "What is Graticule?",
    a: "A place to find, save and share maps of every kind, like a Pinterest for maps. Every map shows who made it, where it came from and its licence.",
  },
  {
    q: "What kinds of maps are on it?",
    a: "Historic surveys and USGS topo sheets, aerial photos and satellite views, state and professional maps, hand-drawn and illustrated maps, 3D maps, farm and wildlife maps, and AI-assisted maps, which are always labelled.",
  },
  {
    q: "Who can join?",
    a: "Graticule is invite-only for now and for people 18 and older. Anyone can browse the public map pages.",
  },
  {
    q: "Can I reuse a map I find here?",
    a: "Maps belong to their creators. Public domain and Creative Commons maps can be reused as their licence says; for anything else, ask the creator. Link to the map page and credit them.",
  },
  {
    q: "Who runs Graticule?",
    a: "Pestren. Questions go to core@pestren.com.",
  },
];

export default function AboutPage() {
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Graticule",
      url: SITE,
      description: SITE_DESCRIPTION,
      publisher: { "@type": "Organization", name: "Pestren", email: "core@pestren.com" },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ];
  return (
    <main className="mx-auto w-full max-w-[760px] px-6 pt-6 pb-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <h1 className="text-[36px] font-bold tracking-[-0.02em]">What is Graticule?</h1>
      <p className="mt-3 text-[18px] leading-relaxed text-ink-2">{SITE_DESCRIPTION}</p>
      <dl className="mt-10 flex flex-col gap-6">
        {FAQ.map((f) => (
          <div key={f.q}>
            <dt className="text-lg font-bold">{f.q}</dt>
            <dd className="mt-1 text-[16px] leading-relaxed text-ink-2">{f.a}</dd>
          </div>
        ))}
      </dl>
      <h2 className="mt-12 mb-3 text-lg font-bold">Browse maps</h2>
      <ul className="flex flex-wrap gap-2">
        {shelves().map((s) => (
          <li key={s.slug}>
            <Link
              href={`/maps/${s.slug}`}
              className="inline-block rounded-full border border-line px-3.5 py-1.5 text-[15px] font-medium no-underline hover:border-ink"
            >
              {s.label}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
