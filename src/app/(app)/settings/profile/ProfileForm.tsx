"use client";

import { HandleInput } from "@/components/ui/HandleInput";
import { prefixOf, withSuffix } from "@/lib/handles-shared";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Avatar, Button, Input, Notice, Textarea, Toggle, useToast } from "@/components/ui";
import { avatarAction, saveProfileAction } from "../actions";
import { parseProfileLink } from "@/lib/links-shared";

export function ProfileForm(p: {
  name: string;
  handle: string;
  bio: string;
  link: string;
  avatar: string | null;
  showLevel: boolean;
  handleLocked: string | null;
}) {
  const [name, setName] = useState(p.name);
  const [handle, setHandle] = useState(prefixOf(p.handle));
  const [bio, setBio] = useState(p.bio);
  const [link, setLink] = useState(p.link);
  const [linkTouched, setLinkTouched] = useState(false);
  const linkCheck = parseProfileLink(link);
  const linkErr = linkCheck.ok ? "" : linkCheck.error;
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <Avatar name={p.name || p.handle} src={p.avatar ?? undefined} size={72} />
        <div>
          <b className="block">Photo</b>
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => file.current?.click()}
          >
            Change
          </button>
          <input
            ref={file}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="sr-only"
            aria-label="Profile photo"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const fd = new FormData();
              fd.set("photo", f);
              start(async () => {
                const r = await avatarAction(fd);
                if (!r.ok) return setErr(r.error);
                toast("Photo updated");
                router.refresh();
              });
            }}
          />
        </div>
      </div>
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          setErr("");
          if (linkErr) return;
          start(async () => {
            const r = await saveProfileAction({
              displayName: name,
              // unchanged → send the current handle, so older handles without "mapfolk" stay
              handle: handle === prefixOf(p.handle) ? p.handle : withSuffix(handle),
              bio,
              linkUrl: link,
            });
            if (!r.ok) return setErr(r.error);
            toast("Profile saved");
            router.refresh();
          });
        }}
      >
        <Input label="Name" maxLength={50} value={name} onChange={(e) => setName(e.target.value)} />
        <HandleInput
          hint={
            p.handleLocked
              ? `Can change again on ${p.handleLocked}`
              : "You can change it once every 30 days"
          }
          value={handle}
          disabled={!!p.handleLocked}
          onChange={setHandle}
        />
        <Textarea
          label="Bio"
          maxLength={160}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
        />
        <Input
          label="Link"
          type="url"
          inputMode="url"
          autoComplete="url"
          placeholder="yoursite.com"
          value={link}
          error={linkTouched || link === p.link ? linkErr : undefined}
          onChange={(e) => setLink(e.target.value)}
          onBlur={() => setLinkTouched(true)}
        />
        {err && <Notice tone="error">{err}</Notice>}
        <Button
          type="submit"
          disabled={pending || !!linkErr}
          className="self-start"
          onClick={() => setLinkTouched(true)}
        >
          Save profile
        </Button>
      </form>
      <Toggle
        label="Show karma level on my profile"
        description="Others see your level, not the number"
        checked={p.showLevel}
        onChange={(v) =>
          start(async () => {
            const r = await saveProfileAction({ showLevel: v });
            if (!r.ok) return setErr(r.error);
            router.refresh();
          })
        }
      />
    </div>
  );
}
