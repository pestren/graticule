"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { editMapAction } from "@/app/actions/social";
import { TopicPicker } from "@/components/post/TopicPicker";
import { SourceFields, sourceComplete, type SourceDraft } from "@/components/post/SourceFields";
import { Button, Input, Notice, Select, Textarea } from "@/components/ui";
import { MAP_TYPE_LABELS } from "@/lib/map-types";

export function EditForm(p: {
  mapId: string;
  slug: string;
  title: string;
  description: string;
  type: string;
  topics: string[];
  aiAssisted: boolean;
  source: SourceDraft;
}) {
  const [title, setTitle] = useState(p.title);
  const [desc, setDesc] = useState(p.description);
  const [type, setType] = useState(p.type);
  const [topics, setTopics] = useState(p.topics);
  const [source, setSource] = useState(p.source);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const links = (desc.match(/https?:\/\//g) ?? []).length;
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await editMapAction(p.mapId, p.slug, {
            title,
            description: desc,
            type,
            topics,
            aiAssisted: p.aiAssisted,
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
          });
          if (!r.ok) return setErr(r.error);
          router.push(`/m/${p.slug}`);
        });
      }}
    >
      <Input
        label="Title"
        maxLength={80}
        required
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <Textarea
        label="Description"
        maxLength={500}
        value={desc}
        onChange={(e) => setDesc(e.target.value)}
        error={links > 1 ? "One link per post." : undefined}
      />
      <Select label="Type" value={type} onChange={(e) => setType(e.target.value)}>
        {Object.entries(MAP_TYPE_LABELS).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </Select>
      <TopicPicker value={topics} onChange={setTopics} title={title} description={desc} />
      <h2 className="mt-2 text-lg font-bold">Source</h2>
      <SourceFields value={source} onChange={setSource} />
      {err && <Notice tone="error">{err}</Notice>}
      <Button
        type="submit"
        disabled={pending || !sourceComplete(source) || !title.trim() || links > 1}
      >
        Save changes
      </Button>
    </form>
  );
}
