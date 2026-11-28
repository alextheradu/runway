"use client";

import { useOptimistic, useTransition } from "react";
import { setTransactionCategory } from "@/lib/actions/budget";
import styles from "./transactions.module.css";

export function CategorySelect({
  trackerId,
  transactionId,
  value,
  ruleName,
  options,
}: {
  trackerId: string;
  transactionId: string;
  value: string | null;
  ruleName: string | null;
  options: { id: string; name: string }[];
}) {
  const [pending, start] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(value ?? "");
  return (
    <select
      className={styles.lineSelect}
      aria-label="Budget line"
      value={optimistic}
      data-auto={!optimistic || undefined}
      disabled={pending}
      onChange={(event) => {
        const next = event.target.value;
        start(async () => {
          setOptimistic(next);
          await setTransactionCategory(trackerId, transactionId, next || null);
        });
      }}
    >
      <option value="">{ruleName ? `Auto: ${ruleName}` : "Uncategorized"}</option>
      {options.map((option) => (
        <option key={option.id} value={option.id}>
          {option.name}
        </option>
      ))}
    </select>
  );
}
