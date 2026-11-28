"use client";

import { useActionState, useEffect, useState } from "react";
import { recordFine } from "@/lib/actions/projects";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { DollarInput, Field, FormFoot, FormMessage, formClass } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function FineButton({ trackerId, projects }: { trackerId: string; projects: { id: string; title: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Record fine</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Record fine">
        <FineForm trackerId={trackerId} projects={projects} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function FineForm({ trackerId, projects, onDone }: { trackerId: string; projects: { id: string; title: string }[]; onDone: () => void }) {
  const [state, action] = useActionState(recordFine, null);
  useEffect(() => {
    if (state?.message) onDone();
  }, [state, onDone]);
  return (
    <form action={action} className={formClass}>
      <input type="hidden" name="trackerId" value={trackerId} />
      <Field label="Amount" htmlFor="fineAmount">
        <DollarInput id="fineAmount" name="amount" required autoFocus />
      </Field>
      <Field label="Project" htmlFor="fineProject">
        <select id="fineProject" name="projectId" defaultValue="">
          <option value="">None</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.title}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Reason" htmlFor="fineReason">
        <input id="fineReason" name="reason" maxLength={1000} />
      </Field>
      <FormFoot>
        <FormMessage state={state} />
        <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
      </FormFoot>
    </form>
  );
}
