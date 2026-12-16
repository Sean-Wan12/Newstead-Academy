import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";
import { MobileMenu } from "@/components/mobile-menu";
import { signOut } from "@/app/actions";
import { ROLE_LABEL } from "@/lib/roles";
import type { ShellProps } from "@/lib/shell";
import { cn } from "@/lib/utils";

// On phones, everyone's top bar. On wider screens staff have the sidebar instead, so only parents see it.
export function AppHeader(props: ShellProps) {
  const { name, role } = props;

  return (
    <header className={cn("sticky top-0 z-40 border-b bg-background", role !== "parent" && "md:hidden")}>
      <div className="container flex h-header items-center gap-3">
        <Logo />
        <div className="ml-auto hidden items-center gap-5 md:flex">
          <p className="text-right text-[0.9375rem] leading-tight">
            <span className="block font-medium">{name}</span>
            <span className="block text-sm text-muted-foreground">{ROLE_LABEL[role]}</span>
          </p>
          <form action={signOut}>
            <Button variant="ghost" type="submit" className="px-3">
              <LogOut />
              Sign out
            </Button>
          </form>
        </div>
        <MobileMenu {...props} />
      </div>
    </header>
  );
}
