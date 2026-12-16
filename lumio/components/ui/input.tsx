import * as React from "react";
import { cn } from "@/lib/utils";

// 16px text on purpose: anything smaller makes iPhones zoom the page when the field is tapped.
export const fieldClass =
  "w-full rounded-control border border-input bg-background px-3.5 text-base placeholder:text-muted-foreground disabled:opacity-55";

function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(fieldClass, "h-12", className)} {...props} />;
}

export { Input };
