"use client";

import * as React from "react";
import { createSqueezer } from "@/components/ui/squeeze";
import { cn } from "@/lib/utils";

const INSET = 4;

type Props = Omit<React.ComponentProps<"button">, "onChange" | "role"> & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

// On or off. The thumb stretches across and squashes, the same way the pill does.
export function Switch({ checked, onCheckedChange, className, children, ...props }: Props) {
  const thumb = React.useRef<HTMLSpanElement>(null);
  const squeezer = React.useRef<ReturnType<typeof createSqueezer> | null>(null);

  React.useLayoutEffect(() => {
    const el = thumb.current!;
    const track = el.parentElement!;
    const size = track.clientHeight - INSET * 2;
    const left = checked ? track.clientWidth - INSET - size : INSET;
    squeezer.current ??= createSqueezer(el);
    squeezer.current.move({ left, right: left + size, top: INSET, height: size }, { min: 2, max: track.clientWidth - 2 });
  }, [checked]);

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className={cn("group inline-flex min-h-11 items-center gap-3 rounded-control text-base font-medium disabled:opacity-60", className)}
      {...props}
    >
      <span
        className={cn("relative h-8 w-14 shrink-0 rounded-full transition-colors duration-300", checked ? "bg-primary" : "bg-input")}
      >
        <span
          ref={thumb}
          data-thumb
          className="absolute left-0 top-0 rounded-full bg-background"
          style={{ width: 24, height: 24, transform: `translate(${checked ? 28 : INSET}px, ${INSET}px)` }}
          suppressHydrationWarning
        />
      </span>
      {children}
    </button>
  );
}
