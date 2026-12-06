"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";

export function CopyPrompt({ prompt }: { prompt: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <Button
      variant="primary"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(prompt);
          setState("copied");
        } catch {
          setState("failed");
        }
      }}
    >
      <span aria-live="polite">{state === "copied" ? "Copied" : state === "failed" ? "Couldn't copy" : "Copy prompt"}</span>
    </Button>
  );
}
