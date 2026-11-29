import type { Metadata } from "next";
import { isStaffEmail } from "@/lib/access";
import { isStaff } from "@/lib/auth/session";
import { accessPolicy } from "@/lib/env";
import { centsToInput } from "@/lib/money";
import { fetchShipsPrograms } from "@/lib/ships";
import { getTrackerOr404, listMembers } from "@/lib/trackers";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { CurrencyForm } from "@/components/settings/CurrencyForm";
import { DeleteTracker } from "@/components/settings/DeleteTracker";
import { GeneralForm } from "@/components/settings/GeneralForm";
import { IncomeForm } from "@/components/settings/IncomeForm";
import { Members } from "@/components/settings/Members";
import forms from "@/components/app/forms.module.css";

export const metadata: Metadata = { title: "Settings" };

// Navigating between tracker pages keeps the current page on screen until the next one is ready,
// instead of flashing a skeleton. That is a blocking navigation on purpose, so skip the instant check.
export const instant = false;

export default function SettingsPage({ params }: PageProps<"/t/[slug]/settings">) {
  return <Settings params={params} />;
}

async function Settings({ params }: { params: PageProps<"/t/[slug]/settings">["params"] }) {
  const { slug } = await params;
  const { tracker, role, user } = await getTrackerOr404(slug);
  const [members, shipsCounts] = await Promise.all([listMembers(tracker.id), fetchShipsPrograms().catch(() => ({}))]);
  const programs = Object.entries(shipsCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);
  return (
    <>
      <PageHeader title="Settings" />
      <div className="stack">
        <section id="general">
          <Panel title="General">
            <GeneralForm
              tracker={{
                id: tracker.id,
                name: tracker.name,
                hcbSlug: tracker.hcbSlug,
                reserve: tracker.reserveCents ? centsToInput(tracker.reserveCents) : "",
                startsOn: tracker.startsOn,
                endsOn: tracker.endsOn,
                countPlanned: tracker.countPlanned,
              }}
            />
          </Panel>
        </section>
        <section id="income">
          <Panel title="WPS income">
            <IncomeForm
              tracker={{
                id: tracker.id,
                rate: centsToInput(tracker.wpsRateCents),
                incomeMemo: tracker.incomeMemo,
                fineMemo: tracker.fineMemo,
                shipsYsws: tracker.shipsYsws,
              }}
              programs={programs}
            />
          </Panel>
        </section>
        <section id="currency">
          <Panel title="Currency" hint="Unspent currency is held back from free money">
            <CurrencyForm
              tracker={{
                id: tracker.id,
                currencyName: tracker.currencyName,
                unitValue: tracker.unitValueMicros ? String(tracker.unitValueMicros / 1_000_000) : "",
                outstandingUnits: tracker.outstandingUnits,
              }}
            />
          </Panel>
        </section>
        <section id="people">
          <Panel title="People">
            <Members
              trackerId={tracker.id}
              members={members.map((member) => ({
                email: member.email,
                role: member.role,
                name: member.name,
                slackId: member.slackId,
                staff: isStaffEmail(member.email, accessPolicy()),
              }))}
              me={user.email.toLowerCase()}
              canManage={isStaff(user)}
            />
          </Panel>
        </section>
        {role === "owner" && (
          <Panel title="Danger zone" className={forms.dangerZone}>
            <DeleteTracker trackerId={tracker.id} name={tracker.name} />
          </Panel>
        )}
      </div>
    </>
  );
}
