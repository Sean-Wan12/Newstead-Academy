"use client";

import { useState } from "react";
import { Field, FormDialog } from "@/components/children/form-dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { saveContact, type ContactInput } from "@/app/(app)/children/actions";
import type { Tables } from "@/types/database";

type Props = { childId: string; childName: string; contact?: Tables<"child_contacts">; onClose: () => void };

export function ContactForm({ childId, childName, contact, onClose }: Props) {
  const [v, setV] = useState<ContactInput>({
    name: contact?.name ?? "",
    relationship: contact?.relationship ?? "",
    phone: contact?.phone ?? "",
    email: contact?.email ?? "",
    canPickUp: contact?.can_pick_up ?? false,
    isEmergency: contact?.is_emergency ?? false,
  });
  const bind = (key: "name" | "relationship" | "phone" | "email") => ({
    value: v[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [key]: e.target.value }),
  });

  return (
    <FormDialog
      title={contact ? `Edit ${contact.name}` : `Add a contact for ${childName}`}
      submit={contact ? "Save changes" : "Add contact"}
      saved={contact ? "Changes saved" : `${v.name.trim()} is added`}
      onClose={onClose}
      onSave={() => saveContact(childId, v, contact?.id)}
    >
      <Field label="Name">{(id) => <Input id={id} required maxLength={120} autoComplete="off" {...bind("name")} />}</Field>
      <Field label="Relationship" hint="such as mother or grandfather">{(id) => <Input id={id} maxLength={60} autoComplete="off" {...bind("relationship")} />}</Field>
      <Field label="Phone">{(id) => <Input id={id} type="tel" maxLength={40} autoComplete="off" {...bind("phone")} />}</Field>
      <Field label="Email">{(id) => <Input id={id} type="email" maxLength={200} autoComplete="off" {...bind("email")} />}</Field>
      <div className="flex flex-col items-start gap-1">
        <Switch checked={v.canPickUp} onCheckedChange={(canPickUp) => setV({ ...v, canPickUp })}>Can pick up {childName}</Switch>
        <Switch checked={v.isEmergency} onCheckedChange={(isEmergency) => setV({ ...v, isEmergency })}>Emergency contact</Switch>
      </div>
    </FormDialog>
  );
}
