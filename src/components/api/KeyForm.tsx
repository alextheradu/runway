"use client";

import { useActionState, useState, useTransition } from "react";
import { createKey, deleteKey } from "@/lib/actions/apiKeys";
import { Button } from "@/components/ui/Button";
import { FormMessage } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import styles from "./api.module.css";

export function KeyForm({ trackerId }: { trackerId: string }) {
  const [state, action] = useActionState(createKey, null);
  const [copied, setCopied] = useState(false);
  return (
    <div className={styles.keyForm}>
      <form action={action} className={styles.inline}>
        <input type="hidden" name="trackerId" value={trackerId} />
        <input name="name" required maxLength={60} placeholder="Key name, e.g. contd" aria-label="Key name" />
        <SubmitButton pendingLabel="Creating…">Create key</SubmitButton>
      </form>
      {state?.secret && (
        <div className={styles.secret}>
          <code>{state.secret}</code>
          <Button
            size="sm"
            onClick={async () => {
              await navigator.clipboard.writeText(state.secret!);
              setCopied(true);
            }}
          >
            {copied ? "Copied" : "Copy"}
          </Button>
          <span className={styles.warn}>Shown once.</span>
        </div>
      )}
      {state?.error && <FormMessage state={state} />}
    </div>
  );
}

export function DeleteKey({ trackerId, keyId }: { trackerId: string; keyId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button size="sm" variant="quiet" disabled={pending} onClick={() => start(async () => void (await deleteKey(trackerId, keyId)))}>
      Delete
    </Button>
  );
}
