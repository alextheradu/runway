"use client";

import { useActionState, useEffect } from "react";
import { saveCategory } from "@/lib/actions/budget";
import { categoryColors } from "@/lib/colors";
import { centsToInput } from "@/lib/money";
import { colorVar } from "@/components/ui/Chip";
import { DollarInput, Field, FormFoot, FormMessage, FormRow, formClass } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import styles from "./budget.module.css";

export function CategoryForm({
  trackerId,
  category,
  onDone,
}: {
  trackerId: string;
  category?: { id: string; name: string; color: string; allocatedCents: number };
  onDone?: () => void;
}) {
  const [state, action] = useActionState(saveCategory, null);
  useEffect(() => {
    if (state?.message) onDone?.();
  }, [state, onDone]);

  return (
    <form action={action} className={formClass}>
      <input type="hidden" name="trackerId" value={trackerId} />
      {category && <input type="hidden" name="id" value={category.id} />}
      <FormRow>
        <Field label="Name" htmlFor="categoryName">
          <input id="categoryName" name="name" required maxLength={60} defaultValue={category?.name} placeholder="Hardware grants" autoFocus />
        </Field>
        <Field label="Budget" htmlFor="allocated">
          <DollarInput id="allocated" name="allocated" defaultValue={category?.allocatedCents ? centsToInput(category.allocatedCents) : ""} />
        </Field>
      </FormRow>
      <fieldset className={styles.colors}>
        <legend className={styles.colorsLegend}>Color</legend>
        {categoryColors.map((color) => (
          <label key={color} className={styles.colorOption} style={{ "--tone": colorVar(color) } as React.CSSProperties}>
            <input type="radio" name="color" value={color} defaultChecked={(category?.color ?? "slate") === color} />
            <span className="sr-only">{color}</span>
          </label>
        ))}
      </fieldset>
      <FormFoot>
        <FormMessage state={state} />
        <SubmitButton pendingLabel="Saving…">{category ? "Save" : "Add line"}</SubmitButton>
      </FormFoot>
    </form>
  );
}
