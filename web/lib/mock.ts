/**
 * Mock data for the design-first UI pass. No backend calls yet — these shapes
 * mirror what the FastAPI domain layer will eventually return (rooms, connectors,
 * semantic layer, chat). Swap this module for `lib/api.ts` calls when wiring up.
 */
import { draftSystemPrompt, draftUserPrompt } from "@/lib/prompts";

export type ConnectorKind =
  | "postgres"
  | "mysql"
  | "sqlserver"
  | "mongodb"
  | "clickhouse"
  | "bigquery"
  | "snowflake"
  | "redshift"
  | "databricks"
  | "sheets"
  | "csv";

export type SourceStatus = "connected" | "syncing" | "error";

export interface Source {
  id: string;
  name: string;
  kind: ConnectorKind;
  status: SourceStatus;
  tables: number;
}

export interface RoomStatus {
  label: "ready" | "onboarding" | "needs input";
}

export interface Room {
  id: string;
  name: string;
  description: string;
  status: RoomStatus["label"];
  sources: Source[];
  tableCount: number;
  kpiCount: number;
  updatedAt: string; // human-readable, mock
}

export interface SemanticEntity {
  name: string;
  description: string;
  columns: number;
  confirmed: boolean;
}

export interface Kpi {
  name: string;
  definition: string;
  confirmed: boolean;
}

/** One row of a query result, kept generic for the mock table renderer. */
export type ResultRow = Record<string, string | number>;

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** Present on assistant answers that ran SQL — the trust surface. */
  sql?: string;
  result?: {
    columns: string[];
    rows: ResultRow[];
  };
}

export const rooms: Room[] = [
  {
    id: "acme-sales",
    name: "Acme — Sales",
    description: "Production Postgres + the revenue CSV exports from finance.",
    status: "ready",
    tableCount: 18,
    kpiCount: 6,
    updatedAt: "2 hours ago",
    sources: [
      { id: "s1", name: "prod-postgres", kind: "postgres", status: "connected", tables: 14 },
      { id: "s2", name: "revenue-exports", kind: "csv", status: "connected", tables: 4 },
    ],
  },
  {
    id: "growth-analytics",
    name: "Growth Analytics",
    description: "Product events warehouse in BigQuery. Onboarding agent is profiling columns.",
    status: "onboarding",
    tableCount: 42,
    kpiCount: 0,
    updatedAt: "10 minutes ago",
    sources: [
      { id: "s3", name: "events-bq", kind: "bigquery", status: "syncing", tables: 42 },
    ],
  },
  {
    id: "finance-ops",
    name: "Finance Ops",
    description: "Snowflake ledger. A few join relationships need a human to confirm.",
    status: "needs input",
    tableCount: 27,
    kpiCount: 3,
    updatedAt: "yesterday",
    sources: [
      { id: "s4", name: "snowflake-ledger", kind: "snowflake", status: "connected", tables: 27 },
    ],
  },
];

export function getRoom(id: string): Room | undefined {
  return rooms.find((r) => r.id === id);
}

// ── Room configuration + version history ────────────────────────────────
/** The editable, versioned configuration of a room. */
export interface RoomConfig {
  name: string;
  description: string;
  systemPrompt: string;
  userPrompt: string;
}

export interface RoomVersion {
  version: number; // 0 = initial draft, then incremented on each save
  savedAt: string; // human-readable, mock
  author: string;
  note: string;
  status: "draft" | "published";
  config: RoomConfig;
}

/** Seed a room's version history — v0 is the draft the onboarding agent built. */
export function seedVersions(room: Room): RoomVersion[] {
  const labels = room.sources.map((s) => s.name);
  const base: RoomConfig = {
    name: room.name,
    description: room.description,
    systemPrompt: draftSystemPrompt(room.name, room.tableCount, labels),
    userPrompt: draftUserPrompt(room.name),
  };

  const v0: RoomVersion = {
    version: 0,
    savedAt: "at onboarding",
    author: "Onboarding agent",
    note: "Initial draft built from the semantic layer",
    status: "draft",
    config: base,
  };

  // Rooms that are live have a short published history; new rooms sit at v0.
  if (room.status !== "ready") return [v0];

  return [
    v0,
    {
      version: 1,
      savedAt: "3 days ago",
      author: "Kushagra Singh",
      note: "Confirmed line_items join and net-revenue KPI",
      status: "published",
      config: base,
    },
    {
      version: 2,
      savedAt: "2 hours ago",
      author: "Kushagra Singh",
      note: "Tightened system prompt: lead with the number, always show SQL",
      status: "published",
      config: base,
    },
  ];
}

/** A table the source exposes once connected, surfaced for the user to pick. */
export interface DiscoveredTable {
  schema: string;
  name: string;
  rows: number;
  columns: number;
  /** The agent pre-selects business tables and skips system/noise tables. */
  recommended: boolean;
}

/**
 * Mock schema introspection per connector kind — what "Test connection" would
 * return. Catalogs differ by source so a multi-source room feels real: prod
 * OLTP in Postgres, analytics in Snowflake, ML features in Databricks, etc.
 */
export const catalogByKind: Record<ConnectorKind, DiscoveredTable[]> = {
  postgres: [
    { schema: "public", name: "customers", rows: 48213, columns: 9, recommended: true },
    { schema: "public", name: "orders", rows: 192884, columns: 12, recommended: true },
    { schema: "public", name: "line_items", rows: 543120, columns: 7, recommended: true },
    { schema: "public", name: "products", rows: 1240, columns: 14, recommended: true },
    { schema: "public", name: "refunds", rows: 8317, columns: 5, recommended: true },
    { schema: "public", name: "addresses", rows: 60142, columns: 8, recommended: false },
    { schema: "internal", name: "schema_migrations", rows: 142, columns: 3, recommended: false },
  ],
  snowflake: [
    { schema: "analytics", name: "events", rows: 14200000, columns: 6, recommended: true },
    { schema: "analytics", name: "sessions", rows: 2130000, columns: 10, recommended: true },
    { schema: "analytics", name: "attribution", rows: 4510000, columns: 8, recommended: false },
    { schema: "finance", name: "revenue", rows: 36420, columns: 9, recommended: true },
    { schema: "finance", name: "arr", rows: 12004, columns: 7, recommended: true },
  ],
  bigquery: [
    { schema: "events", name: "pageviews", rows: 22400000, columns: 5, recommended: true },
    { schema: "events", name: "clicks", rows: 8410000, columns: 6, recommended: true },
    { schema: "events", name: "conversions", rows: 312044, columns: 9, recommended: true },
  ],
  databricks: [
    { schema: "ml", name: "churn_scores", rows: 48213, columns: 4, recommended: true },
    { schema: "ml", name: "ltv_predictions", rows: 48213, columns: 5, recommended: true },
    { schema: "features", name: "customer_features", rows: 48213, columns: 42, recommended: false },
  ],
  mysql: [
    { schema: "app", name: "users", rows: 120433, columns: 11, recommended: true },
    { schema: "app", name: "orders", rows: 240118, columns: 13, recommended: true },
    { schema: "app", name: "sessions", rows: 5200000, columns: 8, recommended: false },
  ],
  redshift: [
    { schema: "warehouse", name: "fact_orders", rows: 3100000, columns: 18, recommended: true },
    { schema: "warehouse", name: "dim_customers", rows: 96442, columns: 22, recommended: true },
    { schema: "warehouse", name: "dim_products", rows: 4210, columns: 15, recommended: true },
  ],
  sqlserver: [
    { schema: "dbo", name: "Customers", rows: 51120, columns: 12, recommended: true },
    { schema: "dbo", name: "Orders", rows: 210553, columns: 14, recommended: true },
    { schema: "dbo", name: "Invoices", rows: 88231, columns: 16, recommended: true },
  ],
  mongodb: [
    { schema: "app", name: "users", rows: 130221, columns: 15, recommended: true },
    { schema: "app", name: "carts", rows: 420118, columns: 9, recommended: true },
    { schema: "app", name: "events", rows: 9100000, columns: 6, recommended: false },
  ],
  clickhouse: [
    { schema: "metrics", name: "daily_active", rows: 912, columns: 5, recommended: true },
    { schema: "logs", name: "request_log", rows: 210000000, columns: 12, recommended: false },
    { schema: "logs", name: "error_log", rows: 3410000, columns: 10, recommended: false },
  ],
  sheets: [
    { schema: "Sheet1", name: "budget_2026", rows: 240, columns: 8, recommended: true },
    { schema: "Sheet1", name: "targets", rows: 60, columns: 5, recommended: true },
  ],
  csv: [
    { schema: "uploads", name: "revenue_2026", rows: 12043, columns: 6, recommended: true },
    { schema: "uploads", name: "headcount", rows: 320, columns: 9, recommended: true },
  ],
};

/** Compact human count: 48213 → "48.2k", 14200000 → "14.2M". */
export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export const semanticEntities: SemanticEntity[] = [
  { name: "orders", description: "One row per customer order. Grain: order_id.", columns: 12, confirmed: true },
  { name: "customers", description: "Accounts that have placed at least one order.", columns: 9, confirmed: true },
  { name: "line_items", description: "Order ↔ product join. Rolls up to orders.order_id.", columns: 7, confirmed: false },
  { name: "refunds", description: "Detected as a child of orders via order_id FK.", columns: 5, confirmed: false },
];

export const kpis: Kpi[] = [
  { name: "MRR", definition: "SUM(subscriptions.amount) WHERE status = 'active', monthly", confirmed: true },
  { name: "Net Revenue", definition: "gross_revenue − refunds over the period", confirmed: true },
  { name: "Avg Order Value", definition: "SUM(orders.total) / COUNT(DISTINCT orders.order_id)", confirmed: true },
  { name: "Churn Rate", definition: "Needs confirmation: which status counts as churned?", confirmed: false },
];

export const sampleChat: Record<string, ChatMessage[]> = {
  "acme-sales": [
    {
      id: "m1",
      role: "user",
      content: "What was our net revenue last quarter, by month?",
    },
    {
      id: "m2",
      role: "assistant",
      content:
        "Here's net revenue (gross minus refunds) for Q2 2026, broken out by month. April was the strongest month.",
      sql: `SELECT date_trunc('month', o.created_at) AS month,
       SUM(o.total) - COALESCE(SUM(r.amount), 0) AS net_revenue
FROM orders o
LEFT JOIN refunds r ON r.order_id = o.order_id
WHERE o.created_at >= '2026-04-01'
  AND o.created_at <  '2026-07-01'
GROUP BY 1
ORDER BY 1;`,
      result: {
        columns: ["month", "net_revenue"],
        rows: [
          { month: "2026-04", net_revenue: "$412,900" },
          { month: "2026-05", net_revenue: "$388,150" },
          { month: "2026-06", net_revenue: "$401,720" },
        ],
      },
    },
    {
      id: "m3",
      role: "user",
      content: "Which customers drove the most of that?",
    },
  ],
};
