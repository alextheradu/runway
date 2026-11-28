"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { CategoryForm } from "./CategoryForm";

export function NewCategoryButton({ trackerId }: { trackerId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>
        New budget line
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="New budget line">
        <CategoryForm trackerId={trackerId} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}
