import { Waves } from "lucide-react";

import { cn } from "@/lib/utils";
import type { ChatMessage } from "@/lib/mock";

/** Renders a SQL block + result table under an assistant answer — the trust surface. */
function QueryEvidence({ message }: { message: ChatMessage }) {
  if (!message.sql) return null;
  return (
    <div className="mt-3 overflow-hidden rounded-lg border bg-card">
      <div className="flex items-center justify-between border-b bg-muted/40 px-3 py-1.5">
        <span className="text-xs font-medium text-muted-foreground">
          Generated SQL
        </span>
        <span className="text-xs text-muted-foreground">
          ran against the semantic layer
        </span>
      </div>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed">
        <code>{message.sql}</code>
      </pre>

      {message.result && (
        <div className="overflow-x-auto border-t">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                {message.result.columns.map((c) => (
                  <th key={c} className="px-3 py-2 font-medium">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {message.result.rows.map((row, i) => (
                <tr key={i} className="border-t">
                  {message.result!.columns.map((c) => (
                    <td key={c} className="px-3 py-2 tabular-nums">
                      {row[c]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function Message({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <div className="flex size-7 shrink-0 items-center justify-center rounded-full border bg-card">
        <Waves className="size-4 text-blue-500" />
      </div>
      <div className={cn("min-w-0 flex-1", message.sql && "max-w-[85%]")}>
        <p className="text-sm leading-relaxed">{message.content}</p>
        <QueryEvidence message={message} />
      </div>
    </div>
  );
}
