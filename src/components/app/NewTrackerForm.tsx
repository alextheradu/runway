"use client";

import { useActionState, useEffect, useState } from "react";
import { createTracker, previewHcb, type HcbPreview } from "@/lib/actions/trackers";
import { parseHcbSlug } from "@/lib/hcbLink";
import { formatCents } from "@/lib/money";
import { Field, FormFoot, FormMessage, FormRow, formClass } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import styles from "./forms.module.css";

export function NewTrackerForm() {
  const [state, action] = useActionState(createTracker, null);
  const [link, setLink] = useState("");
  const [name, setName] = useState("");
  const [lookup, setLookup] = useState<{ slug: string; result: HcbPreview } | null>(null);
  const slug = parseHcbSlug(link);
  const preview = slug && lookup?.slug === slug ? lookup.result : null;
  const checking = !!slug && !preview;

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await previewHcb(slug);
      if (cancelled) return;
      setLookup({ slug, result });
      if (result.ok) setName((current) => current || result.name);
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [slug]);

  return (
    <form action={action} className={formClass}>
      <Field label="HCB link" htmlFor="hcbLink" hint="Transparency Mode must be on">
        <input
          id="hcbLink"
          name="hcbLink"
          required
          autoFocus
          autoComplete="off"
          spellCheck={false}
          placeholder="hcb.hackclub.com/your-ysws"
          value={link}
          onChange={(event) => setLink(event.target.value)}
        />
      </Field>

      {link && !slug && <p className={styles.previewError}>Not an HCB link</p>}
      {checking && <p className={styles.previewMuted}>Checking…</p>}
      {!checking && preview?.ok === false && <p className={styles.previewError}>{preview.error}</p>}
      {!checking && preview?.ok && (
        <div className={styles.preview}>
          {preview.logo ? (
            <img src={preview.logo} alt="" className={styles.previewLogo} />
          ) : (
            <span className={styles.previewLogo} aria-hidden />
          )}
          <span className={styles.previewText}>
            <strong>{preview.name}</strong>
            <span>hcb/{preview.slug}</span>
          </span>
          <span className={styles.previewBalance}>
            <span>Balance</span>
            <strong>{formatCents(preview.balanceCents)}</strong>
          </span>
        </div>
      )}

      <Field label="Tracker name" htmlFor="name">
        <input id="name" name="name" required maxLength={80} placeholder="cont.d" value={name} onChange={(event) => setName(event.target.value)} />
      </Field>

      <FormRow>
        <Field label="Starts" htmlFor="startsOn">
          <input id="startsOn" name="startsOn" type="date" />
        </Field>
        <Field label="Ends" htmlFor="endsOn">
          <input id="endsOn" name="endsOn" type="date" />
        </Field>
      </FormRow>

      <FormFoot>
        <FormMessage state={state} />
        <SubmitButton pendingLabel="Syncing…" disabled={preview?.ok === false}>
          Create
        </SubmitButton>
      </FormFoot>
    </form>
  );
}
