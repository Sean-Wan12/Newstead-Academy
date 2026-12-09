"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Camera, Droplet, Loader2, Moon, Sun, Utensils } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { formatTime, torontoHour } from "@/lib/dates";
import { compressPhoto } from "@/lib/compress";
import { createClient } from "@/utils/supabase/client";
import { endNap, logActivity, startNap } from "@/app/(app)/classroom/actions";
import type { RosterChild } from "./roster";

type Props = { child: RosterChild; classroomId: string; onClose: () => void };
type Result = { error?: string };

const MEALS = ["Breakfast", "Lunch", "Snack"] as const;
const AMOUNTS = ["All", "Most", "Some", "None"] as const;

function defaultMeal() {
  const h = torontoHour();
  return h < 10 ? "Breakfast" : h < 14 ? "Lunch" : "Snack";
}

export function ActivityDialog({ child, classroomId, onClose }: Props) {
  const [pending, start] = useTransition();

  // Runs an action, shows a toast, closes on success.
  const run = (fn: () => Promise<Result>, success: string) =>
    start(async () => {
      const r = await fn();
      if (r.error) return void toast.error(r.error);
      toast.success(success);
      onClose();
    });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{child.first_name} {child.last_name}</DialogTitle>
        </DialogHeader>

        <Tabs defaultValue="meal">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="meal" aria-label="Meal"><Utensils /></TabsTrigger>
            <TabsTrigger value="nap" aria-label="Nap"><Moon /></TabsTrigger>
            <TabsTrigger value="bathroom" aria-label="Bathroom"><Droplet /></TabsTrigger>
            <TabsTrigger value="photo" aria-label="Photo or note"><Camera /></TabsTrigger>
          </TabsList>

          <TabsContent value="meal">
            <MealTab
              disabled={pending}
              onSave={(meal, amount) =>
                run(
                  () => logActivity({ childId: child.id, classroomId, type: "meal", details: { meal, amount } }),
                  `${meal}: ${amount}`
                )
              }
            />
          </TabsContent>

          <TabsContent value="nap">
            <div className="flex flex-col items-center gap-4 py-4">
              {child.openNap && (
                <p className="text-sm text-muted-foreground">Asleep since {formatTime(child.openNap.start)}</p>
              )}
              <Button
                size="lg"
                className="w-full"
                disabled={pending}
                variant={child.openNap ? "outline" : "default"}
                onClick={() =>
                  child.openNap
                    ? run(() => endNap(child.openNap!.id), "Nap ended")
                    : run(() => startNap(child.id, classroomId), "Nap started")
                }
              >
                {child.openNap ? <Sun /> : <Moon />}
                {child.openNap ? "End nap" : "Start nap"}
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="bathroom">
            <div className="flex flex-col gap-4">
              <Label>Diaper</Label>
              <div className="grid grid-cols-3 gap-2">
                {(["Wet", "BM", "Both"] as const).map((kind) => (
                  <Button
                    key={kind}
                    variant="outline"
                    size="lg"
                    disabled={pending}
                    onClick={() =>
                      run(
                        () => logActivity({ childId: child.id, classroomId, type: "bathroom", details: { method: "diaper", kind } }),
                        `Diaper: ${kind}`
                      )
                    }
                  >
                    {kind}
                  </Button>
                ))}
              </div>
              <Button
                variant="outline"
                size="lg"
                disabled={pending}
                onClick={() =>
                  run(
                    () => logActivity({ childId: child.id, classroomId, type: "bathroom", details: { method: "potty" } }),
                    "Potty"
                  )
                }
              >
                Potty
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="photo">
            <PhotoTab child={child} classroomId={classroomId} onDone={onClose} />
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <p className="text-sm font-medium text-muted-foreground">{children}</p>;
}

function MealTab({ disabled, onSave }: { disabled: boolean; onSave: (meal: string, amount: string) => void }) {
  const [meal, setMeal] = useState<string>(defaultMeal());

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2">
        {MEALS.map((m) => (
          <Button
            key={m}
            variant={meal === m ? "default" : "outline"}
            onClick={() => setMeal(m)}
            disabled={disabled}
          >
            {m}
          </Button>
        ))}
      </div>
      <Label>How much?</Label>
      <div className="grid grid-cols-2 gap-2">
        {AMOUNTS.map((a) => (
          <Button key={a} variant="outline" size="lg" disabled={disabled} onClick={() => onSave(meal, a)}>
            {a}
          </Button>
        ))}
      </div>
    </div>
  );
}

function PhotoTab({ child, classroomId, onDone }: { child: RosterChild; classroomId: string; onDone: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const small = await compressPhoto(file);
      setPhoto(small);
      setPreview(URL.createObjectURL(small));
    } catch {
      toast.error("Couldn't read that photo.");
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!photo && !note.trim()) return;
    setBusy(true);
    try {
      let mediaPath: string | undefined;
      if (photo) {
        mediaPath = `${child.location_id}/${child.id}/${crypto.randomUUID()}.jpg`;
        const { error } = await createClient()
          .storage.from("child-media")
          .upload(mediaPath, photo, { contentType: "image/jpeg", upsert: false });
        if (error) throw error;
      }
      const r = await logActivity({
        childId: child.id,
        classroomId,
        type: photo ? "photo" : "note",
        notes: note,
        mediaPath,
      });
      if (r.error) throw new Error(r.error);
      toast.success(photo ? "Photo saved" : "Note saved");
      onDone();
    } catch {
      toast.error("Couldn't save. Try again.");
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => pick(e.target.files?.[0])}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={busy}
        className={cn(
          "flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg border-2 border-dashed text-muted-foreground",
          preview && "border-solid"
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview ? <img src={preview} alt="" className="h-full w-full object-cover" /> : <Camera className="h-8 w-8" />}
      </button>
      <Textarea placeholder="Add a note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
      <Button size="lg" onClick={save} disabled={busy || (!photo && !note.trim())}>
        {busy && <Loader2 className="animate-spin" />}
        Save
      </Button>
    </div>
  );
}
