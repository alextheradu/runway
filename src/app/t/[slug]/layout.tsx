import { TrackerShell } from "@/components/app/TrackerShell";

export default function TrackerLayout({ children, params }: LayoutProps<"/t/[slug]">) {
  return <TrackerShell params={params}>{children}</TrackerShell>;
}
