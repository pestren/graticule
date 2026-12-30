"use client";

import { useState } from "react";
import {
  Avatar,
  Button,
  Chip,
  Dialog,
  IconButton,
  Input,
  Menu,
  MenuItem,
  Notice,
  Select,
  Textarea,
  Toggle,
  Tooltip,
  useToast,
} from "@/components/ui";

export function Demo() {
  const [priv, setPriv] = useState(false);
  const [menu, setMenu] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [chip, setChip] = useState("Historic");
  const toast = useToast();
  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-wrap items-center gap-3">
        <Button>Join Graticule for free</Button>
        <Button variant="outline">Follow</Button>
        <Button variant="ghost">Cancel</Button>
        <Button variant="danger">Send report</Button>
        <Button disabled>Post · add a source first</Button>
        <Button size="sm" variant="outline">
          Small
        </Button>
        <IconButton label="Like">♡</IconButton>
      </section>
      <section className="flex flex-wrap gap-2">
        {["Featured", "Historic", "Orbit", "Planet", "Artisanal"].map((c) => (
          <Chip key={c} selected={chip === c} onClick={() => setChip(c)}>
            {c}
          </Chip>
        ))}
      </section>
      <section className="grid max-w-xl gap-4">
        <Input label="Title" maxLength={80} defaultValue="Milpitas quadrangle, 1961" />
        <Input label="Username" defaultValue="mapfolk" error="That username is taken" />
        <Textarea
          label="Description"
          maxLength={500}
          placeholder="What's on it, and why it matters"
        />
        <Select label="Type" defaultValue="historic">
          <option value="historic">Historic</option>
          <option value="orbit">Orbit</option>
        </Select>
        <Toggle
          label="Make private"
          description="Only you and people you add can see it"
          checked={priv}
          onChange={setPriv}
        />
      </section>
      <section className="flex flex-wrap items-start gap-6">
        <Avatar name="mapfolk" />
        <Avatar name="usgs" color="#3E5C46" size={64} />
        <div className="w-80">
          <Tooltip tip="Not enough karma to post yet. Posting opens at 100." side="top">
            <Button
              variant="outline"
              aria-disabled="true"
              className="cursor-not-allowed opacity-50"
            >
              Map post
            </Button>
          </Tooltip>
        </div>
      </section>
      <section className="flex max-w-xl flex-col gap-2">
        <Notice tone="error">One map per post. Pick one of the two.</Notice>
        <Notice tone="ok">Posted. It&apos;s public now.</Notice>
        <Notice>Reports are private.</Notice>
      </section>
      <section className="relative flex gap-3">
        <Button variant="outline" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          ⋯ Menu
        </Button>
        <Menu
          open={menu}
          onClose={() => setMenu(false)}
          label="Map actions"
          className="top-14 left-0 w-72"
        >
          <MenuItem onSelect={() => setMenu(false)}>Download</MenuItem>
          <MenuItem disabled>Import collection · soon</MenuItem>
          <MenuItem danger onSelect={() => setMenu(false)}>
            Report
          </MenuItem>
        </Menu>
        <Button variant="outline" onClick={() => setDialog(true)}>
          Open dialog
        </Button>
        <Button variant="outline" onClick={() => toast("Saved to Bay Area 1961")}>
          Toast
        </Button>
        <Dialog open={dialog} onClose={() => setDialog(false)} title="New collection">
          <div className="flex flex-col gap-5">
            <p className="text-faint">New collection</p>
            <Toggle label="Make private" checked={priv} onChange={setPriv} />
            <Button onClick={() => setDialog(false)}>Create collection</Button>
          </div>
        </Dialog>
      </section>
    </div>
  );
}
