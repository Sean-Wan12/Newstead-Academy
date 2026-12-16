"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, Plus, Search } from "lucide-react";
import { Allergies } from "@/components/children/health";
import { ChildForm } from "@/components/children/child-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { count } from "@/components/ratio";
import { formatAge } from "@/lib/dates";
import type { Centre } from "@/lib/places";

type Kid = {
  id: string;
  first_name: string;
  last_name: string;
  dob: string;
  allergies: string | null;
  classroom_id: string | null;
  location_id: string;
  is_active: boolean;
  hasEmergency: boolean;
};

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// Everyone, grouped by class. Search looks at names and allergies.
export function Directory({ centres, kids }: { centres: Centre[]; kids: Kid[] }) {
  const [query, setQuery] = useState("");
  const [show, setShow] = useState<"enrolled" | "left">("enrolled");
  const [adding, setAdding] = useState(false);

  const words = plain(query).split(/\s+/).filter(Boolean);
  const list = kids.filter(
    (k) => k.is_active === (show === "enrolled") && words.every((w) => plain(`${k.first_name} ${k.last_name} ${k.allergies ?? ""}`).includes(w))
  );
  const anyLeft = kids.some((k) => !k.is_active);

  const groups = centres.flatMap((c) => [
    ...c.rooms.map((r) => ({ key: r.id, name: r.name, centre: c.name, list: list.filter((k) => k.classroom_id === r.id) })),
    { key: c.id, name: "No class yet", centre: c.name, list: list.filter((k) => !k.classroom_id && k.location_id === c.id) },
  ]).filter((g) => g.list.length);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h1>Children</h1>
          <p className="mt-2 text-lg text-muted-foreground">{count(kids.filter((k) => k.is_active).length, "child", "children")} enrolled</p>
        </div>
        <Button onClick={() => setAdding(true)}>
          <Plus />
          Add child
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <label className="relative block w-full sm:max-w-sm">
          <span className="sr-only">Search by name or allergy</span>
          <Search className="pointer-events-none absolute left-3.5 top-3.5 text-muted-foreground" />
          <Input type="search" placeholder="Search by name or allergy" className="pl-11" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        {(anyLeft || show === "left") && (
          <Segmented label="Show" options={[{ value: "enrolled", label: "Enrolled" }, { value: "left", label: "Left" }]} value={show} onValueChange={(v) => setShow(v as typeof show)} />
        )}
      </div>

      {groups.length === 0 && (
        <p role="status" className="text-lg text-muted-foreground">
          {query ? `No one matches "${query}".` : show === "left" ? "No one has left." : "No children yet. Add the first one."}
        </p>
      )}

      {groups.map((g) => (
        <section key={g.key} aria-label={`${g.name}, ${g.centre}`}>
          <h2 className="border-b pb-3">
            {g.name}, {g.list.length}
            {centres.length > 1 && <span className="ml-2.5 text-base font-normal tracking-normal text-muted-foreground">{g.centre}</span>}
          </h2>
          <ul className="grid xl:grid-cols-2 xl:gap-x-10">
            {g.list.map((k) => (
              <li key={k.id} className="border-b">
                <Link href={`/children/${k.id}`} className="flex min-h-16 items-center justify-between gap-4 rounded-control py-3 transition-colors hover:bg-muted/60">
                  <span className="block min-w-0">
                    <span className="block text-lg font-semibold leading-snug tracking-[-0.015em] [overflow-wrap:anywhere]">{k.first_name} {k.last_name}</span>
                    <span className="block text-[0.9375rem] text-muted-foreground">
                      {formatAge(k.dob)}
                      {k.is_active && !k.hasEmergency && ", no emergency contact yet"}
                    </span>
                    {k.allergies && <Allergies text={k.allergies} className="mt-0.5" />}
                  </span>
                  <ChevronRight className="text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {adding && <ChildForm centres={centres} onClose={() => setAdding(false)} />}
    </div>
  );
}
