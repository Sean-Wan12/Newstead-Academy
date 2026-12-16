"use client";

import { useEffect, useState } from "react";
import { Segmented } from "@/components/ui/segmented";
import { setLocation } from "@/app/actions";
import { useAction } from "@/lib/use-action";
import { centreName } from "@/components/centre-name";

type Props = { locations: { id: string; name: string }[]; active: string | null; className?: string; itemClassName?: string; onSwitched?: () => void };

// Admins choose whose rooms they see. The pill moves at once and goes back if the change fails.
export function LocationSwitcher({ locations, active, className, itemClassName, onSwitched }: Props) {
  const saved = active ?? "all";
  const [chosen, setChosen] = useState(saved);
  const { pending, run } = useAction();

  useEffect(() => {
    if (!pending) setChosen(saved);
  }, [pending, saved]);

  const options = [{ value: "all", label: "All" }, ...locations.map((l) => ({ value: l.id, label: centreName(l.name) }))];

  return (
    <Segmented
      label="Centre"
      className={className}
      itemClassName={itemClassName}
      options={options}
      value={chosen}
      onValueChange={(id) => {
        setChosen(id);
        const name = options.find((o) => o.value === id)!.label;
        run(() => setLocation(id), id === "all" ? "Showing both centres" : `Showing ${name}`, onSwitched);
      }}
    />
  );
}
