import type { Metadata } from "next";
import { Suspense } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Logo } from "@/components/app/Logo";
import shell from "@/components/app/shell.module.css";

export const metadata: Metadata = { title: "Couldn't sign in" };

const reasons: Record<string, string> = {
  unverified: "Your Hack Club Auth email isn't verified yet. Verify it there, then sign in again.",
  denied: "Sign-in was cancelled.",
  state: "That sign-in link expired. Try again.",
  hca: "Hack Club Auth didn't answer. Try again in a minute.",
};

export default function AuthError(props: PageProps<"/auth/error">) {
  return (
    <>
      <header className={shell.topBar}>
        <Logo href="/" />
      </header>
      <main className={shell.page}>
        <Suspense>
          <Reason {...props} />
        </Suspense>
      </main>
    </>
  );
}

async function Reason({ searchParams }: PageProps<"/auth/error">) {
  const { reason } = await searchParams;
  return (
    <EmptyState
      title="Couldn't sign you in"
      action={
        <ButtonLink href="/auth/login" variant="primary" prefetch={false}>
          Try again
        </ButtonLink>
      }
    >
      {reasons[typeof reason === "string" ? reason : ""] ?? "Something went wrong signing in."}
    </EmptyState>
  );
}
