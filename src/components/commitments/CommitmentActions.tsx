"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteCommitment, setCommitmentStatus } from "@/lib/actions/commitments";
import type { CommitmentStatus } from "@/lib/db/schema";
import { formatCents } from "@/lib/money";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { CommitmentForm, type CommitmentDraft } from "./CommitmentForm";
import styles from "./commitments.module.css";

export type Suggestion = { id: string; memo: string; date: string; amountCents: number };

export function CommitmentActions({
  trackerId,
  commitment,
  categories,
  suggestion,
}: {
  trackerId: string;
  commitment: CommitmentDraft & { id: string; status: CommitmentStatus };
  categories: { id: string; name: string }[];
  suggestion?: Suggestion;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = (task: () => Promise<{ error?: string } | null>) =>
    start(async () => {
      const result = await task();
      setError(result?.error ?? null);
      router.refresh();
    });

  const setStatus = (status: CommitmentStatus, transactionId?: string) =>
    run(() => setCommitmentStatus(trackerId, commitment.id, status, transactionId));

  const open = commitment.status === "planned" || commitment.status === "committed";

  return (
    <div className={styles.actions}>
      {open && suggestion && (
        <button type="button" className={styles.suggestion} disabled={pending} onClick={() => setStatus("paid", suggestion.id)}>
          <span className={styles.suggestionLead}>Looks paid</span>
          <span className={styles.suggestionText}>
            {suggestion.memo || "HCB charge"} · {formatCents(-suggestion.amountCents)} · {suggestion.date}
          </span>
          <span className={styles.suggestionCta}>Link it</span>
        </button>
      )}
      <div className={styles.buttons}>
        {commitment.status === "planned" && (
          <Button size="sm" disabled={pending} onClick={() => setStatus("committed")}>
            Commit
          </Button>
        )}
        {open && (
          <Button size="sm" disabled={pending} onClick={() => setStatus("paid")}>
            Mark paid
          </Button>
        )}
        {!open && (
          <Button size="sm" variant="quiet" disabled={pending} onClick={() => setStatus("committed")}>
            Reopen
          </Button>
        )}
        <Button size="sm" variant="quiet" disabled={pending} onClick={() => setEditing(true)}>
          Edit
        </Button>
        {open && (
          <Button size="sm" variant="quiet" disabled={pending} onClick={() => setStatus("cancelled")}>
            Cancel
          </Button>
        )}
        <Button size="sm" variant="quiet" iconOnly aria-label="Delete" disabled={pending} onClick={() => setConfirmDelete(true)}>
          🗑
        </Button>
      </div>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <Dialog open={editing} onClose={() => setEditing(false)} title="Edit commitment">
        <CommitmentForm
          trackerId={trackerId}
          categories={categories}
          draft={commitment}
          onDone={() => {
            setEditing(false);
            router.refresh();
          }}
        />
      </Dialog>
      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete this?">
        <p className={styles.confirmText}>
          “{commitment.title}” will be gone for good.
        </p>
        <div className={styles.confirmFoot}>
          <Button variant="quiet" onClick={() => setConfirmDelete(false)}>
            Keep it
          </Button>
          <Button
            variant="danger"
            disabled={pending}
            onClick={() => {
              setConfirmDelete(false);
              run(() => deleteCommitment(trackerId, commitment.id));
            }}
          >
            Delete
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
