"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import { Toaster as Sonner } from "sonner";

// Toasts are raised by useAction in lib/use-action.ts.
export function Toaster() {
  return (
    <Sonner
      position="bottom-center"
      style={{ fontFamily: "inherit" }}
      icons={{ success: <CircleCheck />, error: <CircleAlert /> }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast: "flex w-full items-center gap-3 rounded-control px-4 py-3.5 text-[0.9375rem] font-medium leading-snug text-white shadow-panel",
          success: "bg-primary-deep",
          error: "bg-destructive",
          icon: "shrink-0",
        },
      }}
    />
  );
}
