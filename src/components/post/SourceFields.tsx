"use client";

import { Input, Select, Textarea } from "@/components/ui";
import { cx } from "@/components/ui/cx";

export type SourceDraft = {
  origin: "found" | "made";
  sourceUrl: string;
  maker: string;
  license: string;
  attest: boolean;
  dataUsed: string;
};

export const emptySource = (link?: string): SourceDraft => ({
  origin: "found",
  sourceUrl: link ?? "",
  maker: "",
  license: "public_domain",
  attest: false,
  dataUsed: "",
});

/** Same rules as the server's validateDetails, so Post greys out until they hold. */
export function sourceComplete(s: SourceDraft): boolean {
  if (s.origin === "made") return s.attest;
  return (
    /^https?:\/\/\S+\.\S+/.test(s.sourceUrl.trim()) && s.maker.trim().length > 0 && !!s.license
  );
}

/** Add source (screen 11): "I found it" needs link + maker + licence; "I made it" needs the rights tick. */
export function SourceFields({
  value,
  onChange,
}: {
  value: SourceDraft;
  onChange: (s: SourceDraft) => void;
}) {
  const set = (p: Partial<SourceDraft>) => onChange({ ...value, ...p });
  return (
    <div className="flex flex-col gap-4">
      <div
        role="radiogroup"
        aria-label="Where it came from"
        className="grid grid-cols-2 gap-2 rounded-full bg-paper p-1"
      >
        {(["found", "made"] as const).map((o) => (
          <button
            key={o}
            type="button"
            role="radio"
            aria-checked={value.origin === o}
            onClick={() =>
              set({ origin: o, license: o === "made" ? "all_rights" : "public_domain" })
            }
            className={cx(
              "h-11 rounded-full font-semibold",
              value.origin === o ? "bg-ink text-white" : "",
            )}
          >
            {o === "found" ? "I found it" : "I made it"}
          </button>
        ))}
      </div>
      {value.origin === "found" ? (
        <>
          <Input
            label="Where it came from (link)"
            type="url"
            placeholder="https://"
            value={value.sourceUrl}
            onChange={(e) => set({ sourceUrl: e.target.value })}
          />
          <Input
            label="Original maker"
            maxLength={200}
            value={value.maker}
            onChange={(e) => set({ maker: e.target.value })}
          />
          <Select
            label="Licence"
            value={value.license}
            onChange={(e) => set({ license: e.target.value })}
          >
            <option value="public_domain">Public domain</option>
            <option value="cc_by">CC BY</option>
            <option value="cc_by_nc">CC BY-NC</option>
            <option value="all_rights">All rights reserved (sharing with permission)</option>
            <option value="unknown">I don&apos;t know</option>
          </Select>
          <p className="text-sm text-muted">
            The link shows on the map page and in exports. &quot;I don&apos;t know&quot; posts are
            allowed but marked &quot;licence unknown&quot;.
          </p>
        </>
      ) : (
        <>
          <Textarea
            label="Data I used (optional)"
            maxLength={300}
            value={value.dataUsed}
            onChange={(e) => set({ dataUsed: e.target.value })}
          />
          <Select
            label="How others may use it"
            value={value.license}
            onChange={(e) => set({ license: e.target.value })}
          >
            <option value="all_rights">All rights reserved</option>
            <option value="cc_by">CC BY</option>
            <option value="cc_by_nc">CC BY-NC</option>
            <option value="public_domain">Public domain</option>
          </Select>
          <label className="flex items-start gap-3 rounded-2xl bg-paper p-4">
            <input
              type="checkbox"
              checked={value.attest}
              onChange={(e) => set({ attest: e.target.checked })}
              className="mt-1 size-5 accent-ink"
            />
            <span className="text-[15px]">
              I made this map, or I hold the rights to share it. If a copyright claim is made, I am
              responsible for it, not Graticule.
            </span>
          </label>
        </>
      )}
    </div>
  );
}
