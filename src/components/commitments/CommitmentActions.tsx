"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  deleteCommitment,
  linkPayment,
  setCommitmentStatus,
  setPaymentMatching,
  setRefunded,
  unlinkPayment,
} from "@/lib/actions/commitments";
import { repeatPer } from "@/lib/colors";
import type { CommitmentStatus } from "@/lib/db/schema";
import { formatCents } from "@/lib/money";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { CommitmentForm, type CommitmentDraft } from "./CommitmentForm";
import { PaymentsDialog, type PaymentChoices } from "./PaymentsDialog";
import styles from "./commitments.module.css";

export type Suggestion = { id: string; memo: string; date: string; amountCents: number };

export function CommitmentActions({
  trackerId,
  commitment,
  categories,
  suggestion,
  refundSuggestion,
  payments,
}: {
  trackerId: string;
  commitment: CommitmentDraft & { id: string; status: CommitmentStatus; refundedAt?: Date | null; matchMemo?: string | null };
  categories: { id: string; name: string }[];
  suggestion?: Suggestion;
  refundSuggestion?: Suggestion;
  /** Repeating items only: HCB payments linked to its charges, and ones that could be. */
  payments?: PaymentChoices;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [paying, setPaying] = useState(false);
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
  const repeating = !!commitment.repeats;
  const refundOwed = !repeating && !!commitment.refundCents && !commitment.refundedAt && commitment.status === "paid";
  const refund = (refunded: boolean, transactionId?: string) =>
    run(() => setRefunded(trackerId, commitment.id, refunded, transactionId));

  return (
    <div className={styles.actions}>
      {refundOwed && refundSuggestion && (
        <button type="button" className={styles.suggestion} disabled={pending} onClick={() => refund(true, refundSuggestion.id)}>
          <span className={styles.suggestionLead}>Refund landed?</span>
          <span className={styles.suggestionText}>
            {refundSuggestion.memo || "HCB deposit"} · {formatCents(refundSuggestion.amountCents)} · {refundSuggestion.date}
          </span>
          <span className={styles.suggestionCta}>Link it</span>
        </button>
      )}
      {repeating && payments?.suggestion && (
        <button
          type="button"
          className={styles.suggestion}
          disabled={pending}
          onClick={() => run(() => linkPayment(trackerId, commitment.id, payments.suggestion!.id))}
        >
          <span className={styles.suggestionLead}>Charge landed?</span>
          <span className={styles.suggestionText}>
            {payments.suggestion.memo || "HCB charge"} · {formatCents(-payments.suggestion.amountCents)} · {payments.suggestion.date}
          </span>
          <span className={styles.suggestionCta}>Link it</span>
        </button>
      )}
      {open && !repeating && suggestion && (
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
        {open && !repeating && (
          <Button size="sm" disabled={pending} onClick={() => setStatus("paid")}>
            Mark paid
          </Button>
        )}
        {repeating && payments && (
          <Button size="sm" variant={open && !payments.linked.length ? undefined : "quiet"} disabled={pending} onClick={() => setPaying(true)}>
            Payments{payments.linked.length > 0 && ` · ${payments.linked.length}`}
          </Button>
        )}
        {refundOwed && (
          <Button size="sm" disabled={pending} onClick={() => refund(true)}>
            Refund received
          </Button>
        )}
        {!repeating && !!commitment.refundCents && !!commitment.refundedAt && (
          <Button size="sm" variant="quiet" disabled={pending} onClick={() => refund(false)}>
            Undo refund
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
            {repeating ? "Stop" : "Cancel"}
          </Button>
        )}
        <Button size="sm" variant="quiet" iconOnly aria-label="Delete" disabled={pending} onClick={() => setConfirmDelete(true)}>
          🗑
        </Button>
      </div>
      {error && !paying && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {repeating && payments && (
        <PaymentsDialog
          open={paying}
          onClose={() => setPaying(false)}
          title={commitment.title ?? ""}
          chargeCents={(commitment.quantity ?? 1) * (commitment.unitCents ?? 0)}
          per={repeatPer[commitment.repeats!]}
          matchMemo={commitment.matchMemo ?? null}
          payments={payments}
          pending={pending}
          error={error}
          onLink={(transactionId) => run(() => linkPayment(trackerId, commitment.id, transactionId))}
          onUnlink={(transactionId) => run(() => unlinkPayment(trackerId, transactionId))}
          onMatching={(on) => run(() => setPaymentMatching(trackerId, commitment.id, on))}
        />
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
