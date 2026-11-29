"use client";

import { useTransition } from "react";
import { hideSetup } from "@/lib/actions/setup";
import { Button } from "@/components/ui/Button";

export function HideSetupButton({ trackerId }: { trackerId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button variant="quiet" size="sm" disabled={pending} onClick={() => start(() => hideSetup(trackerId))}>
      {pending ? "Hiding…" : "Hide"}
    </Button>
  );
}
