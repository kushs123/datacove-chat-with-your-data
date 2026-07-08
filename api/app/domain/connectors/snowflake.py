"""Snowflake connector: password, key-pair (JWT), or external-browser SSO.

SSO caveat: `externalbrowser` opens a browser on the machine running this API,
so it only works while the API runs on the user's own machine. A deployed API
needs a Snowflake OAuth security integration instead.
"""
from __future__ import annotations

from typing import Any, Iterable, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.domain.connectors.base import BaseConnector, RawTable


class SnowflakeCredentials(BaseModel):
    """Mirrors the wizard form; accepts its camelCase field names."""

    model_config = ConfigDict(populate_by_name=True)

    account: str
    user: str
    auth_method: Literal["password", "keypair", "externalbrowser"] = Field(
        default="password", alias="authMethod")
    password: str = ""
    private_key: str = Field(default="", alias="privateKey")  # PEM text
    private_key_passphrase: str = Field(default="", alias="privateKeyPassphrase")
    warehouse: str = ""
    database: str = ""
    db_schema: str = Field(default="PUBLIC", alias="schema")
    role: str = ""

    @model_validator(mode="after")
    def _auth_requirements(self) -> "SnowflakeCredentials":
        if self.auth_method == "password" and not self.password:
            raise ValueError("Password is required for password authentication.")
        if self.auth_method == "keypair" and not self.private_key:
            raise ValueError("A private key (PEM) is required for key-pair authentication.")
        return self


def _is_recommended(database_name: str) -> bool:
    db = database_name.upper()
    return db != "SNOWFLAKE" and not db.endswith("_SAMPLE_DATA")


def _load_private_key(pem: str, passphrase: str) -> bytes:
    from cryptography.hazmat.primitives import serialization

    key = serialization.load_pem_private_key(
        pem.encode(), password=passphrase.encode() or None)
    return key.private_bytes(
        encoding=serialization.Encoding.DER,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )


def _connect_kwargs(c: SnowflakeCredentials) -> dict[str, Any]:
    kw: dict[str, Any] = {"account": c.account, "user": c.user}
    for field in ("warehouse", "database", "role"):
        if getattr(c, field):
            kw[field] = getattr(c, field)
    if c.db_schema:
        kw["schema"] = c.db_schema
    if c.auth_method == "password":
        kw["password"] = c.password
    elif c.auth_method == "keypair":
        kw["private_key"] = _load_private_key(c.private_key, c.private_key_passphrase)
        kw["authenticator"] = "SNOWFLAKE_JWT"
    else:
        kw["authenticator"] = "externalbrowser"
    return kw


class SnowflakeConnector(BaseConnector):
    kind = "snowflake"
    credentials_model = SnowflakeCredentials

    def _timeout(self) -> float:
        # SSO waits for a human in a browser tab.
        return 60 if self.credentials.auth_method == "externalbrowser" else 15

    def _connect(self) -> Any:
        import snowflake.connector

        return snowflake.connector.connect(
            login_timeout=int(self._timeout()), **_connect_kwargs(self.credentials))

    def _list_tables(self, conn: Any) -> Iterable[RawTable]:
        from snowflake.connector import DictCursor

        cur = conn.cursor(DictCursor)
        # SHOW output is scoped to the role's visibility; TABLES includes rows.
        cur.execute("SHOW TABLES IN ACCOUNT")
        for r in cur.fetchall():
            yield RawTable(
                schema_name=f'{r["database_name"]}.{r["schema_name"]}',
                name=r["name"],
                rows=int(r.get("rows") or 0),
                recommended=_is_recommended(r["database_name"]),
            )
        cur.execute("SHOW VIEWS IN ACCOUNT")
        for r in cur.fetchall():
            yield RawTable(
                schema_name=f'{r["database_name"]}.{r["schema_name"]}',
                name=r["name"],
                recommended=_is_recommended(r["database_name"]),
            )
