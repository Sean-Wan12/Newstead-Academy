"use client";

import { useTransition } from "react";
import { MapPin } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { setLocation } from "@/app/actions";

type Props = { locations: { id: string; name: string }[]; active: string | null };

export function LocationSwitcher({ locations, active }: Props) {
  const [pending, startTransition] = useTransition();

  return (
    <Select
      value={active ?? "all"}
      disabled={pending}
      onValueChange={(v) => startTransition(() => setLocation(v))}
    >
      <SelectTrigger className="h-9 w-auto min-w-44 gap-2" aria-label="Location">
        <MapPin className="h-4 w-4 text-muted-foreground" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All locations</SelectItem>
        {locations.map((l) => (
          <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
