"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { addMember, removeMember } from "@/lib/actions/trackers";
import { roleLabels } from "@/lib/access";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Field, FormMessage } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import styles from "@/components/app/forms.module.css";

export function Members({
  trackerId,
  members,
  me,
  canManage,
}: {
  trackerId: string;
  members: { email: string; role: "owner" | "editor"; staff: boolean; name: string | null; slackId: string | null }[];
  me: string;
  canManage: boolean;
}) {
  const [state, action] = useActionState(addMember, null);
  const [pending, start] = useTransition();
  const [removeError, setRemoveError] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.message) form.current?.reset();
  }, [state]);

  return (
    <>
      <ul className={styles.memberList} role="list">
        {members.map((member) => (
          <li key={member.email} className={styles.member}>
            <Avatar slackId={member.slackId} label={member.name ?? member.email} />
            <span className={styles.memberEmail}>
              {member.email}
              {member.email === me && " (you)"}
            </span>
            {member.staff && <Chip tone="neutral" dashed>Hack Club</Chip>}
            <Chip tone={member.role === "owner" ? "accent" : "neutral"}>{roleLabels[member.role]}</Chip>
            {(canManage || member.email === me) && (
              <Button
                size="sm"
                variant="quiet"
                disabled={pending}
                onClick={() =>
                  start(async () => {
                    const result = await removeMember(trackerId, member.email);
                    setRemoveError(result?.error ?? null);
                  })
                }
              >
                {member.email === me ? "Leave" : "Remove"}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {removeError && <FormMessage state={{ error: removeError }} />}
      {canManage ? (
        <form ref={form} action={action} className={styles.inline}>
          <input type="hidden" name="trackerId" value={trackerId} />
          <Field label="Add by email" htmlFor="memberEmail">
            <input id="memberEmail" name="email" type="email" required placeholder="organizer@gmail.com" />
          </Field>
          <select name="role" aria-label="Role" defaultValue="editor">
            <option value="editor">Organizer</option>
            <option value="owner">Owner (staff only)</option>
          </select>
          <SubmitButton pendingLabel="Adding…">Add</SubmitButton>
        </form>
      ) : (
        <p className={styles.note}>Staff manage people.</p>
      )}
      <FormMessage state={state} />
    </>
  );
}
