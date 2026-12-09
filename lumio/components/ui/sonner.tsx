"use client";

// Toasts. Use: import { toast } from "sonner"; toast.success("Checked in");
import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      position="top-center"
      toastOptions={{
        classNames: {
          toast: "rounded-xl border bg-card text-card-foreground shadow-md",
          description: "text-muted-foreground",
        },
      }}
    />
  );
}
