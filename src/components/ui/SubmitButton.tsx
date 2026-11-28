"use client";

import { useFormStatus } from "react-dom";
import type { ComponentProps } from "react";
import { Button } from "./Button";

export function SubmitButton({ pendingLabel, children, ...props }: ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="primary" {...props} disabled={pending || props.disabled} data-pending={pending || undefined}>
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}
