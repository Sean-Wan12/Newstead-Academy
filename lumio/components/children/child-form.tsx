"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { Field, FormDialog } from "@/components/children/form-dialog";
import { Input, fieldClass } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { saveChild, type ChildInput } from "@/app/(app)/children/actions";
import type { Centre } from "@/lib/places";
import type { Tables } from "@/types/database";
import { cn } from "@/lib/utils";

type Props = { centres: Centre[]; child?: Tables<"children">; onClose: () => void };

export function ChildForm({ centres, child, onClose }: Props) {
  const router = useRouter();
  const [v, setV] = useState<ChildInput>({
    firstName: child?.first_name ?? "",
    lastName: child?.last_name ?? "",
    dob: child?.dob ?? "",
    place: child ? (child.classroom_id ? `room:${child.classroom_id}` : `centre:${child.location_id}`) : "",
    startDate: child?.start_date ?? "",
    allergies: child?.allergies ?? "",
    medicalNotes: child?.medical_notes ?? "",
  });
  const bind = (key: keyof ChildInput) => ({
    value: v[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setV({ ...v, [key]: e.target.value }),
  });

  return (
    <FormDialog
      title={child ? `Edit ${child.first_name}` : "Add a child"}
      submit={child ? "Save changes" : "Add child"}
      saved={child ? "Changes saved" : `${v.firstName.trim()} is added`}
      onClose={onClose}
      onSave={async () => {
        const result = await saveChild(v, child?.id);
        // A new child opens on their own page, ready for contacts.
        if (!child && result.id) router.push(`/children/${result.id}`);
        return result;
      }}
    >
      <div className="flex gap-3">
        <Field label="First name">{(id) => <Input id={id} required maxLength={80} autoComplete="off" {...bind("firstName")} />}</Field>
        <Field label="Last name">{(id) => <Input id={id} required maxLength={80} autoComplete="off" {...bind("lastName")} />}</Field>
      </div>
      <div className="flex gap-3 max-[26rem]:flex-col max-[26rem]:gap-5">
        <Field label="Date of birth">{(id) => <Input id={id} type="date" required {...bind("dob")} />}</Field>
        <Field label="Start date" hint="optional">{(id) => <Input id={id} type="date" {...bind("startDate")} />}</Field>
      </div>
      <Field label="Class">
        {(id) => (
          <span className="relative block">
            <select id={id} required className={cn(fieldClass, "h-12 appearance-none pr-10")} {...bind("place")}>
              <option value="" disabled>Choose a class</option>
              {centres.map((c) => (
                <optgroup key={c.id} label={c.name}>
                  {c.rooms.map((r) => (
                    <option key={r.id} value={`room:${r.id}`}>{centres.length > 1 ? `${r.name}, ${c.name}` : r.name}</option>
                  ))}
                  <option value={`centre:${c.id}`}>{centres.length > 1 ? `No class yet, ${c.name}` : "No class yet"}</option>
                </optgroup>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-3.5 text-muted-foreground" />
          </span>
        )}
      </Field>
      <Field label="Allergies" hint="shown in red everywhere">{(id) => <Input id={id} maxLength={500} autoComplete="off" {...bind("allergies")} />}</Field>
      <Field label="Health notes" hint="optional">{(id) => <Textarea id={id} rows={3} maxLength={2000} {...bind("medicalNotes")} />}</Field>
    </FormDialog>
  );
}
