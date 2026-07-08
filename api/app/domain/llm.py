"""Thin Anthropic wrapper with a graceful fallback.

If ANTHROPIC_API_KEY is set, `llm.complete()` calls Claude; otherwise it returns None
and callers use a deterministic fallback so the app runs with no key. All Claude access
in the codebase goes through here (per CLAUDE.md: don't scatter Anthropic calls).
"""
from __future__ import annotations

from app.config import settings

try:  # anthropic is a declared dep, but keep import defensive
    from anthropic import Anthropic
except Exception:  # pragma: no cover
    Anthropic = None  # type: ignore[assignment]


class LLM:
    def __init__(self) -> None:
        self._client = (
            Anthropic(api_key=settings.anthropic_api_key)
            if Anthropic and settings.anthropic_api_key
            else None
        )

    @property
    def available(self) -> bool:
        return self._client is not None

    def complete(self, system: str, prompt: str, max_tokens: int = 1024) -> str | None:
        if self._client is None:
            return None
        msg = self._client.messages.create(
            model=settings.anthropic_model,
            max_tokens=max_tokens,
            system=system,
            messages=[{"role": "user", "content": prompt}],
        )
        return "".join(b.text for b in msg.content if getattr(b, "type", None) == "text")


llm = LLM()
