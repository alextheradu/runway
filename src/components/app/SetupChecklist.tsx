import Link from "next/link";
import type { SetupStep } from "@/lib/setup";
import { Panel } from "@/components/ui/Panel";
import { HideSetupButton } from "./HideSetupButton";
import styles from "./setup.module.css";

export function SetupChecklist({ trackerId, base, steps }: { trackerId: string; base: string; steps: SetupStep[] }) {
  const required = steps.filter((step) => !step.optional);
  const doneCount = required.filter((step) => step.done).length;
  // Open steps first, so the next thing to do is always at the top.
  const ordered = [...steps.filter((step) => !step.done), ...steps.filter((step) => step.done)];

  return (
    <Panel
      title="Get set up"
      hint={`${doneCount} of ${required.length} done · the numbers below get more accurate with each step`}
      action={<HideSetupButton trackerId={trackerId} />}
    >
      <div
        className={styles.progress}
        role="progressbar"
        aria-label="Setup progress"
        aria-valuemin={0}
        aria-valuemax={required.length}
        aria-valuenow={doneCount}
      >
        <span style={{ width: `${(doneCount / required.length) * 100}%` }} />
      </div>
      <ol className={styles.steps} role="list">
        {ordered.map((step) => (
          <li key={step.key}>
            <Link href={`${base}${step.href}`} className={styles.step} data-done={step.done || undefined}>
              <span className={styles.check} aria-hidden>
                {step.done ? "✓" : ""}
              </span>
              <span className={styles.text}>
                <strong>
                  {step.title}
                  {step.optional && <span className={styles.optional}>Optional</span>}
                  {step.done && <span className="sr-only"> (done)</span>}
                </strong>
                {!step.done && <span>{step.body}</span>}
              </span>
              {!step.done && (
                <span className={styles.go} aria-hidden>
                  →
                </span>
              )}
            </Link>
          </li>
        ))}
      </ol>
    </Panel>
  );
}
