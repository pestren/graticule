"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  emptySource,
  SourceFields,
  sourceComplete,
  type SourceDraft,
} from "@/components/post/SourceFields";
import { Button, Dialog, Input, Notice, Select, Textarea, Toggle, useToast } from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { saveAction } from "@/app/actions/social";
import { TopicPicker } from "@/components/post/TopicPicker";

const TYPES: Array<[string, string]> = [
  ["historic", "Historic"],
  ["orbit", "Orbit"],
  ["planet", "Planet"],
  ["artisanal", "Artisanal"],
  ["3d", "3D"],
  ["professional", "Professional"],
  ["state", "State"],
  ["illustration", "Illustration"],
  ["farm", "Farm"],
  ["animal", "Animal"],
  ["niche", "Niche"],
  ["ai_assisted", "AI-assisted"],
];
const ACCEPT = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/tiff"];

type Dup = { id: string; slug: string; title: string; handle: string; saves: number };
type Stage = "pick" | "uploading" | "details" | "checking";

/** The New map window (storyboard 13, steps 02–09). */
export function NewMap({
  collections,
  blocked,
  maxBytes,
  defaultType,
}: {
  collections: Array<{ id: string; name: string; visibility: string; isProfile: boolean }>;
  blocked: string | null;
  maxBytes: number;
  defaultType: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<Stage>("pick");
  const [mode, setMode] = useState<"file" | "link">("file");
  const [error, setError] = useState("");
  const [mapId, setMapId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [processed, setProcessed] = useState(false);
  const [dup, setDup] = useState<Dup | null>(null);
  const [dupOf, setDupOf] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [type, setType] = useState(defaultType);
  const [ai, setAi] = useState(false);
  const [topics, setTopics] = useState<string[]>([]);
  const [collectionId, setCollectionId] = useState(collections[0]?.id ?? "");
  const [source, setSource] = useState<SourceDraft>(emptySource());
  const [sourceOpen, setSourceOpen] = useState(false);
  const [sourceSaved, setSourceSaved] = useState(false);
  const [posting, setPosting] = useState(false);
  const [dragging, setDragging] = useState(false);

  const links = (desc.match(/https?:\/\//g) ?? []).length;
  const canPost =
    processed &&
    title.trim().length > 0 &&
    desc.length <= 500 &&
    links <= 1 &&
    sourceSaved &&
    sourceComplete(source);

  function fail(msg: string) {
    setError(msg);
    setStage("pick");
  }

  async function processNow(id: string) {
    const r = await fetch(`/api/uploads/${id}/process`, { method: "POST" });
    const j = await r.json();
    if (!r.ok) return fail(j.error ?? "We couldn't process that file.");
    setPreview(safePreview(j.preview));
    setProcessed(true);
    if (j.duplicate) setDup(j.duplicate);
  }

  async function startFile(files: FileList | File[]) {
    setError("");
    const list = Array.from(files);
    if (list.length === 0) return;
    if (list.length > 1) return setError("One map per post. Pick one.");
    const f = list[0];
    if (!ACCEPT.includes(f.type))
      return setError("That file type isn't supported. Use JPG, PNG, WebP, AVIF or TIFF.");
    if (f.size > maxBytes)
      return setError(
        `That file is too big. Images can be up to ${Math.round(maxBytes / 1024 / 1024)} MB here.`,
      );
    const r = await fetch("/api/uploads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        file: { name: f.name, size: f.size, type: f.type },
        count: list.length,
      }),
    });
    const j = await r.json();
    if (!r.ok) return setError(j.error);
    setMapId(j.mapId);
    setPreview(URL.createObjectURL(f));
    setTitle(
      f.name
        .replace(/\.[a-z0-9]+$/i, "")
        .replace(/[_-]+/g, " ")
        .slice(0, 80),
    );
    setStage("details");
    // Upload with progress while the person keeps typing (step 04b).
    const ok = await new Promise<boolean>((resolve) => {
      const x = new XMLHttpRequest();
      x.open("PUT", j.upload.url);
      for (const [k, v] of Object.entries(j.upload.headers as Record<string, string>))
        x.setRequestHeader(k, v);
      x.upload.onprogress = (e) =>
        e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
      x.onload = () => resolve(x.status >= 200 && x.status < 300);
      x.onerror = () => resolve(false);
      x.send(f);
    });
    if (!ok) return fail("The upload didn't finish. Please try again.");
    setProgress(100);
    await processNow(j.mapId);
  }

  async function startLink() {
    setError("");
    setStage("uploading");
    const r = await fetch("/api/uploads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ link }),
    });
    const j = await r.json();
    if (!r.ok) return fail(j.error);
    setMapId(j.mapId);
    setTitle(j.suggestedTitle ?? "");
    setSource(emptySource(j.sourceUrl));
    setProgress(100);
    setStage("details");
    await processNow(j.mapId);
  }

  async function post() {
    if (!mapId) return;
    setPosting(true);
    setError("");
    const body = {
      title,
      description: desc,
      type,
      topics,
      aiAssisted: ai,
      collectionId,
      duplicateOf: dupOf,
      source:
        source.origin === "found"
          ? {
              origin: "found",
              sourceUrl: source.sourceUrl,
              maker: source.maker,
              license: source.license,
            }
          : {
              origin: "made",
              attest: source.attest,
              license: source.license,
              dataUsed: source.dataUsed,
            },
    };
    const r = await fetch(`/api/uploads/${mapId}/post`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    setPosting(false);
    if (!r.ok) return setError(j.error);
    setStage("checking");
  }

  // Step 08: poll this map's status every 2 s until it's settled, then open the map page.
  useEffect(() => {
    if (stage !== "checking" || !mapId) return;
    let stop = false;
    const tick = async () => {
      const r = await fetch(`/api/maps/${mapId}/status`);
      const j = await r.json();
      if (stop) return;
      if (j.status === "ready" || j.status === "in_review" || j.status === "rejected") {
        router.push(`/m/${j.slug}?posted=1`);
        return;
      }
      setTimeout(tick, 2000);
    };
    void tick();
    return () => {
      stop = true;
    };
  }, [stage, mapId, router]);

  if (blocked) {
    return (
      <div className="flex flex-col gap-4">
        <Notice>{blocked}</Notice>
        <Link href="/settings/profile#karma" className="font-semibold underline">
          See your karma in Settings
        </Link>
      </div>
    );
  }

  if (stage === "checking") {
    return (
      <div className="flex flex-col items-center gap-4 py-16 text-center" role="status">
        <div className="size-12 animate-spin rounded-full border-4 border-line border-t-ink motion-reduce:animate-none" />
        <h2 className="text-2xl font-bold">Checking your map</h2>
        <p className="text-muted">Usually a few seconds</p>
      </div>
    );
  }

  if (stage === "pick" || stage === "uploading") {
    return (
      <div className="flex flex-col gap-5">
        <div
          role="tablist"
          aria-label="How to add it"
          className="grid grid-cols-2 gap-2 rounded-full bg-paper p-1"
        >
          {(["file", "link"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              type="button"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={cx(
                "h-11 rounded-full font-semibold",
                mode === m ? "bg-ink text-white" : "",
              )}
            >
              {m === "file" ? "Browse files" : "Paste a link"}
            </button>
          ))}
        </div>
        {mode === "file" ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void startFile(e.dataTransfer.files);
            }}
            className={cx(
              "flex flex-col items-center gap-3 rounded-[24px] border-2 border-dashed px-6 py-14 text-center",
              dragging ? "border-ink bg-paper" : "border-line",
            )}
          >
            <b className="text-xl">Drop one map here</b>
            <span className="text-sm text-muted">
              JPG, PNG, WebP, AVIF, TIFF up to {Math.round(maxBytes / 1024 / 1024)} MB
            </span>
            <Button onClick={() => fileInput.current?.click()}>Browse files</Button>
            <input
              ref={fileInput}
              type="file"
              accept={ACCEPT.join(",")}
              className="sr-only"
              aria-label="Map file"
              data-testid="file-input"
              onChange={(e) => e.target.files && void startFile(e.target.files)}
            />
            <span className="text-sm text-faint">
              One map per post. We remove GPS and camera data.
            </span>
          </div>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void startLink();
            }}
          >
            <Input
              label="Link to the map"
              type="url"
              placeholder="https://"
              value={link}
              onChange={(e) => setLink(e.target.value)}
            />
            <p className="text-sm text-muted">
              We fetch the image from the page and fill in the source link for you.
            </p>
            <Button type="submit" disabled={!link.trim() || stage === "uploading"}>
              {stage === "uploading" ? "Fetching…" : "Fetch map"}
            </Button>
          </form>
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    );
  }

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col gap-3">
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="Preview of your map" className="w-full rounded-[6px] bg-paper" />
        )}
        {!processed && (
          <div
            role="progressbar"
            aria-label="Upload"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="mb-1 text-sm text-muted">
              {progress < 100 ? `Uploading · ${progress}%` : "Checking the file…"}
            </div>
            <div className="h-2 rounded-full bg-line">
              <div
                className="h-2 rounded-full bg-ink transition-[width]"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}
        {dup && !dupOf && (
          <div className="rounded-[20px] border border-line p-5" data-testid="duplicate">
            <b className="block text-lg">This map is already on Graticule</b>
            <p className="mt-1 text-sm text-muted">
              <Link href={`/m/${dup.slug}`} target="_blank">
                {dup.title}
              </Link>{" "}
              · posted by @{dup.handle} · {dup.saves} saves
            </p>
            <div className="mt-4 flex gap-3">
              <Button
                size="sm"
                onClick={async () => {
                  const r = await saveAction(dup.id, collectionId || undefined);
                  if (!r.ok) return toast(r.error);
                  if (mapId) await fetch(`/api/uploads/${mapId}`, { method: "DELETE" });
                  router.push(`/m/${dup.slug}`);
                }}
              >
                Save theirs
              </Button>
              <Button size="sm" variant="outline" onClick={() => setDupOf(dup.id)}>
                It&apos;s different
              </Button>
            </div>
          </div>
        )}
      </div>

      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (canPost) void post();
        }}
      >
        <Input
          label="Title"
          required
          maxLength={80}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <Textarea
          label="Description"
          hint="One link allowed"
          maxLength={500}
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          error={links > 1 ? "One link per post." : undefined}
        />
        <fieldset>
          <legend className="mb-2 font-semibold">Type</legend>
          <div className="flex flex-wrap gap-2">
            {TYPES.map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={type === id}
                onClick={() => setType(id)}
                className={cx(
                  "h-10 rounded-full px-4 text-[15px] font-semibold",
                  type === id ? "bg-ink text-white" : "border border-line-2 hover:bg-paper",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <TopicPicker value={topics} onChange={setTopics} title={title} description={desc} />
        {type !== "ai_assisted" && (
          <Toggle
            label="AI helped make this map"
            description="Tick this for any map AI made or helped make, art included. Unlabelled AI maps are removed if reported."
            checked={ai}
            onChange={setAi}
          />
        )}
        <Select
          label="Save to"
          value={collectionId}
          onChange={(e) => setCollectionId(e.target.value)}
        >
          {collections.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
              {c.visibility === "private" ? " (private)" : ""}
            </option>
          ))}
        </Select>
        <button
          type="button"
          onClick={() => setSourceOpen(true)}
          className="flex items-center justify-between rounded-[18px] border border-line px-5 py-4 text-left hover:bg-paper"
        >
          <span>
            <b className="block">
              Add source{" "}
              <span className={cx("text-sm", sourceSaved ? "text-ok-ink" : "text-crimson")}>
                {sourceSaved ? "· added" : "· required"}
              </span>
            </b>
            <span className="text-sm text-muted">
              {sourceSaved
                ? source.origin === "found"
                  ? `${source.maker} · ${source.sourceUrl.replace(/^https?:\/\//, "").slice(0, 40)}`
                  : "I made it · rights confirmed"
                : "I found it, or I made it"}
            </span>
          </span>
          <span aria-hidden="true">›</span>
        </button>
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" size="lg" disabled={!canPost || posting}>
          {posting
            ? "Posting…"
            : !sourceSaved
              ? "Post · add a source first"
              : !processed
                ? "Post · still uploading"
                : "Post"}
        </Button>
      </form>

      <Dialog open={sourceOpen} onClose={() => setSourceOpen(false)} title="Add source">
        <div className="flex flex-col gap-5">
          <div>
            <h2 className="text-2xl font-bold">Add source</h2>
            <p className="mt-1 text-sm text-muted">
              Required. Every map needs a source before it can be posted.
            </p>
          </div>
          <SourceFields value={source} onChange={setSource} />
          <Button
            disabled={!sourceComplete(source)}
            onClick={() => {
              setSourceSaved(true);
              setSourceOpen(false);
            }}
          >
            Add source
          </Button>
        </div>
      </Dialog>
    </div>
  );
}

/**
 * The server sends the preview as one of our own paths (/api/media/…); anything else, such as a
 * "javascript:" or another site's address, is dropped rather than put into the page.
 */
function safePreview(v: unknown): string | null {
  return typeof v === "string" && /^\/(?!\/)[\w\-./%?=&]*$/.test(v) ? v : null;
}
