"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogClose = DialogPrimitive.Close;
const DialogTitle = DialogPrimitive.Title;
const DialogDescription = DialogPrimitive.Description;

const motion = "duration-200 ease-out data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:duration-150";

const SHAPE = {
  // Phones: rises from the bottom, where a thumb is. Larger screens: centred.
  panel:
    "inset-x-0 bottom-0 max-h-[92dvh] rounded-t-panel p-5 data-[state=open]:slide-in-from-bottom data-[state=closed]:slide-out-to-bottom sm:inset-0 sm:m-auto sm:h-fit sm:w-[calc(100%-3rem)] sm:max-w-lg sm:rounded-panel sm:p-7 sm:data-[state=open]:slide-in-from-bottom-4 sm:data-[state=closed]:slide-out-to-bottom-4 data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0",
  side: "inset-y-0 right-0 w-[min(22rem,100%)] p-4 data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right",
};

type ContentProps = React.ComponentProps<typeof DialogPrimitive.Content> & { shape?: keyof typeof SHAPE };

function DialogContent({ className, children, shape = "panel", ...props }: ContentProps) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay
        className={cn("fixed inset-0 z-50 bg-foreground/45 data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0", motion)}
      />
      <DialogPrimitive.Content
        className={cn("fixed z-50 overflow-y-auto overscroll-contain bg-background shadow-panel outline-none focus-visible:ring-0", motion, SHAPE[shape], className)}
        {...props}
      >
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

function DialogCloseButton({ className }: { className?: string }) {
  return (
    <DialogClose className={cn(buttonVariants({ variant: "ghost", size: "icon" }), className)} aria-label="Close">
      <X />
    </DialogClose>
  );
}

export { Dialog, DialogTrigger, DialogClose, DialogCloseButton, DialogContent, DialogTitle, DialogDescription };
