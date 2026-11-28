"use client";

import Link from "next/link";
import { useCallback, useId, useRef, useState } from "react";
import styles from "./shell.module.css";
import { useDismiss } from "./useDismiss";

export type OrgOption = { id: string; slug: string; name: string; hcbSlug: string; hcbLogo: string | null };

function OrgLogo({ src }: { src: string | null }) {
  return src ? <img className={styles.orgLogo} src={src} alt="" /> : <span className={styles.orgLogo} aria-hidden />;
}

export function OrgSwitcher({
  current,
  orgs,
  canCreate,
  admin,
}: {
  current: OrgOption;
  orgs: OrgOption[];
  canCreate: boolean;
  admin: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, root, button);


  return (
    <div ref={root} className={styles.switcherWrap}>
      <button
        ref={button}
        type="button"
        className={styles.switcher}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((value) => !value)}
      >
        <OrgLogo src={current.hcbLogo} />
        <span className={styles.switcherText}>
          <span className={styles.switcherName}>{current.name}</span>
          <span className={styles.switcherSub}>hcb/{current.hcbSlug}</span>
        </span>
        <span className={styles.switcherChevron} aria-hidden>
          ⇅
        </span>
      </button>
      {open && (
        <div id={menuId} className={styles.switcherMenu}>
          <ul className={styles.switcherList} role="list">
            {orgs.map((org) => {
              const active = org.id === current.id;
              return (
                <li key={org.id}>
                  <Link
                    href={`/t/${org.slug}`}
                    className={styles.switcherOption}
                    aria-current={active ? "page" : undefined}
                    onClick={close}
                  >
                    <OrgLogo src={org.hcbLogo} />
                    <span className={styles.switcherText}>
                      <span className={styles.switcherName}>{org.name}</span>
                      <span className={styles.switcherSub}>hcb/{org.hcbSlug}</span>
                    </span>
                    {active && (
                      <span className={styles.switcherCheck} aria-hidden>
                        ✓
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className={styles.switcherFoot}>
            <Link href="/trackers" className={styles.switcherAction} onClick={close}>
              All trackers
            </Link>
            {canCreate && (
              <Link href="/trackers/new" className={styles.switcherAction} onClick={close}>
                + New tracker
              </Link>
            )}
            {admin && (
              <Link href="/admin" className={styles.switcherAction} onClick={close}>
                Admin
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
