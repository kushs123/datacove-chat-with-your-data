"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, History, RotateCcw, Save } from "lucide-react";

import { cn } from "@/lib/utils";
import type { Room, RoomConfig, RoomVersion } from "@/lib/mock";
import { seedVersions } from "@/lib/mock";
import { draftSystemPrompt, draftUserPrompt } from "@/lib/prompts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { PromptField } from "@/components/prompt-field";
import { connectorMeta, tint } from "@/components/source-meta";

const label = (v: number) => (v === 0 ? "v0" : `v${v}`);

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className="text-sm font-semibold">{children}</h3>;
}

export function RoomSettings({ room }: { room: Room }) {
  const [versions, setVersions] = useState<RoomVersion[]>(() =>
    seedVersions(room)
  );
  // Which saved version the working copy was loaded from.
  const [baseVersion, setBaseVersion] = useState(
    () => versions[versions.length - 1].version
  );

  const base =
    versions.find((v) => v.version === baseVersion) ?? versions[0];
  const [config, setConfig] = useState<RoomConfig>(base.config);
  const [note, setNote] = useState("");
  const [generating, setGenerating] = useState<"system" | "user" | null>(null);

  const dirty = JSON.stringify(config) !== JSON.stringify(base.config);
  const nextVersion = Math.max(...versions.map((v) => v.version)) + 1;

  function set<K extends keyof RoomConfig>(key: K, value: RoomConfig[K]) {
    setConfig((c) => ({ ...c, [key]: value }));
  }

  function generate(which: "system" | "user") {
    setGenerating(which);
    const labels = room.sources.map((s) => s.name);
    setTimeout(() => {
      if (which === "system")
        set("systemPrompt", draftSystemPrompt(config.name, room.tableCount, labels));
      else set("userPrompt", draftUserPrompt(config.name));
      setGenerating(null);
    }, 900);
  }

  function save() {
    const saved: RoomVersion = {
      version: nextVersion,
      savedAt: "just now",
      author: "Kushagra Singh",
      note: note.trim() || "Updated room configuration",
      status: "published",
      config,
    };
    setVersions((vs) => [...vs, saved]);
    setBaseVersion(nextVersion);
    setNote("");
  }

  function restore(v: RoomVersion) {
    setConfig(v.config);
    setBaseVersion(v.version);
    setNote("");
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b px-6">
        <Link
          href={`/rooms/${room.id}`}
          className="text-muted-foreground transition-colors hover:text-foreground"
          aria-label="Back to room"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <h1 className="text-sm font-medium">{room.name} · Settings</h1>
        <Badge variant={baseVersion === 0 ? "muted" : "secondary"}>
          Editing {label(baseVersion)}
          {baseVersion === 0 && " · draft"}
        </Badge>
        {dirty && (
          <span className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
            <span className="size-1.5 rounded-full bg-amber-500" />
            Unsaved changes
          </span>
        )}
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl space-y-8 px-6 py-8">
          {/* Details */}
          <section className="space-y-4">
            <SectionTitle>Details</SectionTitle>
            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Room name
              </label>
              <Input
                value={config.name}
                onChange={(e) => set("name", e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium">
                Description
              </label>
              <Textarea
                value={config.description}
                onChange={(e) => set("description", e.target.value)}
              />
            </div>
          </section>

          {/* Prompts */}
          <section className="space-y-4">
            <SectionTitle>Query agent prompts</SectionTitle>
            <PromptField
              label="System prompt"
              help="Persistent instructions applied to every answer in this room."
              placeholder="You are the analytics assistant for this data room…"
              rows={7}
              value={config.systemPrompt}
              onChange={(v) => set("systemPrompt", v)}
              onGenerate={() => generate("system")}
              generating={generating === "system"}
            />
            <PromptField
              label="User prompt"
              help="A default starter question shown when users open the room."
              placeholder="e.g. Show revenue for the last quarter by month…"
              rows={3}
              value={config.userPrompt}
              onChange={(v) => set("userPrompt", v)}
              onGenerate={() => generate("user")}
              generating={generating === "user"}
            />
          </section>

          {/* Sources (read-only summary) */}
          <section className="space-y-3">
            <SectionTitle>Sources</SectionTitle>
            <div className="grid gap-2 sm:grid-cols-2">
              {room.sources.map((s) => {
                const { Icon, label: kindLabel, color } = connectorMeta[s.kind];
                return (
                  <div
                    key={s.id}
                    className="flex items-center gap-3 rounded-lg border p-2.5"
                  >
                    <span
                      className="flex size-8 items-center justify-center rounded-md"
                      style={{ backgroundColor: tint(color, 0.12), color }}
                    >
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{s.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {kindLabel} · {s.tables} tables
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">
              Editing connected sources and imported tables is coming soon.
            </p>
          </section>

          {/* Version history */}
          <section className="space-y-3">
            <SectionTitle>
              <span className="flex items-center gap-2">
                <History className="size-4" /> Version history
              </span>
            </SectionTitle>
            <ul className="overflow-hidden rounded-lg border">
              {[...versions].reverse().map((v) => {
                const loaded = v.version === baseVersion;
                return (
                  <li
                    key={v.version}
                    className={cn(
                      "flex items-center gap-3 border-b p-3 last:border-b-0",
                      loaded && "bg-accent/40"
                    )}
                  >
                    <Badge variant={v.status === "draft" ? "muted" : "secondary"}>
                      {label(v.version)}
                    </Badge>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{v.note}</p>
                      <p className="text-xs text-muted-foreground">
                        {v.author} · {v.savedAt}
                        {v.status === "draft" && " · draft"}
                      </p>
                    </div>
                    {loaded ? (
                      <span className="text-xs text-muted-foreground">
                        loaded
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => restore(v)}
                      >
                        <RotateCcw /> Restore
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>

      {/* Save bar */}
      <footer className="flex shrink-0 items-center gap-3 border-t bg-background px-6 py-3">
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Describe your changes (optional)…"
          className="flex-1"
          disabled={!dirty}
        />
        <span className="text-xs text-muted-foreground">
          {dirty ? `Saves as ${label(nextVersion)}` : "No changes to save"}
        </span>
        <Button disabled={!dirty} onClick={save}>
          <Save /> Save new version
        </Button>
      </footer>
    </div>
  );
}
