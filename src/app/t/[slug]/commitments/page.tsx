import type { Metadata } from "next";
import Link from "next/link";
import { commitmentHeld, commitmentTotal, isLive, refundDue } from "@/lib/budget";
import { formatCents } from "@/lib/money";
import { getOverview } from "@/lib/overview";
import { getTrackerOr404 } from "@/lib/trackers";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { CommitmentList } from "@/components/commitments/CommitmentList";
import { NewCommitmentButton } from "@/components/commitments/NewCommitmentButton";
import { buttonClass } from "@/components/ui/Button";
import styles from "@/components/commitments/commitments.module.css";

export const metadata: Metadata = { title: "Commitments" };

// Navigating between tracker pages keeps the current page on screen until the next one is ready,
// instead of flashing a skeleton. That is a blocking navigation on purpose, so skip the instant check.
export const instant = false;

const views = { open: "Open", closed: "Paid & cancelled", all: "All" } as const;
type View = keyof typeof views;

export default function CommitmentsPage(props: PageProps<"/t/[slug]/commitments">) {
  return <Commitments {...props} />;
}

async function Commitments({ params, searchParams }: PageProps<"/t/[slug]/commitments">) {
  const { slug } = await params;
  const query = await searchParams;
  const view: View = query.show === "closed" || query.show === "all" ? query.show : "open";
  const { tracker } = await getTrackerOr404(slug);
  const overview = await getOverview(tracker);
  const categories = overview.categoryList.map((category) => ({ id: category.id, name: category.name }));

  const { today } = overview;
  const live = (item: (typeof overview.commitmentList)[number]) => isLive(item, today, tracker.endsOn);
  const awaitingRefund = (item: (typeof overview.commitmentList)[number]) => !live(item) && refundDue(item);
  const open = overview.commitmentList.filter(live);
  const shown = overview.commitmentList.filter((item) =>
    view === "all" ? true : view === "open" ? live(item) || awaitingRefund(item) : !live(item) && !awaitingRefund(item),
  );
  const committed = shown.filter((item) => live(item) && item.status === "committed");
  const planned = shown.filter((item) => live(item) && item.status === "planned");
  const refunds = shown.filter(awaitingRefund);
  const closed = shown.filter((item) => !live(item) && !awaitingRefund(item));
  const total = (items: typeof shown, amount: (item: (typeof shown)[number]) => number) =>
    formatCents(items.reduce((sum, item) => sum + amount(item), 0));
  const held = (item: (typeof shown)[number]) => commitmentHeld(item, today, tracker.endsOn);

  const list = (items: typeof shown) => (
    <CommitmentList
      trackerId={tracker.id}
      items={items}
      categories={overview.categoryList}
      suggestions={overview.suggestions}
      refundSuggestions={overview.refundSuggestions}
      payments={overview.payments}
      today={today}
      programEnd={tracker.endsOn}
    />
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
            <Panel title="Committed" hint={`${committed.length} · ${total(committed, held)} held`}>
              {list(committed)}
            </Panel>
          )}
          {planned.length > 0 && (
            <Panel
              title="Planned"
              hint={`${planned.length} · ${total(planned, held)}${tracker.countPlanned ? "" : " · not counted"}`}
            >
              {list(planned)}
            </Panel>
          )}
          {refunds.length > 0 && (
            <Panel title="Refunds due" hint={`${refunds.length} · ${total(refunds, (item) => item.refundCents ?? 0)} · counted as free`}>
              {list(refunds)}
            </Panel>
          )}
          {closed.length > 0 && (
            <Panel title="Paid & cancelled" hint={`${closed.length} · ${total(closed, (item) => (item.repeats ? 0 : commitmentTotal(item)))}`}>
              {list(closed)}
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
