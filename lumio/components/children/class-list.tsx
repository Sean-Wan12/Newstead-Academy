import Link from "next/link";
import { Phone } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Allergies } from "@/components/children/health";
import { formatAge, formatDate } from "@/lib/dates";

type Kid = {
  id: string;
  first_name: string;
  last_name: string;
  dob: string;
  allergies: string | null;
  medical_notes: string | null;
  emergency: { id: string; name: string; relationship: string | null; phone: string | null }[];
};

// Everyone in one class, with the number to call beside each name.
export function ClassList({ kids }: { kids: Kid[] }) {
  if (!kids.length) return <EmptyState title="No children in this class" text="Children appear here once they're enrolled in it." />;

  return (
    <ul className="border-t">
      {kids.map((k) => (
        <li key={k.id} className="grid gap-x-8 gap-y-3 border-b py-4 lg:grid-cols-2">
          <div className="min-w-0">
            <Link href={`/children/${k.id}`} className="rounded-control text-lg font-semibold leading-snug tracking-[-0.015em] underline-offset-4 [overflow-wrap:anywhere] hover:underline">
              {k.first_name} {k.last_name}
            </Link>
            <p className="text-[0.9375rem] text-muted-foreground">{formatAge(k.dob)}, born {formatDate(k.dob)}</p>
            {k.allergies && <Allergies text={k.allergies} className="mt-0.5" />}
            {k.medical_notes && <p className="mt-1 text-[0.9375rem] leading-snug [overflow-wrap:anywhere]">{k.medical_notes}</p>}
          </div>
          <div className="min-w-0 text-[0.9375rem]">
            {k.emergency.length ? (
              k.emergency.map((c) => (
                <div key={c.id} className="flex min-h-11 flex-wrap items-center gap-x-3">
                  <span className="[overflow-wrap:anywhere]">
                    <span className="font-medium">{c.name}</span>
                    {c.relationship && <span className="text-muted-foreground">, {c.relationship}</span>}
                  </span>
                  {c.phone && (
                    <a href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-control font-medium text-primary-deep underline-offset-4 hover:underline">
                      <Phone className="size-4" />
                      {c.phone}
                    </a>
                  )}
                </div>
              ))
            ) : (
              <p className="text-muted-foreground">No emergency contact yet</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
