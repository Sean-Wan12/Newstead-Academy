"use client";

import { useState } from "react";
import { LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Logo } from "@/components/logo";
import { SideNav } from "@/components/side-nav";
import { signOut } from "@/app/actions";
import { SIDEBAR_COOKIE, type ShellProps } from "@/lib/shell";
import { ROLE_LABEL } from "@/lib/roles";
import { cn } from "@/lib/utils";

// The staff menu. Folds down to a narrow strip, and stays how you left it.
export function Sidebar({ name, role, centres, startFolded }: ShellProps & { startFolded: boolean }) {
  const [folded, setFolded] = useState(startFolded);

  const toggle = () => {
    document.cookie = `${SIDEBAR_COOKIE}=${folded ? "open" : "folded"}; path=/; max-age=31536000; samesite=lax`;
    setFolded(!folded);
  };

  const Icon = folded ? PanelLeftOpen : PanelLeftClose;
  const button = "flex min-h-11 w-full items-center gap-3 whitespace-nowrap rounded-control px-3 font-medium hover:bg-muted";

  return (
    <aside
      id="sidebar"
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col overflow-hidden border-r bg-background transition-[width] duration-300 ease-out md:flex",
        folded ? "w-[4.75rem]" : "w-60"
      )}
    >
      <div className={cn("flex h-header shrink-0 items-center px-5", folded && "justify-center px-0")}>
        <Logo markOnly={folded} />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-4">
        <SideNav overview={role !== "teacher"} centres={centres} folded={folded} />
      </div>

      <div className="shrink-0 border-t p-3">
        {!folded && (
          <p className="px-3 py-2 text-[0.9375rem] leading-tight">
            <span className="block truncate font-medium">{name}</span>
            <span className="block text-sm text-muted-foreground">{ROLE_LABEL[role]}</span>
          </p>
        )}
        <form action={signOut}>
          <button type="submit" aria-label={folded ? "Sign out" : undefined} title={folded ? "Sign out" : undefined} className={cn(button, folded && "justify-center px-0")}>
            <LogOut />
            {!folded && "Sign out"}
          </button>
        </form>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!folded}
          aria-controls="sidebar"
          aria-label={folded ? "Unfold menu" : undefined}
          title={folded ? "Unfold menu" : undefined}
          className={cn(button, folded && "justify-center px-0")}
        >
          <Icon />
          {!folded && "Fold menu"}
        </button>
      </div>
    </aside>
  );
}
