"use client";

import { useTransition } from "react";
import { toast } from "sonner";

export type ActionResult = { error?: string };

// Runs a server action and always tells the person what happened:
// a success message, the action's own error, or a connection error if it never came back.
export function useAction() {
  const [pending, start] = useTransition();

  const run = (action: () => Promise<ActionResult>, success: string, onSuccess?: () => void) =>
    start(async () => {
      try {
        const { error } = await action();
        if (error) return void toast.error(error);
        toast.success(success);
        onSuccess?.();
      } catch {
        toast.error("Couldn't reach Lumio. Check your connection and try again.");
      }
    });

  return { pending, run };
}
