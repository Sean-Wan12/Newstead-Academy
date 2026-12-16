"use client";

import { useEffect, useId, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCloseButton, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useAction, type ActionResult } from "@/lib/use-action";

type Props = {
  title: string;
  submit: string;
  saved: string;
  onSave: () => Promise<ActionResult>;
  onClose: () => void;
  children: React.ReactNode;
};

// A form in a panel. It stays open, with everything still filled in, if saving fails.
export function FormDialog({ title, submit, saved, onSave, onClose, children }: Props) {
  const [open, setOpen] = useState(true);
  const { pending, run } = useAction();

  useEffect(() => {
    if (open) return;
    const timer = setTimeout(onClose, 200);
    return () => clearTimeout(timer);
  }, [open, onClose]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent aria-describedby={undefined}>
        <div className="flex items-start justify-between gap-4">
          <DialogTitle className="text-2xl font-semibold tracking-[-0.03em] [overflow-wrap:anywhere]">{title}</DialogTitle>
          <DialogCloseButton className="-mr-2 -mt-2" />
        </div>
        <form
          className="mt-5 flex flex-col gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!pending) run(onSave, saved, () => setOpen(false));
          }}
        >
          {children}
          <Button type="submit" size="lg" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            {submit}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="mb-1.5 block text-[0.9375rem] font-medium">
        {label}
        {hint && <span className="font-normal text-muted-foreground"> ({hint})</span>}
      </label>
      {children(id)}
    </div>
  );
}
