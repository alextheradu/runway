"use client";

import { useActionState } from "react";
import { updateIncome } from "@/lib/actions/trackers";
import { DollarInput, Field, FormFoot, FormMessage, FormRow, formClass } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function IncomeForm({ tracker }: { tracker: { id: string; rate: string; incomeMemo: string; fineMemo: string } }) {
  const [state, action] = useActionState(updateIncome, null);
  return (
    <form action={action} className={formClass}>
      <input type="hidden" name="trackerId" value={tracker.id} />
      <FormRow>
        <Field label="$ per WPS" htmlFor="rate" hint="10 approved hours">
          <DollarInput id="rate" name="rate" required defaultValue={tracker.rate} />
        </Field>
        <Field label="Income memo" htmlFor="incomeMemo" hint="Comma-separated">
          <input id="incomeMemo" name="incomeMemo" required defaultValue={tracker.incomeMemo} spellCheck={false} />
        </Field>
        <Field label="Fine memo" htmlFor="fineMemo" hint="Comma-separated">
          <input id="fineMemo" name="fineMemo" required defaultValue={tracker.fineMemo} spellCheck={false} />
        </Field>
      </FormRow>
      <FormFoot>
        <FormMessage state={state} />
        <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
      </FormFoot>
    </form>
  );
}
