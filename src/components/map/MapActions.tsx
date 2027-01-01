"use client";

import { publish } from "@/components/ui/live";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  createCollectionAction,
  deleteMapAction,
  likeAction,
  saveAction,
  unsaveAction,
} from "@/app/actions/social";
import {
  Button,
  Dialog,
  IconButton,
  Input,
  Menu,
  MenuItem,
  Notice,
  Toggle,
  useToast,
} from "@/components/ui";
import { cx } from "@/components/ui/cx";
import { ReportDialog } from "./ReportDialog";

export type PickerCollection = {
  id: string;
  name: string;
  visibility: string;
  isProfile: boolean;
  has: boolean;
};

function Heart({ on }: { on: boolean }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 7.9 3.7 4.5 7.2 4.5c2 0 3.5 1.1 4.8 2.8 1.3-1.7 2.8-2.8 4.8-2.8 3.5 0 5.8 3.4 4.5 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"
        fill={on ? "#B3122E" : "none"}
        stroke={on ? "#B3122E" : "currentColor"}
        strokeWidth="2"
      />
    </svg>
  );
}

/** Heart, Save with the collection picker, and the ⋯ menu on the map page (storyboard 03 and 10). */
export function MapActions({
  mapId,
  slug,
  title,
  imageUrl,
  liked: likedAtStart,
  likeCount: likesAtStart,
  collections: colsAtStart,
  mine,
}: {
  mapId: string;
  slug: string;
  title: string;
  imageUrl: string;
  liked: boolean;
  likeCount: number;
  collections: PickerCollection[];
  mine: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [liked, setLiked] = useState(likedAtStart);
  const [likes, setLikes] = useState(likesAtStart);
  const [liking, setLiking] = useState(false);
  const [cols, setCols] = useState(colsAtStart);
  const [target, setTarget] = useState(cols[0]?.id ?? "");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPrivate, setNewPrivate] = useState(false);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const saved = cols.some((c) => c.has);
  const targetName = cols.find((c) => c.id === target)?.name ?? "Profile";

  const save = (collectionId: string) =>
    start(async () => {
      const r = await saveAction(mapId, collectionId);
      if (!r.ok) return toast(r.error);
      setCols((cs) => cs.map((c) => (c.id === collectionId ? { ...c, has: true } : c)));
      publish(`saved:${mapId}`, { set: true });
      toast(`Saved to ${cols.find((c) => c.id === collectionId)?.name ?? "Profile"}`);
      router.refresh(); // "Saved by" and its collections follow at once
    });

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        aria-pressed={liked}
        aria-label={liked ? "Unlike" : "Like"}
        aria-busy={liking}
        onClick={async () => {
          // one request at a time: a click while one is on its way is ignored
          if (liking) return;
          const want = !liked;
          setLiking(true);
          setLiked(want);
          setLikes((n) => Math.max(0, n + (want ? 1 : -1)));
          const r = await likeAction(mapId, want);
          setLiking(false);
          if (r.ok && r.data) {
            setLiked(r.data.liked);
            setLikes(r.data.likeCount);
          } else if (!r.ok) {
            setLiked(!want);
            setLikes((n) => Math.max(0, n + (want ? -1 : 1)));
            toast(r.error);
          }
        }}
        className="inline-flex h-12 items-center gap-2 rounded-full border border-line px-4 hover:bg-paper"
      >
        <Heart on={liked} />
        <span className="text-sm font-semibold tabular-nums">{likes}</span>
      </button>

      <div className="relative flex">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={pickerOpen}
          onClick={() => setPickerOpen((o) => !o)}
          className="inline-flex h-12 items-center gap-1 rounded-l-full border border-r-0 border-line px-4 font-semibold hover:bg-paper"
        >
          {targetName} <span aria-hidden="true">▾</span>
        </button>
        <Button
          className="rounded-l-none"
          disabled={pending}
          onClick={() => save(target)}
          aria-label={`Save to ${targetName}`}
        >
          {saved ? "Saved" : "Save"}
        </Button>
        <Menu
          open={pickerOpen}
          onClose={() => setPickerOpen(false)}
          label="Save to"
          className="top-14 left-0 w-72"
        >
          {cols.map((c) => (
            <MenuItem
              key={c.id}
              onSelect={() => {
                setTarget(c.id);
                setPickerOpen(false);
                if (c.has)
                  start(async () => {
                    const r = await unsaveAction(mapId, c.id);
                    if (!r.ok) return toast(r.error);
                    setCols((cs) => cs.map((x) => (x.id === c.id ? { ...x, has: false } : x)));
                    // still "you" if it is in another of my collections
                    publish(`saved:${mapId}`, {
                      set: cols.some((x) => x.id !== c.id && x.has),
                    });
                    toast(`Removed from ${c.name}`);
                    router.refresh();
                  });
                else save(c.id);
              }}
            >
              <span className="truncate">
                {c.name}
                {c.visibility === "private" && <span className="text-faint"> · private</span>}
              </span>
              {c.has && <span aria-label="saved here">✓</span>}
            </MenuItem>
          ))}
          <MenuItem
            onSelect={() => {
              setPickerOpen(false);
              setNewOpen(true);
            }}
          >
            + New collection
          </MenuItem>
        </Menu>
      </div>

      <div className="relative">
        <IconButton label="More" aria-haspopup="menu" onClick={() => setMenuOpen((o) => !o)}>
          ⋯
        </IconButton>
        <Menu
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          label="Map menu"
          className="top-14 right-0 w-64"
        >
          <MenuItem
            onSelect={() => {
              setMenuOpen(false);
              const a = document.createElement("a");
              a.href = imageUrl;
              a.download = `${slug}.jpg`;
              a.click();
            }}
          >
            Download <span aria-hidden="true">↓</span>
          </MenuItem>
          <MenuItem
            onSelect={async () => {
              setMenuOpen(false);
              try {
                const blob = await (await fetch(imageUrl)).blob();
                const png = await toPng(blob);
                await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
                toast("Image copied");
              } catch {
                await navigator.clipboard.writeText(location.href);
                toast("Couldn't copy the image here, so the link was copied");
              }
            }}
          >
            Copy image <span aria-hidden="true">⧉</span>
          </MenuItem>
          {mine && (
            <MenuItem onSelect={() => router.push(`/m/${slug}/edit`)}>
              Edit source <span aria-hidden="true">✎</span>
            </MenuItem>
          )}
          <MenuItem
            onSelect={() => {
              const section = document.getElementById("similar");
              if (!section) return router.push(`/m/${slug}#similar`);
              // Same page: Next won't scroll for a hash change, and the menu hands focus
              // back to its button as it closes, so scroll once it has closed.
              setMenuOpen(false);
              setTimeout(() => {
                const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
                section.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
                history.replaceState(history.state, "", "#similar");
              }, 60);
            }}
          >
            Find similar maps <span aria-hidden="true">◎</span>
          </MenuItem>
          {!mine && (
            <MenuItem
              onSelect={() => {
                setMenuOpen(false);
                setReportOpen(true);
              }}
            >
              Report <span aria-hidden="true">⚑</span>
            </MenuItem>
          )}
          {mine && (
            <MenuItem
              danger
              onSelect={() => {
                setMenuOpen(false);
                setConfirmDelete(true);
              }}
            >
              Delete <span aria-hidden="true">🗑</span>
            </MenuItem>
          )}
        </Menu>
      </div>

      <ReportDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        target={{ type: "map", id: mapId }}
        mapSlug={slug}
      />

      <Dialog open={newOpen} onClose={() => setNewOpen(false)} title="New collection">
        <form
          className="flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            setErr("");
            start(async () => {
              const r = await createCollectionAction({
                name: newName,
                private: newPrivate,
                saveMapId: mapId,
              });
              if (!r.ok || !r.data) return setErr(r.ok ? "Try again." : r.error);
              setCols((cs) => [
                ...cs,
                {
                  id: r.data!.id,
                  name: newName.trim(),
                  visibility: newPrivate ? "private" : "public",
                  isProfile: false,
                  has: true,
                },
              ]);
              setTarget(r.data.id);
              setNewOpen(false);
              setNewName("");
              toast(`Saved to ${newName.trim()}`);
            });
          }}
        >
          <h2 className="text-2xl font-bold">New collection</h2>
          <Input
            label="Name"
            maxLength={60}
            required
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <Toggle
            label="Make private"
            description="Only you and people you add can see it"
            checked={newPrivate}
            onChange={setNewPrivate}
          />
          {err && <Notice tone="error">{err}</Notice>}
          <Button type="submit" disabled={!newName.trim() || pending}>
            Create and save
          </Button>
        </form>
      </Dialog>

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete this map?">
        <div className="flex flex-col gap-4">
          <h2 className="text-2xl font-bold">Delete “{title}”?</h2>
          <p className="text-muted">
            It comes out of every collection and feed. This can&apos;t be undone.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="outline" onClick={() => setConfirmDelete(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await deleteMapAction(mapId);
                  if (!r.ok) return toast(r.error);
                  router.push("/home?deleted=1");
                })
              }
            >
              Delete
            </Button>
          </div>
        </div>
      </Dialog>
      <span className={cx("sr-only")} aria-live="polite">
        {saved ? "Saved" : ""}
      </span>
    </div>
  );
}

/** Clipboard only takes PNG, so re-draw JPEGs through a canvas. */
async function toPng(blob: Blob): Promise<Blob> {
  if (blob.type === "image/png") return blob;
  const bmp = await createImageBitmap(blob);
  const c = document.createElement("canvas");
  c.width = bmp.width;
  c.height = bmp.height;
  c.getContext("2d")!.drawImage(bmp, 0, 0);
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("png"))), "image/png"),
  );
}
