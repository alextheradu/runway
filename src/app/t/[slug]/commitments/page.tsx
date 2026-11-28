import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { commitmentTotal, isOpen } from "@/lib/budget";
import { formatCents } from "@/lib/money";
import { getOverview } from "@/lib/overview";
import { getTrackerOr404 } from "@/lib/trackers";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { PageSkeleton } from "@/components/app/TrackerShell";
import { CommitmentList } from "@/components/commitments/CommitmentList";
import { NewCommitmentButton } from "@/components/commitments/NewCommitmentButton";
import { buttonClass } from "@/components/ui/Button";
import styles from "@/components/commitments/commitments.module.css";

export const metadata: Metadata = { title: "Commitments" };

const views = { open: "Open", closed: "Paid & cancelled", all: "All" } as const;
type View = keyof typeof views;

export default function CommitmentsPage(props: PageProps<"/t/[slug]/commitments">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Commitments {...props} />
    </Suspense>
  );
}

async function Commitments({ params, searchParams }: PageProps<"/t/[slug]/commitments">) {
  const { slug } = await params;
  const query = await searchParams;
  const view: View = query.show === "closed" || query.show === "all" ? query.show : "open";
  const { tracker } = await getTrackerOr404(slug);
  const overview = await getOverview(tracker);
  const categories = overview.categoryList.map((category) => ({ id: category.id, name: category.name }));

  const open = overview.commitmentList.filter(isOpen);
  const shown = overview.commitmentList.filter((item) => (view === "all" ? true : view === "open" ? isOpen(item) : !isOpen(item)));
  const committed = shown.filter((item) => item.status === "committed");
  const planned = shown.filter((item) => item.status === "planned");
  const closed = shown.filter((item) => !isOpen(item));
  const total = (items: typeof shown) => formatCents(items.reduce((sum, item) => sum + commitmentTotal(item), 0));

  const list = (items: typeof shown) => (
    <CommitmentList trackerId={tracker.id} items={items} categories={overview.categoryList} suggestions={overview.suggestions} today={overview.today} />
  );

  return (
    <>
      <PageHeader
        title="Commitments"
        actions={<NewCommitmentButton trackerId={tracker.id} categories={categories} />}
      />
      <nav className={styles.filters} aria-label="Filter">
        {(Object.keys(views) as View[]).map((key) => (
          <Link
            key={key}
            href={key === "open" ? `/t/${slug}/commitments` : `/t/${slug}/commitments?show=${key}`}
            className={buttonClass({ size: "sm", variant: key === view ? "primary" : "ghost" })}
            aria-current={key === view ? "page" : undefined}
          >
            {views[key]}
            {key === "open" && open.length > 0 && ` · ${open.length}`}
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <EmptyState
          title={view === "open" ? "Nothing open" : "Nothing here yet"}
          action={view === "open" ? <NewCommitmentButton trackerId={tracker.id} categories={categories} label="Log a commitment" /> : undefined}
        >
          {null}
        </EmptyState>
      ) : (
        <div className="stack">
          {committed.length > 0 && (
            <Panel title="Committed" hint={`${committed.length} · ${total(committed)}`}>
              {list(committed)}
            </Panel>
          )}
          {planned.length > 0 && (
            <Panel
              title="Planned"
              hint={`${planned.length} · ${total(planned)}${tracker.countPlanned ? "" : " · not counted"}`}
            >
              {list(planned)}
            </Panel>
          )}
          {closed.length > 0 && (
            <Panel title="Paid & cancelled" hint={`${closed.length} · ${total(closed)}`}>
              {list(closed)}
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
