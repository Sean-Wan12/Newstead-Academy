"use client";

import { useState } from "react";
import Link from "next/link";
import { HandHelping, Loader2, Mail, Pencil, Phone, Plus, Siren, Trash2 } from "lucide-react";
import { Allergies } from "@/components/children/health";
import { ChildForm } from "@/components/children/child-form";
import { ContactForm } from "@/components/children/contact-form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { removeContact, setEnrolled } from "@/app/(app)/children/actions";
import { formatAge, formatDate } from "@/lib/dates";
import { useAction, type ActionResult } from "@/lib/use-action";
import type { Centre } from "@/lib/places";
import type { Tables } from "@/types/database";

type Contact = Tables<"child_contacts">;
type Props = { child: Tables<"children">; contacts: Contact[]; centres: Centre[]; canEdit: boolean };

export function ChildProfile({ child, contacts, centres, canEdit }: Props) {
  const [editing, setEditing] = useState(false);
  // undefined: closed. null: a new contact.
  const [contact, setContact] = useState<Contact | null | undefined>(undefined);
  const [removing, setRemoving] = useState<Contact | null>(null);
  const [leaving, setLeaving] = useState(false);
  const { pending, run } = useAction();

  const centre = centres.find((c) => c.id === child.location_id);
  const room = centre?.rooms.find((r) => r.id === child.classroom_id);

  return (
    <div className="flex flex-col gap-10">
      <div>
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <div className="min-w-0">
            <h1 className="[overflow-wrap:anywhere]">{child.first_name} {child.last_name}</h1>
            <p className="mt-2.5 text-lg text-muted-foreground">
              {room ? (
                <Link href={`/classroom/${room.id}/list`} className="rounded-control text-primary-deep underline underline-offset-4">{room.name}</Link>
              ) : (
                "No class yet"
              )}
              {centre && `, ${centre.name}`}
            </p>
          </div>
          {canEdit && (
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil />
              Edit
            </Button>
          )}
        </div>
        {!child.is_active && (
          <p className="mt-5 text-lg font-medium">Left{child.end_date && ` on ${formatDate(child.end_date)}`}. Their records are kept.</p>
        )}
      </div>

      <section aria-labelledby="about">
        <h2 id="about" className="border-b pb-3">About {child.first_name}</h2>
        {child.allergies && <Allergies text={child.allergies} className="border-b py-4 text-lg" />}
        <dl className="grid sm:grid-cols-2 sm:gap-x-10">
          <Fact name="Age">{formatAge(child.dob)}</Fact>
          <Fact name="Date of birth">{formatDate(child.dob)}</Fact>
          {!child.allergies && <Fact name="Allergies">None recorded</Fact>}
          <Fact name="Start date">{child.start_date ? formatDate(child.start_date) : "Not recorded"}</Fact>
          {child.medical_notes && <Fact name="Health notes" wide>{child.medical_notes}</Fact>}
        </dl>
      </section>

      <section aria-labelledby="contacts">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
          <h2 id="contacts">Contacts</h2>
          {canEdit && (
            <Button variant="outline" onClick={() => setContact(null)}>
              <Plus />
              Add contact
            </Button>
          )}
        </div>
        {contacts.length === 0 && (
          <p className="py-5 text-lg text-muted-foreground">
            {canEdit ? `No contacts yet. Add who to call, and who can pick ${child.first_name} up.` : "No contacts yet. Ask your director to add them."}
          </p>
        )}
        <ul>
          {contacts.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b py-4">
              <div className="min-w-0">
                <p className="text-lg font-semibold leading-snug tracking-[-0.015em] [overflow-wrap:anywhere]">
                  {c.name}
                  {c.relationship && <span className="font-normal text-muted-foreground">, {c.relationship}</span>}
                </p>
                <p className="mt-0.5 flex flex-wrap gap-x-4 text-[0.9375rem]">
                  {c.is_emergency && <span className="flex items-center gap-1.5 font-medium"><Siren className="size-4" />Emergency contact</span>}
                  <span className={c.can_pick_up ? "flex items-center gap-1.5 text-primary-deep" : "flex items-center gap-1.5 font-semibold"}>
                    <HandHelping className="size-4" />
                    {c.can_pick_up ? "Can pick up" : "Not on the pickup list"}
                  </span>
                </p>
                <p className="flex flex-wrap gap-x-5 text-[0.9375rem]">
                  {c.phone && <ContactLink href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} Icon={Phone}>{c.phone}</ContactLink>}
                  {c.email && <ContactLink href={`mailto:${c.email}`} Icon={Mail}>{c.email}</ContactLink>}
                </p>
              </div>
              {canEdit && (
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" aria-label={`Edit ${c.name}`} onClick={() => setContact(c)}><Pencil /></Button>
                  <Button variant="ghost" size="icon" aria-label={`Remove ${c.name}`} onClick={() => setRemoving(c)}><Trash2 /></Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {canEdit &&
        (child.is_active ? (
          <Button variant="outline" className="self-start" onClick={() => setLeaving(true)}>Mark as left</Button>
        ) : (
          <Button className="self-start" disabled={pending} onClick={() => run(() => setEnrolled(child.id, true), `${child.first_name} is enrolled again`)}>
            {pending && <Loader2 className="animate-spin" />}
            Enrol again
          </Button>
        ))}

      {editing && <ChildForm centres={centres} child={child} onClose={() => setEditing(false)} />}
      {contact !== undefined && (
        <ContactForm childId={child.id} childName={child.first_name} contact={contact ?? undefined} onClose={() => setContact(undefined)} />
      )}
      {removing && (
        <Confirm
          title={`Remove ${removing.name}?`}
          text={`They'll no longer be listed for ${child.first_name}. This can't be undone.`}
          action="Remove contact"
          saved={`${removing.name} is removed`}
          onConfirm={() => removeContact(child.id, removing.id)}
          onClose={() => setRemoving(null)}
        />
      )}
      {leaving && (
        <Confirm
          title={`Mark ${child.first_name} as left?`}
          text="They come off class lists and attendance from today. Their records are kept, and you can enrol them again."
          action="Mark as left"
          saved={`${child.first_name} is marked as left`}
          onConfirm={() => setEnrolled(child.id, false)}
          onClose={() => setLeaving(false)}
        />
      )}
    </div>
  );
}

function Fact({ name, wide, children }: { name: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={wide ? "border-b py-3.5 sm:col-span-2" : "border-b py-3.5"}>
      <dt className="text-[0.9375rem] text-muted-foreground">{name}</dt>
      <dd className="whitespace-pre-line text-lg [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

function ContactLink({ href, Icon, children }: { href: string; Icon: typeof Phone; children: string }) {
  return (
    <a href={href} className="inline-flex min-h-11 items-center gap-1.5 rounded-control font-medium text-primary-deep underline-offset-4 [overflow-wrap:anywhere] hover:underline">
      <Icon className="size-4" />
      {children}
    </a>
  );
}

type ConfirmProps = { title: string; text: string; action: string; saved: string; onConfirm: () => Promise<ActionResult>; onClose: () => void };

function Confirm({ title, text, action, saved, onConfirm, onClose }: ConfirmProps) {
  const { pending, run } = useAction();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle className="text-2xl font-semibold tracking-[-0.03em] [overflow-wrap:anywhere]">{title}</DialogTitle>
        <DialogDescription className="mt-2 text-lg text-muted-foreground">{text}</DialogDescription>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
          <Button className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={pending} onClick={() => run(onConfirm, saved, onClose)}>
            {pending && <Loader2 className="animate-spin" />}
            {action}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
