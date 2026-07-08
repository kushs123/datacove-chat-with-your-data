/**
 * Draft generators for a room's query-agent prompts. Used by the create-room
 * wizard and the room settings editor. In production these become a Claude call
 * in `api/app/domain/agents/` grounded on the room's semantic layer.
 */
export function draftSystemPrompt(
  name: string,
  tableCount: number,
  sourceLabels: string[]
): string {
  const room = name.trim() || "this data room";
  const sources =
    sourceLabels.length > 0 ? sourceLabels.join(", ") : "the connected sources";
  return `You are the analytics assistant for the "${room}" data room.

Answer questions using only the ${tableCount} tables in this room, joining across ${sources} when needed. Rules:
- Always show the SQL you ran and the columns it used.
- Revenue is net of refunds unless the user says otherwise.
- Exclude internal/system tables from results.
- If a question is ambiguous, ask one clarifying question before querying.
Keep answers concise and lead with the number.`;
}

export function draftUserPrompt(name: string): string {
  const room = name.trim() || "this room";
  return `Show ${room} revenue for the last quarter, broken down by month, and flag anything unusual.`;
}
