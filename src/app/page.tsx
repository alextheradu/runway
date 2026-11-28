import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/session";
import { ButtonLink } from "@/components/ui/Button";
import styles from "./landing.module.css";

export default function Landing() {
  return (
    <main className={styles.landing}>
      <Suspense>
        <RedirectIfSignedIn />
      </Suspense>
      <h1 className={styles.title}>Log in to Runway</h1>
      <ButtonLink href="/auth/login" variant="primary" size="lg" prefetch={false}>
        Sign in with Hack Club
      </ButtonLink>
    </main>
  );
}

async function RedirectIfSignedIn() {
  if (await getCurrentUser()) redirect("/trackers");
  return null;
}
