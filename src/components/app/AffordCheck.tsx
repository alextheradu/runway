"use client";

import { useState } from "react";
import { formatCents, parseDollars } from "@/lib/money";
import { DollarInput } from "@/components/ui/Field";
import { NewCommitmentButton } from "@/components/commitments/NewCommitmentButton";
import styles from "./overview.module.css";

export function AffordCheck({ freeCents, trackerId, categories }: { freeCents: number; trackerId: string; categories: { id: string; name: string }[] }) {
  const [value, setValue] = useState("");
  const cents = parseDollars(value);
  const after = cents !== null && cents > 0 ? freeCents - cents : null;

  return (
    <div className={styles.afford}>
      <DollarInput id="afford" aria-label="Amount" value={value} onChange={(event) => setValue(event.target.value)} placeholder="Amount" />
      <p className={styles.affordAnswer} data-tone={after === null ? undefined : after < 0 ? "danger" : "ok"} aria-live="polite">
        {after === null ? "\u00a0" : after < 0 ? `No · ${formatCents(-after)} short` : `Yes · ${formatCents(after)} left`}
      </p>
      {after !== null && (
        <NewCommitmentButton
          trackerId={trackerId}
          categories={categories}
          variant="ghost"
          label={after < 0 ? "Log as planned" : "Log it"}
          draft={{ unitCents: cents ?? undefined, status: after < 0 ? "planned" : "committed", kind: "external" }}
        />
      )}
    </div>
  );
}
