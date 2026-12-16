import type { Metadata } from "next";
import { CircleCheck } from "lucide-react";
import { Logo } from "@/components/logo";
import { SiteFooter } from "@/components/site-footer";
import { LinesAcross, LinesDown } from "./day-lines";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Lumio, Newstead Academy's app for classrooms and families.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ signed_out?: string }> }) {
  const signedOut = (await searchParams).signed_out === "1";

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="container relative z-10 flex h-header items-center">
        <Logo />
      </header>

      <main className="relative flex flex-1 items-center overflow-hidden">
        <div className="container grid gap-x-20 pb-14 pt-4 max-lg:max-w-lg lg:grid-cols-[minmax(0,1fr)_26rem] lg:py-16">
          <div className="relative self-start lg:pt-2">
            <h1>The whole day, on one line</h1>
            <p className="mt-3 max-w-md text-lg text-muted-foreground">
              Check-ins, meals, naps and photos at Newstead, for staff and families.
            </p>
            <LinesAcross />
          </div>
          <LinesDown />
          <section aria-labelledby="sign-in" className="relative rounded-panel border bg-background p-5 shadow-panel sm:p-8">
            <h2 id="sign-in" className="text-2xl">Sign in</h2>
            {signedOut && (
              <p role="status" className="mt-3 flex items-center gap-2 font-medium text-primary-deep">
                <CircleCheck />
                You&apos;re signed out.
              </p>
            )}
            <LoginForm />
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
