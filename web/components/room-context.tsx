import { Check, CircleAlert, Plus } from "lucide-react";

import type { Room } from "@/lib/mock";
import { semanticEntities, kpis } from "@/lib/mock";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { connectorMeta, statusMeta, tint } from "@/components/source-meta";

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="px-1 text-xs font-medium uppercase tracking-wider text-muted-foreground">
      {children}
    </h3>
  );
}

/** Small confirmed/unconfirmed marker — mirrors the onboarding agent's confirm loop. */
function ConfirmMark({ confirmed }: { confirmed: boolean }) {
  return confirmed ? (
    <span title="Confirmed" className="text-emerald-500">
      <Check className="size-3.5" />
    </span>
  ) : (
    <span title="Needs confirmation" className="text-amber-500">
      <CircleAlert className="size-3.5" />
    </span>
  );
}

export function RoomContext({ room }: { room: Room }) {
  return (
    <aside className="hidden w-80 shrink-0 flex-col overflow-y-auto border-l bg-card lg:flex">
      <div className="space-y-6 p-5">
        {/* Sources */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <SectionLabel>Sources</SectionLabel>
            <Button size="icon" variant="ghost" className="size-6" aria-label="Add source">
              <Plus className="size-4" />
            </Button>
          </div>
          <div className="space-y-1.5">
            {room.sources.map((s) => {
              const { Icon, label, color } = connectorMeta[s.kind];
              const status = statusMeta[s.status];
              return (
                <div
                  key={s.id}
                  className="flex items-center gap-3 rounded-lg border p-2.5"
                >
                  <span
                    className="flex size-7 shrink-0 items-center justify-center rounded-md"
                    style={{ backgroundColor: tint(color, 0.12), color }}
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{s.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {label} · {s.tables} tables
                    </p>
                  </div>
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className={cn("size-1.5 rounded-full", status.dot)} />
                    {status.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Semantic layer */}
        <section className="space-y-2">
          <SectionLabel>Semantic layer</SectionLabel>
          <div className="space-y-1">
            {semanticEntities.map((e) => (
              <div
                key={e.name}
                className="flex items-start gap-2 rounded-md px-1 py-1.5"
              >
                <span className="mt-0.5">
                  <ConfirmMark confirmed={e.confirmed} />
                </span>
                <div className="min-w-0">
                  <p className="font-mono text-sm">{e.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {e.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* KPIs */}
        <section className="space-y-2">
          <SectionLabel>KPIs</SectionLabel>
          <div className="space-y-1">
            {kpis.map((k) => (
              <div
                key={k.name}
                className="flex items-start gap-2 rounded-md px-1 py-1.5"
              >
                <span className="mt-0.5">
                  <ConfirmMark confirmed={k.confirmed} />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{k.name}</p>
                  <p className="text-xs text-muted-foreground">{k.definition}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </aside>
  );
}
