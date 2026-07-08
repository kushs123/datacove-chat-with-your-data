"""Agents — the only place the Anthropic API is called.

- onboarding: tool-calls over a connector to draft the semantic layer, then surfaces the
  ambiguous ~20% for human confirmation.
- query: routes a question (SQL vs docs), answers it, cites sources — scoped to one room.
"""
