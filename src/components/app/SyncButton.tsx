"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { syncNow } from "@/lib/actions/trackers";
import { Button } from "@/components/ui/Button";
import styles from "./overview.module.css";

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function ago(iso: string | null, now: number) {
  if (!iso) return "never";
  const seconds = Math.round((Date.parse(iso) - now) / 1000);
  if (Math.abs(seconds) < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  return relative.format(Math.round(hours / 24), "day");
}

export function SyncButton({ trackerId, lastSyncedAt, error, autoSync }: { trackerId: string; lastSyncedAt: string | null; error: string | null; autoSync: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const started = useRef(false);

  const sync = () =>
    start(async () => {
      const result = await syncNow(trackerId);
      setMessage(result?.error ?? result?.message ?? null);
      setNow(Date.now());
      router.refresh();
    });

  useEffect(() => {
    if (autoSync && !started.current) {
      started.current = true;
      sync();
    }
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className={styles.sync}>
      <span className={styles.syncText} data-error={(!pending && error) || undefined} role="status">
        {pending ? "Syncing…" : message ?? (error ? error : ago(lastSyncedAt, now))}
      </span>
      <Button size="sm" onClick={sync} disabled={pending}>
        {pending ? "Syncing…" : "Sync"}
      </Button>
    </div>
  );
}
