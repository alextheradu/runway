import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth/session";
import { ButtonLink } from "@/components/ui/Button";
import { Logo } from "@/components/app/Logo";
import { ThemeToggle } from "@/components/app/ThemeToggle";
import shell from "@/components/app/shell.module.css";
import styles from "./landing.module.css";

export default function Landing() {
  return (
    <>
      <header className={shell.topBar}>
        <Logo href="/" />
        <ThemeToggle />
      </header>
      <main className={styles.landing}>
        <Suspense>
          <RedirectIfSignedIn />
        </Suspense>
        <h1 className={styles.title}>YSWS budgets that don&apos;t go negative.</h1>
        <p className={styles.lede}>HCB balance, WPS income, shop orders and fines in one place.</p>
        <ButtonLink href="/auth/login" variant="primary" size="lg" prefetch={false}>
          Sign in with Hack Club
        </ButtonLink>
      </main>
    </>
  );
}

async function RedirectIfSignedIn() {
  if (await getCurrentUser()) redirect("/trackers");
  return null;
}
