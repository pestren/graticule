"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui";
import { modAction, takedownDone } from "./actions";

export function ModButtons({ kind, id }: { kind: "held" | "report" | "takedown"; id: string }) {
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) =>
    start(async () => {
      const r = await fn();
      setMsg(r.ok ? done : (r.error ?? "Failed"));
      // a removed map moves to "Removed — tell the poster"
      if (r.ok) router.refresh();
    });
  if (msg) return <span className="text-sm font-semibold">{msg}</span>;
  return (
    <div className="flex flex-wrap gap-2">
      {kind === "held" && (
        <>
          <Button
            size="sm"
            disabled={pending}
            onClick={() => run(() => modAction("approve", { type: "map", id }), "Approved")}
          >
            Approve
          </Button>
          <Button
            size="sm"
            variant="danger"
            disabled={pending}
            onClick={() => run(() => modAction("reject", { type: "map", id }), "Rejected")}
          >
            Reject
          </Button>
        </>
      )}
      {kind === "report" && (
        <>
          <Button
            size="sm"
            variant="danger"
            disabled={pending}
            onClick={() => run(() => modAction("remove", { type: "map", id }), "Removed")}
          >
            Remove map
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => modAction("dismiss", { type: "map", id }), "Dismissed")}
          >
            Dismiss
          </Button>
        </>
      )}
      {kind === "takedown" && (
        <>
          <Button
            size="sm"
            disabled={pending}
            onClick={() => run(() => takedownDone(id, "actioned"), "Marked done")}
          >
            Done
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() => run(() => takedownDone(id, "dismissed"), "Dismissed")}
          >
            Dismiss
          </Button>
        </>
      )}
    </div>
  );
}
