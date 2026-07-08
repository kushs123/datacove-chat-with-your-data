/**
 * Thin client for the DataCove backend (FastAPI).
 * All calls are scoped to a room — isolation is enforced end to end.
 */
const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

export interface ConnectorStatus {
  kind: string;
  label: string;
  category: string;
  allowed: boolean;
  live: boolean;
}

export interface ApiTable {
  schema: string;
  name: string;
  rows: number;
  columns: number;
  recommended: boolean;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    // FastAPI errors carry a human-readable `detail`; surface it directly.
    let detail = await res.text();
    try {
      const parsed = JSON.parse(detail);
      if (parsed.detail) {
        detail = Array.isArray(parsed.detail)
          ? parsed.detail.map((d: { msg?: string }) => d.msg ?? "").join("; ")
          : String(parsed.detail);
      }
    } catch {
      // non-JSON body — keep raw text
    }
    throw new Error(detail || `API ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<{ status: string }>("/health"),
  getConnectors: () => request<ConnectorStatus[]>("/connectors"),
  testConnector: (kind: string, values: Record<string, unknown>) =>
    request<{ ok: boolean }>(`/connectors/${kind}/test`, {
      method: "POST",
      body: JSON.stringify(values),
    }),
  listConnectorTables: (kind: string, values: Record<string, unknown>) =>
    request<{ connection_id: string; tables: ApiTable[] }>(
      `/connectors/${kind}/tables`,
      { method: "POST", body: JSON.stringify(values) }
    ),
};
