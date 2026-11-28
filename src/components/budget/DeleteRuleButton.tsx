"use client";

import { useTransition } from "react";
import { deleteRule } from "@/lib/actions/budget";
import { Button } from "@/components/ui/Button";

export function DeleteRuleButton({ trackerId, ruleId }: { trackerId: string; ruleId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button size="sm" variant="quiet" disabled={pending} onClick={() => start(async () => void (await deleteRule(trackerId, ruleId)))}>
      Remove
    </Button>
  );
}
