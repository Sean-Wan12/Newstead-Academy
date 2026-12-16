"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StrayPage } from "@/components/stray-page";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  useEffect(() => console.error(error), [error]);

  // Ask the server for the page again, then clear the error. Clearing alone would show the same failure.
  const retry = () =>
    start(() => {
      router.refresh();
      reset();
    });

  return (
    <StrayPage
      line="broken"
      title="This page didn't load"
      text="Lumio couldn't get the latest information. Anything you saved before this is safe. Check your connection and try again."
      actions={
        <>
          <Button size="lg" onClick={retry} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <RotateCw />}
            Try again
          </Button>
          <Button asChild variant="outline" size="lg">
            {/* A full page load on purpose: it starts clean. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/">Go to my Lumio home</a>
          </Button>
        </>
      }
    />
  );
}
