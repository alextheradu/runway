"use client";

import { useOptimistic, useState, useTransition } from "react";
import { addRuleFromLedger, setTransactionCategory } from "@/lib/actions/budget";
import { suggestPattern } from "@/lib/budget";
import styles from "./transactions.module.css";

export function CategorySelect({
  trackerId,
  transactionId,
  memo,
  value,
  ruleName,
  options,
}: {
  trackerId: string;
  transactionId: string;
  memo: string;
  value: string | null;
  ruleName: string | null;
  options: { id: string; name: string }[];
}) {
  const [pending, start] = useTransition();
  const [optimistic, setOptimistic] = useOptimistic(value ?? "");
  // After a manual pick on a row no rule covers, offer to make that pick a rule for similar memos.
  const [offer, setOffer] = useState<{ categoryId: string; pattern: string } | null>(null);
  const [result, setResult] = useState<{ error?: string; message?: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const lineName = (id: string) => options.find((option) => option.id === id)?.name ?? "this line";

  return (
    <div className={styles.lineControl}>
      <select
        className={styles.lineSelect}
        aria-label="Budget line"
        value={optimistic}
        data-auto={!optimistic || undefined}
        disabled={pending}
        onChange={(event) => {
          const next = event.target.value;
          setResult(null);
          setOffer(next && !ruleName && memo.trim() ? { categoryId: next, pattern: suggestPattern(memo) } : null);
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

      {offer && (
        <form
          className={styles.ruleOffer}
          onSubmit={(event) => {
            event.preventDefault();
            startSaving(async () => {
              const outcome = await addRuleFromLedger(trackerId, offer.categoryId, offer.pattern);
              setResult(outcome);
              if (!outcome?.error) setOffer(null);
            });
          }}
        >
          <label htmlFor={`rule-${transactionId}`}>Always put memos with</label>
          <input
            id={`rule-${transactionId}`}
            value={offer.pattern}
            maxLength={120}
            spellCheck={false}
            onChange={(event) => setOffer({ ...offer, pattern: event.target.value })}
          />
          <span>in {lineName(offer.categoryId)}?</span>
          <span className={styles.ruleOfferActions}>
            <button type="submit" className={styles.ruleOfferYes} disabled={saving || !offer.pattern.trim()}>
              {saving ? "Adding…" : "Make rule"}
            </button>
            <button type="button" className={styles.linkButton} onClick={() => setOffer(null)}>
              Just this one
            </button>
          </span>
        </form>
      )}
      {result?.error && <span className={styles.refundError}>{result.error}</span>}
      {result?.message && (
        <span className={styles.ruleDone} role="status">
          ✓ {result.message}
        </span>
      )}
    </div>
  );
}
