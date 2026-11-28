"use client";

import { useActionState } from "react";
import { updateIncome } from "@/lib/actions/trackers";
import { DollarInput, Field, FormFoot, FormMessage, FormRow, formClass } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function IncomeForm({
  tracker,
  programs,
}: {
  tracker: { id: string; rate: string; incomeMemo: string; fineMemo: string; shipsYsws: string | null };
  programs: string[];
}) {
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
      <Field
        label="Import from Ships"
        htmlFor="shipsYsws"
        hint="No backend? Pull approved projects for this program from ships.hackclub.com on every sync. Ships only shows about the last 90 days, so older approvals won't import. Leave empty if your YSWS sends projects through the API."
      >
        <input
          id="shipsYsws"
          name="shipsYsws"
          list="ships-programs"
          defaultValue={tracker.shipsYsws ?? ""}
          placeholder="Program name, like Terra"
          autoComplete="off"
          spellCheck={false}
        />
        <datalist id="ships-programs">
          {programs.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </Field>
      <FormFoot>
        <FormMessage state={state} />
        <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
      </FormFoot>
    </form>
  );
}
