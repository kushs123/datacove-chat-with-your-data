"""Connector plug-in base.

`BaseConnector` owns connector-agnostic workflow: timeout enforcement, error
sanitization (credentials never leak into messages), shaping results into the
standard table form, and connection lifecycle. Concrete connectors own dialect:
a credentials model, `_connect`, and `_list_tables`.

The legacy `Connector` Protocol remains for the mock catalog path.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as FutureTimeout
from typing import Any, ClassVar, Iterable, Protocol, runtime_checkable

from pydantic import BaseModel, Field


@runtime_checkable
class Connector(Protocol):
    """One data source, always used within a single room. (Legacy mock path.)"""

    def introspect(self) -> dict[str, Any]: ...
    def sample(self, target: str, limit: int = 100) -> list[dict[str, Any]]: ...
    def execute(self, query: str) -> list[dict[str, Any]]: ...


class ConnectorError(Exception):
    """User-showable connector failure. Message must never contain credentials."""

    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.status = status


class RawTable(BaseModel):
    """One introspected table/view in the standard shape the frontend consumes."""

    schema_name: str = Field(serialization_alias="schema")
    name: str
    rows: int = 0
    columns: int = 0
    recommended: bool = True


# Credential field names whose values are scrubbed from upstream error messages.
_SECRET_FIELDS = ("password", "private_key", "private_key_passphrase", "token", "secret")


class BaseConnector(ABC):
    """Generic workflow; subclasses provide dialect only."""

    kind: ClassVar[str]
    credentials_model: ClassVar[type[BaseModel]]

    def __init__(self, credentials: BaseModel):
        self.credentials = credentials

    # -- dialect hooks -----------------------------------------------------
    @abstractmethod
    def _connect(self) -> Any:
        """Open and return the native driver connection."""

    @abstractmethod
    def _list_tables(self, conn: Any) -> Iterable[RawTable]:
        """Yield every table/view the connected principal can see."""

    def _probe(self, conn: Any) -> None:
        """Cheap liveness check after connect; override per dialect if needed."""
        conn.cursor().execute("SELECT 1")

    def _timeout(self) -> float:
        return 15

    # -- generic workflow ----------------------------------------------------
    def test(self) -> None:
        self._run(self._do_test)

    def list_tables(self) -> list[RawTable]:
        return self._run(self._do_list)

    def _do_test(self) -> None:
        conn = self._connect()
        try:
            self._probe(conn)
        finally:
            self._close(conn)

    def _do_list(self) -> list[RawTable]:
        conn = self._connect()
        try:
            return list(self._list_tables(conn))
        finally:
            self._close(conn)

    def _close(self, conn: Any) -> None:
        try:
            conn.close()
        except Exception:  # noqa: BLE001 — best-effort close only
            pass

    def _run(self, fn):
        timeout = self._timeout()
        # shutdown(wait=False): a with-block would block on the worker thread
        # and defeat the timeout.
        ex = ThreadPoolExecutor(max_workers=1)
        try:
            return ex.submit(fn).result(timeout=timeout)
        except FutureTimeout:
            raise ConnectorError(
                f"Timed out after {timeout:g}s connecting to {self.kind}.",
                status=504,
            ) from None
        except ConnectorError:
            raise
        except Exception as e:  # noqa: BLE001 — sanitize any driver error
            raise ConnectorError(self._sanitize(str(e))) from None
        finally:
            ex.shutdown(wait=False, cancel_futures=True)

    def _sanitize(self, message: str) -> str:
        for field in _SECRET_FIELDS:
            value = getattr(self.credentials, field, None)
            if value:
                message = message.replace(str(value), "•••")
        return message
