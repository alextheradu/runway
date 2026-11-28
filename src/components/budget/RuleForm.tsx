"use client";

import { useActionState, useRef, useEffect } from "react";
import { addRule } from "@/lib/actions/budget";
import { FormMessage } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import styles from "./budget.module.css";

export function RuleForm({ trackerId, categories }: { trackerId: string; categories: { id: string; name: string }[] }) {
  const [state, action] = useActionState(addRule, null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.message) form.current?.reset();
  }, [state]);
  return (
    <form ref={form} action={action} className={styles.ruleForm}>
      <input type="hidden" name="trackerId" value={trackerId} />

      <select name="field" aria-label="Field" defaultValue="memo">
        <option value="memo">memo contains</option>
        <option value="type">type is</option>
      </select>
      <input name="pattern" required maxLength={120} placeholder="amazon" aria-label="Text to match" />
      <span className={styles.ruleWord}>→</span>
      <select name="categoryId" required aria-label="Budget line" defaultValue="">
        <option value="" disabled>
          Budget line…
        </option>
        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </select>
      <SubmitButton size="md" pendingLabel="Adding…">
        Add rule
      </SubmitButton>
      <div className={styles.ruleMessage}>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
