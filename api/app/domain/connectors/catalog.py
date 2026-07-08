"""Connector registry: kinds, categories (for tier gating), and a mock connector.

Add a new source = add an entry here (per CLAUDE.md). `category` maps to plan
entitlements (database/file/warehouse/saas). The MockConnector returns the same
per-kind catalog the frontend uses, so the whole flow runs with no real database.
"""
from __future__ import annotations

from typing import Any

from pydantic import BaseModel

from app.domain.connectors.base import Connector
from app.domain.errors import NotFoundError


class ConnectorInfo(BaseModel):
    kind: str
    label: str
    category: str  # database | file | warehouse | saas


CONNECTORS: dict[str, ConnectorInfo] = {
    "postgres": ConnectorInfo(kind="postgres", label="PostgreSQL", category="database"),
    "mysql": ConnectorInfo(kind="mysql", label="MySQL", category="database"),
    "sqlserver": ConnectorInfo(kind="sqlserver", label="SQL Server", category="database"),
    "mongodb": ConnectorInfo(kind="mongodb", label="MongoDB", category="database"),
    "clickhouse": ConnectorInfo(kind="clickhouse", label="ClickHouse", category="database"),
    "bigquery": ConnectorInfo(kind="bigquery", label="BigQuery", category="warehouse"),
    "snowflake": ConnectorInfo(kind="snowflake", label="Snowflake", category="warehouse"),
    "redshift": ConnectorInfo(kind="redshift", label="Redshift", category="warehouse"),
    "databricks": ConnectorInfo(kind="databricks", label="Databricks", category="warehouse"),
    "sheets": ConnectorInfo(kind="sheets", label="Google Sheets", category="file"),
    "csv": ConnectorInfo(kind="csv", label="CSV / Excel", category="file"),
}


class DiscoveredTable(BaseModel):
    schema_name: str
    name: str
    rows: int
    columns: int
    recommended: bool

    @property
    def key(self) -> str:
        return f"{self.schema_name}.{self.name}"


def _t(schema: str, name: str, rows: int, cols: int, rec: bool) -> DiscoveredTable:
    return DiscoveredTable(schema_name=schema, name=name, rows=rows, columns=cols, recommended=rec)


# Per-kind mock introspection (mirrors the frontend catalog).
CATALOG: dict[str, list[DiscoveredTable]] = {
    "postgres": [
        _t("public", "customers", 48213, 9, True), _t("public", "orders", 192884, 12, True),
        _t("public", "line_items", 543120, 7, True), _t("public", "products", 1240, 14, True),
        _t("public", "refunds", 8317, 5, True), _t("internal", "schema_migrations", 142, 3, False),
    ],
    "snowflake": [
        _t("analytics", "events", 14200000, 6, True), _t("analytics", "sessions", 2130000, 10, True),
        _t("finance", "revenue", 36420, 9, True), _t("finance", "arr", 12004, 7, True),
    ],
    "bigquery": [
        _t("events", "pageviews", 22400000, 5, True), _t("events", "clicks", 8410000, 6, True),
        _t("events", "conversions", 312044, 9, True),
    ],
    "databricks": [
        _t("ml", "churn_scores", 48213, 4, True), _t("ml", "ltv_predictions", 48213, 5, True),
    ],
    "mysql": [_t("app", "users", 120433, 11, True), _t("app", "orders", 240118, 13, True)],
    "redshift": [_t("warehouse", "fact_orders", 3100000, 18, True), _t("warehouse", "dim_customers", 96442, 22, True)],
    "sqlserver": [_t("dbo", "Customers", 51120, 12, True), _t("dbo", "Orders", 210553, 14, True)],
    "mongodb": [_t("app", "users", 130221, 15, True), _t("app", "carts", 420118, 9, True)],
    "clickhouse": [_t("metrics", "daily_active", 912, 5, True), _t("logs", "request_log", 210000000, 12, False)],
    "sheets": [_t("Sheet1", "budget_2026", 240, 8, True), _t("Sheet1", "targets", 60, 5, True)],
    "csv": [_t("uploads", "revenue_2026", 12043, 6, True), _t("uploads", "headcount", 320, 9, True)],
}


class MockConnector:
    """Stand-in connector. Real connectors (psycopg, snowflake-connector, ...) will
    implement the same interface; the credentials live in `config`."""

    def __init__(self, kind: str, config: dict[str, Any] | None = None):
        self.kind = kind
        self.config = config or {}

    def introspect(self) -> dict[str, Any]:
        return {"tables": [t.model_dump() for t in CATALOG.get(self.kind, [])]}

    def sample(self, target: str, limit: int = 100) -> list[dict[str, Any]]:
        return [{"col": "…"} for _ in range(min(limit, 3))]

    def execute(self, query: str) -> list[dict[str, Any]]:
        # No real warehouse in this build — return a small canned result set.
        return [
            {"month": "2026-04", "net_revenue": "$412,900"},
            {"month": "2026-05", "net_revenue": "$388,150"},
            {"month": "2026-06", "net_revenue": "$401,720"},
        ]


def get_info(kind: str) -> ConnectorInfo:
    info = CONNECTORS.get(kind)
    if info is None:
        raise NotFoundError(f"Unknown connector kind '{kind}'.")
    return info


def get_connector(kind: str, config: dict[str, Any] | None = None) -> Connector:
    get_info(kind)  # validates the kind
    return MockConnector(kind, config)


def test_connection(kind: str, config: dict[str, Any] | None = None) -> bool:
    get_info(kind)
    return True  # mock always succeeds


def tables_for(kind: str) -> list[DiscoveredTable]:
    return CATALOG.get(kind, [])
