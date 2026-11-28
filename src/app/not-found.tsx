import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import shell from "@/components/app/shell.module.css";

export default function NotFound() {
  return (
    <main className={shell.page}>
      <EmptyState title="Nothing here" action={<ButtonLink href="/trackers">Your trackers</ButtonLink>}>
        This page doesn&apos;t exist, or it&apos;s a tracker you haven&apos;t been added to.
      </EmptyState>
    </main>
  );
}
