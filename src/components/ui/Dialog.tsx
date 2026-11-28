"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "./Button";
import styles from "./ui.module.css";

export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
    >
      <div className={styles.dialogHead}>
        <h2 className={styles.dialogTitle}>{title}</h2>
        <Button variant="quiet" size="sm" iconOnly aria-label="Close" onClick={onClose}>
          ✕
        </Button>
      </div>
      <div className={styles.dialogBody}>{open && children}</div>
    </dialog>
  );
}
