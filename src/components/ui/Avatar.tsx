"use client";

import { useState } from "react";
import { initialsOf, slackAvatarUrl } from "@/lib/slack";
import styles from "./ui.module.css";

/** Slack profile picture with initials underneath, shown when there's no Slack ID or the picture fails. */
export function Avatar({ slackId, label, size = 26 }: { slackId?: string | null; label: string; size?: number }) {
  const url = slackAvatarUrl(slackId);
  const [failed, setFailed] = useState(false);
  return (
    <span className={styles.avatar} style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }} aria-hidden>
      {initialsOf(label)}
      {url && !failed && (
        // eslint-disable-next-line @next/next/no-img-element -- remote redirect, nothing for next/image to optimize
        <img src={url} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      )}
    </span>
  );
}
