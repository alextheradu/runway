"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { CommitmentForm, type CommitmentDraft } from "./CommitmentForm";

export function NewCommitmentButton({
  trackerId,
  categories,
  draft,
  label = "New commitment",
  variant = "primary",
}: {
  trackerId: string;
  categories: { id: string; name: string }[];
  draft?: CommitmentDraft;
  label?: string;
  variant?: "primary" | "ghost";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="New commitment">
        <CommitmentForm trackerId={trackerId} categories={categories} draft={draft} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}
