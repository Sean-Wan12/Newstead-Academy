"use client";

import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, Droplet, Loader2, Moon, StickyNote, Sun, TriangleAlert, Utensils } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCloseButton, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useAction, type ActionResult } from "@/lib/use-action";
import { formatTime, torontoHour } from "@/lib/dates";
import { compressPhoto } from "@/lib/compress";
import { createClient } from "@/utils/supabase/client";
import { endNap, logActivity, startNap } from "@/app/(app)/classroom/actions";
import type { RosterChild } from "./roster";

type Run = ReturnType<typeof useAction>["run"];
type TabProps = { child: RosterChild; classroomId: string; pending: boolean; run: Run; done: () => void };

const TABS = [
  { value: "meal", label: "Meal", Icon: Utensils, Panel: MealTab },
  { value: "nap", label: "Nap", Icon: Moon, Panel: NapTab },
  { value: "diaper", label: "Diaper", Icon: Droplet, Panel: DiaperTab },
  { value: "photo", label: "Photo", Icon: Camera, Panel: PhotoTab },
  { value: "note", label: "Note", Icon: StickyNote, Panel: NoteTab },
] as const;

const MEALS = ["Breakfast", "Lunch", "Snack"] as const;
const AMOUNTS = ["All", "Most", "Some", "None"] as const;
const DIAPERS = ["Wet", "BM", "Both"] as const;

function mealForNow() {
  const h = torontoHour();
  return h < 10 ? "Breakfast" : h < 14 ? "Lunch" : "Snack";
}

export function ActivityDialog({ child, classroomId, onClose }: { child: RosterChild; classroomId: string; onClose: () => void }) {
  // Closing happens in two steps so the panel can animate away before it is removed.
  const [open, setOpen] = useState(true);
  const opener = useRef<Element | null>(null);
  const { pending, run } = useAction();
  const tab: TabProps = { child, classroomId, pending, run, done: () => setOpen(false) };

  useEffect(() => {
    if (open) return;
    const timer = setTimeout(onClose, 200);
    return () => clearTimeout(timer);
  }, [open, onClose]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        aria-describedby={undefined}
        onOpenAutoFocus={() => (opener.current = document.activeElement)}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          if (opener.current instanceof HTMLElement) opener.current.focus();
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <DialogTitle className="text-2xl font-semibold tracking-[-0.03em] [overflow-wrap:anywhere]">
              Log for {child.first_name}
            </DialogTitle>
            {child.allergies && (
              <p className="mt-1 flex items-start gap-1.5 font-semibold leading-snug text-destructive">
                <TriangleAlert className="mt-0.5 size-4" />
                Allergies: {child.allergies}
              </p>
            )}
          </div>
          <DialogCloseButton className="-mr-2 -mt-1.5" />
        </div>

        <Tabs defaultValue={child.openNap ? "nap" : "meal"} className="mt-5">
          <TabsList aria-label="What to log">
            {TABS.map(({ value, label, Icon }) => (
              <TabsTrigger key={value} value={value} className="min-h-14 flex-1 flex-col gap-0.5 px-1 text-sm">
                <Icon />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
          {TABS.map(({ value, Panel }) => (
            <TabsContent key={value} value={value} className="min-h-[13.5rem]">
              <Panel {...tab} />
            </TabsContent>
          ))}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function MealTab({ child, classroomId, pending, run, done }: TabProps) {
  const [meal, setMeal] = useState<(typeof MEALS)[number]>(mealForNow);

  return (
    <div className="flex flex-col gap-5">
      <Segmented label="Meal" options={MEALS.map((m) => ({ value: m, label: m }))} value={meal} onValueChange={setMeal} />
      <Choices
        question={`How much did ${child.first_name} eat?`}
        options={AMOUNTS}
        disabled={pending}
        className="grid-cols-2"
        onPick={(amount) =>
          run(
            () => logActivity({ childId: child.id, classroomId, type: "meal", details: { meal, amount } }),
            `${meal} saved, ate ${amount.toLowerCase()}`,
            done
          )
        }
      />
    </div>
  );
}

function NapTab({ child, classroomId, pending, run, done }: TabProps) {
  const nap = child.openNap;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-lg">{nap ? `${child.first_name} has been asleep since ${formatTime(nap.start)}` : `${child.first_name} is awake`}</p>
      <Button
        size="lg"
        disabled={pending}
        onClick={() =>
          nap
            ? run(() => endNap(nap.id), `${child.first_name}'s nap has ended`, done)
            : run(() => startNap(child.id, classroomId), `${child.first_name}'s nap has started`, done)
        }
      >
        {pending ? <Loader2 className="animate-spin" /> : nap ? <Sun /> : <Moon />}
        {nap ? "End nap" : "Start nap"}
      </Button>
    </div>
  );
}

function DiaperTab({ child, classroomId, pending, run, done }: TabProps) {
  const save = (details: { method: string; kind?: string }, success: string) =>
    run(() => logActivity({ childId: child.id, classroomId, type: "bathroom", details }), success, done);

  return (
    <div className="flex flex-col gap-5">
      <Choices
        question="Diaper change"
        options={DIAPERS}
        disabled={pending}
        className="grid-cols-3"
        onPick={(kind) => save({ method: "diaper", kind }, `Diaper saved, ${kind === "BM" ? "BM" : kind.toLowerCase()}`)}
      />
      <Choices question="Used the toilet" options={["Potty"]} disabled={pending} onPick={() => save({ method: "potty" }, "Potty saved")} />
    </div>
  );
}

// One tap saves. A group of buttons under the question they answer.
function Choices<T extends string>({ question, options, disabled, className, onPick }: {
  question: string;
  options: readonly T[];
  disabled: boolean;
  className?: string;
  onPick: (option: T) => void;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="font-medium">{question}</p>
      <div className={`mt-2.5 grid gap-2 ${className ?? ""}`}>
        {options.map((o) => (
          <Button key={o} variant="outline" size="lg" disabled={disabled} onClick={() => onPick(o)}>
            {o}
          </Button>
        ))}
      </div>
    </div>
  );
}

function NoteField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-medium">{label}</label>
      <Textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} maxLength={1000} />
    </div>
  );
}

function SaveButton({ label, pending, disabled }: { label: string; pending: boolean; disabled: boolean }) {
  return (
    <Button type="submit" size="lg" disabled={pending || disabled}>
      {pending && <Loader2 className="animate-spin" />}
      {label}
    </Button>
  );
}

function NoteTab({ child, classroomId, pending, run, done }: TabProps) {
  const [note, setNote] = useState("");

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => logActivity({ childId: child.id, classroomId, type: "note", notes: note }), "Note saved", done);
      }}
    >
      <NoteField label={`Note for ${child.first_name}'s family`} value={note} onChange={setNote} />
      <SaveButton label="Save note" pending={pending} disabled={!note.trim()} />
    </form>
  );
}

function PhotoTab({ child, classroomId, pending, run, done }: TabProps) {
  const input = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => () => void (photo && URL.revokeObjectURL(photo.url)), [photo]);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    try {
      const small = await compressPhoto(file);
      setPhoto({ file: small, url: URL.createObjectURL(small) });
    } catch {
      toast.error("Couldn't open that photo. Try another one.");
    } finally {
      setReading(false);
    }
  };

  const upload = async (): Promise<ActionResult> => {
    const mediaPath = `${child.location_id}/${child.id}/${crypto.randomUUID()}.jpg`;
    const { error } = await createClient()
      .storage.from("child-media")
      .upload(mediaPath, photo!.file, { contentType: "image/jpeg", upsert: false });
    if (error) return { error: "Couldn't upload the photo. Try again." };
    return logActivity({ childId: child.id, classroomId, type: "photo", notes: note, mediaPath });
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(upload, "Photo saved", done);
      }}
    >
      <input ref={input} type="file" accept="image/*" className="hidden" tabIndex={-1} aria-hidden onChange={(e) => pick(e.target.files?.[0])} />
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo.url} alt={`The photo you picked of ${child.first_name}`} className="max-h-56 w-full rounded-media bg-muted object-contain" />
      )}
      <Button variant={photo ? "outline" : "default"} size="lg" disabled={reading || pending} onClick={() => input.current?.click()} type="button">
        {reading ? <Loader2 className="animate-spin" /> : <Camera />}
        {photo ? "Choose a different photo" : "Take or choose a photo"}
      </Button>
      {photo && (
        <>
          <NoteField label="Caption, if you like" value={note} onChange={setNote} />
          <SaveButton label="Save photo" pending={pending} disabled={reading} />
        </>
      )}
    </form>
  );
}
