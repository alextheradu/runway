"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteCategory } from "@/lib/actions/budget";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { CategoryForm } from "./CategoryForm";
import styles from "./budget.module.css";

export function CategoryRowActions({ trackerId, category }: { trackerId: string; category: { id: string; name: string; color: string; allocatedCents: number } }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className={styles.rowActions}>
      <Button size="sm" variant="quiet" onClick={() => setEditing(true)}>
        Edit
      </Button>
      <Button size="sm" variant="quiet" onClick={() => setConfirming(true)}>
        Delete
      </Button>
      <Dialog open={editing} onClose={() => setEditing(false)} title="Edit budget line">
        <CategoryForm trackerId={trackerId} category={category} onDone={() => setEditing(false)} />
      </Dialog>
      <Dialog open={confirming} onClose={() => setConfirming(false)} title={`Delete “${category.name}”?`}>
        <p className={styles.confirmText}>Its rules go too.</p>
        <div className={styles.confirmFoot}>
          <Button variant="quiet" onClick={() => setConfirming(false)}>
            Keep it
          </Button>
          <Button
            variant="danger"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await deleteCategory(trackerId, category.id);
                setConfirming(false);
                router.refresh();
              })
            }
          >
            Delete line
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
