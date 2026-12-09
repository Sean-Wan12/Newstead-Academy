import { LogOut, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/logo";
import { LocationSwitcher } from "@/components/location-switcher";
import { signOut } from "@/app/actions";
import { ROLE_LABEL } from "@/lib/roles";
import type { Role } from "@/types/database";

type Props = {
  name: string | null;
  role: Role;
  locations: { id: string; name: string }[];
  activeLocation: string | null;
};

export function AppHeader({ name, role, locations, activeLocation }: Props) {
  const ownLocation = locations.find((l) => l.id === activeLocation)?.name;

  return (
    <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur">
      <div className="container flex h-16 items-center gap-4">
        <Logo />

        <div className="ml-auto flex items-center gap-3">
          {role === "admin" ? (
            <LocationSwitcher locations={locations} active={activeLocation} />
          ) : (
            ownLocation && (
              <span className="hidden items-center gap-1.5 text-sm text-muted-foreground sm:flex">
                <MapPin className="h-4 w-4" />
                {ownLocation}
              </span>
            )
          )}

          <div className="hidden items-center gap-2 md:flex">
            <span className="text-sm">{name}</span>
            <Badge variant="secondary">{ROLE_LABEL[role]}</Badge>
          </div>

          <form action={signOut}>
            <Button variant="ghost" size="icon" type="submit" aria-label="Sign out">
              <LogOut />
            </Button>
          </form>
        </div>
      </div>
    </header>
  );
}
