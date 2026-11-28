"use client";

import { useActionState, useEffect, useState } from "react";
import { saveCommitment } from "@/lib/actions/commitments";
import { kindLabels } from "@/lib/colors";
import { centsToInput, formatCents, parseDollars } from "@/lib/money";
import { DollarInput, Field, FormFoot, FormMessage, FormRow, formClass } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import styles from "./commitments.module.css";

export type CommitmentDraft = {
  id?: string;
  title?: string;
  kind?: keyof typeof kindLabels;
  status?: "planned" | "committed" | "paid" | "cancelled";
  quantity?: number;
  unitCents?: number;
  categoryId?: string | null;
  dueOn?: string | null;
  notes?: string | null;
};

export function CommitmentForm({
  trackerId,
  categories,
  draft = {},
  onDone,
}: {
  trackerId: string;
  categories: { id: string; name: string }[];
  draft?: CommitmentDraft;
  onDone?: () => void;
}) {
  const [state, action] = useActionState(saveCommitment, null);
  const [quantity, setQuantity] = useState(String(draft.quantity ?? 1));
  const [unitCost, setUnitCost] = useState(draft.unitCents ? centsToInput(draft.unitCents) : "");

  useEffect(() => {
    if (state?.message) onDone?.();
  }, [state, onDone]);

  const unitCents = parseDollars(unitCost);
  const count = Number(quantity);
  const total = unitCents !== null && Number.isInteger(count) && count > 0 ? unitCents * count : null;
  const closed = draft.status === "paid" || draft.status === "cancelled";

  return (
    <form action={action} className={formClass}>
      <input type="hidden" name="trackerId" value={trackerId} />
      {draft.id && <input type="hidden" name="id" value={draft.id} />}

      <Field label="Title" htmlFor="title">
        <input id="title" name="title" required maxLength={140} defaultValue={draft.title} placeholder="Shop batch, week 3" autoFocus />
      </Field>

      <FormRow>
        <Field label="Kind" htmlFor="kind">
          <select id="kind" name="kind" defaultValue={draft.kind ?? "shop"}>
            {Object.entries(kindLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Budget line" htmlFor="categoryId">
          <select id="categoryId" name="categoryId" defaultValue={draft.categoryId ?? ""}>
            <option value="">None</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </Field>
      </FormRow>

      <FormRow>
        <Field label="Quantity" htmlFor="quantity">
          <input id="quantity" name="quantity" inputMode="numeric" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
        </Field>
        <Field label="Cost each" htmlFor="unitCost">
          <DollarInput id="unitCost" name="unitCost" required value={unitCost} onChange={(event) => setUnitCost(event.target.value)} />
        </Field>
        <Field label="Due" htmlFor="dueOn">
          <input id="dueOn" name="dueOn" type="date" defaultValue={draft.dueOn ?? ""} />
        </Field>
      </FormRow>

      {!closed && (
        <fieldset className={styles.statusPick}>
          <legend className="sr-only">How sure is it?</legend>
          <label>
            <input type="radio" name="status" value="committed" defaultChecked={draft.status !== "planned"} />
            <span>
              <strong>Committed</strong>
            </span>
          </label>
          <label>
            <input type="radio" name="status" value="planned" defaultChecked={draft.status === "planned"} />
            <span>
              <strong>Planned</strong>
            </span>
          </label>
        </fieldset>
      )}

      <Field label="Notes" htmlFor="notes">
        <textarea id="notes" name="notes" defaultValue={draft.notes ?? ""} />
      </Field>

      <FormFoot>
        <FormMessage state={state} />
        {total !== null && <span className={styles.total}>Total {formatCents(total)}</span>}
        <SubmitButton pendingLabel="Saving…">{draft.id ? "Save" : "Add"}</SubmitButton>
      </FormFoot>
    </form>
  );
}
