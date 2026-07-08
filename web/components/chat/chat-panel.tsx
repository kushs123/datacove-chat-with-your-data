"use client";

import { useState } from "react";
import { ArrowUp } from "lucide-react";

import type { ChatMessage } from "@/lib/mock";
import { Button } from "@/components/ui/button";
import { Message } from "@/components/chat/message";

const suggestions = [
  "What was net revenue last quarter?",
  "Top 10 customers by lifetime value",
  "How many orders shipped late this month?",
];

export function ChatPanel({
  roomName,
  initialMessages,
}: {
  roomName: string;
  initialMessages: ChatMessage[];
}) {
  const [messages] = useState<ChatMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const empty = messages.length === 0;

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-6 py-8">
          {empty ? (
            <div className="flex flex-col items-center py-16 text-center">
              <h2 className="text-lg font-semibold">Ask {roomName} anything</h2>
              <p className="mt-1 max-w-md text-sm text-muted-foreground">
                Questions are answered with SQL over this room&apos;s semantic
                layer. Every answer shows the query it ran.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    onClick={() => setDraft(s)}
                    className="rounded-full border px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-6">
              {messages.map((m) => (
                <Message key={m.id} message={m} />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="border-t bg-background px-6 py-4">
        <form
          className="mx-auto flex w-full max-w-3xl items-end gap-2 rounded-2xl border bg-card p-2 shadow-sm focus-within:ring-1 focus-within:ring-ring"
          onSubmit={(e) => e.preventDefault()}
        >
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={1}
            placeholder={`Message ${roomName}…`}
            className="max-h-40 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-muted-foreground"
          />
          <Button
            type="submit"
            size="icon"
            className="size-8 rounded-lg"
            disabled={!draft.trim()}
            aria-label="Send"
          >
            <ArrowUp />
          </Button>
        </form>
        <p className="mx-auto mt-2 max-w-3xl text-center text-xs text-muted-foreground">
          DataCove answers only from this room&apos;s data. It can be wrong —
          check the SQL.
        </p>
      </div>
    </div>
  );
}
