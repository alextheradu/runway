"use client";

import { useState, useTransition } from "react";
import { signOutEverywhere } from "@/lib/actions/admin";
import { Button } from "@/components/ui/Button";

export function SignOutUser({ userId, disabled }: { userId: string; disabled?: boolean }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <Button
      size="sm"
      variant="quiet"
      disabled={disabled || pending}
      title={error ?? "End all of this person's sessions"}
      onClick={() =>
        start(async () => {
          const result = await signOutEverywhere(userId);
          setError(result?.error ?? null);
        })
      }
    >
      {pending ? "Signing out…" : "Sign out"}
    </Button>
  );
}
