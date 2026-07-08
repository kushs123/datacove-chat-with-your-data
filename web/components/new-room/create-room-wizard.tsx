"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  CircleAlert,
  ExternalLink,
  FileText,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Table2,
  Upload,
  Waves,
  X,
} from "lucide-react";

import * as XLSX from "xlsx";

import { cn } from "@/lib/utils";
import type { ConnectorKind, DiscoveredTable } from "@/lib/mock";
import { catalogByKind, formatCount } from "@/lib/mock";
import { api, type ApiTable } from "@/lib/api";
import {
  connectorForms,
  connectorOrder,
  defaultValues,
  visibleFields,
  type ConnectorField,
} from "@/lib/connectors";
import { draftSystemPrompt, draftUserPrompt } from "@/lib/prompts";
import { connectorMeta, tint } from "@/components/source-meta";
import { PromptField } from "@/components/prompt-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type FieldValues = Record<string, string | boolean>;

/** An uploaded file parsed into the tables it contains. */
interface UploadedFile {
  name: string;
  tables: DiscoveredTable[];
}

/** A source the user has connected and will import tables from. */
interface ConnectedSource {
  id: string;
  kind: ConnectorKind;
  host: string;
  files?: UploadedFile[];
  tables?: DiscoveredTable[];   // real tables from a live backend connection
  connectionId?: string;        // in-memory on the API; absent => reconnect needed
}

/** Real tables for uploaded sources; mock catalog for everything else. */
function tablesForSource(src: ConnectedSource): DiscoveredTable[] {
  if (src.tables) return src.tables;
  if (src.files) return src.files.flatMap((f) => f.tables);
  return catalogByKind[src.kind];
}

function fromApiTable(t: ApiTable): DiscoveredTable {
  return { schema: t.schema, name: t.name, rows: t.rows, columns: t.columns,
           recommended: t.recommended };
}

/** Merge newly parsed files into a list, skipping duplicate file names. */
function mergeFiles(
  current: UploadedFile[],
  added: UploadedFile[]
): UploadedFile[] {
  const merged = [...current];
  for (const f of added) {
    if (!merged.some((m) => m.name === f.name)) merged.push(f);
  }
  return merged;
}

/** Safe SQL-ish table name from a file name. */
function tableName(fileName: string): string {
  return fileName
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Parse an upload client-side: a CSV becomes one table; every sheet of an
 * Excel workbook becomes its own table.
 */
async function parseUpload(file: File): Promise<UploadedFile> {
  try {
    if (/\.(xlsx|xls)$/i.test(file.name)) {
      const wb = XLSX.read(await file.arrayBuffer());
      const tables = wb.SheetNames.map((sheet) => {
        const range = XLSX.utils.decode_range(
          wb.Sheets[sheet]["!ref"] ?? "A1:A1"
        );
        return {
          schema: tableName(file.name),
          name: tableName(sheet),
          rows: range.e.r, // first row is the header
          columns: range.e.c + 1,
          recommended: true,
        };
      });
      return { name: file.name, tables };
    }
    const lines = (await file.text())
      .split(/\r?\n/)
      .filter((l) => l.trim() !== "");
    return {
      name: file.name,
      tables: [
        {
          schema: "uploads",
          name: tableName(file.name),
          rows: Math.max(lines.length - 1, 0),
          columns: (lines[0] ?? "").split(",").length,
          recommended: true,
        },
      ],
    };
  } catch {
    // Unreadable file — keep it listed so the user sees it was received.
    return {
      name: file.name,
      tables: [
        {
          schema: "uploads",
          name: tableName(file.name),
          rows: 0,
          columns: 0,
          recommended: true,
        },
      ],
    };
  }
}

type Step =
  | "details"
  | "connect"
  | "select"
  | "onboarding"
  | "confirm"
  | "prompt"
  | "ready";
const STEPS: { key: Step; label: string }[] = [
  { key: "details", label: "Name" },
  { key: "connect", label: "Sources" },
  { key: "select", label: "Tables" },
  { key: "onboarding", label: "Build" },
  { key: "confirm", label: "Confirm" },
  { key: "prompt", label: "Prompt" },
];

/** Unique selection key for a table within a specific connected source. */
const selKey = (sourceId: string, t: DiscoveredTable) =>
  `${sourceId}::${t.schema}.${t.name}`;

/** Best-effort display host from a connector's entered values. */
function deriveHost(kind: ConnectorKind, v: FieldValues): string {
  if (kind === "csv") return "uploaded files";
  const candidate =
    v.host || v.server || v.server_hostname || v.account || v.url || v.uri;
  return (candidate as string) || connectorMeta[kind].label;
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <label className="mb-1.5 block text-sm font-medium">{children}</label>
  );
}

export function CreateRoomWizard() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("details");

  // step 1
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  // step 2 — connected sources + the "add a source" sub-flow
  const [sources, setSources] = useState<ConnectedSource[]>([]);
  const [adding, setAdding] = useState(true);
  const [kind, setKind] = useState<ConnectorKind | null>(null);
  const [values, setValues] = useState<FieldValues>({});
  const [tested, setTested] = useState(false);
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [liveKinds, setLiveKinds] = useState<Set<string>>(new Set());
  const [testing, setTesting] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);
  const [liveResult, setLiveResult] = useState<{
    connectionId: string;
    tables: DiscoveredTable[];
  } | null>(null);

  useEffect(() => {
    api
      .getConnectors()
      .then((cs) => setLiveKinds(new Set(cs.filter((c) => c.live).map((c) => c.kind))))
      .catch(() => setLiveKinds(new Set())); // API down => everything stays mock
  }, []);

  // step 3 — tables picked across all sources
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // step 5
  const [resolved, setResolved] = useState<Record<string, string>>({});
  // step 6 — prompt setup
  const [systemPrompt, setSystemPrompt] = useState("");
  const [userPrompt, setUserPrompt] = useState("");
  const [generating, setGenerating] = useState<"system" | "user" | null>(null);

  const testSeq = useRef(0);

  const activeIndex = STEPS.findIndex((s) => s.key === step);

  // Each source type can be connected once per room — connected kinds leave
  // the picker (CSV gains files via its card's "Add files" instead).
  const pickerKinds = connectorOrder.filter(
    (k) => !sources.some((s) => s.kind === k)
  );

  function selectKind(k: ConnectorKind) {
    testSeq.current++;
    setKind(k);
    setValues(defaultValues(connectorForms[k]));
    setTested(false);
    setTesting(false);
    setTestError(null);
    setLiveResult(null);
    setFiles([]);
  }

  async function pickFiles(picked: File[]) {
    if (picked.length === 0) return; // user canceled the browse dialog
    const parsed = await Promise.all(picked.map(parseUpload));
    setFiles((f) => mergeFiles(f, parsed));
    setTested(true);
  }

  function removeFile(name: string) {
    const next = files.filter((f) => f.name !== name);
    setFiles(next);
    if (next.length === 0) setTested(false);
  }

  function setField(fieldName: string, value: string | boolean) {
    testSeq.current++;
    setValues((v) => ({ ...v, [fieldName]: value }));
    setTested(false); // any edit invalidates a prior successful test
    setTesting(false);
    setTestError(null);
    setLiveResult(null);
  }

  const canTest =
    kind !== null &&
    (connectorForms[kind].upload ||
      visibleFields(connectorForms[kind], values).every(
        (f) =>
          f.optional ||
          f.type === "toggle" ||
          String(values[f.name] ?? "").trim() !== ""
      ));

  async function runTest() {
    if (!kind) return;
    if (!liveKinds.has(kind)) {
      setTested(true); // mock path, unchanged behavior
      return;
    }
    const seq = ++testSeq.current;
    setTesting(true);
    setTestError(null);
    setLiveResult(null);
    try {
      const res = await api.listConnectorTables(kind, values);
      if (seq !== testSeq.current) return; // superseded: user switched kind / edited fields
      setLiveResult({
        connectionId: res.connection_id,
        tables: res.tables.map(fromApiTable),
      });
      setTested(true);
    } catch (e) {
      if (seq !== testSeq.current) return;
      setTestError(e instanceof Error ? e.message : String(e));
    } finally {
      if (seq === testSeq.current) setTesting(false);
    }
  }

  function addSource() {
    if (!kind) return;
    const isUpload = kind === "csv" && files.length > 0;
    setSources((s) => [
      ...s,
      {
        id: crypto.randomUUID(),
        kind,
        host: isUpload
          ? files.map((f) => f.name).join(", ")
          : deriveHost(kind, values),
        files: isUpload ? files : undefined,
        tables: liveResult?.tables,
        connectionId: liveResult?.connectionId,
      },
    ]);
    setKind(null);
    setValues({});
    setTested(false);
    setTestError(null);
    setLiveResult(null);
    setFiles([]);
    setAdding(false);
  }

  // Append more uploaded files to an already-connected CSV source.
  async function addFilesToSource(id: string, picked: File[]) {
    if (picked.length === 0) return;
    const parsed = await Promise.all(picked.map(parseUpload));
    setSources((s) =>
      s.map((src) => {
        if (src.id !== id) return src;
        const merged = mergeFiles(src.files ?? [], parsed);
        return {
          ...src,
          files: merged,
          host: merged.map((f) => f.name).join(", "),
        };
      })
    );
  }

  function removeSource(id: string) {
    setSources((s) => s.filter((x) => x.id !== id));
  }

  // Entering the Tables step pre-selects each source's recommended tables.
  function goToTables() {
    const next = new Set<string>();
    for (const src of sources) {
      for (const t of tablesForSource(src)) {
        if (t.recommended) next.add(selKey(src.id, t));
      }
    }
    setSelected(next);
    setStep("select");
  }

  // Confirm items: the base two, plus a cross-source link when ≥2 sources.
  const ambiguities = buildAmbiguities(sources);

  // "Generate with AI" — simulated; drafts from the room name + semantic layer.
  function generate(which: "system" | "user") {
    setGenerating(which);
    const labels = [...new Set(sources.map((s) => connectorMeta[s.kind].label))];
    setTimeout(() => {
      if (which === "system") {
        setSystemPrompt(draftSystemPrompt(name, selected.size, labels));
      } else {
        setUserPrompt(draftUserPrompt(name));
      }
      setGenerating(null);
    }, 900);
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col px-6 py-10">
      {/* Stepper */}
      <ol className="mb-8 flex items-center gap-2">
        {STEPS.map((s, i) => {
          const done = i < activeIndex || step === "ready";
          const current = i === activeIndex && step !== "ready";
          return (
            <li key={s.key} className="flex flex-1 items-center gap-2">
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium",
                  done && "bg-emerald-500 text-white",
                  current && "bg-primary text-primary-foreground",
                  !done && !current && "border text-muted-foreground"
                )}
              >
                {done ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span
                className={cn(
                  "text-sm",
                  current ? "font-medium" : "text-muted-foreground"
                )}
              >
                {s.label}
              </span>
              {i < STEPS.length - 1 && (
                <span className="ml-1 h-px flex-1 bg-border" />
              )}
            </li>
          );
        })}
      </ol>

      {/* ── Step 1: details ── */}
      {step === "details" && (
        <section className="space-y-5">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              Name your data room
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              A room is an isolated workspace — its data, semantic layer, and
              chats never mix with any other room.
            </p>
          </div>
          <div>
            <Label>Room name</Label>
            <Input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Acme — Revenue"
            />
          </div>
          <div>
            <Label>Description (optional)</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What lives in this room and who uses it?"
            />
          </div>
          <div className="flex justify-end">
            <Button disabled={!name.trim()} onClick={() => setStep("connect")}>
              Continue <ArrowRight />
            </Button>
          </div>
        </section>
      )}

      {/* ── Step 2: connect sources (multi) ── */}
      {step === "connect" && (
        <section className="space-y-5">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              Connect your sources
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Add one or more warehouses. You&apos;ll import tables from each —
              questions can then span everything in the room.
            </p>
          </div>

          {/* connected sources */}
          {sources.length > 0 && (
            <ul className="space-y-2">
              {sources.map((src) => {
                const { Icon, label, color } = connectorMeta[src.kind];
                return (
                  <li
                    key={src.id}
                    className="flex items-center gap-3 rounded-lg border p-3"
                  >
                    <span
                      className="flex size-9 items-center justify-center rounded-lg"
                      style={{ backgroundColor: tint(color, 0.12), color }}
                    >
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{label}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {src.host}
                      </p>
                    </div>
                    {src.kind === "csv" && (
                      <label className="flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-accent">
                        <Upload className="size-3.5" /> Add files
                        <input
                          type="file"
                          multiple
                          accept=".csv,.xlsx,.xls"
                          className="hidden"
                          onChange={(e) => {
                            void addFilesToSource(
                              src.id,
                              Array.from(e.target.files ?? [])
                            );
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="size-1.5 rounded-full bg-emerald-500" />
                      {tablesForSource(src).length} tables
                    </span>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      aria-label="Remove source"
                      onClick={() => removeSource(src.id)}
                    >
                      <X className="size-4" />
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}

          {/* add-a-source panel */}
          {adding ? (
            <AddSourcePanel
              kinds={pickerKinds}
              kind={kind}
              values={values}
              tested={tested}
              canTest={canTest}
              testing={testing}
              testError={testError}
              files={files}
              onFiles={pickFiles}
              onRemoveFile={removeFile}
              onPick={selectKind}
              onChange={setField}
              onTest={runTest}
              onAdd={addSource}
              onCancel={
                sources.length > 0
                  ? () => {
                      setAdding(false);
                      setKind(null);
                    }
                  : undefined
              }
            />
          ) : (
            <button
              onClick={() => setAdding(true)}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed py-3 text-sm font-medium text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
            >
              <Plus className="size-4" /> Add another source
            </button>
          )}

          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep("details")}>
              <ArrowLeft /> Back
            </Button>
            <Button disabled={sources.length === 0} onClick={goToTables}>
              View tables <ArrowRight />
            </Button>
          </div>
        </section>
      )}

      {/* ── Step 3: pick tables across sources ── */}
      {step === "select" && (
        <section className="space-y-5">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              Choose the tables to include
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Tables are grouped by source. The semantic layer is built only
              from what you select — across every connected warehouse.
            </p>
          </div>

          <TableSelector
            sources={sources}
            selected={selected}
            setSelected={setSelected}
          />

          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep("connect")}>
              <ArrowLeft /> Back
            </Button>
            <Button
              disabled={selected.size === 0}
              onClick={() => setStep("onboarding")}
            >
              Build semantic layer <Sparkles />
            </Button>
          </div>
        </section>
      )}

      {/* ── Step 4: onboarding agent ── */}
      {step === "onboarding" && (
        <OnboardingRun
          tableCount={selected.size}
          sourceCount={sources.length}
          onDone={() => setStep("confirm")}
        />
      )}

      {/* ── Step 5: confirm ── */}
      {step === "confirm" && (
        <section className="space-y-5">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              Confirm what the agent couldn&apos;t derive
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Everything below was built automatically. These few items need a
              human — your answers are remembered for every future query.
            </p>
          </div>

          <div className="space-y-3">
            {ambiguities.map((a) => {
              const answer = resolved[a.id];
              return (
                <div key={a.id} className="rounded-lg border p-4">
                  <div className="flex items-start gap-2">
                    {a.crossSource ? (
                      <Waves className="mt-0.5 size-4 shrink-0 text-blue-500" />
                    ) : (
                      <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-500" />
                    )}
                    <div className="flex-1">
                      <p className="text-sm font-medium">{a.question}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {a.hint}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 pl-6">
                    {a.options.map((opt) => (
                      <Button
                        key={opt}
                        size="sm"
                        variant={answer === opt ? "default" : "outline"}
                        onClick={() =>
                          setResolved((r) => ({ ...r, [a.id]: opt }))
                        }
                      >
                        {answer === opt && <Check />}
                        {opt}
                      </Button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep("select")}>
              <ArrowLeft /> Back
            </Button>
            <Button
              disabled={Object.keys(resolved).length < ambiguities.length}
              onClick={() => setStep("prompt")}
            >
              Continue <ArrowRight />
            </Button>
          </div>
        </section>
      )}

      {/* ── Step 6: prompt setup ── */}
      {step === "prompt" && (
        <section className="space-y-6">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">
              Set up the room&apos;s prompts
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Shape how the query agent behaves. Generate a draft from your
              semantic layer, or write your own — both are optional and editable
              later.
            </p>
          </div>

          <PromptField
            label="System prompt"
            help="Persistent instructions applied to every answer — business rules, tone, guardrails."
            placeholder="You are the analytics assistant for this data room…"
            rows={7}
            value={systemPrompt}
            onChange={setSystemPrompt}
            onGenerate={() => generate("system")}
            generating={generating === "system"}
          />

          <PromptField
            label="User prompt"
            help="A default starter question shown to users when they open the room."
            placeholder="e.g. Show revenue for the last quarter by month…"
            rows={3}
            value={userPrompt}
            onChange={setUserPrompt}
            onGenerate={() => generate("user")}
            generating={generating === "user"}
          />

          <div className="flex justify-between">
            <Button variant="ghost" onClick={() => setStep("confirm")}>
              <ArrowLeft /> Back
            </Button>
            <Button onClick={() => setStep("ready")}>
              Finish setup <ArrowRight />
            </Button>
          </div>
        </section>
      )}

      {/* ── Step 7: ready ── */}
      {step === "ready" && (
        <section className="flex flex-col items-center py-10 text-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
            <Check className="size-7" />
          </div>
          <h2 className="mt-4 text-xl font-semibold tracking-tight">
            {name || "Your room"} is ready
          </h2>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">
            A unified semantic layer spans {selected.size} tables across{" "}
            {sources.length} {sources.length === 1 ? "source" : "sources"}. Ask
            questions in plain English.
          </p>
          <div className="mt-6 flex gap-2">
            <Button variant="outline" onClick={() => router.push("/")}>
              Back to rooms
            </Button>
            <Button onClick={() => router.push("/rooms/acme-sales")}>
              <Waves /> Enter room
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────
// Confirm-step ambiguities
// ────────────────────────────────────────────────────────────────────────
type Ambiguity = {
  id: string;
  question: string;
  hint: string;
  options: string[];
  crossSource?: boolean;
};

function buildAmbiguities(sources: ConnectedSource[]): Ambiguity[] {
  const items: Ambiguity[] = [];

  // The moat: when ≥2 sources, reconcile the same entity across warehouses.
  if (sources.length >= 2) {
    const a = connectorMeta[sources[0].kind].label;
    const b = connectorMeta[sources[1].kind].label;
    items.push({
      id: "link-entities",
      question: `Are customers in ${a} the same entity as users in ${b}?`,
      hint: "Matched on email — 97% overlap. Linking lets questions join across sources.",
      options: ["Yes, link them", "Keep separate"],
      crossSource: true,
    });
  }

  items.push(
    {
      id: "join-lineitems",
      question: "Is line_items.order_ref a join to orders.order_id?",
      hint: "Names differ, but 99.8% of values match. The agent thinks yes.",
      options: ["Yes, it's a join", "Not a join"],
    },
    {
      id: "kpi-churn",
      question: "Which subscription status counts as churned?",
      hint: "Found: active, paused, canceled, expired.",
      options: ["canceled", "canceled + expired"],
    }
  );

  return items;
}


// ────────────────────────────────────────────────────────────────────────
// Onboarding run (simulated agent)
// ────────────────────────────────────────────────────────────────────────
const agentSteps = (tableCount: number, sourceCount: number) => [
  {
    label: "Introspecting schema",
    detail: `${tableCount} tables across ${sourceCount} ${
      sourceCount === 1 ? "source" : "sources"
    }`,
  },
  { label: "Profiling columns", detail: "types, distributions, PII flags" },
  ...(sourceCount >= 2
    ? [
        {
          label: "Reconciling entities across sources",
          detail: "matching keys between warehouses",
        },
      ]
    : []),
  { label: "Detecting join relationships", detail: "candidate joins found" },
  { label: "Proposing KPIs", detail: "metrics drafted" },
];

function OnboardingRun({
  tableCount,
  sourceCount,
  onDone,
}: {
  tableCount: number;
  sourceCount: number;
  onDone: () => void;
}) {
  const steps = agentSteps(tableCount, sourceCount);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (active >= steps.length) {
      const t = setTimeout(onDone, 700);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setActive((a) => a + 1), 1100);
    return () => clearTimeout(t);
  }, [active, onDone, steps.length]);

  return (
    <section className="space-y-5">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          <Sparkles className="size-5 text-blue-500" /> Building the semantic
          layer
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The onboarding agent is reading your data. This usually takes a
          moment.
        </p>
      </div>

      <ol className="space-y-2">
        {steps.map((s, i) => {
          const done = i < active;
          const running = i === active;
          return (
            <li
              key={s.label}
              className={cn(
                "flex items-center gap-3 rounded-lg border p-3 transition-opacity",
                i > active && "opacity-40"
              )}
            >
              <span className="flex size-5 items-center justify-center">
                {done ? (
                  <Check className="size-4 text-emerald-500" />
                ) : running ? (
                  <Loader2 className="size-4 animate-spin text-blue-500" />
                ) : (
                  <span className="size-2 rounded-full bg-muted-foreground/40" />
                )}
              </span>
              <div className="flex-1">
                <p className="text-sm font-medium">{s.label}</p>
                {(done || running) && (
                  <p className="text-xs text-muted-foreground">{s.detail}</p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ────────────────────────────────────────────────────────────────────────
// Add-a-source panel (connector picker + connection form)
// ────────────────────────────────────────────────────────────────────────
function AddSourcePanel({
  kinds,
  kind,
  values,
  tested,
  canTest,
  testing,
  testError,
  files,
  onFiles,
  onRemoveFile,
  onPick,
  onChange,
  onTest,
  onAdd,
  onCancel,
}: {
  kinds: ConnectorKind[];
  kind: ConnectorKind | null;
  values: FieldValues;
  tested: boolean;
  canTest: boolean;
  testing: boolean;
  testError: string | null;
  files: UploadedFile[];
  onFiles: (picked: File[]) => void;
  onRemoveFile: (name: string) => void;
  onPick: (k: ConnectorKind) => void;
  onChange: (name: string, value: string | boolean) => void;
  onTest: () => void;
  onAdd: () => void;
  onCancel?: () => void;
}) {
  return (
    <div className="space-y-4 rounded-lg border p-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {kinds.map((k) => {
          const { Icon, label, color } = connectorMeta[k];
          const isSel = kind === k;
          return (
            <button
              key={k}
              onClick={() => onPick(k)}
              style={
                isSel
                  ? { borderColor: color, backgroundColor: tint(color, 0.08) }
                  : undefined
              }
              className={cn(
                "flex flex-col items-center gap-2.5 rounded-lg border p-4 text-sm font-medium transition-colors",
                !isSel && "hover:border-foreground/30"
              )}
            >
              <span
                className="flex size-10 items-center justify-center rounded-lg"
                style={{ backgroundColor: tint(color, 0.12), color }}
              >
                <Icon className="size-5" />
              </span>
              {label}
            </button>
          );
        })}
      </div>

      {kind && (
        <div className="space-y-4 border-t pt-4">
          <div className="flex items-start justify-between gap-4">
            <p className="text-sm text-muted-foreground">
              {connectorForms[kind].blurb}
            </p>
            {connectorForms[kind].docsUrl && (
              <a
                href={connectorForms[kind].docsUrl}
                target="_blank"
                rel="noreferrer"
                className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
              >
                Docs <ExternalLink className="size-3" />
              </a>
            )}
          </div>

          {connectorForms[kind].upload ? (
            <div className="space-y-3">
              <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed py-8 text-sm text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground">
                <Upload className="size-5" />
                {files.length > 0
                  ? "Drop more files or click to browse"
                  : "Drop CSV / Excel files or click to browse"}
                <input
                  type="file"
                  multiple
                  accept=".csv,.xlsx,.xls"
                  className="hidden"
                  onChange={(e) => {
                    onFiles(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
              </label>
              {files.length > 0 && (
                <ul className="space-y-1.5">
                  {files.map((f) => (
                    <li
                      key={f.name}
                      className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
                    >
                      <FileText className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">{f.name}</span>
                      <span className="ml-auto flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                        <Check className="size-3.5 text-emerald-500" />
                        {f.tables.length}{" "}
                        {f.tables.length === 1 ? "table" : "tables"}
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-6 shrink-0"
                        aria-label={`Remove ${f.name}`}
                        onClick={() => onRemoveFile(f.name)}
                      >
                        <X className="size-3.5" />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <ConnectionForm
              kind={kind}
              values={values}
              onChange={onChange}
              tested={tested}
              canTest={canTest}
              testing={testing}
              testError={testError}
              onTest={onTest}
            />
          )}
        </div>
      )}

      <div className="flex justify-end gap-2 border-t pt-4">
        {onCancel && (
          <Button variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button size="sm" disabled={!kind || !tested} onClick={onAdd}>
          <Plus /> Add source
        </Button>
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────
// Table selector (grouped by source)
// ────────────────────────────────────────────────────────────────────────
function CheckSquare({ on }: { on: boolean }) {
  return (
    <span
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded border",
        on ? "border-primary bg-primary text-primary-foreground" : "bg-background"
      )}
    >
      {on && <Check className="size-3" />}
    </span>
  );
}

function TableSelector({
  sources,
  selected,
  setSelected,
}: {
  sources: ConnectedSource[];
  selected: Set<string>;
  setSelected: (next: Set<string>) => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.toLowerCase();

  const allKeys = sources.flatMap((src) =>
    tablesForSource(src).map((t) => selKey(src.id, t))
  );
  const totalCols = sources.reduce(
    (sum, src) =>
      sum +
      tablesForSource(src)
        .filter((t) => selected.has(selKey(src.id, t)))
        .reduce((s, t) => s + t.columns, 0),
    0
  );

  function toggle(sourceId: string, t: DiscoveredTable) {
    const next = new Set(selected);
    const k = selKey(sourceId, t);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    setSelected(next);
  }

  function toggleGroup(sourceId: string, tables: DiscoveredTable[], on: boolean) {
    const next = new Set(selected);
    for (const t of tables) {
      const k = selKey(sourceId, t);
      if (on) next.add(k);
      else next.delete(k);
    }
    setSelected(next);
  }

  return (
    <div className="rounded-lg border">
      {/* toolbar */}
      <div className="flex flex-wrap items-center gap-3 border-b p-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter tables…"
            className="pl-8"
          />
        </div>
        <span className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{selected.size}</span> of{" "}
          {allKeys.length} · {totalCols} columns
        </span>
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setSelected(new Set(allKeys))}
          >
            Select all
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Clear
          </Button>
        </div>
      </div>

      {/* grouped by source */}
      <div className="max-h-80 overflow-y-auto">
        {sources.map((src) => {
          const { Icon, label, color } = connectorMeta[src.kind];
          const tables = tablesForSource(src).filter((t) =>
            `${t.schema}.${t.name}`.toLowerCase().includes(q)
          );
          if (tables.length === 0) return null;
          const allOn = tables.every((t) => selected.has(selKey(src.id, t)));
          const someOn = tables.some((t) => selected.has(selKey(src.id, t)));
          return (
            <div key={src.id}>
              <button
                type="button"
                onClick={() => toggleGroup(src.id, tables, !allOn)}
                className="flex w-full items-center gap-2.5 bg-muted/40 px-3 py-2 text-left"
              >
                <CheckSquare on={allOn} />
                <span
                  className="flex size-6 items-center justify-center rounded"
                  style={{ backgroundColor: tint(color, 0.12), color }}
                >
                  <Icon className="size-3.5" />
                </span>
                <span className="text-sm font-medium">{label}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {src.host}
                </span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {tables.filter((t) => selected.has(selKey(src.id, t))).length}/
                  {tables.length}
                  {someOn && !allOn ? " selected" : ""}
                </span>
              </button>
              {tables.map((t) => {
                const on = selected.has(selKey(src.id, t));
                return (
                  <button
                    key={`${src.id}.${t.schema}.${t.name}`}
                    type="button"
                    onClick={() => toggle(src.id, t)}
                    className="flex w-full items-center gap-3 border-t px-3 py-2 pl-6 text-left transition-colors hover:bg-accent/50"
                  >
                    <CheckSquare on={on} />
                    <Table2 className="size-4 shrink-0 text-muted-foreground" />
                    <span className="flex-1 font-mono text-sm">
                      {t.schema}.{t.name}
                    </span>
                    {!t.recommended && (
                      <span className="text-xs text-muted-foreground">system</span>
                    )}
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {formatCount(t.rows)} rows · {t.columns} cols
                    </span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ────────────────────────────────────────────────────────────────────────
// Connection form (fields for one connector)
// ────────────────────────────────────────────────────────────────────────
function ConnectionForm({
  kind,
  values,
  onChange,
  tested,
  canTest,
  testing,
  testError,
  onTest,
}: {
  kind: ConnectorKind;
  values: FieldValues;
  onChange: (name: string, value: string | boolean) => void;
  tested: boolean;
  canTest: boolean;
  testing: boolean;
  testError: string | null;
  onTest: () => void;
}) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const form = connectorForms[kind];
  const shown = visibleFields(form, values);
  const basic = shown.filter((f) => !f.advanced);
  const advanced = shown.filter((f) => f.advanced);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {basic.map((f) => (
          <FieldControl
            key={f.name}
            field={f}
            value={values[f.name]}
            onChange={onChange}
          />
        ))}
      </div>

      {advanced.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowAdvanced((s) => !s)}
            className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ChevronDown
              className={cn(
                "size-3.5 transition-transform",
                showAdvanced && "rotate-180"
              )}
            />
            Advanced settings
          </button>
          {showAdvanced && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {advanced.map((f) => (
                <FieldControl
                  key={f.name}
                  field={f}
                  value={values[f.name]}
                  onChange={onChange}
                />
              ))}
            </div>
          )}
        </div>
      )}

      <div className="space-y-2">
        <Button
          variant={tested ? "outline" : "secondary"}
          size="sm"
          disabled={!canTest || testing}
          onClick={onTest}
        >
          {testing ? (
            <>
              <Loader2 className="animate-spin" /> Testing…
            </>
          ) : tested ? (
            <>
              <Check className="text-emerald-500" /> Connection verified
            </>
          ) : (
            "Test connection"
          )}
        </Button>
        {testing && values.authMethod === "externalbrowser" && (
          <p className="text-xs text-muted-foreground">
            Complete the sign-in in the browser tab Snowflake just opened.
          </p>
        )}
        {testError && (
          <p className="text-xs text-red-500" role="alert">
            {testError}
          </p>
        )}
      </div>
    </div>
  );
}

function FieldControl({
  field,
  value,
  onChange,
}: {
  field: ConnectorField;
  value: string | boolean | undefined;
  onChange: (name: string, value: string | boolean) => void;
}) {
  const { name, label, type = "text", placeholder, help, options, optional } =
    field;

  if (type === "toggle") {
    const on = value === true;
    return (
      <label className="flex cursor-pointer items-start gap-3 sm:col-span-2">
        <button
          type="button"
          role="switch"
          aria-checked={on}
          onClick={() => onChange(name, !on)}
          className={cn(
            "mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition-colors",
            on ? "bg-primary" : "bg-input"
          )}
        >
          <span
            className={cn(
              "size-4 rounded-full bg-background transition-transform",
              on && "translate-x-4"
            )}
          />
        </button>
        <span>
          <span className="block text-sm font-medium">{label}</span>
          {help && (
            <span className="block text-xs text-muted-foreground">{help}</span>
          )}
        </span>
      </label>
    );
  }

  return (
    <div className={cn(field.full && "sm:col-span-2")}>
      <label className="mb-1.5 flex items-center gap-1.5 text-sm font-medium">
        {label}
        {optional && (
          <span className="text-xs font-normal text-muted-foreground">
            optional
          </span>
        )}
      </label>

      {type === "select" ? (
        <select
          value={(value as string) ?? ""}
          onChange={(e) => onChange(name, e.target.value)}
          className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : type === "textarea" ? (
        <Textarea
          value={(value as string) ?? ""}
          placeholder={placeholder}
          onChange={(e) => onChange(name, e.target.value)}
          className="font-mono text-xs"
        />
      ) : type === "file" ? (
        <label className="flex h-9 cursor-pointer items-center gap-2 rounded-md border border-input px-3 text-sm text-muted-foreground shadow-sm transition-colors hover:text-foreground">
          <Upload className="size-4" />
          <span className="truncate">
            {(value as string) ? "File loaded ✓ (click to replace)" : "Choose file…"}
          </span>
          <input
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              void f.text().then((text) => onChange(name, text));
              e.target.value = "";
            }}
          />
        </label>
      ) : (
        <Input
          type={type}
          value={(value as string) ?? ""}
          placeholder={placeholder}
          onChange={(e) => onChange(name, e.target.value)}
        />
      )}

      {help && <p className="mt-1 text-xs text-muted-foreground">{help}</p>}
    </div>
  );
}
