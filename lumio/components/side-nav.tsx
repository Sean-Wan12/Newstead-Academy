"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { ChevronDown, Baby, LayoutList } from "lucide-react";
import { Pill } from "@/components/ui/segmented";
import { useHere } from "@/components/link-tabs";
import { cn } from "@/lib/utils";

export type NavRoom = { id: string; name: string };
export type NavCentre = { id: string; name: string; rooms: NavRoom[] };

// "Toddler 1" is T1, "Richmond Hill" is RH, "Markham" is MA.
const short = (name: string) => {
  const words = name.split(/\s+/);
  return (words.length > 1 ? words.map((w) => (/^\d+$/.test(w) ? w : w[0])).join("") : name.slice(0, 2)).toUpperCase();
};

type Props = { overview: boolean; centres: NavCentre[]; folded?: boolean; onGo?: () => void };

// Overview and Children, then a tab for every class. Links sit side by side in the tray so one pill can slide between all of them.
export function SideNav({ overview, centres, folded = false, onGo }: Props) {
  const { here, press } = useHere();
  const [closed, setClosed] = useState<string[]>([]);
  const several = centres.length > 1;

  const item = (href: string, on: boolean) => ({
    href,
    "aria-current": on ? ("page" as const) : undefined,
    "data-state": on ? "active" : "inactive",
    onClick: (e: React.MouseEvent) => {
      press(href)(e);
      onGo?.();
    },
    className: cn(
      "relative z-10 flex min-h-11 items-center gap-3 whitespace-nowrap rounded-control px-3 font-medium text-muted-foreground transition-colors hover:text-foreground data-[state=active]:text-primary-deep",
      folded && "justify-center px-0"
    ),
  });

  return (
    <nav aria-label="Main" data-tray className="relative isolate flex flex-col gap-0.5">
      <Pill vertical />
      {overview && (
        <Link {...item("/admin", here === "/admin")} aria-label={folded ? "Overview" : undefined} title={folded ? "Overview" : undefined}>
          <LayoutList />
          {!folded && "Overview"}
        </Link>
      )}
      {overview && (
        <Link {...item("/children", here === "/children" || here.startsWith("/children/"))} aria-label={folded ? "Children" : undefined} title={folded ? "Children" : undefined}>
          <Baby />
          {!folded && "Children"}
        </Link>
      )}

      {centres.map((c) => {
        const shut = several && closed.includes(c.id);
        return (
          <Fragment key={c.id}>
            {several ? (
              <button
                type="button"
                aria-expanded={!shut}
                aria-label={folded ? c.name : undefined}
                title={folded ? c.name : undefined}
                onClick={() => setClosed(shut ? closed.filter((id) => id !== c.id) : [...closed, c.id])}
                className={cn(
                  "mt-4 flex min-h-11 items-center justify-between rounded-control px-3 text-[0.9375rem] font-semibold hover:bg-muted",
                  folded && "justify-center gap-0.5 px-0 text-sm"
                )}
              >
                {folded ? short(c.name) : c.name}
                <ChevronDown className={cn("transition-transform duration-200", folded ? "size-3.5" : "size-4", shut && "-rotate-90")} />
              </button>
            ) : (
              !folded && <p className="mt-2 flex min-h-11 items-center px-3 text-[0.9375rem] font-semibold">{c.name}</p>
            )}
            {!shut &&
              c.rooms.map((r) => {
                const href = `/classroom/${r.id}`;
                const full = several ? `${r.name}, ${c.name}` : r.name;
                return (
                  <Link
                    key={r.id}
                    {...item(href, here === href || here.startsWith(`${href}/`))}
                    aria-label={folded ? full : undefined}
                    title={folded ? full : undefined}
                  >
                    {folded ? short(r.name) : r.name}
                  </Link>
                );
              })}
          </Fragment>
        );
      })}
    </nav>
  );
}
