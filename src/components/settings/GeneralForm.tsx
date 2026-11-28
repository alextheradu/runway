"use client";

import { useActionState } from "react";
import { updateGeneral } from "@/lib/actions/trackers";
import { CheckRow, DollarInput, Field, FormFoot, FormMessage, FormRow, formClass } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function GeneralForm({
  tracker,
}: {
  tracker: { id: string; name: string; hcbSlug: string; reserve: string; startsOn: string | null; endsOn: string | null; countPlanned: boolean };
}) {
  const [state, action] = useActionState(updateGeneral, null);
  return (
    <form action={action} className={formClass}>
      <input type="hidden" name="trackerId" value={tracker.id} />
      <FormRow>
        <Field label="Name" htmlFor="name">
          <input id="name" name="name" required maxLength={80} defaultValue={tracker.name} />
        </Field>
        <Field label="HCB link" htmlFor="hcbLink">
          <input id="hcbLink" name="hcbLink" required defaultValue={`hcb.hackclub.com/${tracker.hcbSlug}`} spellCheck={false} />
        </Field>
      </FormRow>
      <FormRow>
        <Field label="Program starts" htmlFor="startsOn">
          <input id="startsOn" name="startsOn" type="date" defaultValue={tracker.startsOn ?? ""} />
        </Field>
        <Field label="Program ends" htmlFor="endsOn">
          <input id="endsOn" name="endsOn" type="date" defaultValue={tracker.endsOn ?? ""} />
        </Field>
        <Field label="Reserve" htmlFor="reserve">
          <DollarInput id="reserve" name="reserve" defaultValue={tracker.reserve} />
        </Field>
      </FormRow>
      <CheckRow name="countPlanned" defaultChecked={tracker.countPlanned}>
        Count planned items as spent
      </CheckRow>
      <FormFoot>
        <FormMessage state={state} />
        <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
      </FormFoot>
    </form>
  );
}
