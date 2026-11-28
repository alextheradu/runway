import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { isStaff, requireUser } from "@/lib/auth/session";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { Logo } from "@/components/app/Logo";
import { PageSkeleton } from "@/components/app/TrackerShell";
import { NewTrackerForm } from "@/components/app/NewTrackerForm";
import shell from "@/components/app/shell.module.css";
import styles from "../trackers.module.css";

export const metadata: Metadata = { title: "New tracker" };

export default function NewTrackerPage() {
  return (
    <>
      <header className={shell.topBar}>
        <Logo />
        <Link href="/trackers" className={styles.back}>
          ← All trackers
        </Link>
      </header>
      <main className={`${shell.page} ${styles.narrow}`}>
        <PageHeader title="New tracker" />
        <Suspense fallback={<PageSkeleton />}>
          <Gate />
        </Suspense>
      </main>
    </>
  );
}

async function Gate() {
  const user = await requireUser("/trackers/new");
  if (!isStaff(user))
    return (
      <EmptyState title="Staff only">Ask your Hack Club contact to add {user.email}.</EmptyState>
    );
  return (
    <Panel>
      <NewTrackerForm />
    </Panel>
  );
}
