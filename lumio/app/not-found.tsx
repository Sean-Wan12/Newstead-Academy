import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { StrayPage } from "@/components/stray-page";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <StrayPage
      line="lost"
      title="We can't find that page"
      text="The address may be mistyped, or the page may have moved. Nothing you've saved is affected."
      actions={
        <Button asChild size="lg">
          <Link href="/">Go to my Lumio home</Link>
        </Button>
      }
    />
  );
}
