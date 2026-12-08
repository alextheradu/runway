"use client";

import { formatCents } from "@/lib/money";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import styles from "@/components/app/transactions.module.css";

export type Payment = { id: string; memo: string; date: string; amountCents: number };

export type PaymentChoices = {
  /** Payments already linked, each with the charge date it covers. */
  linked: (Payment & { charge: string })[];
  candidates: Payment[];
  suggestion?: Payment;
};

/** Link HCB payments to the charges of a repeating commitment, and see which ones are linked. */
export function PaymentsDialog({
  open,
  onClose,
  title,
  chargeCents,
  per,
  matchMemo,
  payments,
  pending,
  error,
  onLink,
  onUnlink,
  onMatching,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  chargeCents: number;
  per: string;
  matchMemo: string | null;
  payments: PaymentChoices;
  pending: boolean;
  error: string | null;
  onLink: (transactionId: string) => void;
  onUnlink: (transactionId: string) => void;
  onMatching: (on: boolean) => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="Payments">
      <p className={styles.dialogLead}>
        {title} · {formatCents(chargeCents)} / {per}
      </p>

      <section className={styles.dialogSection}>
        <h3>Which HCB transaction paid a charge?</h3>
        <p className={styles.muted}>
          Link it once. That charge counts as paid, and later payments with the same memo and amount link themselves as
          soon as they land.
        </p>
        {payments.candidates.length ? (
          <ul className={styles.candidates}>
            {payments.candidates.map((item) => (
              <li key={item.id}>
                <span>
                  <strong>{item.memo || "HCB transaction"}</strong>
                  <span className={styles.muted}>
                    {" "}
                    · {item.date}
                    {item.amountCents === -chargeCents && " · same amount"}
                  </span>
                </span>
                <span>{formatCents(item.amountCents, { signed: true })}</span>
                <Button size="sm" disabled={pending} onClick={() => onLink(item.id)}>
                  Link
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>No unlinked money out yet. Sync once the charge shows on HCB.</p>
        )}
      </section>

      {payments.linked.length > 0 && (
        <section className={styles.dialogSection}>
          <h3>Linked</h3>
          <ul className={styles.candidates}>
            {payments.linked.map((item) => (
              <li key={item.id}>
                <span>
                  <strong>{item.memo || "HCB transaction"}</strong>
                  <span className={styles.muted}>
                    {" "}
                    · {item.date} · pays the {item.charge} charge
                  </span>
                </span>
                <span>{formatCents(item.amountCents, { signed: true })}</span>
                <Button size="sm" variant="quiet" disabled={pending} onClick={() => onUnlink(item.id)}>
                  Unlink
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(matchMemo || payments.linked.length > 0) && (
        <section className={styles.dialogSection}>
          {matchMemo ? (
            <p className={styles.muted}>
              On every sync, “{matchMemo}” for {formatCents(chargeCents)} gets linked on its own.{" "}
              <button type="button" className={styles.linkButton} disabled={pending} onClick={() => onMatching(false)}>
                Stop matching
              </button>
            </p>
          ) : (
            <p className={styles.muted}>
              New payments aren&apos;t linked on their own right now.{" "}
              <button type="button" className={styles.linkButton} disabled={pending} onClick={() => onMatching(true)}>
                Match them again
              </button>
            </p>
          )}
        </section>
      )}
      {error && (
        <p className={styles.refundError} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
