"use client";

import { Loader2, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/** A prompt editor with a "Generate with AI" draft button + manual editing. */
export function PromptField({
  label,
  help,
  placeholder,
  rows,
  value,
  onChange,
  onGenerate,
  generating,
}: {
  label: string;
  help: string;
  placeholder: string;
  rows: number;
  value: string;
  onChange: (v: string) => void;
  onGenerate: () => void;
  generating: boolean;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium">{label}</p>
          <p className="text-xs text-muted-foreground">{help}</p>
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={generating}
          onClick={onGenerate}
        >
          {generating ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Sparkles className="text-blue-500" />
          )}
          Generate with AI
        </Button>
      </div>
      <Textarea
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="font-mono text-xs leading-relaxed"
      />
    </div>
  );
}
