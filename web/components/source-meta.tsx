import {
  Boxes,
  Cloud,
  Database,
  FileSpreadsheet,
  Fish,
  Leaf,
  Server,
  Sheet,
  Snowflake,
  Warehouse,
  Zap,
} from "lucide-react";

import type { ConnectorKind, SourceStatus } from "@/lib/mock";

/**
 * Icon + human label + brand color for each connector kind. Central so every
 * screen agrees. `color` is a hex string used inline (Tailwind can't compile
 * dynamic color classes), tinted for backgrounds via `${color}` + alpha suffix.
 */
export const connectorMeta: Record<
  ConnectorKind,
  { label: string; Icon: typeof Database; color: string }
> = {
  postgres: { label: "PostgreSQL", Icon: Database, color: "#336791" },
  mysql: { label: "MySQL", Icon: Fish, color: "#00758F" },
  sqlserver: { label: "SQL Server", Icon: Server, color: "#CC2927" },
  mongodb: { label: "MongoDB", Icon: Leaf, color: "#47A248" },
  clickhouse: { label: "ClickHouse", Icon: Zap, color: "#E8A400" },
  bigquery: { label: "BigQuery", Icon: Cloud, color: "#4285F4" },
  snowflake: { label: "Snowflake", Icon: Snowflake, color: "#29B5E8" },
  redshift: { label: "Redshift", Icon: Warehouse, color: "#8C4FFF" },
  databricks: { label: "Databricks", Icon: Boxes, color: "#FF3621" },
  sheets: { label: "Google Sheets", Icon: Sheet, color: "#0F9D58" },
  csv: { label: "CSV / Excel", Icon: FileSpreadsheet, color: "#217346" },
};

/** Suffix a 6-digit hex with an alpha channel (e.g. tint("#336791", 0.1)). */
export function tint(hex: string, alpha: number): string {
  const a = Math.round(alpha * 255)
    .toString(16)
    .padStart(2, "0");
  return `${hex}${a}`;
}

export const statusMeta: Record<
  SourceStatus,
  { label: string; dot: string }
> = {
  connected: { label: "Connected", dot: "bg-emerald-500" },
  syncing: { label: "Syncing", dot: "bg-amber-500 animate-pulse" },
  error: { label: "Error", dot: "bg-red-500" },
};
