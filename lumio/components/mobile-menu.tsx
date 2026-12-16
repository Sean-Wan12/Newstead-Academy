"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { LogOut, Mail, MapPin, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCloseButton, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { SideNav } from "@/components/side-nav";
import { signOut } from "@/app/actions";
import { ROLE_LABEL } from "@/lib/roles";
import { CENTRES, SITE } from "@/lib/site";
import type { ShellProps } from "@/lib/shell";

const row = "flex min-h-14 w-full items-center gap-3 rounded-control px-3 text-left text-lg font-medium hover:bg-muted";

export function MobileMenu({ name, role, centres }: ShellProps) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);

  // Someone at one centre gets that centre's email.
  const centre = centres.length === 1 ? centres[0].name : null;
  const email = CENTRES.find((c) => c.name === centre)?.email ?? SITE.email;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" className="-mr-3 ml-auto px-3 md:hidden">
          <Menu />
          Menu
        </Button>
      </DialogTrigger>
      <DialogContent shape="side" aria-describedby={undefined} className="flex flex-col gap-6 md:hidden">
        <div className="flex items-start justify-between gap-3 pl-3 pt-1">
          <div className="min-w-0">
            <DialogTitle className="sr-only">Menu</DialogTitle>
            <p className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere]">{name}</p>
            <p className="text-muted-foreground">{ROLE_LABEL[role]}</p>
          </div>
          <DialogCloseButton />
        </div>

        {role === "parent"
          ? centre && (
              <p className="flex items-center gap-3 border-t px-3 pt-5 text-lg">
                <MapPin />
                {centre}
              </p>
            )
          : (
              <div className="border-t pt-3 text-lg">
                <SideNav overview={role !== "teacher"} centres={centres} onGo={() => setOpen(false)} />
              </div>
            )}

        <div className="mt-auto border-t pt-3">
          <a href={`mailto:${email}`} className={row}>
            <Mail />
            <span className="min-w-0 text-base [overflow-wrap:anywhere]">{email}</span>
          </a>
          <form action={signOut}>
            <button type="submit" className={row}>
              <LogOut />
              Sign out
            </button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
