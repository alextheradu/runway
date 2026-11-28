"use client";

import { useActionState } from "react";
import { deleteTracker } from "@/lib/actions/trackers";
import { Field, FormFoot, FormMessage, formClass } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function DeleteTracker({ trackerId, name }: { trackerId: string; name: string }) {
  const [state, action] = useActionState(deleteTracker, null);
  return (
    <form action={action} className={formClass}>
      <input type="hidden" name="trackerId" value={trackerId} />
      <Field label={`Type “${name}” to delete`} htmlFor="confirm" hint="HCB is not affected.">
        <input id="confirm" name="confirm" autoComplete="off" />
      </Field>
      <FormFoot>
        <FormMessage state={state} />
        <SubmitButton variant="danger" pendingLabel="Deleting…">
          Delete tracker
        </SubmitButton>
      </FormFoot>
    </form>
  );
}
