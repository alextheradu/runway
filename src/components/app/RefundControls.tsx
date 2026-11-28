"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { expectRefund, mergeRefund } from "@/lib/actions/budget";
import { centsToInput, formatCents, parseDollars } from "@/lib/money";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Dialog } from "@/components/ui/Dialog";
import { DollarInput, Field } from "@/components/ui/Field";
import styles from "./transactions.module.css";

export type Deposit = { id: string; memo: string; date: string; amountCents: number };

export function RefundControls({
  trackerId,
  purchase,
  landed,
  candidates,
}: {
  trackerId: string;
  purchase: { id: string; memo: string; amountCents: number; refundCents: number | null };
  landed: Deposit | null;
  candidates: Deposit[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cost = -purchase.amountCents;
  const due = !landed && !!purchase.refundCents;
  const want = purchase.refundCents || cost;
  const suggestion = due ? candidates.find((item) => item.amountCents === want) : undefined;

  const run = (task: () => Promise<{ error?: string } | null>, after?: () => void) =>
    start(async () => {
      const result = await task();
      setError(result?.error ?? null);
      if (!result?.error) after?.();
      router.refresh();
    });
  const merge = (refundId: string | null) => run(() => mergeRefund(trackerId, purchase.id, refundId), () => setOpen(false));

  return (
    <span className={styles.refund}>
      {landed && (
        <>
          <Chip tone="ok">
            Refunded {formatCents(landed.amountCents)} · {landed.date}
          </Chip>
          <button type="button" className={styles.linkButton} disabled={pending} onClick={() => merge(null)}>
            Unmerge
          </button>
        </>
      )}
      {due && (
        <>
          <Chip tone="cyan" dashed>
            Refund due {formatCents(purchase.refundCents ?? 0)}
          </Chip>
          {suggestion && (
            <button type="button" className={styles.suggestion} disabled={pending} onClick={() => merge(suggestion.id)}>
              <strong>Landed?</strong> {suggestion.memo || "HCB deposit"} · {suggestion.date} · Merge
            </button>
          )}
          <button type="button" className={styles.linkButton} disabled={pending} onClick={() => setOpen(true)}>
            Edit
          </button>
        </>
      )}
      {!landed && !due && (
        <button type="button" className={styles.linkButton} disabled={pending} onClick={() => setOpen(true)}>
          Refund…
        </button>
      )}
      {error && !open && (
        <span className={styles.refundError} role="alert">
          {error}
        </span>
      )}

      <Dialog open={open} onClose={() => setOpen(false)} title="Refund">
        <p className={styles.dialogLead}>
          {purchase.memo || "This purchase"} · {formatCents(cost)}
        </p>

        <section className={styles.dialogSection}>
          <h3>Already came back?</h3>
          <p className={styles.muted}>Pick the deposit. The two merge into one row and drop out of spend.</p>
          {candidates.length ? (
            <ul className={styles.candidates}>
              {candidates.map((item) => (
                <li key={item.id}>
                  <span>
                    <strong>{item.memo || "HCB deposit"}</strong>
                    <span className={styles.muted}>
                      {" "}
                      · {item.date}
                      {item.amountCents === want && " · same amount"}
                    </span>
                  </span>
                  <span className={styles.in}>{formatCents(item.amountCents, { signed: true })}</span>
                  <Button size="sm" disabled={pending} onClick={() => merge(item.id)}>
                    Merge
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.muted}>No unused deposits on or after this date.</p>
          )}
        </section>

        <section className={styles.dialogSection}>
          <h3>Still waiting on it?</h3>
          <p className={styles.muted}>It won&apos;t count as spent, and shows as due until you merge the deposit.</p>
          <form
            className={styles.expectForm}
            onSubmit={(event) => {
              event.preventDefault();
              const raw = String(new FormData(event.currentTarget).get("amount") ?? "").trim();
              const cents = raw ? parseDollars(raw) : cost;
              if (cents === null || cents <= 0) return setError("Refund needs to be a dollar amount above zero.");
              run(() => expectRefund(trackerId, purchase.id, cents), () => setOpen(false));
            }}
          >
            <Field label="Coming back" htmlFor={`refund-${purchase.id}`} hint="Blank: the full amount.">
              <DollarInput
                id={`refund-${purchase.id}`}
                name="amount"
                defaultValue={purchase.refundCents ? centsToInput(purchase.refundCents) : ""}
                placeholder={centsToInput(cost)}
              />
            </Field>
            <Button type="submit" disabled={pending}>
              {due ? "Save" : "Expect refund"}
            </Button>
          </form>
          {due && (
            <Button
              variant="quiet"
              size="sm"
              disabled={pending}
              onClick={() => run(() => expectRefund(trackerId, purchase.id, null), () => setOpen(false))}
            >
              Not coming after all
            </Button>
          )}
        </section>
        {error && (
          <p className={styles.refundError} role="alert">
            {error}
          </p>
        )}
      </Dialog>
    </span>
  );
}
