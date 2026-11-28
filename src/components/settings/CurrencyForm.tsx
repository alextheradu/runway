"use client";

import { useActionState, useState } from "react";
import { updateCurrency } from "@/lib/actions/trackers";
import { formatCents, parseUnitValue, unitsToCents } from "@/lib/money";
import { Field, FormFoot, FormMessage, FormRow, formClass } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function CurrencyForm({
  tracker,
}: {
  tracker: { id: string; currencyName: string | null; unitValue: string; outstandingUnits: number };
}) {
  const [state, action] = useActionState(updateCurrency, null);
  const [name, setName] = useState(tracker.currencyName ?? "");
  const [value, setValue] = useState(tracker.unitValue);
  const [units, setUnits] = useState(tracker.outstandingUnits ? String(tracker.outstandingUnits) : "");
  const micros = parseUnitValue(value);
  const count = Number(units.replace(/[,\s_]/g, ""));
  const owed = micros !== null && Number.isSafeInteger(count) ? unitsToCents(count, micros) : null;

  return (
    <form action={action} className={formClass}>
      <input type="hidden" name="trackerId" value={tracker.id} />
      <FormRow>
        <Field label="Name" htmlFor="currencyName">
          <input id="currencyName" name="currencyName" maxLength={30} placeholder="coins" value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="$ each" htmlFor="unitValue">
          <input id="unitValue" name="unitValue" inputMode="decimal" placeholder="0.10" value={value} onChange={(event) => setValue(event.target.value)} disabled={!name} />
        </Field>
        <Field label="In circulation" htmlFor="outstandingUnits" hint="Or send it via the API">
          <input id="outstandingUnits" name="outstandingUnits" inputMode="numeric" placeholder="12,500" value={units} onChange={(event) => setUnits(event.target.value)} disabled={!name} />
        </Field>
      </FormRow>
      <FormFoot>
        <FormMessage state={state} />
        {name && owed !== null && <span>= {formatCents(owed)}</span>}
        <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
      </FormFoot>
    </form>
  );
}
