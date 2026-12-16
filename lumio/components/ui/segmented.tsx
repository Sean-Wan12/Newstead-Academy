"use client";

import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { createSqueezer } from "@/components/ui/squeeze";
import { cn } from "@/lib/utils";

const CHOSEN = ':scope > [data-state="active"], :scope > [data-state="checked"]';

// The one outline that slides to whichever sibling is chosen. It reads the choice from the DOM,
// so radio groups, Radix tabs and nav links can all share it.
export function Pill({ vertical = false }: { vertical?: boolean }) {
  const ref = React.useRef<HTMLSpanElement>(null);

  React.useLayoutEffect(() => {
    const pill = ref.current!;
    const tray = pill.parentElement!;
    const squeezer = createSqueezer(pill, vertical);

    const place = (instant: boolean) => {
      const item = tray.querySelector<HTMLElement>(CHOSEN);
      pill.hidden = !item;
      if (!item || !item.offsetWidth) return;
      squeezer.move(
        vertical
          ? { left: item.offsetTop, right: item.offsetTop + item.offsetHeight, top: item.offsetLeft, height: item.offsetWidth }
          : { left: item.offsetLeft, right: item.offsetLeft + item.offsetWidth, top: item.offsetTop, height: item.offsetHeight },
        vertical ? { min: 0, max: tray.clientHeight } : { min: 2, max: tray.clientWidth - 2 },
        instant
      );
      tray.dataset.ready = "";
    };

    // Window resizes, late fonts and changed labels all show up as a size change: follow without animating.
    const sizes = new ResizeObserver(() => place(true));
    const watch = () => {
      sizes.disconnect();
      sizes.observe(tray);
      for (const child of tray.children) if (child !== pill) sizes.observe(child);
    };
    const choices = new MutationObserver((changes) => {
      if (changes.some((c) => c.type === "childList")) watch();
      place(false);
    });

    place(true);
    watch();
    choices.observe(tray, { subtree: true, childList: true, attributeFilter: ["data-state"] });
    return () => {
      sizes.disconnect();
      choices.disconnect();
      squeezer.stop();
      delete tray.dataset.ready;
    };
  }, [vertical]);

  return (
    <span
      ref={ref}
      aria-hidden
      data-pill
      className={cn(
        "pointer-events-none absolute left-0 top-0 border-2 border-primary bg-background [[data-tray]:not([data-ready])>&]:invisible",
        vertical ? "rounded-control" : "rounded-full"
      )}
    />
  );
}

export const trayClass = "relative isolate flex rounded-full bg-muted p-1";
export const segmentClass =
  "relative z-10 flex min-h-11 flex-auto cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-[0.9375rem] font-medium text-muted-foreground transition-colors hover:text-foreground data-[state=active]:text-primary-deep data-[state=checked]:text-primary-deep disabled:cursor-default";

type Option<T extends string> = { value: T; label: string; icon?: LucideIcon };

type Props<T extends string> = {
  label: string;
  options: readonly Option<T>[];
  value: T;
  onValueChange: (value: T) => void;
  className?: string;
  itemClassName?: string;
};

const STEP: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

// Pick one of a few. A radio group: Tab reaches the chosen option, arrow keys move the choice.
export function Segmented<T extends string>({ label, options, value, onValueChange, className, itemClassName }: Props<T>) {
  const chosen = options.findIndex((o) => o.value === value);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const last = options.length - 1;
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? last : e.key in STEP ? (Math.max(0, chosen) + STEP[e.key] + options.length) % options.length : null;
    if (next === null) return;
    e.preventDefault();
    e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next].focus();
    if (next !== chosen) onValueChange(options[next].value);
  };

  return (
    <div role="radiogroup" aria-label={label} data-tray onKeyDown={onKeyDown} className={cn(trayClass, className)}>
      <Pill />
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={i === chosen}
          data-state={i === chosen ? "checked" : "unchecked"}
          tabIndex={i === Math.max(0, chosen) ? 0 : -1}
          onClick={() => i !== chosen && onValueChange(o.value)}
          className={cn(segmentClass, itemClassName)}
        >
          {o.icon && <o.icon />}
          {o.label}
        </button>
      ))}
    </div>
  );
}
